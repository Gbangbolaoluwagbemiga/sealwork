# Sealwork

![Sealwork](docs/cover.png)

**Post-quantum escrow where getting paid is what unlocks the work.**

Built for QoreChain's *Build Before Q-Day* fest, Encrypted Apps category. It runs on the QoreChain testnet (`qorechain-diana`, EVM chain 9800).

- **Live app:** https://sealwork-pq.vercel.app. Try it as *Ada (client)*, *Tunde (designer)* and *Ngozi (arbiter)* without a wallet, or connect QoreX.
- **Contract:** [`0x75667fd9d2cfa28f403b4dba94d006f219cb7cc7`](https://explore.qore.network/address/0x75667fd9d2cfa28f403b4dba94d006f219cb7cc7)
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
3. **Pay = unlock.** The client can see a signed, hash-bound delivery but cannot open it: K1 opens nothing without K2. When they accept, the freelancer claims the money by revealing K2, in the same transaction that lets the client open the work. If the client stays silent past the review window, that counts as acceptance.
4. **Disputes.** The client disputes inside the review window. The freelancer seals K2 to the arbiter, the arbiter opens the work and signs a split with ML-DSA-87, and the contract verifies that ruling. The client's share is refunded at once; the freelancer's share still needs K2, so the client gets the file they paid part of.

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
- **fUSD escrow.**

## Proof, on the testnet

From [e2e-report.md](e2e-report.md), produced by `npm run e2e`:

| Step | Transaction |
|---|---|
| Contract deployed | [0xf04c3ba9…](https://explore.qore.network/tx/0xf04c3ba9fa4b3194b6b31e9cef3b113369d89ea0012e663bc5585d4db7cc86fc) |
| Milestone delivered: 2,651 B ciphertext and a 6,859 B ML-KEM envelope in the log, receipt ML-DSA-87-verified | [0xd0ae22f5…](https://explore.qore.network/tx/0xd0ae22f5f0db1cbe99ea6361a639ad348ee1ce722b41e15b13377667d932cdd0) |
| Client accepted | [0xcb001a38…](https://explore.qore.network/tx/0xcb001a38a37814c3656308c997b7cea4952c0507a00d3f637e4723d04a84932c) |
| **Freelancer paid and K2 released in the same transaction** | [0x94af608b…](https://explore.qore.network/tx/0x94af608bf23533da9937361661ae17d2ccb9c8fe60064d0270ed9341220d3d29) |
| Dispute opened | [0xb815b372…](https://explore.qore.network/tx/0xb815b3721af2babd242255874f2c83d5c884c9364bdde2e32756b8ddc431b110) |
| K2 sealed to the arbiter with ML-KEM-1024 | [0x988d4692…](https://explore.qore.network/tx/0x988d46928c637b82058fbd552622d4834046b259ac9188ae96e86414f40160f1) |
| Arbiter's 70/30 ruling, ML-DSA-87-verified, client refunded | [0x9cdb3d52…](https://explore.qore.network/tx/0x9cdb3d52d62fd7b9adb4593fd8275494c5da3c273def10274f5f63d428a7e57c) |
| Freelancer claimed the 70% with K2 | [0x101a119a…](https://explore.qore.network/tx/0x101a119a80937aa14e20c2688fdd0066a2685a0d4f5a1a02a1b4eed89eaa16df) |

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

## Run it

```bash
npm install
npm test                 # crypto round trips + 13 Foundry tests (contracts/)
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
- **What is public.** Addresses, amounts, timing, file sizes and the job title. The work itself, and the brief beyond its hash, are not.
- **Demo personas.** Their seed phrases ship in the web bundle on purpose, so anyone can try the full flow. They hold testnet QOR only.

## Credits

Built on QoreChain's open-source kits:

- `@qorechain/sdk`
- `@qorechain/pqc`
- `@qorechain/qoreseal`
- `@qorechain/qoresign`

Also uses viem, React, Tailwind CSS, shadcn/ui (Radix primitives), Framer Motion, lucide icons, Sonner, Vite and Foundry (forge-std). Built with AI assistance; see [AI_USAGE.md](AI_USAGE.md).

MIT licence.
