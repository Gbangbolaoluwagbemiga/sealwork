# Sealwork: 3-minute demo script

Record https://sealwork-pq.vercel.app at 1280×800 or larger. Use the persona switcher (Ada / Tunde / Ngozi) in the top right. Set the job's review window to 5 minutes. Rough timings are in brackets.

## 0:00–0:20 · The problem (landing page)

> "Freelancing has a trust problem. If the client gets the files first, they can walk away without paying. If the freelancer gets paid first, they can deliver rubbish. And anything we put on a public chain today can be harvested now and decrypted later, once quantum computers arrive. Sealwork fixes both: getting paid *is* what unlocks the work."

## 0:20–0:45 · Ada funds a job

- Click **Ada, the client**. Point at the identity card: **ML-DSA-87 registered**, and **ML-KEM-1024 key bound, same key in the QoreChain KEM registry**.
- Click **New job**, keep the demo values and click **Fund escrow**.

> "Every party has a post-quantum identity: an ML-DSA-87 signing key, and an ML-KEM-1024 encryption key published in QoreChain's registry. Ada escrows two milestones."

## 0:45–1:15 · Tunde delivers, sealed

- Switch to **Tunde** and drop a file on milestone 1.
- Open **What is on chain for this delivery**.

> "Tunde's browser encrypts the work. Half of the key is sealed with ML-KEM-1024 to Ada and the arbiter. The other half is only committed to on chain. His delivery receipt is signed with ML-DSA-87, and the contract verifies that signature itself, with QoreChain's pqcVerify precompile."

## 1:15–1:35 · Ada can't cheat

- Switch to **Ada** and click **Try to open it now**. It stays locked.

> "Ada has her half of the key, but the work stays locked. She can't take the files and run."

- Click **Accept**.

## 1:35–2:00 · Pay = unlock

- Switch to **Tunde** and click **Claim … and unlock the work**.
- Switch to **Ada** and click **Open the delivered work**. The file appears; click Download.

> "Tunde gets paid by revealing the second half of the key, in the same transaction that lets Ada open the work. Neither can walk away with both."

## 2:00–2:35 · A dispute, judged with post-quantum signatures

This part is pre-recorded, or done live on milestone 2:

- Tunde delivers.
- Ada clicks **Dispute** and gives a reason.
- Tunde clicks **Seal the key half to the arbiter**.
- Switch to **Ngozi**, click **Open the disputed work**, set the slider to 60% and click **Sign ruling**.

> "If they disagree, the arbiter gets the key sealed to her own ML-KEM key, opens the work and signs a split with ML-DSA-87. The contract checks her signature, refunds Ada's share, and Tunde still has to release the key to collect his."

## 2:35–2:55 · Harvest now, decrypt never

- Open **#/proof**.

> "The encrypted work lives in the public event log, exactly what a quantum attacker would harvest. After payment, the second key half is public too. This page tries to decrypt with everything public, and fails, because the other half is under ML-KEM-1024."

## 2:55–3:00 · Close

> "Sealwork. Post-quantum escrow where getting paid is what unlocks the work. Live on the QoreChain testnet, with every step linked in the README."
