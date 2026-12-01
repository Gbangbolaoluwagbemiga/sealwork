// The light half of the app: what the landing page needs to paint. The post-quantum libraries load only on the app pages.
import { createPublicClient, defineChain, http } from 'viem';
import { abi as ABI } from '../../contracts/out/Sealwork.sol/Sealwork.json';
import DEP from '../../deployments/testnet.json';
import { resilient } from './rpc.js';

export const abi = ABI;
export const ADDRESS = DEP.Sealwork;
export const DEPLOY = DEP;
export const EXPLORER = 'https://explore.qore.network';
export const txUrl = (h) => `${EXPLORER}/tx/${h}`;
export const addrUrl = (a) => `${EXPLORER}/address/${a}`;
export const short = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : '');
const chain = defineChain({ id: 9800, name: 'QoreChain Diana', nativeCurrency: { name: 'QOR', symbol: 'QOR', decimals: 18 }, rpcUrls: { default: { http: ['https://evm-testnet.qore.host'] } } });
const pubLite = createPublicClient({ chain, transport: resilient('https://evm-testnet.qore.host'), pollingInterval: 1000 });
export const readLite = (functionName, args = []) => pubLite.readContract({ address: ADDRESS, abi, functionName, args });

export function hasQoreX() { return typeof window !== 'undefined' && !!window.qorex?.native; }

/** QoreX injects after the page loads and announces itself over EIP-6963 (rdns network.qore.qorex). */
export function detectQoreX(timeoutMs = 3000) {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') return resolve(false);
    let done = false;
    const finish = (v) => { if (!done) { done = true; window.removeEventListener('eip6963:announceProvider', onAnnounce); clearInterval(poll); resolve(v); } };
    const onAnnounce = (e) => { if (e.detail?.info?.rdns === 'network.qore.qorex' || /qorex/i.test(e.detail?.info?.name || '')) { window.__qorexEvm = e.detail.provider; if (hasQoreX()) finish(true); } };
    window.addEventListener('eip6963:announceProvider', onAnnounce);
    window.dispatchEvent(new Event('eip6963:requestProvider'));
    const poll = setInterval(() => { if (hasQoreX()) finish(true); }, 150);
    setTimeout(() => finish(hasQoreX() || !!window.__qorexEvm), timeoutMs);
  });
}
