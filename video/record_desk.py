# Desktop walkthrough on the LIVE site, driven like a person: a visible cursor glides to each control, typing is
# human-paced, and every signature and transaction is approved in the wallet sheet. Ada and Tunde each get their own
# browser window (Tunde's opens mid-demo). Real QoreChain testnet transactions throughout.
#   CHROME=<chrome-headless-shell> <venv>/bin/python video/record_desk.py
import json, os, re, sys, time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.abspath(__file__))
B = f'{ROOT}/build/desk'; os.makedirs(B, exist_ok=True)
DUR = json.load(open(f'{ROOT}/build/durations.json'))
SITE = os.environ.get('SITE', 'https://sealwork-pq.vercel.app')
EXE = os.environ.get('CHROME')
ASSET = f'{ROOT}/assets/brandkit.png'
VW, VH = 1440, 810

INIT = """
(() => {
  const css = `html{scroll-behavior:smooth} ::-webkit-scrollbar{display:none}
  #__cur{position:fixed;left:0;top:0;width:26px;height:26px;z-index:2147483647;pointer-events:none;transition:transform var(--t,600ms) cubic-bezier(.45,.05,.2,1);will-change:transform}
  .__rip{position:fixed;width:40px;height:40px;margin:-20px 0 0 -20px;border-radius:50%;border:2px solid rgba(242,181,68,.95);background:rgba(242,181,68,.25);z-index:2147483646;pointer-events:none;animation:__rip .55s ease-out forwards}
  @keyframes __rip{from{transform:scale(.4);opacity:1}to{transform:scale(1.6);opacity:0}}`;
  const boot = () => {
    if (document.getElementById('__cur')) return;
    const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s);
    const c = document.createElement('div'); c.id = '__cur';
    c.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24"><path d="M4 2.5 L4 19.5 L8.6 15.4 L11.4 21.6 L14.3 20.3 L11.6 14.2 L17.8 14.2 Z" fill="#fff" stroke="#111" stroke-width="1.3" stroke-linejoin="round"/></svg>';
    document.documentElement.appendChild(c);
    const p = window.__curPos || { x: innerWidth * 0.62, y: innerHeight * 0.55 };
    c.style.setProperty('--t', '0ms'); c.style.transform = `translate(${p.x}px,${p.y}px)`;
  };
  window.__cur = (x, y, ms) => { const c = document.getElementById('__cur'); if (!c) return; c.style.setProperty('--t', ms + 'ms'); c.style.transform = `translate(${x}px,${y}px)`; window.__curPos = { x, y }; };
  addEventListener('pointerdown', (e) => { const r = document.createElement('div'); r.className = '__rip'; r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px'; document.documentElement.appendChild(r); setTimeout(() => r.remove(), 600); }, true);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
"""

class Director:
    def __init__(self): self.cur = None; self.scenes = {}
    def scene(self, sid, w):
        self.end()
        w.pulse(); self.cur = (sid, w); w.scenes[sid] = {'start': w.now(), 'cuts': []}; print('scene', sid, w.name, flush=True)
    def end(self, pad=True):
        if not self.cur: return
        sid, w = self.cur; sc = w.scenes[sid]
        if pad:
            need = DUR.get(sid, 3) + 0.7 - ((w.now() - sc['start']) - sum(b - a for a, b in sc['cuts']))
            if need > 0: time.sleep(need)
        sc['end'] = w.now(); self.cur = None
D = Director()

