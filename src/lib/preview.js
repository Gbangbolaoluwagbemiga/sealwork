// The public preview a freelancer signs with a delivery: enough for the client to judge the work (and their taste),
// not enough to use it. Images and the first pages of PDFs become large watermarked JPEGs, stored publicly with
// their keccak256 hashes inside the preview, which the delivery's ML-DSA-87 receipt covers. Text shows its first lines.
import { keccak256 } from 'viem';

const TEXT = /\.(md|txt|json|csv|js|jsx|ts|tsx|py|sol|html|css|yaml|yml|toml)$/i;
const SHOT_PX = 1600, SHOT_Q = 0.82;   // sharp enough to read and judge, watermarked so it can’t replace the file
export const MAX_PREVIEW = 24 * 1024;
export const isPdf = (f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);

function watermark(c) {
  const g = c.getContext('2d'), w = c.width, h = c.height;
  g.save(); g.translate(w / 2, h / 2); g.rotate(-Math.PI / 6);
  const fs = Math.max(14, Math.round(Math.min(w, h) / 11));
  g.font = `800 ${fs}px Inter, Arial, sans-serif`; g.textAlign = 'center';
  g.fillStyle = 'rgba(20,20,30,0.22)'; g.strokeStyle = 'rgba(255,255,255,0.30)'; g.lineWidth = Math.max(1, fs / 28);
  const step = fs * 2.6;
  for (let y = -h; y <= h; y += step) for (let x = -w; x <= w; x += fs * 13) { g.fillText('SEALWORK PREVIEW', x, y); g.strokeText('SEALWORK PREVIEW', x, y); }
  g.restore();
}
const toBlob = (c, q) => new Promise((ok) => c.toBlob((b) => ok(b), 'image/jpeg', q));
const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); const g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height); return c; };

async function imageShots(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    const k = Math.min(1, SHOT_PX / Math.max(img.naturalWidth, img.naturalHeight));
    const c = canvasOf(img.naturalWidth * k, img.naturalHeight * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); watermark(c);
    return { shots: [await toBlob(c, SHOT_Q)], total: 1 };
  } finally { URL.revokeObjectURL(url); }
}

async function pdfShots(file, pages) {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const shots = [];
  for (let i = 1; i <= Math.min(pages, doc.numPages); i++) {
    const page = await doc.getPage(i);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: SHOT_PX / Math.max(base.width, base.height) });
    const c = canvasOf(viewport.width, viewport.height);
    await page.render({ canvasContext: c.getContext('2d'), canvas: c, viewport }).promise;
    watermark(c); shots.push(await toBlob(c, SHOT_Q));
  }
  return { shots, total: doc.numPages };
}

async function tinyThumb(blob) {  // inline fallback, small enough for calldata
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    for (const px of [240, 160]) { const k = px / Math.max(img.naturalWidth, img.naturalHeight); const c = canvasOf(img.naturalWidth * k, img.naturalHeight * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); const d = c.toDataURL('image/jpeg', 0.5); if (d.length <= MAX_PREVIEW) return d; }
  } catch { /* none */ } finally { URL.revokeObjectURL(url); }
  return undefined;
}

/** a draft preview for the composer: local watermarked shots, not uploaded yet */
export async function buildPreview(file, { note = '', detail = true, pages = 3 } = {}) {
  const base = { v: 2, name: file.name, type: file.type || '', size: file.size, note: note.trim().slice(0, 400), kind: 'none' };
  if (!detail) return base;
  try {
    if (file.type.startsWith('image/') || isPdf(file)) {
      const { shots, total } = file.type.startsWith('image/') ? await imageShots(file) : await pdfShots(file, pages);
      return { ...base, kind: isPdf(file) ? 'pdf' : 'image', total, data: await tinyThumb(shots[0]), local: shots.map((b) => ({ blob: b, url: URL.createObjectURL(b) })) };
    }
    if (file.type.startsWith('text/') || TEXT.test(file.name)) {
      const lines = (await file.text()).split('\n');
      return { ...base, kind: 'text', data: lines.slice(0, 6).join('\n').slice(0, 320), more: Math.max(0, lines.length - 6) };
    }
  } catch (e) { console.warn('preview', e); }
  return base;
}

/** upload the shots and return the preview that gets signed (URLs + keccak256 of each image) */
export async function finalizePreview(p) {
  if (!p?.local?.length) { const { local, ...rest } = p || {}; return rest; }
  const shots = [];
  for (const { blob } of p.local) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const data = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
    const res = await fetch('/api/upload', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'image/jpeg', data, folder: 'previews' }) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.url) { console.warn('preview upload', j.error); const { local, ...rest } = p; return rest; } // keep the inline thumbnail
    shots.push({ u: j.url, h: keccak256(bytes) });
  }
  const { local, data, ...rest } = p;   // the inline thumbnail is only a fallback: keep calldata (and gas) small
  return { ...rest, shots };
}

/** fetch a signed preview image and check it against the hash the freelancer signed (cached by hash, so live
 *  page refreshes don’t re-download or flicker) */
const SHOT_CACHE = new Map();
export function verifiedShot(s) {
  if (!SHOT_CACHE.has(s.h)) SHOT_CACHE.set(s.h, fetchShot(s).catch((e) => { SHOT_CACHE.delete(s.h); throw e; }));
  return SHOT_CACHE.get(s.h);
}
export const cachedShot = (h) => SHOT_CACHE.get(h);
async function fetchShot(s) {
  if (!/^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i.test(s.u)) throw new Error('untrusted');
  const r = await fetch(s.u); const bytes = new Uint8Array(await r.arrayBuffer());
  if (keccak256(bytes) !== s.h) throw new Error('mismatch');
  return URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' }));
}

export const fmtBytes = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB` : `${(n / 1048576).toFixed(1)} MB`);
