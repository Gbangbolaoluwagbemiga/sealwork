# Sealwork: 3-minute demo script

Record https://sealwork-pq.vercel.app at 1280×800 or larger.

- Switch between personas with the **Ada / Tunde / Ngozi** pill in the top bar.
- Keep the demo job's review window at **5 minutes**.
- Have a small image ready (under 96 KB), such as a logo PNG.

Rough timings are in brackets.

## 0:00–0:20 · The problem (landing page)

- Let the hero animation play, then scroll slowly past "How it works".

> "Freelancing has a trust problem. If the client gets the files first, they can walk away without paying. If the freelancer gets paid first, they can deliver rubbish. And anything on a public chain today can be harvested now and decrypted later, once quantum computers arrive. Sealwork fixes both: getting paid *is* what unlocks the work."

## 0:20–0:50 · Ada posts a job, Tunde applies

- Click **Try the live demo**, then **Enter as Ada**.
- Point at the identity panel: **ML-DSA-87 signing key** registered, and **ML-KEM-1024 encryption key** bound and in the KEM registry.
- Click **Post a job**. In **Brief Autopilot**, type "Logo and Instagram templates for my bakery" with a budget of 0.5 and click **Draft it**. Tweak the draft.
- Keep **Post it on the job board** and **Ngozi** from the arbiter registry, then click **Fund and post**.
- Switch to **Tunde**, open **Job board**, open Ada's job, write a one-line pitch and click **Sign and apply**.
- Switch to **Ada** and click **Assign** on Tunde's application.

> "Every party has a post-quantum identity: an ML-DSA-87 signing key, and an ML-KEM-1024 encryption key published in QoreChain's registry. An AI drafts the brief from one sentence, and Ada edits it; the AI never touches money or files. Ada posts the job with an arbiter from the on-chain registry. Tunde applies by signing the brief and the arbiter with ML-DSA-87, and the contract verifies that signature. Ada assigns him, so both sides have agreed to the arbiter on chain."

## 0:50–1:15 · Tunde delivers, sealed, with a signed preview

- Still as **Tunde**, drop the image on milestone 1.
- The preview panel appears, with the watermarked thumbnail. Type a short note and click **Seal and deliver**.
- Open **What is on chain for this delivery**.

> "Tunde's browser encrypts the work. Half of the key is sealed with ML-KEM-1024 to Ada and the arbiter. The other half is only committed to on chain. Ada still gets something to judge: a watermarked preview that Tunde signs with ML-DSA-87, together with the delivery. The contract verifies that signature itself, with QoreChain's pqcVerify precompile."

## 1:10–1:30 · Ada can judge it, but can't take it

- Switch to **Ada**. Point at the signed preview, then click **Check against the brief** for the AI's advisory note.
- Click **Try to open it now**. The lock shakes and the work stays sealed.
- Click **Accept**.

> "Ada sees enough to judge it, never enough to use it. She holds her half of the key, but the work stays locked."

## 1:30–1:55 · Pay = unlock

- Switch to **Tunde** and click **Claim … and unlock the work**.
- Switch to **Ada** and click **Open the delivered work**. The full image opens, marked **Matches the preview the freelancer signed**.

> "Tunde gets paid by revealing the second half of the key, in the same transaction that lets Ada open the work. And the app checks the file against the preview he signed."

## 1:55–2:30 · A dispute, judged with post-quantum signatures

Do this live on milestone 2, or pre-record it and cut it in:

1. Tunde delivers.
2. Ada clicks **Dispute** and gives a reason.
3. Tunde clicks **Seal the key half to the arbiter**.
4. Switch to **Ngozi** and click **Open the disputed work**.
5. Set the slider and click **Sign ruling with ML-DSA-87**.

> "If they disagree, the arbiter gets the key sealed to her own ML-KEM key, opens the work and signs a split with ML-DSA-87. The contract checks her signature and refunds Ada's share, and Tunde still has to release the key to collect his. If the arbiter never rules, Ada can take everything back after a deadline. No money gets stuck."

## 2:30–2:52 · Harvest now, decrypt never

- Open **Live proof** in the top bar.

> "The encrypted work lives in the public event log, exactly what a quantum attacker would harvest. After payment, the second key half is public too. This page tries to decrypt with everything public, and fails."

- Scroll the landing page's **We attacked it on the live network** list for a second.

## 2:52–3:00 · Close

> "Sealwork. Post-quantum escrow where getting paid is what unlocks the work. Live on the QoreChain testnet, no server, every step linked in the README."
