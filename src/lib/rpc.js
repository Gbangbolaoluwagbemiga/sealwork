import { http } from 'viem';
// The public testnet RPC sits behind a load balancer whose nodes can lag a block: reads then fail with
// "header not found" / "missing trie node" for a moment. Retry those quietly instead of breaking the page.
const FLAKY = /header not found|missing trie node|unknown block|timeout|fetch failed|429|502|503|504/i;
export function resilient(url) {
  const base = http(url, { retryCount: 2, timeout: 20000 });
  return (opts) => {
    const t = base(opts);
    return {
      ...t,
      async request(args) {
        for (let i = 0; ; i++) {
          try { return await t.request(args); } catch (e) {
            const msg = `${e?.message || ''} ${e?.details || ''} ${e?.cause?.message || ''}`;
            if (i >= 4 || !FLAKY.test(msg) || args.method === 'eth_sendRawTransaction') throw e;
            await new Promise((ok) => setTimeout(ok, 500 + i * 500));
          }
        }
      },
    };
  };
}
