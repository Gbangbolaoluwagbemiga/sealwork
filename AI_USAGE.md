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
5. **Verification on the real network.** The agent deployed to the testnet and replayed the whole story, including eight attacks the contract must refuse. It then drove the real web app through every flow as all three personas in a headless browser. Each failure was fixed and re-run:
   - a key-type mismatch in registration
   - gas limits for hybrid-signed transactions
   - a fee reservation that drained an account
   - a stepper that mislabelled a disputed milestone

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

Every claim in the README links to a testnet transaction or to a test in this repository.
