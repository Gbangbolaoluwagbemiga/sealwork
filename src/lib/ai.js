// Calls the /api/ai serverless function. The AI sees only public text and never moves funds; if it is not
// configured (or offline) the app carries on without it.
export async function askAI(mode, payload) {
  const r = await fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode, ...payload }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(j.error || 'The AI assistant is unavailable right now.');
  return j;
}
