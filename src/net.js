// QoreChain testnet helpers (browser and Node): register the ML-DSA-87 key, fund, open EVM windows, send EVM txs.
// Used by the deploy script and the end-to-end demo. Secrets come from .env and never leave this machine.
import { StargateClient } from '@cosmjs/stargate';
import {
  deriveUnifiedAccount, EthNativeSigner, msg as qmsg, fetchKemKey, buildRegisterPqcKeyMsg, signProofOfPossession, openEvmWindowMsg, fetchEvmWindow,
} from '@qorechain/sdk';
import { mldsa87 } from '@qorechain/pqc';
import { createPublicClient, createWalletClient, http, defineChain, concat, toBytes, toHex, hexToBytes } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { resilient } from './lib/rpc.js';

export const CHAIN_ID = 'qorechain-diana';
export const REST = 'https://api-testnet.qore.host';
export const RPC = 'https://rpc-testnet.qore.host';
export const EVM_RPC = 'https://evm-testnet.qore.host';
export const FUSD = '0x97143B771D34ddb9130b807b135Ae675A5a963CA'; // testnet fUSD (6 decimals), from the faucet
let SCOPE = []; // contracts whose PQ signature checks the window is scoped to
export function scopeWindowsTo(addrs) { SCOPE = addrs; }
export const qore = defineChain({ id: 9800, name: 'QoreChain Diana', nativeCurrency: { name: 'QOR', symbol: 'QOR', decimals: 18 }, rpcUrls: { default: { http: [EVM_RPC] } } });
// poll receipts every second (viem's default is 4 s) and retry the RPC's transient read errors
export const pub = createPublicClient({ chain: qore, transport: resilient(EVM_RPC), pollingInterval: 1000 });
const GAS_PRICE = 0.2; // uqor per gas unit on the native lane (floor 0.1)

let stargate;
const transport = async () => (stargate ??= await StargateClient.connect(RPC));

async function accountSeq(address) {
  const r = await fetch(`${REST}/cosmos/auth/v1beta1/accounts/${address}`);
  if (r.status === 404) return null;
  const j = await r.json();
  const a = j.account?.base_account ?? j.account ?? {};
  return { accountNumber: BigInt(a.account_number ?? 0), sequence: BigInt(a.sequence ?? 0) };
}

export async function balance(address) {
  const r = await (await fetch(`${REST}/cosmos/bank/v1beta1/balances/${address}`)).json();
  return BigInt(r.balances?.find((b) => b.denom === 'uqor')?.amount ?? 0);
}

export async function pqStatus(address) {
  const r = await fetch(`${REST}/qorechain/pqc/v1/account/${address}`);
  return r.ok ? r.json() : null;
}

async function native(acct, messages, { classical = false, gas = 700000 } = {}) {
  const seq = await accountSeq(acct.cosmos);
  if (!seq) throw new Error(`${acct.cosmos} has no account yet: fund it first`);
  const signer = new EthNativeSigner(acct, { rest: REST, signMode: classical ? 'classical' : 'hybrid' });
  const fee = { amount: [{ denom: 'uqor', amount: String(Math.ceil(gas * GAS_PRICE)) }], gas: String(gas) };
  const res = await signer.signAndBroadcast(await transport(), { chainId: CHAIN_ID, messages, fee, ...seq });
  if (res.code !== 0) throw new Error(`tx failed code ${res.code}: ${res.rawLog}`);
  return res.transactionHash;
}

/** One-time ML-DSA-87 key registration with proof of possession (the one classical tx the chain accepts). */
export async function ensureRegistered(acct) {
  const st = await pqStatus(acct.cosmos);
  if (st && (st.registered || st.account?.registered || st.public_key || st.account?.public_key)) return 'already';
  const proofOfPossession = signProofOfPossession({ chainId: CHAIN_ID, account: acct.cosmos, keypair: acct.pqc, algorithmId: 1 });
  const msg = buildRegisterPqcKeyMsg(acct.cosmos, { pqcKeypair: acct.pqc, keyType: 'hybrid', proofOfPossession });
  return native(acct, [msg], { classical: true });
}

export async function send(from, toQor, uqor) {
  return native(from, [{ typeUrl: '/cosmos.bank.v1beta1.MsgSend', value: { fromAddress: from.cosmos, toAddress: toQor, amount: [{ denom: 'uqor', amount: String(uqor) }] } }], { gas: 600000 });
}

