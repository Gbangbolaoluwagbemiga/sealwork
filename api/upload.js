// Portfolio images for job applications (Vercel Blob). Public by design: an application is public on chain too.
// Needs BLOB_READ_WRITE_TOKEN (set when the Blob store is connected to the project); without it, it says so.
const { put } = require('@vercel/blob');
const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
const MAX = 2.5 * 1024 * 1024;

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!process.env.BLOB_READ_WRITE_TOKEN) return res.status(503).json({ error: 'Image uploads are not configured on this deployment yet.' });
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  const ext = TYPES[body?.type];
  if (!ext || typeof body.data !== 'string') return res.status(400).json({ error: 'Send a JPEG, PNG, WebP or GIF image.' });
  const buf = Buffer.from(body.data, 'base64');
  if (!buf.length || buf.length > MAX) return res.status(413).json({ error: 'Images must be 2.5 MB or smaller.' });
  try {
    const blob = await put(`applications/${Date.now()}.${ext}`, buf, { access: 'public', contentType: body.type, addRandomSuffix: true });
    return res.status(200).json({ ok: true, url: blob.url });
  } catch (e) {
    return res.status(502).json({ error: 'The upload failed. Try again.' });
  }
};
