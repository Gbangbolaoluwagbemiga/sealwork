// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Test } from "forge-std/Test.sol";
import { Sealwork } from "../src/Sealwork.sol";

/// Stand-in for the 0x0a02 key-status precompile: keys set by the test.
contract MockKeys {
    mapping(address => bytes) public pk;
    function set(address a, bytes calldata k) external { pk[a] = k; }
    function pqcKeyStatus(address a) external view returns (bool, uint8, bytes memory, bool) {
        bytes memory k = pk[a];
        return (k.length > 0, 1, k, k.length > 0);
    }
}

/// Stand-in for the 0x0a01 ML-DSA verify precompile: a "signature" is keccak256(pk, message) padded to 4627 bytes.
contract MockVerify {
    function pqcVerify(bytes calldata pubkey, bytes calldata sig, bytes calldata message) external pure returns (bool) {
        return sig.length == 4627 && bytes32(sig[0:32]) == keccak256(abi.encodePacked(pubkey, message));
    }
}

contract MockUSD {
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;
    function mint(address to, uint256 a) external { balanceOf[to] += a; }
    function approve(address s, uint256 a) external returns (bool) { allowance[msg.sender][s] = a; return true; }
    function transfer(address to, uint256 a) external returns (bool) { balanceOf[msg.sender] -= a; balanceOf[to] += a; return true; }
    function transferFrom(address f, address to, uint256 a) external returns (bool) { allowance[f][msg.sender] -= a; balanceOf[f] -= a; balanceOf[to] += a; return true; }
}

