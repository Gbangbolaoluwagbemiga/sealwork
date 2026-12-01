# Sealwork

![Sealwork](docs/cover.png)

**Post-quantum escrow where getting paid is what unlocks the work.**

Built for QoreChain's *Build Before Q-Day* fest, Encrypted Apps category. It runs on the QoreChain testnet (`qorechain-diana`, EVM chain 9800).

- **Live app:** https://sealwork-pq.vercel.app. Try it as *Ada (client)*, *Tunde (designer)* and *Ngozi (arbiter)* without a wallet, or connect QoreX.
- **Contract:** [`0x67cf7bc4f25f93fea3746acf8a93cfbabd8a8b11`](https://explore.qore.network/address/0x67cf7bc4f25f93fea3746acf8a93cfbabd8a8b11)
- **Every step, on chain:** [e2e-report.md](e2e-report.md)

---

## The problem

Paid digital work has a trust gap that ordinary escrow doesn't close:

- **If the client gets the files first,** they can walk away without paying.
- **If the freelancer gets paid first,** they can deliver rubbish.
- **Escrow with a middleman** means someone has to hold, read and judge every file.

And everything we put on a public chain today, from contracts and deliveries to "private" files, can be harvested now and decrypted later, once a quantum computer breaks today's keys.

## The idea: payment *is* the key

Sealwork makes paying and unlocking one atomic step.

1. **Sealed twice.** The freelancer's browser encrypts the work with AES-256-GCM under a key made of two halves.
   - **K1** is sealed with **ML-KEM-1024** (QoreSeal, hybrid with X25519) to the client, the arbiter and the freelancer.
   - **K2** is only *committed to* on chain: `keccak256(K2)`.
2. **Signed for good.** The delivery receipt carries an **ML-DSA-87** signature from the freelancer's wallet. The contract checks it with QoreChain's `pqcVerify` precompile, against the key the chain holds for that address.
3. **See enough to judge it, never enough to take it.** Each delivery carries a public preview the freelancer chooses: a small watermarked thumbnail for images, the first lines for text, plus the file name, size and a note. It sits inside the envelope, so the delivery hash, and the ML-DSA-87 receipt over that hash, cover it. When the work unlocks, the app checks the file against the signed preview; a mismatch is the client's evidence.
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
- **QoreSign in the browser.** Before any ML-DSA-87 signature is sent (key binding, delivery receipt, ruling), the app verifies it with QoreSign's `pqVerify` over `messagePqSignBytes`, against the key `0x0a02` returns for the signer. A bad signature is caught for free instead of as a reverted transaction.
- **fUSD escrow.**

## Proof, on the testnet

Testnet addresses (qorechain-diana):

| Role | Native (qor1) | EVM |
|---|---|---|
| Sealwork contract | n/a | `0x67cf7bc4f25f93fea3746acf8a93cfbabd8a8b11` |
| Deployer | `qor187z909k2ttgkwezhw4qzyzwkugfdrvh06wuj5m` | n/a |
| Ada (client persona) | `qor1pw326cnr5re2fgv8ck4kpd0g5t7d30vjpjhsvn` | `0x0Ba2aD6263A0F2a4A187c5ab60B5E8a2Fcd8bd92` |
| Tunde (freelancer persona) | `qor1qn4dld6m5mx4pzjtczu6t3a2gjaqulfwtva0hv` | `0x04eaDfb75BA6CD508a4bc0B9A5c7aA44bA0e7d2e` |
| Ngozi (arbiter persona) | `qor1v8vahtswy6z5c8rml2xpvjcu5k5ursm9jl9atr` | `0x61d9DbaE0e26854c1c7bFa8c164B1Ca5a9C1C365` |

These accounts registered their ML-DSA-87 keys with proof of possession, published ML-KEM-1024 keys with `MsgRegisterKEMKey`, opened EVM windows scoped to the contract, and sent every transaction below.


From [e2e-report.md](e2e-report.md), produced by `npm run e2e`:

| Step | Transaction |
|---|---|
| Contract deployed | [0xb9d22411…](https://explore.qore.network/tx/0xb9d22411b941bb4c29448b7eabd44cf017ed422fb3d199d4e7418196e3210c0f) |
| Milestone delivered with its signed public preview: 2,651 B ciphertext and a 7,141 B envelope in the log, receipt ML-DSA-87-verified | [0x96a772fd…](https://explore.qore.network/tx/0x96a772fdb22a5841f6934d7e6822c7e31b84f39fd1a92a595ec78f584f58d03e) |
| Client accepted | [0x1b46f10a…](https://explore.qore.network/tx/0x1b46f10ad6d9584539127a8a8a435967cc0b84050c8ccf3f05e3dbbcd88cb12a) |
| **Freelancer paid and K2 released in the same transaction** | [0x7a8204db…](https://explore.qore.network/tx/0x7a8204dbfd815111b3af72ac59f797c6e3f112f9b4a1881c4c4fc50fcadcb932) |
| Dispute opened | [0xf62c996a…](https://explore.qore.network/tx/0xf62c996ad840bde4968cc05850c2a1cb7027774a9afc197025962773281f5014) |
| K2 sealed to the arbiter with ML-KEM-1024 | [0x7cfbb0ca…](https://explore.qore.network/tx/0x7cfbb0cac000f40273546818d3ccd5af2245d8ee1f539698b51b58713629db63) |
| Arbiter's 70/30 ruling, ML-DSA-87-verified, client refunded | [0x58d23859…](https://explore.qore.network/tx/0x58d238599882c10a750cc40f47e20768cf28f07adad57666e79e5eb90fea6374) |
| Freelancer claimed the 70% with K2 | [0x6369a853…](https://explore.qore.network/tx/0x6369a85398a30b26a1f771057f6a88d89289c001a5691ecfc5bd15c368d16bfe) |
| A second dispute, where the arbiter stays silent | [0xcc504472…](https://explore.qore.network/tx/0xcc50447251163a5bb5b818feacc2b1f7b2923c9656bd08b0ba2d0c8d7b98ed0f) |
| **Arbiter missed the deadline: client refunded in full, K2 never revealed** | [0xfa3fdb6a…](https://explore.qore.network/tx/0xfa3fdb6a4d43b2b5fb93045333cea9a5089859f974a56e6cda54be9a7a0b8ce0) |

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

## Threat model and limits

What Sealwork protects, and what it does not:

- **What stays secret.** The work itself, today and after a quantum computer arrives. K1 sits under ML-KEM-1024 + X25519 (hybrid, so breaking one is not enough), and K2 alone opens nothing.
- **What is public.** Addresses, amounts, deadlines, timing, ciphertext sizes, the job title, the hash of the brief, and the preview the freelancer chooses to attach. Pick a preview you are happy to publish.
- **What the chain cannot check.**
  - In a dispute, the contract cannot see inside the K2 the freelancer seals to the arbiter, so it cannot check that it matches `keccak256(K2)`. The arbiter checks it off chain. If it does not match, or the work does not open, the arbiter rules against the freelancer.
  - The contract cannot judge quality. That is what the review window, the signed preview and the arbiter are for.
- **Who you trust.**
  - The client names the arbiter when they create the job, and the freelancer accepts that arbiter by delivering. They see the work only in a dispute, and only after the freelancer seals K2 to them.
  - The arbiter can split the money but cannot take it.
  - **Collusion is the real trust assumption.** Once K2 is sealed to the arbiter in a dispute, a dishonest arbiter could pass the work to the client and rule against the freelancer anyway. So the freelancer has to trust the arbiter, and should only deliver against one they accept. For mainnet, the fixes are an arbiter both sides sign for at creation, or a panel that has to reach a threshold before anyone sees K2.
  - If the arbiter vanishes, the client gets a full refund after the ruling deadline.
- **Classical transport.** The EVM transactions themselves are secp256k1-signed. The promises that matter (key binding, delivery receipt, ruling) also carry ML-DSA-87 signatures that the contract verifies, so they survive a quantum break of secp256k1.

## Run it

```bash
npm install
npm test                 # crypto round trips + 16 Foundry tests (contracts/)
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

### Design notes

- **Wallet-held keys stay in the wallet.** QoreX never exposes its post-quantum keys, so Sealwork derives its own encryption keys from a deterministic wallet signature over a fixed Sealwork message. It then binds them on chain with an ML-DSA-87 signature, so anyone can check that the key belongs to the address.
- **Reads without history scans.** The public RPC caps `eth_getLogs` at 10,000 blocks, about three hours. The contract records which blocks hold each milestone's events and each key binding, and the app reads exactly those blocks, so jobs stay readable for weeks.
- **Demo personas.** Their seed phrases ship in the web bundle on purpose, so anyone can try the full flow. They hold testnet QOR only.

## Credits

Built on QoreChain's open-source kits:

- `@qorechain/sdk`
- `@qorechain/pqc`
- `@qorechain/qoreseal`
- `@qorechain/qoresign`

Also uses viem, React, Tailwind CSS, shadcn/ui (Radix primitives), Framer Motion, lucide icons, Sonner, Vite and Foundry (forge-std). Built with AI assistance; see [AI_USAGE.md](AI_USAGE.md).

MIT licence.
