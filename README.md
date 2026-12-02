# Sealwork

![Sealwork](docs/cover.png)

[![Built on QoreChain](https://build.qorechain.io/badge/sealwork.svg)](https://build.qorechain.io/p/sealwork) [![CI](https://github.com/Gbangbolaoluwagbemiga/sealwork/actions/workflows/ci.yml/badge.svg)](https://github.com/Gbangbolaoluwagbemiga/sealwork/actions/workflows/ci.yml) ![Foundry tests](https://img.shields.io/badge/foundry_tests-23_passing-2ea44f) ![Network](https://img.shields.io/badge/QoreChain-testnet_9800-F2B544) ![License](https://img.shields.io/badge/license-MIT-blue)

**Post-quantum escrow where getting paid is what unlocks the work.**

Built for QoreChain's *Build Before Q-Day* fest, Encrypted Apps category. It runs on the QoreChain testnet (`qorechain-diana`, EVM chain 9800).

- **Demo video (2:54):** https://youtu.be/0GDLn38Q8do
- **Live app:** https://sealwork-pq.vercel.app. Try it as *Ada (client)*, *Tunde (designer)* and *Ngozi (arbiter)* without a wallet, or connect QoreX.
- **Project page:** https://build.qorechain.io/p/sealwork
- **Contract:** [`0x25909cf7ca5ccbc5c5fb86e5fc15d2ee21ecbee4`](https://explore.qore.network/address/0x25909cf7ca5ccbc5c5fb86e5fc15d2ee21ecbee4)
- **Every step, on chain:** [e2e-report.md](e2e-report.md)

## Check it in 2 minutes

0. **Fastest:** https://sealwork-pq.vercel.app/#/try makes a fresh post-quantum account in your browser and walks it through a real job: fund, register, bind, post, deliver, pay and open. Each of the 7 transactions has explorer and JSON links.
1. **Or play the personas:** https://sealwork-pq.vercel.app → **Try the live demo**. You are Ada, the client.
2. **Post a job.** Optionally let Brief Autopilot draft it, keep the job board and Ngozi as arbiter, then click **Fund and post**.
3. **Switch to Tunde** in the top bar, open **Job board**, then sign and apply. Switch back to Ada and **Assign**.
4. **As Tunde, drop a file.** The browser seals it with ML-KEM-1024 and attaches a signed preview.
5. **As Ada,** zoom into the signed preview, run **Check against the brief**, and click **Why is it locked?**: it stays locked. **Accept**, then as Tunde **Claim**, then as Ada **Open the delivered work** (it is checked against the signed preview).
   - Finally, **rate Tunde** with a private note, and switch to Tunde to read it: only he can open it.
6. **Attack it:** https://sealwork-pq.vercel.app/#/qday assumes secp256k1 is broken and runs real attacks against the deployed contract, impersonating the victims with `eth_call`:
   - a swapped encryption key;
   - a forged delivery;
   - a forged ruling;
   - a replay of a genuine ML-DSA-87 ruling harvested from another job;
   - decrypting a harvested file.
   
   Each refusal shows the contract's revert reason, and an AI narrates the results.
7. **Verify without trusting the UI:** `npm install && npm run evidence` re-checks every claim here against the testnet (read-only, no keys). Then open **Live proof**, which tries to decrypt a paid delivery with everything public, and fails.

---

## The problem

Paid digital work has a trust gap that ordinary escrow doesn't close:

- **If the client gets the files first,** they can walk away without paying.
- **If the freelancer gets paid first,** they can deliver rubbish.
- **Escrow with a middleman** means someone has to hold, read and judge every file.

And everything we put on a public chain today, from contracts and deliveries to "private" files, can be harvested now and decrypted later, once a quantum computer breaks today's keys.

## The idea: payment *is* the key

Sealwork makes paying and unlocking one atomic step.

0. **Post, apply, assign.** The client escrows the money and either hires someone they know or posts the job on the **job board**, picking an arbiter from the on-chain **arbiter registry** (each arbiter needs an ML-DSA-87 key and a bound ML-KEM key, and sets a fee of at most 10%, paid only if they rule). The brief travels with the title, and the app checks it against the terms hash locked in the contract. Freelancers apply by signing, with **ML-DSA-87**, `"Sealwork: I apply for job N with terms 0x… and arbiter 0x…"`, which the contract verifies. The client reviews the pitches and assigns one, and deadlines start then. Before assigning, the client can cancel for a full refund.
1. **Sealed twice.** The freelancer's browser encrypts the work with AES-256-GCM under a key made of two halves.
   - **K1** is sealed with **ML-KEM-1024** (QoreSeal, hybrid with X25519) to the client, the arbiter and the freelancer.
   - **K2** is only *committed to* on chain: `keccak256(K2)`.
2. **Signed for good.** The delivery receipt carries an **ML-DSA-87** signature from the freelancer's wallet. The contract checks it with QoreChain's `pqcVerify` precompile, against the key the chain holds for that address.
3. **See enough to judge it, never enough to take it.** Each delivery carries a public preview the freelancer chooses: sharp, watermarked samples of images (1600 px) or the first pages of a PDF (rendered in the browser), the first lines of text files, plus the file name, size and a note. The samples are stored off chain and their `keccak256` hashes sit inside the envelope, so the delivery hash, and the ML-DSA-87 receipt over it, cover every page. The client's browser checks each page against its hash before showing it with a **signed** badge, and can open it full size. When the work unlocks, the app checks the file against the signed preview (same name, same size); a mismatch is the client's evidence.
   - **The client reviews before paying.** They zoom through the signed pages, can ask the AI to compare them with the brief (advisory only), and see for themselves that the file stays locked (**Why is it locked?** tries to open it with K1 alone and fails). Then they **Accept**, **Ask for changes** (the freelancer redelivers a new version, the review window restarts) or **Dispute**.
4. **Pay = unlock.** The client can see a signed, hash-bound delivery but cannot open it: K1 opens nothing without K2. When they accept, the freelancer claims the money by revealing K2, in the same transaction that lets the client open the work. If the client stays silent past the review window, that counts as acceptance.
5. **Disputes.** The client disputes inside the review window. The freelancer seals K2 to the arbiter, the arbiter opens the work and signs a split with ML-DSA-87, and the contract verifies that ruling. The client's share is refunded at once; the freelancer's share still needs K2, so the client gets the file they paid part of.
6. **No stuck funds.** The arbiter has two review windows to rule. If they don't, the client can take the milestone back in full with `refundUnruled`, and the freelancer keeps the work, because K2 was never revealed. Both sides end where they started. A default split would force the freelancer to reveal K2 for part of the price, which hands over all of the work.

```mermaid
sequenceDiagram
    autonumber
    participant A as Ada (client)
    participant C as Sealwork contract
    participant T as Tunde (freelancer)
    A->>C: createJob — escrow fUSD / QOR (all parties hold ML-DSA-87 keys + bound ML-KEM keys)
    T->>T: encrypt work: AES-256-GCM, key = SHAKE-256(K1 ‖ K2)
    T->>C: deliver(ciphertext, ML-KEM envelope of K1, keccak(K2), ML-DSA-87 receipt)
    Note over C: pqcVerify (0x0a01) checks the receipt against pqcKeyStatus (0x0a02)
    A--xA: opens K1 with her ML-KEM key… still locked (no K2)
    A->>C: accept
    T->>C: claim(K2) — paid and K2 published in ONE transaction
    A->>A: K1 (ML-KEM) + K2 (chain) → opens the work
```

### Harvest now, decrypt never

The ciphertext lives in the public event log, exactly where a quantum attacker would harvest it. After payment, K2 is public too. Neither helps: K1 sits under ML-KEM-1024, and only the client and the arbiter hold keys that open it. The app's [proof page](https://sealwork-pq.vercel.app/#/proof) takes the latest paid delivery, tries to decrypt it with everything public, and fails.

## What QoreChain features it uses

| Requirement (Encrypted Apps) | How Sealwork meets it |
|---|---|
| ML-KEM-1024 encryption | QoreSeal `seal`/`open` in the browser; hybrid ML-KEM-1024 + X25519 envelopes for K1 and for K2-to-arbiter |
| Registered recipient keys | Each party's ML-KEM-1024 key is published in the **QoreChain KEM registry** (`MsgRegisterKEMKey`) and bound in the contract; the app checks the two match |
| ML-DSA key binding | `bindSealKey` takes an ML-DSA-87 signature over `"Sealwork: my encryption key is 0x…"`, verified by `pqcVerify` against the key `pqcKeyStatus` returns (possession proven) |
| Client-side encryption and decryption | All sealing, opening and AES-GCM happen in the browser; the contract only sees ciphertext, hashes and signatures |

Also used:

- **Hybrid ML-DSA-87 native transactions.** Key registration, KEM registration and EVM windows.
- **PQC key registration with proof of possession.**
- **EVM authorisation windows,** scoped (`validators`) to the Sealwork contract.
- **Solidity PQC precompiles:** `0x0a01` to verify and `0x0a02` for key status.
- **QoreSign in the browser and on the server.** Before any ML-DSA-87 signature is sent (key binding, application, delivery receipt, ruling, rating), the app verifies it with QoreSign's `pqVerify` over `messagePqSignBytes`, against the key `0x0a02` returns for the signer. A bad signature is caught for free instead of as a reverted transaction. The ratings API and every viewer's browser verify ratings the same way.
- **QoreSeal (ML-KEM-1024 + X25519)** for K1, for K2 sealed to the arbiter, and for the private note in a rating.
- **fUSD escrow.**

## Proof, on the testnet

Testnet addresses (qorechain-diana):

| Role | Native (qor1) | EVM |
|---|---|---|
| Sealwork contract | n/a | `0x25909cf7ca5ccbc5c5fb86e5fc15d2ee21ecbee4` |
| Deployer | `qor187z909k2ttgkwezhw4qzyzwkugfdrvh06wuj5m` | n/a |
| Ada (client persona) | `qor1pw326cnr5re2fgv8ck4kpd0g5t7d30vjpjhsvn` | `0x0Ba2aD6263A0F2a4A187c5ab60B5E8a2Fcd8bd92` |
| Tunde (freelancer persona) | `qor1qn4dld6m5mx4pzjtczu6t3a2gjaqulfwtva0hv` | `0x04eaDfb75BA6CD508a4bc0B9A5c7aA44bA0e7d2e` |
| Ngozi (arbiter persona) | `qor1v8vahtswy6z5c8rml2xpvjcu5k5ursm9jl9atr` | `0x61d9DbaE0e26854c1c7bFa8c164B1Ca5a9C1C365` |

These accounts registered their ML-DSA-87 keys with proof of possession, published ML-KEM-1024 keys with `MsgRegisterKEMKey`, opened EVM windows scoped to the contract, and sent every transaction below.


From [e2e-report.md](e2e-report.md), produced by `npm run e2e`:

| Step | Transaction |
|---|---|
| Contract deployed | [0x7a6de4aa…](https://explore.qore.network/tx/0x7a6de4aa3e75055496e77dd3cf3b1e7a207ec9d3b780c0ecb190da0241a16d81) |
| Ngozi joins the **arbiter registry** (needs her ML-DSA-87 key and bound ML-KEM key), 1% fee | [0xeee230c7…](https://explore.qore.network/tx/0xeee230c706c8c177cd85ef4e81c33f12f785e36025bb14db49dd439258b0c749) |
| Milestone delivered with its signed public preview, receipt ML-DSA-87-verified | [0x40451f5b…](https://explore.qore.network/tx/0x40451f5bd61088300e9db6fd30c4b3e48ee9a9a9a0bb051bdddd97cfcd9f8eb2) |
| Client accepted | [0x9f42501e…](https://explore.qore.network/tx/0x9f42501ebe5737cbe3935639e8800b8f5faacda9c37b51b4306b9657fcebff5f) |
| **Freelancer paid and K2 released in the same transaction** | [0x0c5fc0a4…](https://explore.qore.network/tx/0x0c5fc0a432585806d660c710fc42adc790c28f820ef7eb2ac9681b81b7dc7b73) |
| Dispute opened | [0x75edddd4…](https://explore.qore.network/tx/0x75edddd426a89eacad073a0846a7916983f7bbc48490f8cd6e94e45139c23063) |
| K2 sealed to the arbiter with ML-KEM-1024 | [0xef301fb1…](https://explore.qore.network/tx/0xef301fb165e22bf27cade7d56e29a80747d34e04f66086c054b716467e3472c2) |
| Arbiter's 70/30 ruling, ML-DSA-87-verified: arbiter's fee paid, client refunded | [0x46fcef36…](https://explore.qore.network/tx/0x46fcef36ae6f6a0a1b91bdd8c2e725ef9e304ee930f8b0fbdb7301fee83ecdb0) |
| Freelancer claimed the 70% with K2 | [0xa29d5f4e…](https://explore.qore.network/tx/0xa29d5f4e9af164cb86bbc3311cde4eb29de25df2e001f1a77455050618685aa2) |
| Job posted on the **job board**, arbiter picked from the registry | [0x9b55ae28…](https://explore.qore.network/tx/0x9b55ae285cdf32b464cc986924af1bccc4bc22417e59570190f09af2538d356e) |
| **Freelancer applied, signing the brief and the arbiter with ML-DSA-87, verified on chain** | [0x6bdede3b…](https://explore.qore.network/tx/0x6bdede3b1ee027775cc181564e48d058a95225b5b377e3668150e8100bda458a) |
| Client assigned the applicant; deadlines start | [0x8bdbf370…](https://explore.qore.network/tx/0x8bdbf370c6863fc3dded2b7d3aea3bf896d466ff885f1a84ce688b680c9e0cfc) |
| An unassigned job cancelled, escrow refunded | [0x6069bcd1…](https://explore.qore.network/tx/0x6069bcd1a43bbba0f950b424eab7e4e1c2b8d1dd3110e9b6b6d976827cf877a2) |
| A second dispute, where the arbiter stays silent | [0x4001fdff…](https://explore.qore.network/tx/0x4001fdffdbdc68c85bb3d229256daef9c49965d95cf819b7cbb8fdfe87a31a96) |
| **Arbiter missed the deadline: client refunded in full, K2 never revealed** | [0xbf606605…](https://explore.qore.network/tx/0xbf6066057ee4239c4aedb44d36310065b27d04be655d82cc56ee050c22f272ad) |

Off chain, the same run checked three more things:

- The client could not open the work before payment.
- The client opened it after payment, and it was byte-identical to what was sent.
- An outsider holding the whole chain history and K2 could not open it.

Attacks the contract refused on the live network:

| Attack | Refused with |
|---|---|
| A ruling whose signature says 100% but whose call says 40% | `BadSignature` |
| A ruling signed by the client, sent by the arbiter | `BadSignature` |
| An arbiter signature replayed on another job | `BadState` |
| The client ruling for themselves | `NotParty` |
| The freelancer claiming a disputed milestone | `BadState` |
| A stranger accepting someone else's delivery | `NotParty` |
| Claiming with a guessed key | `WrongKey` |
| The client reclaiming before the arbiter's deadline | `TooEarly` |
| The freelancer claiming after the arbiter timed out | `BadState` |
| The client applying for their own job | `NotParty` |
| Applying with someone else's ML-DSA-87 signature | `BadSignature` |
| The client cancelling a job already assigned | `BadState` |
| The client assigning someone who never applied | `BadInput` |

## Signed ratings, with private feedback

After a milestone is paid, the client can rate the freelancer: 1 to 5 stars, an optional public comment, and an optional **private note**.

- **Signed with the client's post-quantum key.** The client's wallet signs a fixed text (contract, job, freelancer, stars, comment, and the hash of the sealed note) with ML-DSA-87. `api/reviews.js` accepts it only if the signer is the job's client on chain, at least one milestone is `Paid`, and the signature verifies with QoreSign against the key `0x0a02` holds for that client. One rating per job, and it can't be edited.
- **Verified again in every browser.** Each viewer's browser re-reads the job and the client's key from the chain and re-checks the signature, so the server is a mailbox, not a source of truth. A review that doesn't verify is flagged, not shown as trusted.
- **Hard to fake.** A rating needs a funded escrow that was actually paid, so throwaway accounts can't flood a profile, and because it is ML-DSA-87 signed it can't be forged after Q-Day either.
- **Private feedback.** The note is sealed in the client's browser with **ML-KEM-1024 (QoreSeal)** to the freelancer's bound key, plus a copy for the client. Everyone else, Sealwork included, sees only that a note exists. Its hash is inside the signed text, so it can't be swapped.
- **Where it shows.** On the job page, in the job's freelancer slot (★ 4.8 · 3 rated jobs), and on every application, so clients see a track record before they assign.

## Using the app

- **Job board and direct hire.** Post a job for anyone to apply to, or hire someone you already know. Applications carry a pitch and up to two portfolio images.
- **Notifications.** A bell in the navigation tells you when someone applies, you are assigned, work is delivered, accepted, paid or disputed.
- **Delivery progress.** A step-by-step checklist with timers (keys, preview upload, sealing, ciphertext upload, receipt signature, publishing), so a large upload or a slow wallet popup never looks frozen.
- **Milestone cards** collapse once settled, and a job whose milestones are all settled is tagged **Completed**.
- **QoreX or no wallet at all.** Connect QoreX (the connection survives reloads), try the personas, or use *Try it live* for a funded guest wallet. Demo and guest wallets show an extension-style approval popup with exactly what is being signed.
- **Always current.** A banner offers the new version when the site is redeployed.

## Mainnet plans

- **Arbiter panels.** A threshold of registered arbiters (for example 2 of 3), each receiving a sealed share of K2, so no single arbiter can see or leak the work alone.
- **Arbiter reputation.** Extend the signed ratings to arbiters (rated by both parties after a ruling), alongside their on-chain history of rulings, timeouts and fees.
- **Ratings on chain.** Ratings are verified against the chain today but stored off chain; on mainnet they move into the contract or content-addressed storage, so no server can withhold one.
- **Sign In With QoreChain.** Hybrid-signed sessions for off-chain extras like notifications and saved drafts. The escrow needs no sessions today, because every action is already a signed transaction.
- **Decentralised storage for large files.** Large ciphertexts already live off chain behind an on-chain hash (see below); next is moving them from Vercel Blob to content-addressed storage such as IPFS or Arweave.

## AI assistance (optional, advisory)

Three small helpers run in a Vercel serverless function (`api/ai.js`). The provider key lives only in the server environment (`GROQ_API_KEY`). Without a key, the app works the same and the helpers say they are unavailable.

- **Brief Autopilot.** Turns a rough request ("logo and Instagram templates for my bakery") into a title, acceptance criteria and milestones with suggested amounts. The client edits it before posting.
- **Q-Day narrator.** Explains, in plain words, why each attack on the Q-Day page was refused. The refusals themselves come from the contract and the cipher.
- **Preview check.** Compares a delivery's **public, signed preview** with the job's public brief and gives the client an advisory note: what to check once it unlocks, and questions to ask first.

The AI sees only public text: the client's request, the public brief, and the preview's name, size, note and first lines. It never sees sealed files or keys, never signs, and cannot accept, pay, refund or rule. People do that, with their own post-quantum keys.

## Large deliveries (up to 10 MB)

Deliveries under about 90 KB keep their AES-256-GCM ciphertext in calldata. Larger ones, up to 10 MB, work like this:

1. The browser seals the file exactly as before.
2. The **ciphertext** is uploaded in parts of up to 3.5 MB to public storage (Vercel Blob, through `api/upload.js`).
3. The chain stores a small manifest in its place: the part links, the total size and `keccak256` of the whole ciphertext.
4. The delivery hash, and so the freelancer's ML-DSA-87 receipt, cover that manifest.
5. When the work is opened, the app downloads the parts and refuses them if the hash doesn't match.

The storage only ever holds ciphertext. K1 stays under ML-KEM-1024 and K2 stays committed until payment, so the harvest-now argument is unchanged. Tested live with a 5 MB file, byte-identical after unlocking.

## Threat model and limits

What Sealwork protects, and what it does not:

- **What stays secret.** The work itself, today and after a quantum computer arrives. K1 sits under ML-KEM-1024 + X25519 (hybrid, so breaking one is not enough), and K2 alone opens nothing.
- **What is public.** Addresses, amounts, deadlines, timing, ciphertext sizes, the job title, the hash of the brief, the preview the freelancer chooses to attach, and ratings' stars and comments. Pick a preview you are happy to publish. A rating's private note is sealed with ML-KEM-1024; only its existence and size are public.
- **What the chain cannot check.**
  - In a dispute, the contract cannot see inside the K2 the freelancer seals to the arbiter, so it cannot check that it matches `keccak256(K2)`. The arbiter checks it off chain. If it does not match, or the work does not open, the arbiter rules against the freelancer.
  - The contract cannot judge quality. That is what the review window, the signed preview and the arbiter are for.
- **Who you trust.**
  - The client names the arbiter when they create the job. On the job board, the freelancer explicitly consents to that arbiter: their ML-DSA-87-signed application names the arbiter's address and the brief's hash. For a named freelancer, they accept the arbiter by delivering. They see the work only in a dispute, and only after the freelancer seals K2 to them.
  - The arbiter can split the money but cannot take it.
  - **Collusion is the real trust assumption.** Once K2 is sealed to the arbiter in a dispute, a dishonest arbiter could pass the work to the client and rule against the freelancer anyway. So the freelancer has to trust the arbiter, and should only take or deliver against one they accept; for board jobs that acceptance is an ML-DSA-87 signature on chain. For mainnet, the next steps are arbiter reputation, or a panel that has to reach a threshold before anyone sees K2.
  - If the arbiter vanishes, the client gets a full refund after the ruling deadline.
  - The ratings server can't forge or alter a rating (browsers re-check every signature against the chain), but it could withhold one. That is why ratings move on chain for mainnet.
- **Classical transport.** The EVM transactions themselves are secp256k1-signed. The promises that matter (key binding, delivery receipt, ruling) also carry ML-DSA-87 signatures that the contract verifies, so they survive a quantum break of secp256k1.

## Run it

```bash
npm install
npm test                 # crypto round trips + 23 Foundry tests (contracts/)
npm run dev              # the app on http://localhost:5173
npm run e2e              # deploy if needed and replay the whole story on the testnet (needs funded keys in .env)
```

Layout:

- `contracts/src/Sealwork.sol`: the escrow (Foundry, `via_ir`).
- `src/core.js`: delivery sealing (QoreSeal, AES-GCM, SHAKE-256), shared by the app and the scripts.
- `src/net.js`: QoreChain helpers: PQC and KEM registration, scoped EVM windows, ML-DSA signing.
- `src/wallet.js`: QoreX (`signArbitrary` for ML-DSA-87, EIP-1193 for the EVM lane) and the demo personas.
- `src/pages/`, `src/components/`: the app (React 18, Tailwind, shadcn/ui components on Radix, Framer Motion).
- `src/lib/chain.js`: contract reads, block-indexed event lookups and key binding.
- `scripts/e2e.mjs`: the live run behind `e2e-report.md`.
- `scripts/evidence.mjs`: `npm run evidence`, a read-only re-check of the README's claims against the testnet.
- `api/ai.js`: the optional AI helpers (server-side, public data only).
- `scripts/qday-setup.mjs`: creates the Q-Day target job between private accounts. No redeploy.
- `src/pages/Try.jsx`, `src/pages/QDay.jsx`: the guided guest run and the attack drill.
- `.github/workflows/ci.yml`: Foundry tests, crypto round trips, app build and the evidence check on every push.

### Design notes

- **Wallet-held keys stay in the wallet.** QoreX never exposes its post-quantum keys, so Sealwork derives its own encryption keys from a deterministic wallet signature over a fixed Sealwork message. It then binds them on chain with an ML-DSA-87 signature, so anyone can check that the key belongs to the address.
- **Reads without history scans.** The public RPC caps `eth_getLogs` at 10,000 blocks, about three hours. The contract records which blocks hold each milestone's events and each key binding, and the app reads exactly those blocks, so jobs stay readable for weeks.
- **Shared demo arbiter.** The registry is seeded with Ngozi, the testnet persona, so anyone can try disputes. Its keys are public: choose your own arbiter for anything real.
- **Demo faucet.** Try-it-live guests are funded from a dedicated faucet account (`qor1y4e0n587xmaza57kh0vtj6vjssvjc2wn4qrq9v`), not from the personas. When it runs low, the page points to the QoreChain faucet instead, and `npm run evidence` flags it below 3 QOR. Top it up with `node scripts/faucet-setup.mjs`, or send it test QOR.
- **Demo personas.** Their seed phrases ship in the web bundle on purpose, so anyone can try the full flow. They hold testnet QOR only.

## Credits

Built on QoreChain's open-source kits:

- `@qorechain/sdk`
- `@qorechain/pqc`
- `@qorechain/qoreseal`
- `@qorechain/qoresign`

Also uses viem, React, Tailwind CSS, shadcn/ui (Radix primitives), Framer Motion, lucide icons, Sonner, Vite and Foundry (forge-std). Built with AI assistance; see [AI_USAGE.md](AI_USAGE.md).

MIT licence.
