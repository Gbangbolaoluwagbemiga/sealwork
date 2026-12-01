// Client side of signed reputation (api/reviews.js): fetch a freelancer's reviews, publish one, and verify each review
// in this browser (the job's client on chain, the client's registered ML-DSA-87 key, QoreSign) so the server is never
// trusted with who said what.
import { useEffect, useState } from 'react';
import { hexToBytes } from 'viem';
import { ADDRESS, read, signChecked } from './chain.js';
import { pub } from '../net.js';
import { reviewText, REVIEW_MAX } from './review-text.js';
export { REVIEW_MAX };

const KEY_ABI = [{ type: 'function', name: 'pqcKeyStatus', stateMutability: 'view', inputs: [{ type: 'address' }], outputs: [{ type: 'bool' }, { type: 'uint8' }, { type: 'bytes' }, { type: 'bool' }] }];
const CACHE = new Map(); // freelancer -> promise of reviews
const VERIFIED = new Map(); // sig -> promise of boolean
const subs = new Set();

export function fetchReviews(freelancer, { fresh = false } = {}) {
  const k = String(freelancer).toLowerCase();
  if (fresh || !CACHE.has(k)) CACHE.set(k, fetch(`/api/reviews?freelancer=${k}`).then((r) => (r.ok ? r.json() : { reviews: [] })).then((d) => d.reviews || []).catch(() => []));
  return CACHE.get(k);
}

export function summary(reviews) {
  if (!reviews?.length) return { n: 0, avg: 0 };
  return { n: reviews.length, avg: reviews.reduce((a, r) => a + r.stars, 0) / reviews.length };
}

export function useReviews(freelancer) {
  const [list, setList] = useState(null);
  const [v, setV] = useState(0);
  useEffect(() => { const f = () => setV((n) => n + 1); subs.add(f); return () => subs.delete(f); }, []);
  useEffect(() => {
    let on = true;
    if (!freelancer || /^0x0{40}$/i.test(freelancer)) { setList([]); return undefined; }
    fetchReviews(freelancer).then((r) => on && setList(r));
    return () => { on = false; };
  }, [freelancer, v]);
  return list;
}

export function verifyReview(r) {
  if (!VERIFIED.has(r.sig)) {
    VERIFIED.set(r.sig, (async () => {
      if (String(r.contract).toLowerCase() !== ADDRESS.toLowerCase()) return false;
      const [job, status, qs] = await Promise.all([read('jobs', [BigInt(r.job)]), pub.readContract({ address: '0x0000000000000000000000000000000000000a02', abi: KEY_ABI, functionName: 'pqcKeyStatus', args: [r.client] }), import('@qorechain/qoresign')]);
      if (job[0].toLowerCase() !== r.client || job[1].toLowerCase() !== r.freelancer || !status[0]) return false;
      return qs.pqVerify(hexToBytes(status[2]), qs.messagePqSignBytes('qorechain-diana', reviewText(r)), hexToBytes(r.sig));
    })().catch(() => false));
  }
  return VERIFIED.get(r.sig);
}

export async function publishReview(W, job, stars, comment) {
  const text = reviewText({ contract: ADDRESS, job: Number(job.id), freelancer: job.freelancer, stars, comment: comment.trim() });
  const sig = await signChecked(W, text);
  const res = await fetch('/api/reviews', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ job: Number(job.id), stars, comment: comment.trim(), sig }) });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.error || 'The review could not be saved.');
  await fetchReviews(job.freelancer, { fresh: true });
  subs.forEach((f) => f());
  return out.review;
}
