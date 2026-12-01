// Vercel Blob uploads (OIDC or read-write token, whichever the project is linked with).
//   POST JSON {type, data(base64)}           portfolio image for a job application (public, like the application)
//   POST ?kind=part, application/octet-stream one part (≤3.5 MB) of a SEALED delivery: AES-256-GCM ciphertext only;
//                                             the keys stay with the parties, so storing it publicly reveals nothing
const { put } = require('@vercel/blob');
const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
const MAX_IMG = 2.5 * 1024 * 1024;
const MAX_PART = 3.6 * 1024 * 1024;

function readRaw(req, limit) {
  return new Promise((ok, bad) => {
    const chunks = []; let n = 0;
    req.on('data', (c) => { n += c.length; if (n > limit) { bad(new Error('too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => ok(Buffer.concat(chunks))); req.on('error', bad);
  });
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!process.env.BLOB_READ_WRITE_TOKEN && !process.env.BLOB_STORE_ID) return res.status(503).json({ error: 'Uploads are not configured on this deployment yet.' });
  try {
    if ((req.query && req.query.kind) === 'part') {
      const buf = await readRaw(req, MAX_PART).catch(() => null);
      if (!buf || !buf.length) return res.status(413).json({ error: 'Each part must be 3.5 MB or smaller.' });
      const blob = await put(`deliveries/part.bin`, buf, { access: 'public', contentType: 'application/octet-stream', addRandomSuffix: true });
      return res.status(200).json({ ok: true, url: blob.url });
    }
    // Vercel parses JSON lazily on first access of req.body; the part path above reads the raw stream instead
    let body = req.body;
    if (body === undefined) { try { body = JSON.parse((await readRaw(req, 4 * 1024 * 1024)).toString()); } catch { body = {}; } }
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
    const ext = TYPES[body?.type];
    if (!ext || typeof body.data !== 'string') return res.status(400).json({ error: 'Send a JPEG, PNG, WebP or GIF image.' });
    const buf = Buffer.from(body.data, 'base64');
    if (!buf.length || buf.length > MAX_IMG) return res.status(413).json({ error: 'Images must be 2.5 MB or smaller.' });
    const folder = body.folder === 'previews' ? 'previews' : 'applications'; // previews: watermarked samples the freelancer signs with a delivery
    const blob = await put(`${folder}/${Date.now()}.${ext}`, buf, { access: 'public', contentType: body.type, addRandomSuffix: true });
    return res.status(200).json({ ok: true, url: blob.url });
  } catch (e) {
    return res.status(502).json({ error: 'The upload failed. Try again.' });
  }
};

