// Creates the dedicated "demo faucet" account that funds Try-it-live guests, so the personas keep their own QOR.
// Its phrase ships in the web bundle on purpose (testnet QOR only), like the personas'. Top it up any time:
//   node scripts/faucet-setup.mjs            create (once), register, and move spare QOR from the team accounts
//   send test QOR to the address it prints   e.g. your daily 100 QOR from the QoreChain faucet
import fs from 'node:fs';
import { generateMnemonic } from '@qorechain/sdk';
import * as Q from './qore.mjs';

const ENV = new URL('../.env', import.meta.url);
const LOCAL = new URL('../.env.local', import.meta.url);
let env = fs.readFileSync(ENV, 'utf8');
if (!/^FAUCET_MNEMONIC=/m.test(env)) { fs.appendFileSync(ENV, `\nFAUCET_MNEMONIC="${generateMnemonic()}"\n`); env = fs.readFileSync(ENV, 'utf8'); }
const phrase = env.match(/^FAUCET_MNEMONIC="?([^"\n]+)"?/m)[1];
const local = fs.existsSync(LOCAL) ? fs.readFileSync(LOCAL, 'utf8') : '';
if (!/^VITE_DEMO_FAUCET=/m.test(local)) fs.appendFileSync(LOCAL, `\nVITE_DEMO_FAUCET="${phrase}"\n`);

const faucet = await Q.account('faucet');
const moves = { freelancer: 6_000_000, arbiter: 3_500_000, client: 2_500_000, deployer: 2_000_000 };
const only = process.argv.includes('--no-move');
if (!only) for (const [name, uqor] of Object.entries(moves)) {
  const a = await Q.account(name);
  if ((await Q.balance(a.cosmos)) > BigInt(uqor) + 2_500_000n) console.log(`${name} → faucet ${uqor / 1e6} QOR: ${await Q.send(a, faucet.cosmos, uqor)}`);
  else console.log(`${name}: keeping its balance (too low to share)`);
}
console.log(`faucet PQ key: ${await Q.ensureRegistered(faucet)}`);
console.log(`faucet ${faucet.cosmos} balance ${Number(await Q.balance(faucet.cosmos)) / 1e6} QOR`);
const DEP = new URL('../deployments/testnet.json', import.meta.url);
const dep = JSON.parse(fs.readFileSync(DEP));
dep.faucet = { qor: faucet.cosmos, evm: faucet.evm, perGuestUqor: 600000 };
fs.writeFileSync(DEP, JSON.stringify(dep, null, 2));
process.exit(0);
