# Sealwork demo: voice-over script

Record **one file per line** and name it after its ID, for example `video/voice/L01.wav`. Any of `.wav`, `.m4a`, `.mp3` or `.aiff` works, and QuickTime or Voice Memos is fine.

Then rebuild:

```bash
python3 video/voice.py              # picks up your files and keeps the Mac voice for any line you skip
<venv>/bin/python video/compose_desk.py  # rebuilds video/out/sealwork-demo-desktop.mp4; the screen recording is reused
```

Each scene stretches to fit your line, so you don't need to match the timings exactly. Tips:

- Speak a little slower than normal; the final video plays at 1.1×.
- Leave half a second of silence before and after each line; it gets trimmed.
- Record in a quiet room, about a hand's width from the mic.

| ID | On screen | Line | Mac voice length |
|---|---|---|---|
| L01 | Landing page, full screen | Hi, my name is Oluwagbemiga, and here is my project submission for the QoreChain hackathon. It is called Sealwork. | 7.5s |
| L02 | Scroll to the problem | Freelance work has a trust problem. If the client gets the files first, they can walk away without paying. If the freelancer gets paid first, they can deliver rubbish. | 10.5s |
| L03 | Scroll to how it works | And anything we put on a public chain today can be harvested now, and decrypted later, once quantum computers arrive. Sealwork fixes both: getting paid is what unlocks the work. | 11.2s |
| L04 | Ada's window: enter as Ada | Let me show you the live app, with real transactions on the QoreChain testnet. In this window, I'm Ada. She runs a bakery, and she needs a brand kit. | 9.4s |
| L05 | Brief Autopilot drafts the job | She describes the job in one sentence, and the AI drafts the brief and the milestones for her. | 5.6s |
| L06 | Arbiter, Fund and post, wallet approval | She picks an arbiter from the on-chain registry, and funds the escrow. Her wallet shows exactly what she is approving. | 6.8s |
| L07 | New window: Tunde signs in, opens the job board | Now I'll open a new window to play Tunde, the freelancer. He signs in, and finds Ada's job on the job board. | 6.8s |
| L08 | Tunde signs and applies (two wallet prompts) | He applies by signing the brief and the arbiter with his post-quantum key. The contract verifies that signature on chain. | 6.9s |
| L09 | Ada's window: Refresh, Assign, approve | Back in Ada's window, she reviews the applicants, and assigns Tunde. | 4.4s |
| L10 | Tunde's window: drop the file, seal, sign and approve | In Tunde's window, he delivers. His browser seals the files with ML-KEM encryption, attaches a watermarked preview, and signs the receipt. | 8.9s |
| L11 | Ada opens the signed preview full size | Ada opens the preview Tunde signed. She can zoom right in, and every image is checked against the hash in his post-quantum receipt. | 7.6s |
| L11b | AI check, then "Why is it locked?" | She asks the AI to check it against her brief. It points out what to verify, but the decision is hers. And the file itself stays locked: she can't take the work without paying. | 8.6s |
| L12 | Points at Dispute / Ask for changes, then accepts | She likes what she sees, so she accepts. If she didn't, she could ask for changes, or open a dispute. | 7.1s |
| L13 | Tunde claims and approves | Tunde claims his payment by revealing the second half of the key, in the same transaction that unlocks the work. | 6.2s |
| L14 | Unlocked window: match check, the file, Download | And Ada's files open. Her browser joins the two key halves, checks the file matches the preview Tunde signed, same name, same size, and she downloads the real work. | 10.9s |
| L14b | Ada rates Tunde: stars, public comment, sealed private note | Then Ada rates Tunde. The stars and comment are public, and her honest feedback goes in a private note, sealed so only Tunde can read it. The rating is signed with her post-quantum key, so it can't be faked. | 11s |
| L14c | Tunde's window: he opens the private note | In Tunde's window, only he can open that note, with his ML-KEM key. Everyone else, Sealwork included, just sees that a note exists. | 8s |
| L15 | Q-Day attacks, all refused | And on Q-Day? We assume classical keys are broken, and attack the live contract: forged deliveries, forged rulings, a replayed signature, a harvested file. Every attack is refused. | 12.8s |
| L16 | Closing card | Sealwork. Fair, quantum-safe payment for digital work. Get paid the moment they unlock it. Thank you for watching. | 7.6s |

Your name in L01 is pronounced *Oh-loo-wah-gbeh-mee-gah*. The Mac voice only approximates it.

## Pitch video (60–90 s)

Same process: record `video/voice/P01.m4a` … `P10.m4a`, then run `<venv>/bin/python video/pitch.py` (with `DECK=` pointing at the deck folder). Output: `video/out/sealwork-pitch.mp4`.

| ID | On screen | Line |
|---|---|---|
| P01 | Slide: cover | Sealwork is post-quantum escrow for digital work, built on QoreChain. |
| P02 | Slide: problem | Every freelance deal is a standoff. Whoever goes first takes the risk, and platforms fix it by holding your money and reading your files. |
| P03 | Slide: qday | Worse, anything on a public chain today can be harvested now, and decrypted once quantum computers arrive. |
| P04 | Slide: insight | So we made payment the key. |
| P05 | Phone: Tunde · designer | The freelancer's browser seals the work with ML-KEM encryption. Half of the key is only committed on chain. |
| P06 | Phone: Ada · client | The client judges a signed preview, with an AI check, but can't open the files without paying. |
| P07 | Phone: Payment = unlock | The freelancer gets paid by revealing the second half, in the same transaction that unlocks the work. |
| P08 | Phone: Marketplace | It's a full marketplace: a job board, applications signed with post-quantum keys, an arbiter registry, and deadlines, so funds never get stuck. |
| P09 | Phone: Q-Day test | And we attacked it on the live network, assuming classical keys are broken. Every attack was refused. |
| P10 | Slide: close | Sealwork. Get paid the moment they unlock it. Try it live today. |

## X video (animated story, ~77 s)

Record `video/voice/S_<id>.m4a` for each line below (for example `S_meet.m4a`). Then run `<venv>/bin/python video/story/build.py`: it picks up your takes, re-times the animation to your pacing and re-renders. Output: `video/out/sealwork-story.mp4`.

| ID | Scene | Line |
|---|---|---|
| S_meet | Ada and Tunde meet | Ada runs a bakery. Tunde designs brands. She needs a logo. |
| S_standoff | “Who goes first?” | But who goes first? If Tunde sends the files, Ada might never pay. If Ada pays first, Tunde might never deliver. |
| S_middle | The platform middleman | So platforms step in. They hold the money, read the files, and take a cut. |
| S_quantum | Harvest now, Q-Day | And there's a bigger threat. Anything on a public chain today can be harvested now, and decrypted later, by quantum computers. |
| S_twist | “What if getting paid was the key?” | So we asked: what if getting paid was the key? |
| S_seal | Two keys: K1 to Ada, K2 on chain | With Sealwork, Tunde's work is locked with two keys. One is sealed to Ada with post-quantum encryption. The other stays hidden on chain. |
| S_unlock | Accept → paid + unlocked | Ada can't open it yet. When she accepts, Tunde reveals the second key to get paid, and that same transaction unlocks her files. |
| S_attack | Attackers refused | And on Q-Day, attackers get nothing. The files stay sealed, and forged signatures are refused on chain. |
| S_live | Real app montage | It's live on the QoreChain testnet today, with real transactions. |
| S_end | End card | Sealwork. Get paid the moment they unlock it. |
