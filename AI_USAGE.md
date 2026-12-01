# How AI was used to build Sealwork

Sealwork was built in one session on 1 December 2026 by Gbangbola Oluwagbemiga working with Claude Code, Anthropic's coding agent.

## Workflow

1. **Research.** The agent read the fest's rules, prize conditions and the competing project list. It also read the QoreChain docs: the EVM precompiles, the KEM registry, the QoreX dApp API and QoreSign message signing. From these it drew up a list of what the Encrypted Apps jury asks for.
2. **Feasibility probes before design.** Before committing to the design, the agent checked the live testnet:
   - It signed a message with `@qorechain/pqc` and called the `0x0a01` precompile. A genuine ML-DSA-87 signature verified and a tampered one did not.
   - It found that the public RPC caps `eth_getLogs` at 10,000 blocks, which led to the block-index design in the contract.
3. **Idea selection.** The human chose the direction: an encrypted-delivery escrow, related to their earlier escrow work. The agent proposed the two-half key, so that payment and decryption become one transaction. The human pushed for a more robust, polished build after a first pass.
4. **Build.** The agent wrote:
   - the contract and its Foundry tests
   - the crypto module and its round-trip tests
   - the QoreChain helpers: PQC and KEM registration, scoped EVM windows, and ML-DSA message signing in the exact `qorechain-msg-v1` format QoreX uses
   - the web app
   - the live end-to-end script
5. **Verification on the real network.** The agent deployed to the testnet and replayed the whole story, including the attacks the contract must refuse (fourteen in the latest run). It then drove the real web app through every flow as all three personas in a headless browser. Each failure was fixed and re-run:
   - a key-type mismatch in registration
   - gas limits for hybrid-signed transactions
   - a fee reservation that drained an account
   - a stepper that mislabelled a disputed milestone

6. **Iterating on judging feedback.** The human brought in outside reviews of the project. The agent then added, redeploying and re-running the e2e each time:
   - signed public previews;
   - an arbiter deadline so funds can't get stuck;
   - QoreSign checks in the browser;
   - the job board with ML-DSA-signed applications;
   - the arbiter registry;
   - CI and `npm run evidence`.

## AI inside the product

Sealwork also uses AI at run time, in three optional, advisory helpers served by `api/ai.js`, a Vercel serverless function. The model is Groq `openai/gpt-oss-120b`, and the key lives only in the server environment as `GROQ_API_KEY`.

| Helper | What it sees | What it returns |
|---|---|---|
| **Brief Autopilot** (New job page) | The client's rough request and optional budget, typed into the form | A suggested title, acceptance criteria and milestones (share of budget, days), plus clarifying tips |
| **Q-Day narrator** (Q-Day test page) | The attack names, goals, outcomes and revert reasons the page just got from the testnet | A short plain-language report of why each attack failed; it cannot change the outcomes |
| **Preview check** (job page, client only) | The job's public brief and the delivery's public, signed preview: file name, type, size, note and first lines of text | An advisory verdict (consistent, unclear or concerns) with things to check once the work unlocks |

Limits, by design:

- **Public data only.** The AI never sees sealed files, key halves, encryption keys or signing keys. Those stay in the browser and on chain, encrypted.
- **It advises, people decide.** The AI cannot sign, accept, pay, refund, assign or rule. Every action that moves funds is a transaction the user signs with their own keys, and every promise carries an ML-DSA-87 signature the contract verifies.
- **It degrades gracefully.** With no key configured, the helpers report that they are unavailable and the rest of the app works unchanged.

## What the human did

- Chose the hackathon, the category and the product direction, and set the quality bar.
- Registered for the fest: GitHub, X and a QoreX testnet account with a key-registration proof.
- Funded the deployer from their own QoreX testnet wallet. The agent cannot operate the browser extension.
- Tested the QoreX path and recorded the demo video.

## What was generated

Most of the code and text in this repository came from the agent, reviewed by the human:

- `contracts/`
- `src/`
- `scripts/`
- `tests/`
- `README.md`
- `api/`
- `.github/workflows/`

Every claim in the README links to a testnet transaction or to a test in this repository.
