// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// QoreChain precompiles (active on the qorechain-diana testnet).
interface IPqcVerify {
    function pqcVerify(bytes calldata pubkey, bytes calldata signature, bytes calldata message) external view returns (bool);
}

interface IERC20 {
    function transfer(address to, uint256 amount) external returns (bool);
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
}

interface IPqcKeyStatus {
    function pqcKeyStatus(address account) external view returns (bool registered, uint8 algorithmId, bytes memory pubkey, bool possessionProven);
}

/// @title Sealwork: escrow for digital work where payment and the key to the work change hands in one step.
/// @notice The work is encrypted twice over. Half of its key (K1) is sealed with ML-KEM-1024 to the client and the
///         arbiter; the other half (K2) is only committed to here. The client can review a hash-bound delivery but
///         cannot open it, and the freelancer is paid only by revealing K2 on chain, which is exactly what lets the
///         client open it. K2 alone is useless to everyone else, so the ciphertext can sit on a public chain for
///         decades (harvest now, decrypt later) and stay closed.
/// @dev    Every promise that matters (binding an encryption key, a delivery receipt, a ruling) carries an
///         ML-DSA-87 signature made by the party's wallet and checked here against the key the chain has on record
///         for that address. The EVM transaction itself is classical; these signatures are what survive a quantum
///         break of secp256k1.
contract Sealwork {
    IPqcVerify constant PQC_VERIFY = IPqcVerify(address(0x0a01));
    IPqcKeyStatus constant PQC_KEYS = IPqcKeyStatus(address(0x0a02));
    uint8 constant ML_DSA_87 = 1;

    enum State { None, Open, Delivered, Accepted, Disputed, Ruled, Paid, Refunded }

    struct Job {
        address client;
        address freelancer;
        address arbiter;
        uint64 review; // seconds the client has to accept, ask for changes or dispute
        uint32 milestones;
        bytes32 terms; // hash of the agreed brief and acceptance criteria
        address token; // ERC-20 the escrow is held in (fUSD on the testnet), or 0 for native QOR
        uint16 arbiterFeeBps; // the arbiter's fee on a disputed milestone, fixed from the registry when the job is created
    }

    struct Milestone {
        uint128 amount;
        uint64 dueBy;
        uint64 deliveredAt;
        State state;
        uint16 freelancerBps; // set by a ruling
        uint32 deliveries;
        bytes32 delivery; // keccak256(envelopeHash, cipherHash) of the current delivery
        bytes32 keyCommit; // keccak256(K2)
    }

    /// "qorechain-msg-v1|<chain id>|": the domain QoreX's signArbitrary puts in front of what the user signs
    bytes public msgDomain;
    uint256 public jobCount;
    mapping(uint256 => Job) public jobs;
    mapping(uint256 => mapping(uint256 => Milestone)) public milestones;
    mapping(address => bytes32) public sealKeyHash;
    /// where to find things without scanning history (public RPCs cap eth_getLogs at 10,000 blocks)
    mapping(address => uint64) public sealKeyBlock;
    mapping(address => uint256[]) internal jobsOf_;
    mapping(uint256 => string) public titles;
    mapping(uint256 => uint64) public createdBlock;
    mapping(uint256 => uint64) public createdAt;
    /// jobs posted without a freelancer, for the job board (taken or cancelled ones are filtered out by openJobs)
    uint256[] internal openList;
    /// applications to open jobs: who applied, with a short pitch
    mapping(uint256 => address[]) internal applicantsOf;
    mapping(uint256 => mapping(address => string)) public pitchOf;
    mapping(uint256 => mapping(address => bool)) public applied;

    /// arbiter registry: anyone with a post-quantum signing key and a bound encryption key can offer to arbitrate
    struct Arbiter { string name; uint16 feeBps; bool active; }
    mapping(address => Arbiter) public arbiterInfo;
    address[] internal arbiterList;
    uint16 public constant MAX_ARBITER_FEE_BPS = 1000;
    mapping(uint256 => mapping(uint256 => uint64[])) internal msBlocks;
    /// when each milestone went to the arbiter; the arbiter has RULING_FACTOR review windows to rule
    mapping(uint256 => mapping(uint256 => uint64)) public disputedAt;
    uint64 public constant RULING_FACTOR = 2;

    event SealKeyBound(address indexed account, bytes32 indexed keyHash, bytes recipient);
    event JobCreated(uint256 indexed id, address indexed client, address indexed freelancer, address arbiter, address token, uint256 total, bytes32 terms, string title);
    event Delivered(uint256 indexed id, uint256 indexed milestone, uint32 version, bytes32 delivery, bytes32 keyCommit, bytes envelope, bytes ciphertext);
    event ChangesRequested(uint256 indexed id, uint256 indexed milestone, string note);
    event Accepted(uint256 indexed id, uint256 indexed milestone);
    event Disputed(uint256 indexed id, uint256 indexed milestone, string reason);
    event Evidence(uint256 indexed id, uint256 indexed milestone, address indexed from, bytes envelope);
    event Ruled(uint256 indexed id, uint256 indexed milestone, uint16 freelancerBps, uint256 refunded);
    event KeyReleased(uint256 indexed id, uint256 indexed milestone, bytes32 keyPart, uint256 paid);
    event Refunded(uint256 indexed id, uint256 indexed milestone, uint256 amount);
    event ArbiterRegistered(address indexed arbiter, string name, uint16 feeBps);
    event Applied(uint256 indexed id, address indexed freelancer, string pitch);
    event Assigned(uint256 indexed id, address indexed freelancer, uint256 shiftedBy);
    event ArbiterPaid(uint256 indexed id, uint256 indexed milestone, address arbiter, uint256 fee);
    event JobCancelled(uint256 indexed id, uint256 refunded);
    event ArbiterTimedOut(uint256 indexed id, uint256 indexed milestone, uint256 amount);

    error NotParty();
    error BadState();
    error BadSignature();
    error NoPqKey(address account);
    error NoSealKey(address account);
    error BadInput();
    error TooEarly();
    error TooLate();
    error WrongKey();
    error TransferFailed();

    uint256 private locked = 1;

    modifier nonReentrant() {
        if (locked != 1) revert();
        locked = 2;
        _;
        locked = 1;
    }

    constructor(string memory chainId) {
        msgDomain = abi.encodePacked("qorechain-msg-v1|", chainId, "|");
    }

    // ------------------------------------------------------------------ encryption keys

    /// Bind an ML-KEM-1024 (+X25519) recipient key to your address. The wallet signs, with ML-DSA-87:
    /// "Sealwork: my encryption key is 0x<keccak256(recipient)>"
    function bindSealKey(bytes calldata recipient, bytes calldata pqSig) external {
        if (recipient.length == 0) revert BadInput();
        bytes32 h = keccak256(recipient);
        _requirePq(msg.sender, abi.encodePacked("Sealwork: my encryption key is ", _hex(h)), pqSig);
        sealKeyHash[msg.sender] = h;
        sealKeyBlock[msg.sender] = uint64(block.number);
        emit SealKeyBound(msg.sender, h, recipient);
    }

    // ------------------------------------------------------------------ jobs

    // ------------------------------------------------------------------ arbiters

    /// Offer to arbitrate. Needs a registered ML-DSA-87 key (possession proven) and a bound ML-KEM-1024 key, because
    /// arbiters sign rulings and receive sealed key halves. The fee (at most 10%) is taken from a disputed milestone.
    function registerArbiter(string calldata name, uint16 feeBps) external {
        if (bytes(name).length == 0 || bytes(name).length > 48 || feeBps > MAX_ARBITER_FEE_BPS) revert BadInput();
        if (!pqReady(msg.sender)) revert NoPqKey(msg.sender);
        if (sealKeyHash[msg.sender] == 0) revert NoSealKey(msg.sender);
        if (bytes(arbiterInfo[msg.sender].name).length == 0) arbiterList.push(msg.sender);
        arbiterInfo[msg.sender] = Arbiter({ name: name, feeBps: feeBps, active: true });
        emit ArbiterRegistered(msg.sender, name, feeBps);
    }

    function retireArbiter() external {
        arbiterInfo[msg.sender].active = false;
    }

    // ------------------------------------------------------------------ jobs

    /// Hire a freelancer you already know.
    function createJob(
        address token,
        address freelancer,
        address arbiter,
        uint128[] calldata amounts,
        uint64[] calldata dueBy,
        uint64 review,
        bytes32 terms,
        string calldata title
    ) external payable returns (uint256) {
        if (freelancer == address(0)) revert BadInput();
        return _create(token, freelancer, arbiter, amounts, dueBy, review, terms, title);
    }

    /// Post a funded job on the job board. Freelancers apply (applyFor) and the client picks one (assign).
    function postJob(
        address token,
        address arbiter,
        uint128[] calldata amounts,
        uint64[] calldata dueBy,
        uint64 review,
        bytes32 terms,
        string calldata title
    ) external payable returns (uint256) {
        return _create(token, address(0), arbiter, amounts, dueBy, review, terms, title);
    }

    function _create(
        address token,
        address freelancer,
        address arbiter,
        uint128[] calldata amounts,
        uint64[] calldata dueBy,
        uint64 review,
        bytes32 terms,
        string calldata title
    ) internal returns (uint256 id) {
        uint256 n = amounts.length;
        if (n == 0 || n > 20 || dueBy.length != n || review < 60 || review > 90 days) revert BadInput();
        // freelancer 0 is an open job: freelancers apply (applyFor) and the client assigns one
        if (arbiter == address(0) || freelancer == msg.sender || arbiter == msg.sender || arbiter == freelancer) revert BadInput();
        // every party must hold a quantum-safe identity: an encryption key bound by an ML-DSA-87 signature
        if (sealKeyHash[msg.sender] == 0) revert NoSealKey(msg.sender);
        if (freelancer != address(0) && sealKeyHash[freelancer] == 0) revert NoSealKey(freelancer);
        if (sealKeyHash[arbiter] == 0) revert NoSealKey(arbiter);
        uint256 total;
        id = ++jobCount;
        for (uint256 i; i < n; i++) {
            if (amounts[i] == 0 || dueBy[i] <= block.timestamp) revert BadInput();
            total += amounts[i];
            milestones[id][i] = Milestone({ amount: amounts[i], dueBy: dueBy[i], deliveredAt: 0, state: State.Open, freelancerBps: 0, deliveries: 0, delivery: 0, keyCommit: 0 });
        }
        if (token == address(0)) {
            if (msg.value != total) revert BadInput();
        } else {
            if (msg.value != 0) revert BadInput();
            _pull(token, msg.sender, total);
        }
        Arbiter storage a = arbiterInfo[arbiter];
        jobs[id] = Job({ client: msg.sender, freelancer: freelancer, arbiter: arbiter, review: review, milestones: uint32(n), terms: terms, token: token, arbiterFeeBps: a.active ? a.feeBps : 0 });
        titles[id] = title;
        createdBlock[id] = uint64(block.number);
        createdAt[id] = uint64(block.timestamp);
        jobsOf_[msg.sender].push(id);
        if (freelancer != address(0)) jobsOf_[freelancer].push(id);
        else openList.push(id);
        jobsOf_[arbiter].push(id);
        emit JobCreated(id, msg.sender, freelancer, arbiter, token, total, terms, title);
    }

    /// Apply for an open job. The wallet signs, with ML-DSA-87, the job's terms and its arbiter:
    /// "Sealwork: I apply for job <id> with terms 0x<terms> and arbiter 0x<arbiter>"
    /// Applying is the freelancer's explicit, post-quantum-signed consent to the brief and to the arbiter.
    function applyFor(uint256 id, string calldata pitch, bytes calldata pqSig) external {
        Job storage j = jobs[id];
        if (!_isOpen(id)) revert BadState();
        if (msg.sender == j.client || msg.sender == j.arbiter) revert NotParty();
        if (applied[id][msg.sender] || bytes(pitch).length > 500) revert BadInput();
        if (sealKeyHash[msg.sender] == 0) revert NoSealKey(msg.sender);
        _requirePq(msg.sender, _applyText(id, j.terms, j.arbiter), pqSig);
        applied[id][msg.sender] = true;
        pitchOf[id][msg.sender] = pitch;
        applicantsOf[id].push(msg.sender);
        jobsOf_[msg.sender].push(id);
        emit Applied(id, msg.sender, pitch);
    }

    /// The client picks one applicant. Deadlines move forward by however long the job waited on the board.
    function assign(uint256 id, address freelancer) external {
        Job storage j = jobs[id];
        if (msg.sender != j.client) revert NotParty();
        if (!_isOpen(id)) revert BadState();
        if (!applied[id][freelancer]) revert BadInput();
        uint256 shift = block.timestamp - createdAt[id];
        for (uint256 i; i < j.milestones; i++) milestones[id][i].dueBy += uint64(shift);
        j.freelancer = freelancer;
        emit Assigned(id, freelancer, shift);
    }

    /// Nobody took the open job: the client takes all of it back.
    function cancelOpen(uint256 id) external nonReentrant {
        Job storage j = jobs[id];
        if (msg.sender != j.client) revert NotParty();
        if (j.freelancer != address(0)) revert BadState();
        uint256 total;
        for (uint256 i; i < j.milestones; i++) {
            Milestone storage s = milestones[id][i];
            if (s.state != State.Open) revert BadState();
            s.state = State.Refunded;
            total += s.amount;
            _mark(id, i);
        }
        emit JobCancelled(id, total);
        _pay(j.token, j.client, total);
    }

    /// The freelancer delivers: the ciphertext and the sealed half key travel in calldata and live in the event log.
    /// The wallet signs, with ML-DSA-87:
    /// "Sealwork: I deliver job <id> milestone <m> version <v>: 0x<delivery> key 0x<keyCommit>"
    function deliver(uint256 id, uint256 m, bytes calldata envelope, bytes calldata ciphertext, bytes32 keyCommit, bytes calldata pqSig) external {
        Job storage j = jobs[id];
        if (msg.sender != j.freelancer) revert NotParty();
        Milestone storage s = milestones[id][m];
        if (s.state != State.Open) revert BadState();
        if (envelope.length == 0 || ciphertext.length == 0 || keyCommit == 0) revert BadInput();
        bytes32 delivery = keccak256(abi.encodePacked(keccak256(envelope), keccak256(ciphertext)));
        uint32 v = s.deliveries + 1;
        _requirePq(msg.sender, _deliveryText(id, m, v, delivery, keyCommit), pqSig);
        s.deliveries = v;
        s.delivery = delivery;
        s.keyCommit = keyCommit;
        s.deliveredAt = uint64(block.timestamp);
        s.state = State.Delivered;
        _mark(id, m);
        emit Delivered(id, m, v, delivery, keyCommit, envelope, ciphertext);
    }

    function requestChanges(uint256 id, uint256 m, string calldata note) external {
        Milestone storage s = _reviewing(id, m);
        s.state = State.Open;
        if (s.dueBy < block.timestamp + jobs[id].review) s.dueBy = uint64(block.timestamp + jobs[id].review); // a fair window to redo it
        _mark(id, m);
        emit ChangesRequested(id, m, note);
    }

    function accept(uint256 id, uint256 m) external {
        Milestone storage s = _reviewing(id, m);
        s.state = State.Accepted;
        _mark(id, m);
        emit Accepted(id, m);
    }

    function dispute(uint256 id, uint256 m, string calldata reason) external {
        Milestone storage s = _reviewing(id, m);
        s.state = State.Disputed;
        disputedAt[id][m] = uint64(block.timestamp);
        _mark(id, m);
        emit Disputed(id, m, reason);
    }

    /// Either side can hand the arbiter sealed material (the freelancer seals K2 to the arbiter, for instance).
    function evidence(uint256 id, uint256 m, bytes calldata envelope) external {
        Job storage j = jobs[id];
        if (msg.sender != j.client && msg.sender != j.freelancer) revert NotParty();
        if (milestones[id][m].state != State.Disputed) revert BadState();
        _mark(id, m);
        emit Evidence(id, m, msg.sender, envelope);
    }

    /// The arbiter splits a disputed milestone. The wallet signs, with ML-DSA-87:
    /// "Sealwork: ruling on job <id> milestone <m> delivery 0x<delivery>: freelancer gets <bps>/10000"
    /// The client's share is refunded now; the freelancer's share still needs the key (claim), so the client gets what
    /// the ruling says they paid for.
    function rule(uint256 id, uint256 m, uint16 freelancerBps, bytes calldata pqSig) external nonReentrant {
        Job storage j = jobs[id];
        if (msg.sender != j.arbiter) revert NotParty();
        Milestone storage s = milestones[id][m];
        if (s.state != State.Disputed) revert BadState();
        if (freelancerBps > 10000) revert BadInput();
        _requirePq(msg.sender, _rulingText(id, m, s.delivery, freelancerBps), pqSig);
        uint256 fee = (uint256(s.amount) * j.arbiterFeeBps) / 10000;
        uint256 net = s.amount - fee;
        uint256 refund = net - (net * freelancerBps) / 10000;
        s.freelancerBps = freelancerBps;
        s.state = freelancerBps == 0 ? State.Refunded : State.Ruled;
        _mark(id, m);
        emit Ruled(id, m, freelancerBps, refund);
        if (fee > 0) { emit ArbiterPaid(id, m, j.arbiter, fee); _pay(j.token, j.arbiter, fee); }
        if (refund > 0) _pay(j.token, j.client, refund);
    }

    /// The freelancer gets paid by revealing K2: after acceptance, after a ruling in their favour, or once the review
    /// window passes in silence. Paying and unlocking are the same transaction.
    function claim(uint256 id, uint256 m, bytes32 keyPart) external nonReentrant {
        Job storage j = jobs[id];
        if (msg.sender != j.freelancer) revert NotParty();
        Milestone storage s = milestones[id][m];
        uint256 pay;
        if (s.state == State.Accepted) pay = s.amount;
        else if (s.state == State.Delivered) {
            if (block.timestamp <= s.deliveredAt + j.review) revert TooEarly();
            pay = s.amount; // silence is acceptance
        } else if (s.state == State.Ruled) pay = ((uint256(s.amount) - (uint256(s.amount) * j.arbiterFeeBps) / 10000) * s.freelancerBps) / 10000;
        else revert BadState();
        if (keccak256(abi.encodePacked(keyPart)) != s.keyCommit) revert WrongKey();
        s.state = State.Paid;
        _mark(id, m);
        emit KeyReleased(id, m, keyPart, pay);
        _pay(j.token, j.freelancer, pay);
    }

    /// Nothing delivered by the deadline: the client takes the milestone back.
    function refundLate(uint256 id, uint256 m) external nonReentrant {
        Job storage j = jobs[id];
        if (msg.sender != j.client) revert NotParty();
        Milestone storage s = milestones[id][m];
        if (s.state != State.Open) revert BadState();
        if (block.timestamp <= s.dueBy) revert TooEarly();
        s.state = State.Refunded;
        _mark(id, m);
        emit Refunded(id, m, s.amount);
        _pay(j.token, j.client, s.amount);
    }

    /// The arbiter never ruled: after the ruling window the client takes the milestone back in full and the
    /// freelancer keeps the work (K2 was never revealed). Both sides end where they started. A split would force the
    /// freelancer to reveal K2 for part of the price, handing over all of the work. The arbiter can still rule late,
    /// until the client uses this exit.
    function refundUnruled(uint256 id, uint256 m) external nonReentrant {
        Job storage j = jobs[id];
        if (msg.sender != j.client) revert NotParty();
        Milestone storage s = milestones[id][m];
        if (s.state != State.Disputed) revert BadState();
        if (block.timestamp <= ruleBy(id, m)) revert TooEarly();
        s.state = State.Refunded;
        _mark(id, m);
        emit ArbiterTimedOut(id, m, s.amount);
        _pay(j.token, j.client, s.amount);
    }

    // ------------------------------------------------------------------ views

    /// the moment after which an unruled dispute can be refunded (0 if never disputed)
    function ruleBy(uint256 id, uint256 m) public view returns (uint64) {
        uint64 d = disputedAt[id][m];
        return d == 0 ? 0 : d + RULING_FACTOR * jobs[id].review;
    }

    function jobsOf(address account) external view returns (uint256[] memory) { return jobsOf_[account]; }

    /// open jobs still waiting for a freelancer, oldest first
    function openJobs() external view returns (uint256[] memory out) {
        uint256 n;
        for (uint256 i; i < openList.length; i++) if (_isOpen(openList[i])) n++;
        out = new uint256[](n);
        n = 0;
        for (uint256 i; i < openList.length; i++) if (_isOpen(openList[i])) out[n++] = openList[i];
    }

    function applyText(uint256 id) external view returns (string memory) {
        return string(_applyText(id, jobs[id].terms, jobs[id].arbiter));
    }

    function getApplicants(uint256 id) external view returns (address[] memory who, string[] memory pitches) {
        who = applicantsOf[id];
        pitches = new string[](who.length);
        for (uint256 i; i < who.length; i++) pitches[i] = pitchOf[id][who[i]];
    }

    /// active arbiters, for the client's dropdown
    function arbiters() external view returns (address[] memory who, string[] memory names, uint16[] memory fees) {
        uint256 n;
        for (uint256 i; i < arbiterList.length; i++) if (arbiterInfo[arbiterList[i]].active) n++;
        who = new address[](n);
        names = new string[](n);
        fees = new uint16[](n);
        n = 0;
        for (uint256 i; i < arbiterList.length; i++) {
            Arbiter storage a = arbiterInfo[arbiterList[i]];
            if (!a.active) continue;
            (who[n], names[n], fees[n]) = (arbiterList[i], a.name, a.feeBps);
            n++;
        }
    }

    /// blocks holding this milestone's events, oldest first
    function milestoneBlocks(uint256 id, uint256 m) external view returns (uint64[] memory) { return msBlocks[id][m]; }

    function getMilestones(uint256 id) external view returns (Milestone[] memory out) {
        uint256 n = jobs[id].milestones;
        out = new Milestone[](n);
        for (uint256 i; i < n; i++) out[i] = milestones[id][i];
    }

    function deliveryText(uint256 id, uint256 m, uint32 version, bytes32 delivery, bytes32 keyCommit) external pure returns (string memory) {
        return string(_deliveryText(id, m, version, delivery, keyCommit));
    }

    function rulingText(uint256 id, uint256 m, bytes32 delivery, uint16 bps) external pure returns (string memory) {
        return string(_rulingText(id, m, delivery, bps));
    }

    function sealKeyText(bytes32 keyHash) external pure returns (string memory) {
        return string(abi.encodePacked("Sealwork: my encryption key is ", _hex(keyHash)));
    }

    /// Does this address have a post-quantum signing key on record, with possession proven?
    function pqReady(address account) public view returns (bool) {
        (bool registered, uint8 algo, bytes memory pk, bool proven) = PQC_KEYS.pqcKeyStatus(account);
        return registered && proven && algo == ML_DSA_87 && pk.length == 2592;
    }

    // ------------------------------------------------------------------ internals

    function _mark(uint256 id, uint256 m) internal {
        uint64[] storage b = msBlocks[id][m];
        if (b.length == 0 || b[b.length - 1] != block.number) b.push(uint64(block.number));
    }

    function _reviewing(uint256 id, uint256 m) internal view returns (Milestone storage s) {
        Job storage j = jobs[id];
        if (msg.sender != j.client) revert NotParty();
        s = milestones[id][m];
        if (s.state != State.Delivered) revert BadState();
        if (block.timestamp > s.deliveredAt + j.review) revert TooLate();
    }

    function _requirePq(address signer, bytes memory text, bytes calldata pqSig) internal view {
        (bool registered, uint8 algo, bytes memory pk, bool proven) = PQC_KEYS.pqcKeyStatus(signer);
        if (!registered || !proven || algo != ML_DSA_87 || pk.length != 2592) revert NoPqKey(signer);
        if (pqSig.length != 4627) revert BadSignature();
        if (!PQC_VERIFY.pqcVerify(pk, pqSig, abi.encodePacked(msgDomain, text))) revert BadSignature();
    }

    function _isOpen(uint256 id) internal view returns (bool) {
        return jobs[id].client != address(0) && jobs[id].freelancer == address(0) && milestones[id][0].state == State.Open;
    }

    function _applyText(uint256 id, bytes32 terms, address arbiter) internal pure returns (bytes memory) {
        return abi.encodePacked("Sealwork: I apply for job ", _dec(id), " with terms ", _hex(terms), " and arbiter ", _hex(bytes32(uint256(uint160(arbiter)))));
    }

    function _deliveryText(uint256 id, uint256 m, uint32 v, bytes32 delivery, bytes32 keyCommit) internal pure returns (bytes memory) {
        return abi.encodePacked("Sealwork: I deliver job ", _dec(id), " milestone ", _dec(m), " version ", _dec(v), ": ", _hex(delivery), " key ", _hex(keyCommit));
    }

    function _rulingText(uint256 id, uint256 m, bytes32 delivery, uint16 bps) internal pure returns (bytes memory) {
        return abi.encodePacked("Sealwork: ruling on job ", _dec(id), " milestone ", _dec(m), " delivery ", _hex(delivery), ": freelancer gets ", _dec(bps), "/10000");
    }

    function _pay(address token, address to, uint256 amount) internal {
        if (amount == 0) return;
        if (token == address(0)) {
            (bool ok,) = to.call{ value: amount }("");
            if (!ok) revert TransferFailed();
        } else {
            (bool ok, bytes memory r) = token.call(abi.encodeCall(IERC20.transfer, (to, amount)));
            if (!ok || (r.length != 0 && !abi.decode(r, (bool)))) revert TransferFailed();
        }
    }

    function _pull(address token, address from, uint256 amount) internal {
        (bool ok, bytes memory r) = token.call(abi.encodeCall(IERC20.transferFrom, (from, address(this), amount)));
        if (!ok || (r.length != 0 && !abi.decode(r, (bool)))) revert TransferFailed();
    }

    function _dec(uint256 v) internal pure returns (bytes memory) {
        if (v == 0) return "0";
        uint256 len;
        for (uint256 t = v; t != 0; t /= 10) len++;
        bytes memory b = new bytes(len);
        while (v != 0) {
            b[--len] = bytes1(uint8(48 + (v % 10)));
            v /= 10;
        }
        return b;
    }

    function _hex(bytes32 v) internal pure returns (bytes memory b) {
        bytes16 digits = "0123456789abcdef";
        b = new bytes(66);
        b[0] = "0";
        b[1] = "x";
        for (uint256 i; i < 32; i++) {
            b[2 + i * 2] = digits[uint8(v[i]) >> 4];
            b[3 + i * 2] = digits[uint8(v[i]) & 0x0f];
        }
    }
}
