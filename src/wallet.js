// Two ways in: the QoreX wallet (the real thing), or shared testnet demo personas so anyone can try the full flow
// without installing a wallet. Both expose the same interface:
//   { kind, name, evm, qor, signPq(text) -> 0x ML-DSA-87 signature, sealSecret() -> bytes, send({to,data,value}) -> receipt }
import { createWalletClient, custom, toHex, hexToBytes } from 'viem';
import { deriveUnifiedAccount, generateMnemonic } from '@qorechain/sdk';
import { bech32 } from '@scure/base';
// qor1 <-> 20-byte address (bech32, 90-char limit; avoids @cosmjs/encoding's Infinity limit, which newer @scure/base rejects)
const qorToHex = (addr) => '0x' + Array.from(bech32.fromWords(bech32.decode(addr, 90).words), (b) => b.toString(16).padStart(2, '0')).join('');
const hexToQor = (hex) => bech32.encode('qor', bech32.toWords(Uint8Array.from(hex.slice(2).match(/../g).map((x) => parseInt(x, 16)))), 90);
import { CHAIN_ID, qore, pub, evmSend, signPq, privBytes, txStatus } from './net.js';
import { SEAL_KEY_MESSAGE } from './core.js';

const b64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** Pull the raw ML-DSA-87 signature out of whatever shape signArbitrary returns (QoreSign message-signing-v1). */
function pqSignatureOf(r) {
  const cands = [r?.pq?.signature, r?.pqSignature, r?.pq_signature, r?.hybrid?.pq?.signature, r?.signatures?.pq];
  for (const c of cands) {
    if (!c) continue;
    const u = typeof c === 'string' ? (c.startsWith('0x') ? hexToBytes(c) : b64(c)) : new Uint8Array(c);
    if (u.length === 4627) return toHex(u);
  }
  throw new Error('QoreX returned no ML-DSA-87 signature. Is your post-quantum key registered? (QoreX registers it with your first transfer.)');
}
function classicalOf(r) {
  const c = r?.classical?.signature ?? r?.signature;
  if (!c) throw new Error('no classical signature in the QoreX response');
  return typeof c === 'string' ? b64(c) : new Uint8Array(c);
}

export { hasQoreX, detectQoreX } from './lib/lite.js';

// A QoreX request waits for the user in the extension; if its popup didn't open, nothing on the page says so.
// Each step reports what it is waiting for and gives up with instructions instead of spinning forever.
const WAIT_HELP = 'Click the QoreX icon in your browser toolbar: a request from Sealwork may be waiting there. Make sure QoreX is unlocked and on Testnet, then try again.';
function waitFor(promise, ms, what) {
  return Promise.race([promise, new Promise((_, bad) => setTimeout(() => bad(new Error(`QoreX didn’t answer the ${what} request. ${WAIT_HELP}`)), ms))]);
}

