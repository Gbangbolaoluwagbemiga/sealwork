// Node side: accounts from .env, plus everything in src/net.js.
import fs from 'node:fs';
import { deriveUnifiedAccount } from '@qorechain/sdk';
export * from '../src/net.js';

export function env() {
  const out = {};
  const p = new URL('../.env', import.meta.url);
  if (!fs.existsSync(p)) return out;
  for (const line of fs.readFileSync(p, 'utf8').split('\n')) { const m = line.match(/^([A-Z0-9_]+)="?(.*?)"?$/); if (m) out[m[1]] = m[2]; }
  return out;
}

/** Load (or create) a named unified account whose mnemonic lives in .env */
export async function account(name) {
  const m = env()[`${name.toUpperCase()}_MNEMONIC`];
  if (!m) throw new Error(`no ${name.toUpperCase()}_MNEMONIC in .env`);
  const a = await deriveUnifiedAccount(m, 0);
  a.name = name;
  return a;
}