/** Open an EVM authorisation window (hybrid-signed on the native lane) if none is live with room left. */
export async function ensureWindow(acct, { txs = 20, value = 50_000_000n, blocks = 3000 } = {}) {
  const w = await fetchEvmWindow({ rest: REST, address: acct.cosmos }).catch(() => null);
  if (w?.live && w.remainingTxs > 1n && w.remainingValue > value / 4n && w.remainingBlocks > 60n) return 'live';
  return native(acct, [openEvmWindowMsg({ sender: acct.cosmos, blocks, maxTxs: txs, maxValue: String(value), ...(SCOPE.length ? { validators: SCOPE } : {}) })], { gas: 700000 });
}

/** the account's secp256k1 key as 0x hex, whatever form the SDK hands back */
export function privHex(acct) { const k = acct.privateKey; return typeof k === 'string' ? (k.startsWith('0x') ? k : `0x${k}`) : toHex(k); }
export function privBytes(acct) { return hexToBytes(privHex(acct)); }

export function wallet(acct) {
  return createWalletClient({ account: privateKeyToAccount(privHex(acct)), chain: qore, transport: http() });
}

/** Send an EVM tx inside the window: open it first, THEN read the nonce (opening advances it). */
// lets the page show what a transaction is waiting for (no-op in Node)
export const txStatus = (phase, hash) => { try { globalThis.dispatchEvent?.(new CustomEvent('sw-tx', { detail: { phase, hash } })); } catch { /* node */ } };

export async function evmSend(acct, tx) {
  txStatus('prepare');
  await ensureWindow(acct);
  const w = wallet(acct);
  const nonce = await pub.getTransactionCount({ address: acct.evm, blockTag: 'pending' });
  // estimate rather than reserve a huge limit: the node holds limit x price against the balance up front
  const gas = ((await pub.estimateGas({ account: acct.evm, to: tx.to, data: tx.data, value: tx.value })) * 13n) / 10n;
  const hash = await w.sendTransaction({ ...tx, gas, nonce });
  txStatus('chain', hash);
  try {
    const rc = await pub.waitForTransactionReceipt({ hash });
    if (rc.status !== 'success') throw new Error(`EVM tx reverted: ${hash}`);
    return rc;
  } finally { txStatus('done'); }
}

/** What QoreX's signArbitrary signs with ML-DSA-87: "qorechain-msg-v1|<chain>|" + text */
export function signPq(acct, text) {
  return toHex(mldsa87.sign(acct.pqc.secretKey, concat([toBytes(`qorechain-msg-v1|${CHAIN_ID}|`), toBytes(text)])));
}

/** Publish an ML-KEM-1024 public key in QoreChain's KEM registry (hybrid-signed MsgRegisterKEMKey). */
export async function registerKem(acct, mlkemPublicKey) {
  const cur = await kemKeyOf(acct.cosmos);
  if (cur?.registered && cur.publicKey && toHex(cur.publicKey) === toHex(mlkemPublicKey)) return 'already';
  return native(acct, [qmsg.pqc.registerKemKey({ sender: acct.cosmos, algorithmId: 2, publicKey: mlkemPublicKey })], { gas: 900000 });
}

/** The ML-KEM-1024 key QoreChain's registry holds for an address (qor1 or 0x), or null. */
export async function kemKeyOf(address) {
  try {
    const r = await fetch(`${REST}/qorechain/pqc/v1/kem/${address}`);
    if (!r.ok) return null;
    const j = await r.json();
    const k = j.kem_key ?? j.kemKey ?? j.key ?? j;
    const pk = k.public_key ?? k.publicKey;
    if (!pk) return { registered: false };
    const bytes = typeof pk === 'string' ? (pk.startsWith('0x') ? Uint8Array.from(pk.slice(2).match(/../g).map((x) => parseInt(x, 16))) : Uint8Array.from(atob(pk), (c) => c.charCodeAt(0))) : new Uint8Array(pk);
    return { registered: true, publicKey: bytes, height: k.registered_height ?? k.registeredHeight, raw: j };
  } catch { return null; }
}

/** Move a bank coin (QOR or an erc20: denom such as fUSD) on the native lane. */
export async function sendDenom(from, toQor, denom, amount) {
  return native(from, [{ typeUrl: '/cosmos.bank.v1beta1.MsgSend', value: { fromAddress: from.cosmos, toAddress: toQor, amount: [{ denom, amount: String(amount) }] } }], { gas: 600000 });
}
export const ERC20_ABI = [
  { type: 'function', name: 'balanceOf', stateMutability: 'view', inputs: [{ type: 'address' }], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'allowance', stateMutability: 'view', inputs: [{ type: 'address' }, { type: 'address' }], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'approve', stateMutability: 'nonpayable', inputs: [{ type: 'address' }, { type: 'uint256' }], outputs: [{ type: 'bool' }] },
];
