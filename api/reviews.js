// Signed reputation: one rating per job, from the job's real client, after at least one milestone was paid.
//   GET  ?freelancer=0x…   every review of that freelancer
//   POST {job, stars, comment, note?, sig}   note: an ML-KEM-1024 envelope only the freelancer (and client) can open;
//        this server stores ciphertext it cannot read, and its hash is inside what the client signed.
//   the client's ML-DSA-87 signature over reviewText(); checked here against the
//        key QoreChain holds for the client (precompile 0x0a02) before anything is stored. Reviews can't be edited.
// Browsers verify each review again on their own, so this server is a mailbox, not a source of truth.
const { put, list } = require('@vercel/blob');
const { createPublicClient, http, parseAbi, hexToBytes, isAddress, keccak256 } = require('viem');

const RPC = 'https://evm-testnet.qore.host';
const CONTRACT = '0x25909cf7ca5ccbc5c5fb86e5fc15d2ee21ecbee4';
const ABI = parseAbi([
  'function jobs(uint256) view returns (address client, address freelancer, address arbiter, uint64 review, uint32 milestones, bytes32 terms, address token, uint16 arbiterFeeBps)',
  'function getMilestones(uint256) view returns ((uint128 amount, uint64 dueBy, uint64 deliveredAt, uint8 state, uint16 freelancerBps, uint32 deliveries, bytes32 delivery, bytes32 keyCommit)[])',
  'function pqcKeyStatus(address) view returns (bool, uint8, bytes, bool)',
]);
const PAID = 6;
const MAX = 280;
const pub = createPublicClient({ transport: http(RPC, { retryCount: 3 }) });

// keep in sync with src/lib/review-text.js
function reviewText({ contract, job, freelancer, stars, comment, noteHash }) {
  return ['Sealwork review v1', `Contract: ${String(contract).toLowerCase()}`, `Job: #${job}`, `Freelancer: ${String(freelancer).toLowerCase()}`, `Rating: ${stars}/5`, `Comment: ${comment ? String(comment) : '(none)'}`, ...(noteHash ? [`Private note for the freelancer: sealed, keccak256 ${noteHash}`] : [])].join('\n');
}

async function body(req) {
  if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  const chunks = []; for await (const c of req) chunks.push(c);
  return JSON.parse(Buffer.concat(chunks).toString() || '{}');
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!process.env.BLOB_READ_WRITE_TOKEN && !process.env.BLOB_STORE_ID) return res.status(503).json({ error: 'Reviews are not configured on this deployment yet.' });
  try {
    if (req.method === 'GET') {
      const f = String((req.query && req.query.freelancer) || '').toLowerCase();
      if (!isAddress(f)) return res.status(400).json({ error: 'freelancer must be an address' });
      const { blobs } = await list({ prefix: `reviews/${CONTRACT}/${f}/`, limit: 200 });
      const reviews = (await Promise.all(blobs.map((b) => fetch(b.url).then((r) => r.json()).catch(() => null)))).filter(Boolean);
      reviews.sort((a, b) => b.at - a.at);
      return res.status(200).json({ reviews });
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'GET or POST' });
    const b = await body(req);
    const job = Number(b.job), stars = Number(b.stars), comment = String(b.comment || '').trim().slice(0, MAX);
    if (!Number.isInteger(job) || job < 1 || !Number.isInteger(stars) || stars < 1 || stars > 5 || typeof b.sig !== 'string' || !/^0x[0-9a-f]+$/i.test(b.sig)) return res.status(400).json({ error: 'Send job, stars (1–5), an optional comment and the signature.' });
    const note = b.note == null || b.note === '' ? null : String(b.note);
    if (note && (!/^0x[0-9a-f]+$/i.test(note) || note.length > 20000)) return res.status(400).json({ error: 'The private note must be a sealed envelope (hex, up to 10 KB).' });
    const noteHash = note ? keccak256(note) : null;
    const [j, ms] = await Promise.all([pub.readContract({ address: CONTRACT, abi: ABI, functionName: 'jobs', args: [BigInt(job)] }), pub.readContract({ address: CONTRACT, abi: ABI, functionName: 'getMilestones', args: [BigInt(job)] })]);
    const [client, freelancer] = j;
    if (/^0x0{40}$/i.test(freelancer)) return res.status(409).json({ error: 'This job has no freelancer yet.' });
    if (!ms.some((m) => Number(m.state) === PAID)) return res.status(409).json({ error: 'You can rate the freelancer once a milestone has been paid.' });
    const [registered, , pk] = await pub.readContract({ address: '0x0000000000000000000000000000000000000a02', abi: ABI, functionName: 'pqcKeyStatus', args: [client] });
    if (!registered) return res.status(409).json({ error: 'The client has no ML-DSA-87 key registered.' });
    const text = reviewText({ contract: CONTRACT, job, freelancer, stars, comment, noteHash });
    const qs = await import('@qorechain/qoresign');
    if (!qs.pqVerify(hexToBytes(pk), qs.messagePqSignBytes('qorechain-diana', text), hexToBytes(b.sig))) return res.status(403).json({ error: 'The signature does not verify against the job client’s ML-DSA-87 key. Only the client of this job can rate it.' });
    const review = { v: 1, contract: CONTRACT, job, client: client.toLowerCase(), freelancer: freelancer.toLowerCase(), stars, comment, ...(note ? { note, noteHash } : {}), sig: b.sig, at: Date.now() };
    try {
      await put(`reviews/${CONTRACT}/${review.freelancer}/${job}.json`, JSON.stringify(review), { access: 'public', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: false });
    } catch (e) {
      if (/exist/i.test(e.message || '')) return res.status(409).json({ error: 'This job has already been rated. Reviews can’t be changed.' });
      throw e;
    }
    return res.status(200).json({ ok: true, review });
  } catch (e) {
    return res.status(500).json({ error: e.shortMessage || e.message || 'Something went wrong' });
  }
};
