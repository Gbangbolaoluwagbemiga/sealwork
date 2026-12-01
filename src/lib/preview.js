// Builds the public preview a freelancer signs with a delivery: enough for the client to judge, not enough to use.
// Images become a small watermarked JPEG; text becomes its first lines; anything else is described by name and size.
const TEXT = /\.(md|txt|json|csv|js|jsx|ts|tsx|py|sol|html|css|yaml|yml|toml)$/i;

export async function buildPreview(file, { note = '', detail = true } = {}) {
  const base = { v: 1, name: file.name, type: file.type || '', size: file.size, note: note.trim().slice(0, 400), kind: 'none' };
  if (!detail) return base;
  try {
    if (file.type.startsWith('image/')) {
      // the preview rides in calldata on every delivery: keep it under MAX_PREVIEW, shrinking until it fits
      for (const [px, q] of [[240, 0.5], [180, 0.45], [128, 0.4]]) { const data = await thumb(file, px, q); if (data.length <= MAX_PREVIEW) return { ...base, kind: 'image', data }; }
      return base;
    }
    if (file.type.startsWith('text/') || TEXT.test(file.name)) {
      const lines = (await file.text()).split('\n');
      let data = lines.slice(0, 6).join('\n').slice(0, 320);
      return { ...base, kind: 'text', data, more: Math.max(0, lines.length - 6) };
    }
  } catch { /* fall back to name and size */ }
  return base;
}

export const MAX_PREVIEW = 24 * 1024;

async function thumb(file, px = 240, quality = 0.5) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    const w0 = img.naturalWidth || 600, h0 = img.naturalHeight || 600;
    const k = Math.min(1, px / Math.max(w0, h0));
    const w = Math.max(1, Math.round(w0 * k)), h = Math.max(1, Math.round(h0 * k));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    g.drawImage(img, 0, 0, w, h);
    g.save(); g.translate(w / 2, h / 2); g.rotate(-Math.PI / 6);
    g.font = `700 ${Math.max(11, Math.round(w / 14))}px Inter, sans-serif`; g.textAlign = 'center';
    g.fillStyle = 'rgba(0,0,0,0.28)'; g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1;
    for (let y = -h; y <= h; y += Math.max(28, w / 6)) { g.fillText('SEALWORK PREVIEW', 0, y); g.strokeText('SEALWORK PREVIEW', 0, y); }
    g.restore();
    return c.toDataURL('image/jpeg', quality);
  } finally { URL.revokeObjectURL(url); }
}

export const fmtBytes = (n) => (n < 1024 ? `${n} B` : `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB`);
