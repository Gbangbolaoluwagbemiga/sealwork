// Notifications without a server: every 15 s, read the connected account's jobs from QoreChain, compare with the
// last snapshot (kept in this browser), and turn the differences into notifications.
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { go } from './router.js';

const ZERO = '0x0000000000000000000000000000000000000000';
const STATE = ['None', 'Open', 'Delivered', 'Accepted', 'Disputed', 'Ruled', 'Paid', 'Refunded'];
const ls = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };

function diff(prev, job, me, apps) {
  const out = [];
  const t = `“${job.title}”`;
  const id = String(job.id);
  const lower = (a) => a.toLowerCase();
  const role = lower(job.client) === me ? 'client' : lower(job.freelancer) === me ? 'freelancer' : lower(job.arbiter) === me ? 'arbiter' : 'applicant';
  if (!prev) return out;
  if (role === 'client' && apps != null && apps > (prev.apps ?? 0)) out.push({ title: `New applicant on ${t}`, body: 'Review their signed application and assign.', job: id });
  if (prev.f === ZERO && lower(job.freelancer) !== ZERO) {
    if (role === 'freelancer') out.push({ title: `You got the job: ${t}`, body: 'Deadlines start now. Deliver when ready.', job: id });
    else if (role === 'applicant') out.push({ title: `${t} went to another freelancer`, body: 'Keep an eye on the job board.', job: id });
  }
  job.milestones.forEach((m, i) => {
    const was = STATE[prev.ms?.[i] ?? 1], now = STATE[m.state];
    if (was === now) return;
    const n = `milestone ${i + 1}`;
    if (now === 'Delivered' && role === 'client') out.push({ title: `New delivery on ${t}`, body: `Review ${n}: check the signed preview, then accept, ask for changes or dispute.`, job: id });
    if (now === 'Open' && was === 'Delivered' && role === 'freelancer') out.push({ title: `Changes requested on ${t}`, body: `The client sent ${n} back with a note.`, job: id });
    if (now === 'Accepted' && role === 'freelancer') out.push({ title: `Accepted: claim your payment`, body: `${t}, ${n}. Claiming unlocks the files for the client.`, job: id });
    if (now === 'Paid' && role === 'client') out.push({ title: `Your files are unlocked`, body: `${t}, ${n}: open the delivered work.`, job: id });
    if (now === 'Disputed' && role !== 'client') out.push({ title: `Dispute opened on ${t}`, body: role === 'arbiter' ? `You’re the arbiter for ${n}.` : `Seal the key half to the arbiter for ${n}.`, job: id });
    if (now === 'Ruled' || (now === 'Refunded' && was === 'Disputed')) out.push({ title: `Ruling in on ${t}`, body: `The arbiter ruled on ${n}.`, job: id });
    if (now === 'Refunded' && was === 'Open' && role === 'freelancer') out.push({ title: `Milestone refunded on ${t}`, body: `${n} passed its deadline without a delivery.`, job: id });
  });
  return out;
}

export function useNotifications(W) {
  const me = W?.evm?.toLowerCase();
  const key = me ? `sw-notes-${me}` : null;
  const [notes, setNotes] = useState(() => (key ? ls.get(key, []) : []));
  const busy = useRef(false);
  useEffect(() => { setNotes(key ? ls.get(key, []) : []); }, [key]);

  const check = useCallback(async () => {
    if (!me || busy.current) return;
    busy.current = true;
    try {
      const chain = await import('./chain.js');
      const jobs = await chain.jobsOf(W.evm);
      const snapKey = `sw-snap-${me}`;
      const snap = ls.get(snapKey, null);
      const next = {}; const fresh = [];
      for (const j of jobs) {
        const open = j.freelancer.toLowerCase() === ZERO;
        const apps = open && j.client.toLowerCase() === me ? (await chain.applicants(j.id)).length : null;
        next[String(j.id)] = { f: j.freelancer, apps, ms: j.milestones.map((m) => Number(m.state)) };
        if (snap) fresh.push(...diff(snap[String(j.id)] ?? { f: j.freelancer, apps: 0, ms: j.milestones.map(() => 1) }, j, me, apps));
      }
      ls.set(snapKey, next);
      if (fresh.length) {
        const stamped = fresh.map((n) => ({ ...n, at: Date.now(), read: false, id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}` }));
        setNotes((cur) => { const all = [...stamped, ...cur].slice(0, 30); ls.set(key, all); return all; });
        stamped.forEach((n) => {
          toast(n.title, { description: n.body, action: { label: 'Open', onClick: () => go(`/job/${n.job}`) } });
          try { if (document.visibilityState !== 'visible' && Notification?.permission === 'granted') new Notification(n.title, { body: n.body }); } catch { /* unsupported */ }
        });
      }
    } catch { /* RPC busy: try again next round */ } finally { busy.current = false; }
  }, [W, me, key]);

  useEffect(() => { if (!me) return; check(); const t = setInterval(check, 15000); return () => clearInterval(t); }, [me, check]);
  const markAll = () => setNotes((cur) => { const all = cur.map((n) => ({ ...n, read: true })); ls.set(key, all); return all; });
  return { notes, unread: notes.filter((n) => !n.read).length, markAll, check };
}
