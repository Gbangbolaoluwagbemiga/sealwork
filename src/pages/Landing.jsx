import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { ArrowRight, Ban, Briefcase, Check, FileLock2, Github, Gavel, KeyRound, Lock, PenLine, Radar, ScanLine, ShieldCheck, Sparkles, Terminal, UserX, Wallet, X } from 'lucide-react';
import { Button } from '@/components/ui/button.jsx';
import { Badge } from '@/components/ui/badge.jsx';
import { Card } from '@/components/ui/card.jsx';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion.jsx';
import { SealVisual } from '@/components/SealVisual.jsx';
import { ADDRESS, addrUrl, txUrl, readLite as read, DEPLOY, short } from '@/lib/lite.js';
import { useWallet } from '@/lib/wallet-context.jsx';
import { go } from '@/lib/router.js';

const fade = { initial: { opacity: 0, y: 24 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: '-80px' }, transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] } };

const PAGES = {
  how: { keys: ['how', 'harvest', 'cta'], title: 'How it works', blurb: 'Two key halves, one atomic payment. Follow a delivery from sealed to paid, then watch a harvest attack fail on real chain data.' },
  security: { keys: ['security', 'primitives', 'compare', 'cta'], title: 'Security', blurb: 'Every attack below was sent to the deployed contract and refused. Here is what protects the work, and what it is built on.' },
  faq: { keys: ['faq', 'cta'], title: 'Questions', blurb: 'How the client judges sealed work, who you trust in a dispute, and what happens when someone goes silent.' },
};