contract SealworkTest is Test {
    Sealwork sw;
    MockKeys keys = MockKeys(address(0x0a02));
    address client = makeAddr("client");
    address dev = makeAddr("freelancer");
    address arb = makeAddr("arbiter");
    address eve = makeAddr("eve");
    bytes32 constant K2 = keccak256("the other half of the key");

    function setUp() public {
        vm.etch(address(0x0a02), address(new MockKeys()).code);
        vm.etch(address(0x0a01), address(new MockVerify()).code);
        sw = new Sealwork("qorechain-diana");
        for (uint256 i; i < 4; i++) {
            address a = [client, dev, arb, eve][i];
            keys.set(a, _pk(a));
            vm.deal(a, 100 ether);
        }
        _bind(client);
        _bind(dev);
        _bind(arb);
    }

    function _pk(address a) internal pure returns (bytes memory k) {
        k = new bytes(2592);
        bytes32 seed = keccak256(abi.encode(a));
        for (uint256 i; i < 32; i++) k[i] = seed[i];
    }

    function _sign(address a, bytes memory text) internal view returns (bytes memory sig) {
        sig = new bytes(4627);
        bytes32 h = keccak256(abi.encodePacked(_pk(a), sw.msgDomain(), text));
        for (uint256 i; i < 32; i++) sig[i] = h[i];
    }

    function _bind(address a) internal {
        bytes memory recipient = abi.encodePacked("recipient-card-", a);
        bytes memory sig = _sign(a, bytes(sw.sealKeyText(keccak256(recipient))));
        vm.prank(a);
        sw.bindSealKey(recipient, sig);
    }

    function _job() internal returns (uint256 id) {
        uint128[] memory amts = new uint128[](2);
        amts[0] = 3 ether;
        amts[1] = 2 ether;
        uint64[] memory due = new uint64[](2);
        due[0] = uint64(block.timestamp + 7 days);
        due[1] = uint64(block.timestamp + 14 days);
        vm.prank(client);
        id = sw.createJob{ value: 5 ether }(address(0), dev, arb, amts, due, 3 days, keccak256("brief"), "Logo and brand kit");
    }

    function _deliver(uint256 id, uint256 m) internal returns (bytes32 delivery) {
        bytes memory env = "sealed K1 for client and arbiter";
        bytes memory ct = "ciphertext of the work";
        delivery = keccak256(abi.encodePacked(keccak256(env), keccak256(ct)));
        (,,,,, uint32 v,,) = sw.milestones(id, m);
        bytes32 commit = keccak256(abi.encodePacked(K2));
        bytes memory sig = _sign(dev, bytes(sw.deliveryText(id, m, v + 1, delivery, commit)));
        vm.prank(dev);
        sw.deliver(id, m, env, ct, commit, sig);
    }

    function test_happyPath_paymentAndKeyInOneStep() public {
        uint256 id = _job();
        _deliver(id, 0);
        vm.prank(client);
        sw.accept(id, 0);
        uint256 before = dev.balance;
        vm.expectEmit(true, true, false, true);
        emit Sealwork.KeyReleased(id, 0, K2, 3 ether);
        vm.prank(dev);
        sw.claim(id, 0, K2);
        assertEq(dev.balance - before, 3 ether);
        (,,, Sealwork.State st,,,,) = sw.milestones(id, 0);
        assertEq(uint8(st), uint8(Sealwork.State.Paid));
    }

    function test_wrongKeyIsNotPaid() public {
        uint256 id = _job();
        _deliver(id, 0);
        vm.prank(client);
        sw.accept(id, 0);
        vm.prank(dev);
        vm.expectRevert(Sealwork.WrongKey.selector);
        sw.claim(id, 0, keccak256("a guess"));
    }

    function test_silenceIsAcceptance() public {
        uint256 id = _job();
        _deliver(id, 0);
        vm.prank(dev);
        vm.expectRevert(Sealwork.TooEarly.selector);
        sw.claim(id, 0, K2);
        vm.warp(block.timestamp + 3 days + 1);
        vm.prank(client);
        vm.expectRevert(Sealwork.TooLate.selector);
        sw.dispute(id, 0, "too late");
        vm.prank(dev);
        sw.claim(id, 0, K2);
    }

    function test_disputeSplitRefundsClientAndPaysFreelancerOnlyWithKey() public {
        uint256 id = _job();
        bytes32 delivery = _deliver(id, 0);
        vm.prank(client);
        sw.dispute(id, 0, "half the brand kit is missing");
        vm.prank(dev);
        sw.evidence(id, 0, "K2 sealed to the arbiter");
        bytes memory sig = _sign(arb, bytes(sw.rulingText(id, 0, delivery, 4000)));
        uint256 c0 = client.balance;
        vm.prank(arb);
        sw.rule(id, 0, 4000, sig);
        assertEq(client.balance - c0, 1.8 ether);
        uint256 d0 = dev.balance;
        vm.prank(dev);
        sw.claim(id, 0, K2);
        assertEq(dev.balance - d0, 1.2 ether);
    }

    function test_rulingNeedsTheArbitersPqSignatureOverThisDelivery() public {
        uint256 id = _job();
        bytes32 delivery = _deliver(id, 0);
        vm.prank(client);
        sw.dispute(id, 0, "x");
        bytes memory sigFor10000 = _sign(arb, bytes(sw.rulingText(id, 0, delivery, 10000)));
        vm.prank(arb);
        vm.expectRevert(Sealwork.BadSignature.selector);
        sw.rule(id, 0, 4000, sigFor10000); // signature says 100%, call says 40%
        bytes memory sigByClient = _sign(client, bytes(sw.rulingText(id, 0, delivery, 4000)));
        vm.prank(arb);
        vm.expectRevert(Sealwork.BadSignature.selector);
        sw.rule(id, 0, 4000, sigByClient);
    }

    function test_fullRefundRuling() public {
        uint256 id = _job();
        bytes32 delivery = _deliver(id, 0);
        vm.prank(client);
        sw.dispute(id, 0, "not what was agreed");
        uint256 c0 = client.balance;
        bytes memory sig = _sign(arb, bytes(sw.rulingText(id, 0, delivery, 0)));
        vm.prank(arb);
        sw.rule(id, 0, 0, sig);
        assertEq(client.balance - c0, 3 ether);
        vm.prank(dev);
        vm.expectRevert(Sealwork.BadState.selector);
        sw.claim(id, 0, K2);
    }

    function test_deliveryNeedsFreelancersPqSignature() public {
        uint256 id = _job();
        bytes memory env = "e";
        bytes memory ct = "c";
        bytes32 delivery = keccak256(abi.encodePacked(keccak256(env), keccak256(ct)));
        bytes32 commit = keccak256(abi.encodePacked(K2));
        bytes memory wrongVersion = _sign(dev, bytes(sw.deliveryText(id, 0, 2, delivery, commit)));
        vm.prank(dev);
        vm.expectRevert(Sealwork.BadSignature.selector);
        sw.deliver(id, 0, env, ct, commit, wrongVersion);
        bytes memory forOtherFile = _sign(dev, bytes(sw.deliveryText(id, 0, 1, keccak256("other"), commit)));
        vm.prank(dev);
        vm.expectRevert(Sealwork.BadSignature.selector);
        sw.deliver(id, 0, env, ct, commit, forOtherFile);
    }

    function test_requestChangesThenRedeliver() public {
        uint256 id = _job();
        _deliver(id, 0);
        vm.prank(client);
        sw.requestChanges(id, 0, "make the logo bigger");
        _deliver(id, 0);
        (,,,,, uint32 v,,) = sw.milestones(id, 0);
        assertEq(v, 2);
    }

    function test_lateRefund() public {
        uint256 id = _job();
        vm.prank(client);
        vm.expectRevert(Sealwork.TooEarly.selector);
        sw.refundLate(id, 1);
        vm.warp(block.timestamp + 14 days + 1);
        uint256 c0 = client.balance;
        vm.prank(client);
        sw.refundLate(id, 1);
        assertEq(client.balance - c0, 2 ether);
    }

    function test_partiesNeedBoundKeys() public {
        uint128[] memory amts = new uint128[](1);
        amts[0] = 1 ether;
        uint64[] memory due = new uint64[](1);
        due[0] = uint64(block.timestamp + 1 days);
        vm.prank(client);
        vm.expectRevert(abi.encodeWithSelector(Sealwork.NoSealKey.selector, eve));
        sw.createJob{ value: 1 ether }(address(0), eve, arb, amts, due, 1 days, 0, "t");
        address nokey = makeAddr("nokey");
        vm.prank(nokey);
        vm.expectRevert(abi.encodeWithSelector(Sealwork.NoPqKey.selector, nokey));
        sw.bindSealKey("card", new bytes(4627));
    }

    function test_indexesForReaders() public {
        uint256 id = _job();
        vm.roll(50);
        _deliver(id, 0);
        vm.roll(60);
        vm.prank(client);
        sw.accept(id, 0);
        assertEq(sw.jobsOf(dev)[0], id);
        assertEq(sw.jobsOf(arb)[0], id);
        assertEq(sw.titles(id), "Logo and brand kit");
        uint64[] memory b = sw.milestoneBlocks(id, 0);
        assertEq(b.length, 2);
        assertEq(b[0], 50);
        assertEq(b[1], 60);
        assertGt(sw.sealKeyBlock(client), 0);
    }

    function test_stablecoinEscrow() public {
        MockUSD usd = new MockUSD();
        usd.mint(client, 1000e6);
        uint128[] memory amts = new uint128[](1);
        amts[0] = 250e6;
        uint64[] memory due = new uint64[](1);
        due[0] = uint64(block.timestamp + 7 days);
        vm.startPrank(client);
        usd.approve(address(sw), 250e6);
        vm.expectRevert(Sealwork.BadInput.selector);
        sw.createJob{ value: 1 }(address(usd), dev, arb, amts, due, 1 days, 0, "fUSD job");
        uint256 id = sw.createJob(address(usd), dev, arb, amts, due, 1 days, 0, "fUSD job");
        vm.stopPrank();
        assertEq(usd.balanceOf(address(sw)), 250e6);
        _deliver(id, 0);
        vm.prank(client);
        sw.accept(id, 0);
        vm.prank(dev);
        sw.claim(id, 0, K2);
        assertEq(usd.balanceOf(dev), 250e6);
        assertEq(usd.balanceOf(address(sw)), 0);
    }

    function test_strangersCannotAct() public {
        uint256 id = _job();
        _deliver(id, 0);
        vm.prank(eve);
        vm.expectRevert(Sealwork.NotParty.selector);
        sw.accept(id, 0);
        vm.prank(eve);
        vm.expectRevert(Sealwork.NotParty.selector);
        sw.claim(id, 0, K2);
    }

    function test_absentArbiterLetsClientReclaimAfterRulingWindow() public {
        uint256 id = _job();
        _deliver(id, 0);
        vm.prank(client);
        sw.dispute(id, 0, "files do not open");
        assertEq(sw.ruleBy(id, 0), block.timestamp + 6 days);
        vm.warp(block.timestamp + 6 days);
        vm.prank(client);
        vm.expectRevert(Sealwork.TooEarly.selector);
        sw.refundUnruled(id, 0);
        vm.warp(block.timestamp + 1);
        vm.prank(dev);
        vm.expectRevert(Sealwork.NotParty.selector);
        sw.refundUnruled(id, 0);
        uint256 c0 = client.balance;
        vm.prank(client);
        sw.refundUnruled(id, 0);
        assertEq(client.balance - c0, 3 ether);
        // K2 was never revealed, and the freelancer can no longer be paid for this milestone
        vm.prank(dev);
        vm.expectRevert(Sealwork.BadState.selector);
        sw.claim(id, 0, K2);
    }

    function test_lateRulingStillWorksUntilClientReclaims() public {
        uint256 id = _job();
        bytes32 delivery = _deliver(id, 0);
        vm.prank(client);
        sw.dispute(id, 0, "colours are off");
        vm.warp(block.timestamp + 10 days);
        bytes memory sig = _sign(arb, bytes(sw.rulingText(id, 0, delivery, 10000)));
        vm.prank(arb);
        sw.rule(id, 0, 10000, sig);
        vm.prank(client);
        vm.expectRevert(Sealwork.BadState.selector);
        sw.refundUnruled(id, 0);
    }

    function test_refundUnruledOnlyForDisputes() public {
        uint256 id = _job();
        _deliver(id, 0);
        assertEq(sw.ruleBy(id, 0), 0);
        vm.warp(block.timestamp + 30 days);
        vm.prank(client);
        vm.expectRevert(Sealwork.BadState.selector);
        sw.refundUnruled(id, 0);
    }

    function _openJob() internal returns (uint256 id) {
        uint128[] memory amts = new uint128[](2);
        amts[0] = 3 ether;
        amts[1] = 2 ether;
        uint64[] memory due = new uint64[](2);
        due[0] = uint64(block.timestamp + 7 days);
        due[1] = uint64(block.timestamp + 14 days);
        vm.prank(client);
        id = sw.postJob{ value: 5 ether }(address(0), arb, amts, due, 3 days, keccak256("brief"), "Open: logo");
    }

    function _apply(address who, uint256 id) internal {
        bytes memory sig = _sign(who, bytes(sw.applyText(id)));
        vm.prank(who);
        sw.applyFor(id, "I design brand kits for bakeries.", sig);
    }

    function test_postApplyAssignThenFullFlow() public {
        uint256 id = _openJob();
        assertEq(sw.openJobs().length, 1);
        _bind(eve);
        _apply(dev, id);
        _apply(eve, id);
        (address[] memory who, string[] memory pitches) = sw.getApplicants(id);
        assertEq(who.length, 2);
        assertEq(pitches[0], "I design brand kits for bakeries.");
        vm.warp(block.timestamp + 2 days);
        vm.prank(client);
        sw.assign(id, dev);
        assertEq(sw.openJobs().length, 0);
        (, address fl,,,,,,) = sw.jobs(id);
        assertEq(fl, dev);
        (, uint64 due,,,,,,) = sw.milestones(id, 0);
        assertEq(due, block.timestamp + 7 days); // deadline moved by the time on the board
        _deliver(id, 0);
        vm.prank(client);
        sw.accept(id, 0);
        uint256 d0 = dev.balance;
        vm.prank(dev);
        sw.claim(id, 0, K2);
        assertEq(dev.balance - d0, 3 ether);
    }

    function test_applyNeedsTheApplicantsSignatureOverTermsAndArbiter() public {
        uint256 id = _openJob();
        bytes memory forged = _sign(client, bytes(sw.applyText(id)));
        vm.prank(dev);
        vm.expectRevert(Sealwork.BadSignature.selector);
        sw.applyFor(id, "hi", forged);
        bytes memory cs = _sign(client, bytes(sw.applyText(id)));
        bytes memory as_ = _sign(arb, bytes(sw.applyText(id)));
        vm.prank(client);
        vm.expectRevert(Sealwork.NotParty.selector);
        sw.applyFor(id, "hi", cs);
        vm.prank(arb);
        vm.expectRevert(Sealwork.NotParty.selector);
        sw.applyFor(id, "hi", as_);
        bytes memory es = _sign(eve, bytes(sw.applyText(id)));
        vm.prank(eve); // eve has a PQ key but never bound an encryption key
        vm.expectRevert(abi.encodeWithSelector(Sealwork.NoSealKey.selector, eve));
        sw.applyFor(id, "hi", es);
        _apply(dev, id);
        bytes memory again = _sign(dev, bytes(sw.applyText(id)));
        vm.prank(dev);
        vm.expectRevert(Sealwork.BadInput.selector);
        sw.applyFor(id, "again", again);
    }

    function test_onlyTheClientAssignsAndOnlyAnApplicant() public {
        uint256 id = _openJob();
        _apply(dev, id);
        vm.prank(dev);
        vm.expectRevert(Sealwork.NotParty.selector);
        sw.assign(id, dev);
        vm.prank(client);
        vm.expectRevert(Sealwork.BadInput.selector);
        sw.assign(id, eve);
        vm.prank(client);
        sw.assign(id, dev);
        vm.prank(client);
        vm.expectRevert(Sealwork.BadState.selector);
        sw.assign(id, dev);
        _bind(eve);
        bytes memory late = _sign(eve, bytes(sw.applyText(id)));
        vm.prank(eve);
        vm.expectRevert(Sealwork.BadState.selector);
        sw.applyFor(id, "late", late);
    }

    function test_cancelOpenJobRefundsAndOnlyBeforeAssignment() public {
        uint256 id = _openJob();
        vm.prank(dev);
        vm.expectRevert(Sealwork.NotParty.selector);
        sw.cancelOpen(id);
        uint256 c0 = client.balance;
        vm.prank(client);
        sw.cancelOpen(id);
        assertEq(client.balance - c0, 5 ether);
        assertEq(sw.openJobs().length, 0);
        bytes memory late = _sign(dev, bytes(sw.applyText(id)));
        vm.prank(dev);
        vm.expectRevert(Sealwork.BadState.selector);
        sw.applyFor(id, "late", late);
        uint256 id2 = _openJob();
        _apply(dev, id2);
        vm.prank(client);
        sw.assign(id2, dev);
        vm.prank(client);
        vm.expectRevert(Sealwork.BadState.selector);
        sw.cancelOpen(id2);
    }

    function test_createJobStillNeedsAFreelancer() public {
        uint128[] memory amts = new uint128[](1);
        amts[0] = 1 ether;
        uint64[] memory due = new uint64[](1);
        due[0] = uint64(block.timestamp + 7 days);
        vm.prank(client);
        vm.expectRevert(Sealwork.BadInput.selector);
        sw.createJob{ value: 1 ether }(address(0), address(0), arb, amts, due, 3 days, keccak256("brief"), "x");
    }

    function test_arbiterRegistryNeedsKeysAndCapsTheFee() public {
        vm.prank(eve); // PQ key but no bound encryption key
        vm.expectRevert(abi.encodeWithSelector(Sealwork.NoSealKey.selector, eve));
        sw.registerArbiter("Eve", 100);
        address nobody = makeAddr("nobody");
        vm.prank(nobody); // no PQ key at all
        vm.expectRevert(abi.encodeWithSelector(Sealwork.NoPqKey.selector, nobody));
        sw.registerArbiter("Nobody", 100);
        vm.prank(arb);
        vm.expectRevert(Sealwork.BadInput.selector);
        sw.registerArbiter("Greedy", 1001);
        vm.prank(arb);
        sw.registerArbiter("Ngozi", 200);
        (address[] memory who, string[] memory names, uint16[] memory fees) = sw.arbiters();
        assertEq(who.length, 1);
        assertEq(who[0], arb);
        assertEq(names[0], "Ngozi");
        assertEq(fees[0], 200);
        vm.prank(arb);
        sw.registerArbiter("Ngozi O.", 150); // update, not a second entry
        (who,,) = sw.arbiters();
        assertEq(who.length, 1);
        vm.prank(arb);
        sw.retireArbiter();
        (who,,) = sw.arbiters();
        assertEq(who.length, 0);
    }

    function test_registeredArbiterIsPaidItsFeeOnARuling() public {
        vm.prank(arb);
        sw.registerArbiter("Ngozi", 200); // 2%
        uint256 id = _job(); // 3 ether milestone 0
        bytes32 delivery = _deliver(id, 0);
        vm.prank(client);
        sw.dispute(id, 0, "half missing");
        bytes memory sig = _sign(arb, bytes(sw.rulingText(id, 0, delivery, 5000)));
        uint256 a0 = arb.balance;
        uint256 c0 = client.balance;
        vm.prank(arb);
        sw.rule(id, 0, 5000, sig);
        assertEq(arb.balance - a0, 0.06 ether); // 2% of 3
        assertEq(client.balance - c0, 1.47 ether); // half of the remaining 2.94
        uint256 d0 = dev.balance;
        vm.prank(dev);
        sw.claim(id, 0, K2);
        assertEq(dev.balance - d0, 1.47 ether);
    }
}