export async function connectQoreX(onStep = () => {}, { silent = false } = {}) {
  const q = window.qorex;
  if (!q?.native) throw new Error('QoreX is not available. Unlock it, switch it to Testnet, and reload the page.');
  const evmProvider = q.evm || window.__qorexEvm;
  if (!evmProvider) throw new Error('QoreX did not expose its EVM provider.');
  onStep('Approve Sealwork in QoreX…');
  // silent reconnect after a reload: only proceed if QoreX already authorised this site (eth_accounts never prompts)
  if (silent) { const pre = await waitFor(evmProvider.request({ method: 'eth_accounts' }), 5000, 'account').catch(() => []); if (!pre?.length) throw new Error('not authorised'); }
  // enable() can stay silent once the site is already allowed (or on a coin-60 account); it only unlocks the
  // native lane, which signing asks for again anyway, so don't hold the connection hostage to it
  if (!silent) await waitFor(q.native.enable(CHAIN_ID), 8000, 'connection').catch(() => {});
  onStep('Approve your EVM address in QoreX…');
  const accounts = await waitFor(evmProvider.request({ method: silent ? 'eth_accounts' : 'eth_requestAccounts' }), silent ? 5000 : 90000, 'EVM account');
  // getKey can stall when QoreX's active account is an Ethereum (coin 60) one. It is optional: such an account's
  // qor1 address is its EVM address in bech32 (the same 20 bytes), so fall back to that after a few seconds.
  onStep('Reading your QoreX account…');
  let key = null;
  try { key = await waitFor(q.native.getKey(CHAIN_ID), silent ? 2500 : 6000, 'account'); } catch { /* fall back below */ }
  let qor = key?.bech32Address;
  let twin = qor ? qorToHex(qor) : null;
  const evm = (twin && accounts.find((a) => a.toLowerCase() === twin)) || accounts[0];
  if (!qor) { qor = hexToQor(evm); twin = evm.toLowerCase(); }
  const mismatch = evm.toLowerCase() !== twin;
  const evmQor = hexToQor(evm);  // the native (qor1) form of the EVM account, to fund it
  onStep('Switching QoreX to the QoreChain testnet…');
  if (!silent) { try { await waitFor(evmProvider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0x2648' }] }), 15000, 'network'); } catch { /* QoreX picks the lane itself */ } }
  const wc = createWalletClient({ chain: qore, transport: custom(evmProvider), account: evm });
  // after a silent reconnect the site-connection step was skipped; QoreX then holds requests without a popup.
  // Run it (it may show a popup) right before the first signature or transaction.
  let ready = !silent;
  const ensureReady = async () => {
    if (ready) return;
    // enable() never answers on some accounts (coin 60), so it gets a short budget, run alongside the EVM
    // permission check; waiting longer only delays the real popup
    txStatus('connect');
    await Promise.allSettled([waitFor(q.native.enable(CHAIN_ID), 6000, 'connection'), waitFor(evmProvider.request({ method: 'eth_requestAccounts' }), 6000, 'EVM account')]);
    try { await waitFor(evmProvider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0x2648' }] }), 5000, 'network'); } catch { /* QoreX picks the lane itself */ }
    ready = true;
  };
  // a request QoreX never answers must not freeze the page
  const answer = (promise, what) => waitFor(promise, 120000, what);
  return {
    kind: 'qorex', name: key?.name || 'QoreX', evm, qor, twin, mismatch, evmQor,
    async signPq(text) { await ensureReady(); txStatus('wallet'); try { return pqSignatureOf(await answer(q.native.signArbitrary(CHAIN_ID, qor, text), 'signature')); } finally { txStatus('done'); } },
    async sealSecret() { await ensureReady(); return classicalOf(await answer(q.native.signArbitrary(CHAIN_ID, qor, SEAL_KEY_MESSAGE), 'signature')); },
    async send(tx) {
      let hash;
      await ensureReady();
      txStatus('wallet');
      try { hash = await answer(wc.sendTransaction({ ...tx, account: evm }), 'transaction'); } catch (e) {
        if (/didn’t answer/.test(e.message || '')) { txStatus('done'); throw e; }
        txStatus('done');
        const code = e.code ?? e.cause?.code;
        if (code !== 4100 && !/not been authorized/i.test(e.message || '')) {
          const bal = await pub.getBalance({ address: evm }).catch(() => null);
          if (bal != null && bal < 2n * 10n ** 18n) throw new Error(`QoreX couldn’t send this transaction. This account holds only ${(Number(bal) / 1e18).toFixed(3)} QOR, which may not cover gas for it (deliveries with previews are large). Send it some test QOR, then try again.`);
          throw new Error(/unknown rpc/i.test(e.shortMessage || e.message || '') ? 'QoreX rejected the transaction without a reason. Open QoreX to check it is unlocked and on Testnet, then try again.' : (e.shortMessage || e.message));
        }
        // QoreX can drop the site's EVM permission; ask again once, then explain
        await evmProvider.request({ method: 'eth_requestAccounts' }).catch(() => {});
        try { hash = await wc.sendTransaction({ ...tx, account: evm }); } catch {
          throw new Error('QoreX didn’t authorise this transaction. Open QoreX, make sure it is on Testnet, unlocked and connected to this site with this account, and that your post-quantum key is registered (send yourself 0.01 QOR once). Then try again.');
        }
      }
      txStatus('chain', hash);
      try {
        const rc = await pub.waitForTransactionReceipt({ hash });
        if (rc.status !== 'success') throw new Error(`transaction reverted: ${hash}`);
        return rc;
      } finally { txStatus('done'); }
    },
  };
}

// Shared testnet personas. Their phrases are public on purpose: testnet QOR only, never use them for anything real.
export const PERSONAS = {
  client: { label: 'Ada, the client', mnemonic: import.meta.env.VITE_DEMO_CLIENT },
  freelancer: { label: 'Tunde, the designer', mnemonic: import.meta.env.VITE_DEMO_FREELANCER },
  arbiter: { label: 'Ngozi, the arbiter', mnemonic: import.meta.env.VITE_DEMO_ARBITER },
  // the demo faucet that tops up Try-it-live guests (testnet QOR only)
  faucet: { label: 'Sealwork demo faucet', mnemonic: import.meta.env.VITE_DEMO_FAUCET },
};

// In-browser wallets (demo personas, guests) show a confirmation sheet before every signature and transaction,
// like an extension would, so people see exactly what they sign. The sheet lives in wallet-context.jsx.
let confirmer = null;
export function setConfirmer(fn) { confirmer = fn; }
async function ask(W, req) {
  if (!W.confirm || !confirmer) return;
  if (!(await confirmer({ wallet: W, ...req }))) throw new Error('You rejected the request in the wallet.');
}

export async function connectPersona(role, { confirm = true } = {}) {
  const p = PERSONAS[role];
  if (!p?.mnemonic) throw new Error('demo personas are not configured in this build');
  const a = await deriveUnifiedAccount(p.mnemonic, 0);
  const W = {
    kind: 'demo', role, name: p.label, evm: a.evm, qor: a.cosmos, confirm,
    async signPq(text) { await ask(W, { kind: 'sign', text }); return signPq(a, text); },
    async sealSecret() { return privBytes(a); },
    async send(tx) { await ask(W, { kind: 'tx', tx }); return evmSend(a, tx); },
  };
  return W;
}

/** the raw account behind a demo persona (the "demo bank" that tops up guest accounts on testnet) */
export async function personaAccount(role) {
  const p = PERSONAS[role];
  if (!p?.mnemonic) throw new Error('demo personas are not configured in this build');
  return deriveUnifiedAccount(p.mnemonic, 0);
}

// A fresh guest account made in this browser for "Try it live". Testnet only: its phrase sits in localStorage.
const GUEST_KEY = 'sw-guest-mnemonic';
const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private mode */ } };
export const hasGuest = () => !!lsGet(GUEST_KEY);
export function forgetGuest() { lsSet(GUEST_KEY, null); }
export async function guestAccount({ create = false } = {}) {
  let m = lsGet(GUEST_KEY);
  if (!m && create) { m = generateMnemonic(); lsSet(GUEST_KEY, m); }
  if (!m) throw new Error('No guest account in this browser yet.');
  return deriveUnifiedAccount(m, 0);
}
export async function connectGuest({ create = false } = {}) {
  const a = await guestAccount({ create });
  const W = {
    kind: 'guest', role: 'guest', name: 'Guest', evm: a.evm, qor: a.cosmos, account: a, confirm: true,
    async signPq(text) { await ask(W, { kind: 'sign', text }); return signPq(a, text); },
    async sealSecret() { return privBytes(a); },
    async send(tx) { await ask(W, { kind: 'tx', tx }); return evmSend(a, tx); },
  };
  return W;
}
