// Application attachments: images are shrunk in the browser, uploaded to /api/upload, and their links ride in the
// ML-DSA-87-signed pitch as lines starting with "📎 ".
export const ATTACH = '📎 ';
export const isTrustedImage = (u) => /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\/\S+\.(jpe?g|png|webp|gif)$/i.test(u);

async function shrink(file) {
  if (file.type === 'image/gif') return file;
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((ok) => c.toBlob((b) => ok(b), 'image/jpeg', 0.84));
  } finally { URL.revokeObjectURL(url); }
}

export async function uploadImage(file) {
  if (!file.type.startsWith('image/')) throw new Error('Attach an image (JPEG, PNG, WebP or GIF).');
  const blob = await shrink(file);
  const data = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
  const res = await fetch('/api/upload', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: blob.type || file.type, data }) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.url) throw new Error(j.error || 'The upload failed.');
  return j.url;
}

export function splitPitch(pitch = '') {
  const lines = pitch.split('\n');
  return { text: lines.filter((l) => !l.startsWith(ATTACH)).join('\n').trim(), files: lines.filter((l) => l.startsWith(ATTACH)).map((l) => l.slice(ATTACH.length).trim()) };
}
