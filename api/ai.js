// Sealwork AI helpers (Vercel serverless function). The key stays in the server environment (GROQ_API_KEY).
// The AI only ever sees PUBLIC text: a client's rough request, a job's public brief, and a delivery's public preview.
// It never sees sealed work or keys, and it never sends transactions: it advises, people decide.
const MODEL = process.env.GROQ_MODEL || 'openai/gpt-oss-120b';
const URL = 'https://api.groq.com/openai/v1/chat/completions';

const PROMPTS = {
  brief: `You help a client post a freelance job on Sealwork, an escrow where each milestone is paid when the client can open the delivered files.
Turn the client's rough request into a clear job. Reply with JSON only:
{"title": string (max 70 chars), "brief": string (what to deliver, file formats, and "Done means:" acceptance criteria a third party could check; max 700 chars), "milestones": [{"label": string (max 40 chars), "share": number (fraction of the budget, all shares sum to 1), "days": integer (days to deliver, 1-60)}] (1 to 4 milestones), "tips": [string] (max 2 short tips about what the client should clarify)}.
Each milestone must be a separately deliverable file or bundle, because each is sealed and paid on its own.`,
  preview: `You assist a client reviewing a sealed delivery on Sealwork. You can see ONLY the public preview the freelancer chose to sign (file name, size, type, a note, and sometimes the first lines of text). You cannot see the real files.
Compare the preview with the job's acceptance criteria and give an advisory opinion. Never tell the client to pay or not pay; say what to check. Reply with JSON only:
{"verdict": "consistent" | "unclear" | "concerns", "summary": string (one sentence), "checks": [string] (2 to 4 concrete things to verify once the work unlocks, or questions to ask before accepting)}.`,
};

const clip = (v, n) => String(v ?? '').slice(0, n);

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!process.env.GROQ_API_KEY) return res.status(503).json({ error: 'AI is not configured on this deployment.' });
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  const mode = body?.mode;
  if (!PROMPTS[mode]) return res.status(400).json({ error: 'unknown mode' });
  let user;
  if (mode === 'brief') {
    const request = clip(body.request, 1500).trim();
    if (request.length < 8) return res.status(400).json({ error: 'Describe what you need in a sentence or two.' });
    user = `Client request: """${request}"""\nBudget: ${clip(body.budget, 30) || 'not given'} ${clip(body.unit, 8)}`;
  } else {
    const p = body.preview || {};
    user = `Acceptance criteria (public brief): """${clip(body.criteria, 1500)}"""\nMilestone: ${clip(body.milestone, 80)}\nSigned public preview: name=${clip(p.name, 120)}; type=${clip(p.type, 60)}; size=${Number(p.size) || 0} bytes; kind=${clip(p.kind, 10)}; note="""${clip(p.note, 400)}"""${p.kind === 'text' ? `; first lines="""${clip(p.data, 400)}"""` : p.kind === 'image' ? '; a small watermarked thumbnail exists (not shown to you)' : ''}`;
  }
  try {
    // one retry: the provider occasionally rejects a reply that is not valid JSON
    for (let attempt = 0; attempt < 2; attempt++) {
      const r = await fetch(URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
        body: JSON.stringify({ model: MODEL, temperature: 0.3, max_tokens: 1600, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: PROMPTS[mode] }, { role: 'user', content: user }] }),
      });
      if (!r.ok) { if (attempt === 0 && r.status === 400) continue; return res.status(502).json({ error: `AI provider error ${r.status}` }); }
      const j = await r.json();
      try { return res.status(200).json({ ok: true, model: MODEL, ...JSON.parse(j.choices?.[0]?.message?.content || '{}') }); } catch { if (attempt === 1) throw new Error('bad json'); }
    }
    return res.status(502).json({ error: 'The AI could not answer just now.' });
  } catch (e) {
    return res.status(502).json({ error: 'The AI could not answer just now.' });
  }
};