export default function Landing({ page }) {
  const cfg = PAGES[page];
  const show = (k) => !cfg || cfg.keys.includes(k);
  const { W, connect, qorex, connecting } = useWallet();
  const [jobs, setJobs] = useState(null);
  useEffect(() => { read('jobCount').then((n) => setJobs(Number(n))).catch(() => {}); }, []);
  const start = async (kind) => { try { await connect(kind); go('/app'); } catch { /* toasted */ } };

  return (
    <>
      {cfg && (
        <section className="relative overflow-hidden border-b border-white/[0.06]">
          <div className="grid-bg pointer-events-none absolute inset-0 -z-10 opacity-70" />
          <div className="container py-16 sm:py-20">
            <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="max-w-2xl">
              <a href="#/" className="text-sm text-muted-foreground hover:text-foreground">Sealwork</a><span className="mx-2 text-muted-foreground">/</span><span className="text-sm text-gold-400">{cfg.title}</span>
              <h1 className="mt-4 font-display text-5xl font-semibold tracking-tight sm:text-6xl">{cfg.title}</h1>
              <p className="mt-4 text-lg leading-relaxed text-muted-foreground">{cfg.blurb}</p>
            </motion.div>
          </div>
        </section>
      )}
      <div className={cfg ? 'subpage' : undefined}>
      {/* HERO */}
      {show('hero') && (
      <section className="relative">
        <div className="grid-bg pointer-events-none absolute inset-0 -z-10" />
        <div className="container grid items-center gap-12 pb-16 pt-14 lg:grid-cols-[1.1fr_1fr] lg:pt-24">
          <div>
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
              <a href="#/proof" className="group inline-flex items-center gap-2 rounded-full border border-gold-500/25 bg-gold-500/[0.07] py-1 pl-1 pr-3 text-xs text-gold-300">
                <span className="rounded-full bg-gold-500 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#1a1405]">Live</span>
                Running on QoreChain testnet · {jobs ?? '…'} jobs on chain <ArrowRight className="h-3 w-3 transition group-hover:translate-x-0.5" />
              </a>
            </motion.div>
            <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.05, ease: [0.22, 1, 0.36, 1] }} className="mt-6 font-display text-[42px] font-semibold leading-[1.04] tracking-tight sm:text-[54px] lg:text-[56px] xl:text-[64px]">
              Get paid the moment <br className="hidden sm:block" />they <span className="text-gradient">unlock</span> it.
            </motion.h1>
            <motion.p initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.12 }} className="mt-6 max-w-xl text-lg leading-relaxed text-zinc-300">
              Sealwork is escrow for digital work. The client can see the delivery but can't open it. The freelancer gets paid by revealing the last piece of the key, in the same transaction that lets the client open it. <span className="text-foreground">Neither side can walk away with both</span>, and the files stay safe from a future quantum computer.
            </motion.p>
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.2 }} className="mt-9 flex flex-wrap items-center gap-3">
              {W ? (<>
                <Button size="lg" onClick={() => go('/app')}><Wallet /> Open my workspace</Button>
                <Button size="lg" variant="secondary" onClick={() => go('/board')}><Briefcase /> Browse open jobs</Button>
              </>) : (<>
              <Button size="lg" onClick={() => start('client')} disabled={!!connecting}><Sparkles /> Try the live demo</Button>
              {qorex ? (
                <Button size="lg" variant="secondary" onClick={() => start('qorex')} disabled={!!connecting}><Wallet /> Connect QoreX</Button>
              ) : (
                <Button size="lg" variant="secondary" asChild><a href="https://docs.qorechain.io/qorex" target="_blank" rel="noreferrer"><Wallet /> Get QoreX</a></Button>
              )}
              </>)}
            </motion.div>
            {!W && <motion.a initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} href="#/try" className="mt-4 inline-flex items-center gap-1.5 text-sm text-gold-300 hover:text-gold-200">Or make a fresh post-quantum account and run a real job in 5 minutes <ArrowRight className="h-4 w-4" /></motion.a>}
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }} className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-jade-400" /> ML-DSA-87 verified on chain</span>
              <span className="flex items-center gap-1.5"><Lock className="h-4 w-4 text-violet-400" /> ML-KEM-1024 sealed</span>
              <span className="flex items-center gap-1.5"><Ban className="h-4 w-4 text-gold-400" /> No server, no custodian</span>
            </motion.div>
          </div>
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.9, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}>
            <SealVisual />
          </motion.div>
        </div>
      </section>
      )}

      {/* PROBLEM */}
      {show('problem') && (
      <section className="container py-20">
        <motion.div {...fade} className="max-w-2xl">
          <Badge variant="outline">The trust gap</Badge>
          <h2 className="mt-4 font-display text-4xl font-semibold tracking-tight sm:text-5xl">Somebody always has to go first.</h2>
          <p className="mt-4 text-lg text-muted-foreground">Every freelance deal ends with a standoff. Platforms solve it by holding your money and reading your files. Sealwork solves it with cryptography.</p>
        </motion.div>
        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {[
            { icon: UserX, t: 'The client walks away', d: 'Files sent first, invoice ignored, and the freelancer has nothing left to bargain with.', c: 'text-sky-300' },
            { icon: FileLock2, t: 'The freelancer ghosts', d: 'Paid upfront, then rubbish, or nothing at all. Clients are left with a chargeback fight.', c: 'text-gold-400' },
            { icon: Radar, t: 'The harvest', d: 'Anything encrypted with today’s keys can be stored now and decrypted later, once quantum computers break them.', c: 'text-violet-400' },
          ].map((x, i) => (
            <motion.div key={x.t} {...fade} transition={{ ...fade.transition, delay: i * 0.08 }}>
              <Card className="h-full p-7">
                <x.icon className={`h-7 w-7 ${x.c}`} strokeWidth={1.5} />
                <h3 className="mt-5 text-lg font-semibold">{x.t}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{x.d}</p>
              </Card>
            </motion.div>
          ))}
        </div>
      </section>
      )}

      {/* HOW */}
      {show('how') && (
      <section id="how" className="relative py-20">
        <div className="container">
          <motion.div {...fade} className="mx-auto max-w-2xl text-center">
            <Badge>How it works</Badge>
            <h2 className="mt-4 font-display text-4xl font-semibold tracking-tight sm:text-5xl">Payment <span className="text-gradient">is</span> the key.</h2>
            <p className="mt-4 text-lg text-muted-foreground">The work is locked with two key halves. Each one opens nothing alone.</p>
          </motion.div>
          <div className="relative mx-auto mt-16 max-w-4xl">
            <div className="absolute left-[27px] top-2 bottom-2 w-px bg-gradient-to-b from-gold-500/60 via-violet-400/40 to-jade-500/60 md:left-1/2" />
            {[
              { icon: Wallet, who: 'Client', t: 'Funds the escrow', d: 'Ada escrows fUSD or QOR for each milestone. Every party must hold an ML-DSA-87 signing key and an ML-KEM-1024 encryption key, both registered on QoreChain.', tag: 'createJob' },
              { icon: FileLock2, who: 'Freelancer', t: 'Delivers, sealed twice', d: 'Tunde’s browser encrypts the work with AES-256. Key half K1 is sealed with ML-KEM-1024 to Ada and the arbiter. K2 is only committed on chain. The receipt is signed with ML-DSA-87 and the contract verifies it.', tag: 'deliver · pqcVerify 0x0a01' },
              { icon: Lock, who: 'Client', t: 'Sees it, can’t open it', d: 'Ada can open K1 with her ML-KEM key, but without K2 the work stays shut. She accepts, asks for changes, or disputes, all within the review window.', tag: 'accept' },
              { icon: KeyRound, who: 'Freelancer', t: 'Paid = unlocked', d: 'Tunde claims the money by revealing K2, in the same transaction that lets Ada open the work. Silence past the window counts as acceptance.', tag: 'claim(K2)' },
              { icon: Gavel, who: 'Arbiter', t: 'Disputes, judged post-quantum', d: 'Tunde seals K2 to Ngozi, who opens the work and signs a split with ML-DSA-87. The contract checks her signature, refunds Ada’s share, and Tunde still needs K2 to collect his.', tag: 'rule · ML-DSA-87' },
            ].map((s, i) => (
              <motion.div key={s.t} {...fade} transition={{ ...fade.transition, delay: 0.05 }} className={`relative mb-10 flex gap-6 md:w-1/2 ${i % 2 ? 'md:ml-auto md:pl-12' : 'md:pr-12 md:flex-row-reverse md:text-right'}`}>
                <span className={`relative z-10 grid h-14 w-14 shrink-0 place-items-center rounded-2xl border border-white/10 bg-card shadow-xl md:absolute md:top-0 ${i % 2 ? 'md:-left-7' : 'md:-right-7'}`}><s.icon className="h-6 w-6 text-gold-400" strokeWidth={1.6} /></span>
                <div className="pt-1">
                  <div className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Step {i + 1} · {s.who}</div>
                  <h3 className="mt-1.5 text-xl font-semibold">{s.t}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.d}</p>
                  <code className="mt-3 inline-block rounded-md bg-white/5 px-2 py-1 font-mono text-[11px] text-gold-300">{s.tag}</code>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>
      )}

      {/* HARVEST */}
      {show('harvest') && (
      <HarvestDemo />
      )}

      {/* SECURITY */}
      {show('security') && (
      <section id="security" className="container py-20">
        <motion.div {...fade} className="max-w-2xl">
          <Badge variant="red">Try to break it</Badge>
          <h2 className="mt-4 font-display text-4xl font-semibold tracking-tight sm:text-5xl">We attacked it on the live network.</h2>
          <p className="mt-4 text-lg text-muted-foreground">Every one of these was sent to the deployed contract. Every one was refused, and for the right reason. <a href="#/qday" className="text-gold-400 hover:underline">Run the Q-Day attacks yourself →</a></p>
        </motion.div>
        <div className="mt-10 grid gap-3 md:grid-cols-2">
          {[
            ['A ruling whose signature says 100% but the call says 40%', 'BadSignature'],
            ['A ruling signed by the client, submitted by the arbiter', 'BadSignature'],
            ['The arbiter’s signature replayed on another job', 'BadState'],
            ['The client trying to rule in their own favour', 'NotParty'],
            ['The freelancer claiming a disputed milestone', 'BadState'],
            ['A stranger accepting someone else’s delivery', 'NotParty'],
            ['Claiming payment with a guessed key', 'WrongKey'],
            ['The client grabbing a dispute back before the arbiter’s deadline', 'TooEarly'],
            ['The freelancer claiming after the arbiter timed out', 'BadState'],
            ['Opening the work with everything public, after payment', 'AES-GCM fails'],
          ].map(([a, r], i) => (
            <motion.div key={a} {...fade} transition={{ ...fade.transition, delay: i * 0.04 }} className="flex items-center justify-between gap-4 rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-3.5">
              <span className="flex items-center gap-3 text-sm"><X className="h-4 w-4 shrink-0 text-red-400" />{a}</span>
              <code className="shrink-0 rounded-md bg-red-500/10 px-2 py-0.5 font-mono text-[11px] text-red-300">{r}</code>
            </motion.div>
          ))}
        </div>
        <motion.div {...fade} className="mt-6 text-sm text-muted-foreground">
          Full run with transaction links: <a className="text-gold-400 hover:underline" href="https://github.com/Gbangbolaoluwagbemiga/sealwork/blob/main/e2e-report.md" target="_blank" rel="noreferrer">e2e-report.md</a> · contract <a className="hex text-gold-400 hover:underline" href={addrUrl(ADDRESS)} target="_blank" rel="noreferrer">{short(ADDRESS)}</a>
        </motion.div>
      </section>
      )}

      {/* PRIMITIVES */}
      {show('primitives') && (
      <section className="container py-20">
        <motion.div {...fade} className="mx-auto max-w-2xl text-center">
          <Badge variant="violet">Under the hood</Badge>
          <h2 className="mt-4 font-display text-4xl font-semibold tracking-tight sm:text-5xl">Built on QoreChain’s post-quantum stack.</h2>
        </motion.div>
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { t: 'ML-KEM-1024', d: 'FIPS 203 key encapsulation (QoreSeal, hybrid with X25519) seals K1 to the client and the arbiter, and K2 to the arbiter in a dispute.', icon: Lock },
            { t: 'ML-DSA-87', d: 'FIPS 204 signatures on every promise: key binding, delivery receipts and rulings, verified by the pqcVerify precompile at 0x0a01.', icon: PenLine },
            { t: 'On-chain key status', d: 'The contract reads each signer’s registered key from pqcKeyStatus (0x0a02) and requires proof of possession. No key, no deal.', icon: ScanLine },
            { t: 'KEM key registry', d: 'Encryption keys are published in QoreChain’s KEM registry and bound in the contract by an ML-DSA-87 signature. The app checks the two match.', icon: KeyRound },
            { t: 'Scoped EVM windows', d: 'Each account opens a hybrid-signed EVM authorisation window scoped to the Sealwork contract, so a stolen classical key alone can’t spend.', icon: ShieldCheck },
            { t: 'Client-side only', d: 'Sealing, opening and AES-256-GCM all happen in your browser. The chain only ever sees ciphertext, hashes and signatures.', icon: Terminal },
          ].map((x, i) => (
            <motion.div key={x.t} {...fade} transition={{ ...fade.transition, delay: i * 0.05 }}>
              <Card className="group h-full p-6 transition hover:border-gold-500/30">
                <x.icon className="h-6 w-6 text-gold-400 transition group-hover:scale-110" strokeWidth={1.6} />
                <h3 className="mt-4 font-mono text-base font-semibold">{x.t}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{x.d}</p>
              </Card>
            </motion.div>
          ))}
        </div>
      </section>
      )}

      {/* COMPARISON */}
      {show('compare') && (
      <section className="container py-20">
        <motion.div {...fade} className="max-w-2xl">
          <Badge variant="jade">Why Sealwork</Badge>
          <h2 className="mt-4 font-display text-4xl font-semibold tracking-tight">Not another escrow.</h2>
        </motion.div>
        <motion.div {...fade} className="mt-10 overflow-x-auto rounded-2xl border border-white/[0.08]">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-white/[0.03] text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr><th className="px-5 py-4 font-medium" /><th className="px-5 py-4 font-medium">Freelance platform</th><th className="px-5 py-4 font-medium">Plain crypto escrow</th><th className="px-5 py-4 font-semibold text-gold-400">Sealwork</th></tr>
            </thead>
            <tbody>
              {[
                ['Client can’t take the files without paying', false, false, true],
                ['Freelancer can’t take the money without delivering', true, 'partly', true],
                ['Nobody in the middle reads your work', false, true, true],
                ['Delivery receipt survives a quantum break', false, false, true],
                ['Files safe from harvest-now-decrypt-later', false, false, true],
                ['Fees', '10–20%', 'gas', 'gas'],
              ].map(([k, ...v]) => (
                <tr key={k} className="border-t border-white/[0.06]">
                  <td className="px-5 py-4 text-zinc-300">{k}</td>
                  {v.map((x, i) => <td key={i} className={`px-5 py-4 ${i === 2 ? 'bg-gold-500/[0.04]' : ''}`}>{x === true ? <Check className="h-5 w-5 text-jade-400" /> : x === false ? <X className="h-5 w-5 text-zinc-600" /> : <span className="text-muted-foreground">{x}</span>}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </motion.div>
      </section>
      )}

      {/* FAQ */}
      {show('faq') && (
      <section id="faq" className="container max-w-3xl py-20">
        {!cfg && <motion.h2 {...fade} className="font-display text-4xl font-semibold tracking-tight">Questions</motion.h2>}
        <Accordion type="single" collapsible className={cfg ? '' : 'mt-8'}>
          {[
            ['What stops the freelancer revealing a wrong K2?', 'The contract only pays if keccak256(K2) matches the commitment made at delivery. A guessed or wrong key is refused with WrongKey, which we tested on the live network.'],
            ['How can the client judge work they can’t open?', 'Each delivery carries a public preview the freelancer signs with the receipt: a small watermarked thumbnail, or the first lines of text, plus the file name, size and a note. Enough to judge it, not enough to use it. When the work unlocks, the app checks it against that signed preview.'],
            ['What if the freelancer delivers garbage?', 'The client can ask for changes or dispute within the review window. The arbiter receives K2 sealed to their own ML-KEM key, opens the actual work and rules. The ruling is signed with ML-DSA-87 and verified by the contract.'],
            ['Can the arbiter cheat?', 'The arbiter can split the money but never take it, and every ruling is signed with ML-DSA-87 and checked on chain. The real trust is in a dispute: once the freelancer seals K2 to the arbiter, a dishonest arbiter could leak the work. So the freelancer delivers only against an arbiter they accept. On mainnet that becomes an arbiter both sides sign for, or a panel.'],
            ['What if the arbiter never rules?', 'The arbiter has two review windows. After that the client can take the milestone back in full, and the work stays sealed because K2 was never revealed. Nobody ends up with both the money and the work.'],
            ['What if the client just goes silent?', 'Once the review window passes, silence counts as acceptance and the freelancer can claim, which also unlocks the work for the client.'],
            ['Why is this "post-quantum"?', 'The key halves are protected with ML-KEM-1024 and every promise is signed with ML-DSA-87, both NIST standards built to resist quantum attacks. The encrypted work can sit in a public log for decades and stay closed.'],
            ['Does Sealwork see my files?', 'No. There is no server. Your browser seals and opens everything. The chain stores only ciphertext, hashes and signatures.'],
            ['Can I try it without a wallet?', 'Yes. Use the demo personas, Ada (client), Tunde (designer) and Ngozi (arbiter), shared testnet accounts you can switch between in the top bar. With QoreX, you use your own post-quantum keys.'],
          ].map(([q, a]) => (
            <AccordionItem key={q} value={q}><AccordionTrigger>{q}</AccordionTrigger><AccordionContent>{a}</AccordionContent></AccordionItem>
          ))}
        </Accordion>
      </section>
      )}

      {/* CTA */}
      {show('cta') && (
      <section className="container py-16">
        <motion.div {...fade}>
          <Card className="glow relative overflow-hidden p-10 text-center sm:p-16">
            <div className="grid-bg absolute inset-0 opacity-60" />
            <div className="relative">
              <h2 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">See it unlock.</h2>
              <p className="mx-auto mt-4 max-w-lg text-muted-foreground">Fund a job as Ada, deliver as Tunde, rule as Ngozi. Every step is a real transaction on QoreChain.</p>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                {W ? <Button size="lg" onClick={() => go('/board')}><Briefcase /> Browse open jobs</Button> : <Button size="lg" onClick={() => start('client')}><Sparkles /> Start the demo</Button>}
                <Button size="lg" variant="secondary" asChild><a href="https://github.com/Gbangbolaoluwagbemiga/sealwork" target="_blank" rel="noreferrer"><Github /> Read the code</a></Button>
              </div>
            </div>
          </Card>
        </motion.div>
      </section>
      )}
      </div>
    </>
  );
}

function HarvestDemo() {
  const [lines, setLines] = useState([]);
  const [running, setRunning] = useState(false);
  const run = async () => {
    setRunning(true);
    setLines([]);
    const say = (t, k = 'muted') => setLines((l) => [...l, { t, k }]);
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    try {
      const pj = DEPLOY.proof;
      say(`$ harvest --contract ${short(ADDRESS)} --job ${pj.id}`, 'cmd');
      await sleep(400);
      const [{ milestoneEvents }, { tryWithoutK1 }] = await Promise.all([import('@/lib/chain.js'), import('@/core.js')]);
      const evs = await milestoneEvents(BigInt(pj.id), pj.milestone);
      const d = evs.findLast((e) => e.name === 'Delivered');
      const r = evs.findLast((e) => e.name === 'KeyReleased');
      say(`✓ ciphertext pulled from the public log: ${(d.args.ciphertext.length / 2 - 1).toLocaleString()} bytes`, 'ok');
      await sleep(350);
      say(`✓ K2 pulled from the payment tx: ${r.args.keyPart.slice(0, 18)}…`, 'ok');
      await sleep(350);
      say('… K1 is sealed with ML-KEM-1024. Trying without it…', 'muted');
      await sleep(600);
      const ok = await tryWithoutK1({ ciphertext: d.args.ciphertext, keyPart: r.args.keyPart, ctx: { jobId: pj.id, milestone: pj.milestone, version: Number(d.args.version) } });
      say(ok ? '✗ decrypted. This would be a bug.' : '✗ AES-256-GCM authentication failed. The work stays closed.', ok ? 'bad' : 'bad');
      await sleep(250);
      say(`Delivery ${d.transactionHash.slice(0, 12)}… · payment ${r.transactionHash.slice(0, 12)}…`, 'link');
    } catch (e) { say(`error: ${e.message}`, 'bad'); }
    setRunning(false);
  };
  return (
    <section className="container py-20">
      <div className="grid items-center gap-10 lg:grid-cols-2">
        <motion.div {...fade}>
          <Badge variant="violet">Harvest now, decrypt never</Badge>
          <h2 className="mt-4 font-display text-4xl font-semibold tracking-tight sm:text-5xl">Be the attacker.</h2>
          <p className="mt-4 text-lg text-muted-foreground">The encrypted work lives in a public event log, exactly what a quantum adversary would harvest. After payment, K2 is public too. Run the attack against a real paid delivery on the testnet.</p>
          <Button className="mt-8" size="lg" variant="secondary" onClick={run} disabled={running}><Radar /> {running ? 'Attacking…' : 'Run the harvest attack'}</Button>
        </motion.div>
        <motion.div {...fade}>
          <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#07080b] shadow-2xl">
            <div className="flex items-center gap-1.5 border-b border-white/[0.06] px-4 py-3"><span className="h-3 w-3 rounded-full bg-red-500/70" /><span className="h-3 w-3 rounded-full bg-yellow-500/70" /><span className="h-3 w-3 rounded-full bg-green-500/70" /><span className="ml-3 font-mono text-xs text-muted-foreground">attacker@q-day</span></div>
            <div className="min-h-[240px] space-y-2 p-5 font-mono text-[13px]">
              {lines.length === 0 && <div className="text-muted-foreground">Press “Run the harvest attack”.<span className="ml-1 inline-block h-4 w-2 animate-pulse bg-gold-500/70 align-middle" /></div>}
              {lines.map((l, i) => (
                <motion.div key={i} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} className={{ cmd: 'text-gold-300', ok: 'text-zinc-300', muted: 'text-muted-foreground', bad: 'font-semibold text-red-400', link: 'text-xs text-muted-foreground' }[l.k]}>{l.t}</motion.div>
              ))}
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