class Win:
    def __init__(self, browser, name, viewport, zoom=None):
        self.name = name; self.scenes = {}; self.pulses = []
        self.ctx = browser.new_context(viewport=viewport, device_scale_factor=1, record_video_dir=f'{B}/{name}', record_video_size=viewport, accept_downloads=True)
        self.ctx.add_init_script(INIT)
        if zoom: self.ctx.add_init_script(f"document.addEventListener('DOMContentLoaded', () => {{ document.documentElement.style.zoom = '{zoom}'; }})")
        self.p = self.ctx.new_page(); self.p.set_default_timeout(30000); self.t0 = time.time(); self.stale = set(); self.mx, self.my = viewport['width'] * 0.62, viewport['height'] * 0.55
    def now(self): return time.time() - self.t0
    def pulse(self):
        self.p.evaluate("(() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:0;top:0;width:6px;height:6px;background:#ff00ff;z-index:2147483647;pointer-events:none'; document.documentElement.appendChild(d); setTimeout(() => d.remove(), 450); })()")
        self.pulses.append(self.now()); time.sleep(0.5)
    def cut_wait(self, cond, timeout=240, head=0.9, tail=1.0):
        a = self.now(); t = time.time()
        while time.time() - t < timeout:
            try:
                if cond(): break
            except SystemExit: raise
            except Exception: pass
            time.sleep(0.35)
        else: raise TimeoutError(f'{self.name}: wait timed out in {D.cur and D.cur[0]}')
        b = self.now()
        if D.cur and b - a > head + tail + 0.4: self.scenes[D.cur[0]]['cuts'].append((a + head, b - tail))
    def mark(self): self.stale = set(self.p.locator('[data-sonner-toast]').all_inner_texts())
    def toast(self, pattern, timeout=240):
        def ok():
            txt = ' | '.join(t for t in self.p.locator('[data-sonner-toast]').all_inner_texts() if t not in self.stale)
            if re.search(r"didn’t go through|Could not|failed|rejected", txt): raise SystemExit(f'error toast in {self.name}: {txt}')
            return re.search(pattern, txt)
        self.cut_wait(ok, timeout)
    # ---- human-like input
    def glide(self, x, y, ms=None):
        dist = ((x - self.mx) ** 2 + (y - self.my) ** 2) ** 0.5
        ms = ms or int(min(900, 280 + dist * 0.55))
        self.p.evaluate(f'window.__cur && window.__cur({x}, {y}, {ms})'); self.p.mouse.move(x, y, steps=max(4, ms // 40))
        time.sleep(ms / 1000 + 0.12); self.mx, self.my = x, y
    def reveal(self, sel, block='center'):
        self.p.locator(sel).first.evaluate(f"e => e.scrollIntoView({{behavior:'smooth', block:'{block}'}})"); time.sleep(0.85)
    def point(self, sel, scroll=True):
        loc = self.p.locator(sel).first
        if scroll: self.reveal(sel)
        bb = loc.bounding_box()
        x, y = bb['x'] + bb['width'] * 0.5, bb['y'] + bb['height'] * 0.5
        self.glide(x, y); return x, y
    def click(self, sel, scroll=True):
        x, y = self.point(sel, scroll); time.sleep(0.12); self.p.mouse.click(x, y); time.sleep(0.45)
    def type(self, sel, text, delay=55):
        self.click(sel); self.p.keyboard.type(text, delay=delay); time.sleep(0.35)
    def scroll(self, dy, wait=1.0):
        self.p.evaluate(f"window.scrollBy({{top:{dy}, behavior:'smooth'}})"); time.sleep(wait)
    def approve(self, read=1.3):
        self.cut_wait(lambda: self.p.locator('[data-wallet-sheet]').count() > 0, 60, head=0.2, tail=0.2)
        time.sleep(read)  # let the viewer read what is being signed
        self.click('[data-act=wallet-approve]', scroll=False)
    def close(self):
        vid = self.p.video; self.p.close(); self.ctx.close(); os.replace(vid.path(), f'{B}/{self.name}.webm')
        json.dump({'scenes': self.scenes, 'pulses': self.pulses}, open(f'{B}/{self.name}.json', 'w'), indent=1)

with sync_playwright() as pw:
    br = pw.chromium.launch(**({'executable_path': EXE} if EXE else {}), args=['--hide-scrollbars'])
    only = os.environ.get('ONLY', '')
    # ------------------------------------------------ landing, full screen
    if only in ('', 'landing') and not os.environ.get('SKIP_LANDING'):
        L = Win(br, 'landing', {'width': 1920, 'height': 1080}, zoom='1.25')
        L.p.goto(SITE + '/'); L.p.wait_for_selector('h1'); time.sleep(1.2)
        D.scene('L01', L); time.sleep(1.2); L.glide(760, 560, 900); time.sleep(1.5)
        D.scene('L02', L); L.reveal('text=Somebody always has to go first', 'start'); time.sleep(2.5); L.scroll(380, 1.5)
        D.scene('L03', L); L.reveal('text=Payment is the key', 'start'); time.sleep(3); L.scroll(520, 2); L.scroll(520, 2)
        D.end(); L.pulse(); L.close()
        if only == 'landing': br.close(); sys.exit(0)
    # ------------------------------------------------ Ada's window
    A = Win(br, 'ada', {'width': VW, 'height': VH})
    T = None
    try:
        A.p.goto(SITE + '/#/app'); A.p.wait_for_selector('text=Enter as Ada'); time.sleep(1)
        D.scene('L04', A); time.sleep(1.5); A.point('button:has-text("Enter as Ada")'); time.sleep(0.6)
        A.mark(); A.click('button:has-text("Enter as Ada")', scroll=False); A.toast('You are now Ada'); time.sleep(1.8)
        A.scroll(300, 1.2); A.scroll(-300, 1)

        D.scene('L05', A); A.click('header a:has-text("Post a job")', scroll=False); A.p.wait_for_selector('text=Brief Autopilot'); time.sleep(1)
        A.type('input[placeholder^="e.g. Logo"]', 'Logo and brand colours for my bakery in Lagos', 45)
        A.type('input[placeholder="Budget"]', '0.3', 110)
        A.mark(); A.click('[data-act=autopilot]'); A.toast('Draft ready', 90); time.sleep(0.8)
        A.reveal('text=Brief and acceptance criteria', 'start'); time.sleep(2.2)

        D.scene('L06', A); A.mark(); A.reveal('text=Arbiter (only steps in', 'start'); time.sleep(1.4)
        try: A.point('text=Ngozi', scroll=False)
        except Exception: pass
        time.sleep(1.2)
        A.reveal('text=Milestones', 'start'); time.sleep(1.2)
        A.click('button:has-text("Fund and post")'); A.approve(1.8); A.toast('posted to the job board'); A.cut_wait(lambda: '/job/' in A.p.url, 60)
        job = A.p.url.split('/job/')[1]; print('job', job, flush=True); time.sleep(1.5)

        # ------------------------------------------------ a new window for Tunde
        T = Win(br, 'tunde', {'width': VW, 'height': VH})
        T.p.goto(SITE + '/#/app'); T.p.wait_for_selector('text=Enter as Tunde'); time.sleep(0.8)
        D.scene('L07', T); time.sleep(1.2); T.mark(); T.click('button:has-text("Enter as Tunde")'); T.toast('You are now Tunde'); time.sleep(1.2)
        T.click('header a:has-text("Job board")', scroll=False); T.p.wait_for_selector(f'a[href="#/job/{job}"]', timeout=60000); time.sleep(1.2)
        T.point(f'a[href="#/job/{job}"]'); time.sleep(0.8); T.click(f'a[href="#/job/{job}"]', scroll=False); T.p.wait_for_selector('[data-act=apply]', timeout=60000); time.sleep(1.2)

        D.scene('L08', T); T.type('textarea', 'I design brand kits for Lagos food brands. I can deliver in two days.', 38)
        T.mark(); T.click('[data-act=apply]'); T.approve(2.2); T.approve(1.4); T.toast('Applied'); time.sleep(1.5)

        D.scene('L09', A); A.click('button:has-text("Refresh")'); A.p.wait_for_selector('[data-act=assign]', timeout=60000); time.sleep(0.8)
        A.reveal('[data-act=assign]'); time.sleep(1.5); A.mark(); A.click('[data-act=assign]', scroll=False); A.approve(1.4); A.toast('Freelancer assigned'); time.sleep(1.2)

        D.scene('L10', T); T.click('button:has-text("Refresh")'); T.p.wait_for_selector('text=Drop the work here', timeout=60000); time.sleep(0.8)
        T.point('text=Drop the work here'); time.sleep(0.5)
        with T.p.expect_file_chooser() as fc: T.click('text=Drop the work here', scroll=False)
        fc.value.set_files(ASSET); T.p.wait_for_selector('text=What the client sees before paying'); time.sleep(1)
        T.reveal('text=What the client sees before paying', 'start'); time.sleep(1.4)
        T.type('textarea', 'Three logo concepts and the final logo in AI, EPS, SVG, PNG and JPG, plus the palette PDF with HEX, RGB and CMYK values.', 34)
        T.mark(); T.click('[data-act=seal]'); T.approve(2.0); T.approve(1.4); T.toast('Delivered, sealed'); time.sleep(1.2)

        D.scene('L11', A); A.click('button:has-text("Refresh")'); A.p.wait_for_selector('text=Preview signed by the freelancer', timeout=60000); time.sleep(0.6)
        A.reveal('text=Preview signed by the freelancer', 'start'); A.cut_wait(lambda: A.p.locator('[data-act=preview-shot] >> text=signed').count() > 0, 60); time.sleep(1.2)
        A.click('[data-act=preview-shot]'); time.sleep(1.2)
        try: A.point('text=matches the signed hash', scroll=False)
        except Exception: pass
        time.sleep(2.6); A.p.keyboard.press('Escape'); time.sleep(0.8)

        D.scene('L11b', A); A.click('[data-act=preview-check]'); A.cut_wait(lambda: A.p.locator('text=Advisory only').count() > 0 or A.p.locator('text=unavailable').count() > 0, 90); time.sleep(1.2)
        A.reveal('text=Advisory only'); time.sleep(2.2)
        A.click('main button:has-text("Why is it locked?")'); time.sleep(3.0)

        D.scene('L12', A); A.reveal('main button:has-text("Accept")'); time.sleep(0.4)
        A.point('main button:has-text("Dispute")', scroll=False); time.sleep(0.7); A.point('main button:has-text("Ask for changes")', scroll=False); time.sleep(0.7)
        A.mark(); A.click('main button:has-text("Accept")', scroll=False); A.approve(1.3); A.toast('Accepted'); time.sleep(1)

        D.scene('L13', T); T.click('button:has-text("Refresh")'); T.p.wait_for_selector('button:has-text("and unlock the work")', timeout=60000); time.sleep(0.6)
        T.mark(); T.click('button:has-text("and unlock the work")'); T.approve(1.4); T.toast(r'Paid'); time.sleep(1.2)

        D.scene('L14', A); A.click('button:has-text("Refresh")'); A.p.wait_for_selector('button:has-text("Open the delivered work")', timeout=60000); time.sleep(0.6)
        A.click('button:has-text("Open the delivered work")'); A.cut_wait(lambda: A.p.locator('text=Unlocked').count() > 0, 60); time.sleep(1.6)
        A.point('text=Matches the preview the freelancer signed', scroll=False); time.sleep(1.8)
        A.point('[role=dialog] img', scroll=False); time.sleep(2.0)
        A.click('[role=dialog] a[download]', scroll=False); time.sleep(2.0)

        D.scene('L14b', A); A.p.keyboard.press('Escape'); time.sleep(0.8)
        A.reveal('[data-star="5"]'); time.sleep(1.0)
        A.click('[data-star="5"]', scroll=False); time.sleep(0.5)
        A.type('textarea[maxlength="280"]', 'Lovely brand kit, delivered early. Would hire again.', 34)
        A.type('[data-act=private-note]', 'Between us: the first concept was rushed. Ask more questions up front next time.', 30)
        A.mark(); A.click('[data-act=rate]', scroll=False); A.approve(1.6)
        A.cut_wait(lambda: A.p.locator('text=verified in your browser').count() > 0, 90); time.sleep(0.6)
        A.reveal('text=verified in your browser'); time.sleep(1.6)

        D.scene('L14c', T); T.click('button:has-text("Refresh")'); T.cut_wait(lambda: T.p.locator('[data-act=read-note]').count() > 0, 60); time.sleep(0.4)
        T.reveal('[data-act=read-note]'); time.sleep(1.2); T.click('[data-act=read-note]', scroll=False)
        T.cut_wait(lambda: T.p.locator('text=opened with your ML-KEM-1024 key').count() > 0, 30); time.sleep(3.0)

        D.scene('L15', A); time.sleep(0.4)
        A.click('header a:has-text("Q-Day test")', scroll=False); A.p.wait_for_selector('[data-act=qday-run]'); time.sleep(1.2)
        A.click('[data-act=qday-run]'); A.cut_wait(lambda: A.p.locator('text=Refused').count() >= 2, 90, head=1.2, tail=0.4); A.scroll(320, 1.4)
        A.cut_wait(lambda: A.p.locator('text=Refused').count() >= 5, 90, head=0.6, tail=0.6); A.scroll(380, 1.4); A.scroll(380, 1.4)
        D.end(); A.pulse()
    except BaseException:
        import traceback; traceback.print_exc(); sys.stdout.flush(); raise
    finally:
        A.close()
        if T: T.pulse(); T.close()
    br.close()
print('recorded')
