# Records the demo on the LIVE site: desktop for the opening, a phone-sized browser for the walkthrough.
# Every transaction is real (QoreChain testnet). Scene boundaries and long chain waits are logged as markers, so
# compose.py can trim the waiting and fit each scene to its voice line.
#   <venv>/bin/python video/record.py
import json, os, sys, time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.abspath(__file__))
B = f'{ROOT}/build/rec'; os.makedirs(B, exist_ok=True)
DUR = json.load(open(f'{ROOT}/build/durations.json'))
SITE = os.environ.get('SITE', 'https://sealwork-pq.vercel.app')
EXE = os.environ.get('CHROME')
LOGO = f'{os.path.dirname(ROOT)}/docs/../video/assets/logo.png'
SHOT = os.path.expanduser('~/Projects/sealwork/video/assets')

TAP_JS = """
addEventListener('pointerdown', e => {
  const d = document.createElement('div');
  d.style.cssText = `position:fixed;left:${e.clientX-24}px;top:${e.clientY-24}px;width:48px;height:48px;border-radius:50%;background:rgba(242,181,68,.30);border:2px solid rgba(242,181,68,.95);z-index:2147483647;pointer-events:none;transition:transform .5s ease,opacity .5s ease;transform:scale(.5)`;
  document.documentElement.appendChild(d);
  requestAnimationFrame(() => { d.style.transform = 'scale(1.35)'; d.style.opacity = '0'; });
  setTimeout(() => d.remove(), 600);
}, true);
window.__toasts = [];
new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) { if (n.nodeType === 1) { const t = n.matches?.('[data-sonner-toast]') ? [n] : [...(n.querySelectorAll?.('[data-sonner-toast]') || [])]; t.forEach((el) => setTimeout(() => window.__toasts.push(el.innerText), 150)); } } }).observe(document.documentElement, { childList: true, subtree: true });
document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = 'html{scroll-behavior:smooth} ::-webkit-scrollbar{display:none}'; document.head.appendChild(s); });
"""

class Rec:
    def __init__(self, page, name):
        self.p, self.name, self.t0, self.scenes, self.cur = page, name, time.time(), {}, None
    def now(self): return time.time() - self.t0
    def pulse(self):
        # a 6x6 magenta mark in the corner (hidden by the phone bezel) lets compose.py map wall time to video time
        self.pulses = getattr(self, 'pulses', [])
        self.p.evaluate("(() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:0;top:0;width:6px;height:6px;background:#ff00ff;z-index:2147483647;pointer-events:none'; document.documentElement.appendChild(d); setTimeout(() => d.remove(), 450); })()")
        self.pulses.append(self.now()); time.sleep(0.5)
    def scene(self, sid):
        self.end()
        self.pulse()
        self.cur = sid; self.scenes[sid] = {'start': self.now(), 'cuts': []}; print('scene', sid, flush=True)
    def end(self, pad=True):
        if not self.cur: return
        sc = self.scenes[self.cur]
        if pad:  # live UI on screen for at least the voice line
            cut = sum(b - a for a, b in sc['cuts'])
            need = DUR.get(self.cur, 3) + 0.7 - ((self.now() - sc['start']) - cut)
            if need > 0: time.sleep(need)
        sc['end'] = self.now(); self.cur = None
    def wait(self, cond, timeout=240, head=0.9, tail=1.1, poll=0.4):
        a = self.now(); t = time.time()
        while time.time() - t < timeout:
            try:
                if cond(): break
            except Exception: pass
            time.sleep(poll)
        else: raise TimeoutError(f'wait timed out in {self.cur}')
        b = self.now()
        if b - a > head + tail + 0.4: self.scenes[self.cur]['cuts'].append((a + head, b - tail))
    def toast(self, pattern, timeout=240):
        import re
        stale = getattr(self, 'stale', set())
        def ok():
            txt = ' | '.join(t for t in self.p.locator('[data-sonner-toast]').all_inner_texts() if t not in stale)
            if re.search(r"didn’t go through|Could not|failed", txt): raise SystemExit(f'error toast in {self.cur}: {txt}')
            return re.search(pattern, txt)
        self.wait(ok, timeout)
    def clear_toasts(self): self.stale = set(self.p.locator('[data-sonner-toast]').all_inner_texts())  # ignore toasts already showing
    def attempt(self, fn, tries=3):
        # a flaky RPC call shouldn't sink the take: retry, and cut the failed attempt out of the video
        for i in range(tries):
            a = self.now()
            try: return fn()
            except (SystemExit, TimeoutError) as e:
                if i == tries - 1: raise
                print('retrying', self.cur, e, flush=True); time.sleep(3); self.scenes[self.cur]['cuts'].append((a, self.now()))
    def show(self, sel, block='center'):
        self.p.locator(sel).first.evaluate(f"e => e.scrollIntoView({{behavior:'smooth', block:'{block}'}})"); time.sleep(0.9)
    def tap(self, sel, scroll=True):
        if scroll: self.show(sel)
        self.p.locator(sel).first.click(); time.sleep(0.5)
    def type(self, sel, text, delay=48):
        self.tap(sel); self.p.locator(sel).first.press_sequentially(text, delay=delay); time.sleep(0.4)
    def scroll(self, y, wait=1.0): self.p.evaluate(f"window.scrollBy({{top:{y}, behavior:'smooth'}})"); time.sleep(wait)
    def persona(self, who):
        self.clear_toasts(); self.p.evaluate("window.scrollTo({top:0, behavior:'smooth'})"); time.sleep(0.6)
        self.tap(f'header button:has-text("{who}")', scroll=False); self.toast(f'You are now {who}'); time.sleep(1.2)

def launch(p, **kw):
    return p.chromium.launch(**({'executable_path': EXE} if EXE else {}), args=['--hide-scrollbars'], **kw)

with sync_playwright() as pw:
    browser = launch(pw)
    # ---------------------------------------------------------------- desktop opening
    ctx = browser.new_context(viewport={'width': 1920, 'height': 1080}, device_scale_factor=1, record_video_dir=f'{B}/desk', record_video_size={'width': 1920, 'height': 1080})
    ctx.add_init_script(TAP_JS)
    ctx.add_init_script("document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.zoom = '1.25'; })")  # full-screen feel: hero fills the frame
    pg = ctx.new_page(); r = Rec(pg, 'desk')
    pg.goto(SITE + '/'); pg.wait_for_selector('h1'); time.sleep(1.0)
    r.scene('L01'); time.sleep(1)
    r.scene('L02'); r.show('text=Somebody always has to go first', 'start'); time.sleep(2.5); r.scroll(380, 1.5)
    r.scene('L03'); r.show('text=Payment is the key', 'start'); time.sleep(3); r.scroll(520, 2); r.scroll(520, 2)
    r.end(); r.pulse()
    json.dump({'scenes': r.scenes, 'pulses': r.pulses}, open(f'{B}/desk.json', 'w'), indent=1)
    vid = pg.video; pg.close(); ctx.close(); os.replace(vid.path(), f'{B}/desk.webm')
    if os.environ.get('ONLY') == 'desk': browser.close(); sys.exit(0)
    if os.environ.get('ONLY') == 'qday':  # re-record just the Q-Day scene as its own clip
        ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=1, is_mobile=True, has_touch=True, record_video_dir=f'{B}/qday', record_video_size={'width': 390, 'height': 844})
        ctx.add_init_script(TAP_JS)
        pg = ctx.new_page(); r = Rec(pg, 'qday')
        pg.goto(SITE + '/#/qday'); pg.wait_for_selector('[data-act=qday-run]'); time.sleep(1.5)
        r.scene('L14'); time.sleep(1.5); r.tap('[data-act=qday-run]')
        r.wait(lambda: pg.locator('text=Refused').count() >= 2, 90, head=1.2, tail=0.4); r.scroll(330, 1.4)
        r.wait(lambda: pg.locator('text=Refused').count() >= 5, 90, head=0.6, tail=0.6); r.scroll(420, 1.4); r.scroll(420, 1.4)
        r.end(); r.pulse()
        json.dump({'scenes': r.scenes, 'pulses': r.pulses}, open(f'{B}/qday.json', 'w'), indent=1)
        vid = pg.video; pg.close(); ctx.close(); os.replace(vid.path(), f'{B}/qday.webm'); browser.close(); sys.exit(0)

    # ---------------------------------------------------------------- phone walkthrough
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=1, is_mobile=True, has_touch=True, record_video_dir=f'{B}/phone', record_video_size={'width': 390, 'height': 844})
    ctx.add_init_script(TAP_JS)
    pg = ctx.new_page(); r = Rec(pg, 'phone')
    try:
        pg.goto(SITE + '/#/app'); pg.wait_for_selector('text=Enter as Ada'); time.sleep(0.8)
        r.scene('L04'); time.sleep(1.2); r.show('text=Enter as Ada'); time.sleep(0.8)
        r.clear_toasts(); r.tap('button:has-text("Enter as Ada")', scroll=False); r.toast('You are now Ada'); time.sleep(1.5); r.scroll(260, 1.2); r.scroll(-260, 1)

        r.scene('L05'); r.clear_toasts(); r.tap('main button:has-text("Post a job")'); pg.wait_for_selector('text=Brief Autopilot'); time.sleep(1)
        r.type('input[placeholder^="e.g. Logo"]', 'Logo and brand colours for my bakery in Lagos', 40)
        r.type('input[placeholder="Budget"]', '0.3', 90)
        r.clear_toasts(); r.tap('[data-act=autopilot]'); r.toast('Draft ready', 90); time.sleep(0.8)
        r.show('text=Brief and acceptance criteria', 'start'); time.sleep(2.2)

        r.scene('L06'); r.clear_toasts(); r.show('text=Who does it?', 'start'); time.sleep(1.5)
        r.show('text=Arbiter (only steps in', 'start'); time.sleep(2); r.show('text=Milestones', 'start'); time.sleep(1.8)
        r.attempt(lambda: (r.clear_toasts(), r.tap('button:has-text("Fund and post")'), r.toast('posted to the job board'))); r.wait(lambda: '/job/' in pg.url, 60)
        job = pg.url.split('/job/')[1]; print('job', job, flush=True); time.sleep(1.2)

        r.scene('L07'); r.persona('Tunde')
        r.tap('header button[aria-label=Menu]', scroll=False); time.sleep(0.6); r.tap('header nav >> nth=1 >> a:has-text("Job board")', scroll=False)
        pg.wait_for_selector(f'a[href="#/job/{job}"]', timeout=60000); time.sleep(1.2)
        r.tap(f'a[href="#/job/{job}"]'); pg.wait_for_selector('[data-act=apply]', timeout=60000); time.sleep(1)
        r.type('textarea', 'I design brand kits for Lagos food brands. I can deliver in two days.', 32)
        r.attempt(lambda: (r.clear_toasts(), r.tap('[data-act=apply]'), r.toast('Applied'))); time.sleep(1.5)

        r.scene('L08'); r.persona('Ada'); pg.wait_for_selector('[data-act=assign]', timeout=60000)
        r.show('[data-act=assign]'); time.sleep(1.2); r.attempt(lambda: (r.clear_toasts(), r.tap('[data-act=assign]'), r.toast('Freelancer assigned'))); time.sleep(1.2)

        r.scene('L09'); r.persona('Tunde'); pg.wait_for_selector('input[data-act=deliver]', state='attached', timeout=60000)
        def deliver():
            r.show('text=Drop the work here'); time.sleep(0.8)
            with pg.expect_file_chooser() as fc: r.tap('text=Drop the work here', scroll=False)
            fc.value.set_files(f'{SHOT}/brandkit.png'); pg.wait_for_selector('text=What the client sees before paying'); time.sleep(1)
            r.show('text=What the client sees before paying', 'start'); time.sleep(1.5)
            r.type('textarea', 'Logo lockup and palette. SVG, PNG and palette PDF inside.', 30)
            r.clear_toasts(); r.tap('[data-act=seal]'); r.toast('Delivered, sealed')
        r.attempt(deliver); time.sleep(1.2)

        r.scene('L10'); r.persona('Ada'); pg.wait_for_selector('text=Preview signed by the freelancer', timeout=60000)
        r.show('text=Preview signed by the freelancer', 'start'); time.sleep(1.6)
        r.tap('[data-act=preview-check]'); r.wait(lambda: pg.locator('text=Advisory only').count() > 0 or pg.locator('text=unavailable').count() > 0, 90); time.sleep(1.5)
        r.show('text=Advisory only'); time.sleep(1.2)
        r.tap('button:has-text("Try to open it now")'); time.sleep(2.5)

        r.scene('L11'); r.attempt(lambda: (r.clear_toasts(), r.tap('main button:has-text("Accept")'), r.toast('Accepted'))); time.sleep(1)

        r.scene('L12'); r.persona('Tunde'); pg.wait_for_selector('button:has-text("and unlock the work")', timeout=60000)
        r.attempt(lambda: (r.clear_toasts(), r.tap('button:has-text("and unlock the work")'), r.toast(r'Paid'))); time.sleep(1.2)

        r.scene('L13'); r.persona('Ada'); pg.wait_for_selector('button:has-text("Open the delivered work")', timeout=60000)
        r.tap('button:has-text("Open the delivered work")'); r.wait(lambda: pg.locator('text=Unlocked').count() > 0, 60); time.sleep(2)

        r.scene('L14'); pg.keyboard.press('Escape'); time.sleep(0.6); r.clear_toasts()
        r.tap('header button[aria-label=Menu]', scroll=False); time.sleep(0.6); r.tap('header nav >> nth=1 >> a:has-text("Q-Day test")', scroll=False)
        pg.wait_for_selector('[data-act=qday-run]'); time.sleep(1.2); r.tap('[data-act=qday-run]')
        r.wait(lambda: pg.locator('text=Refused').count() >= 2, 60, head=1.2, tail=0.4); r.scroll(330, 1.4)
        r.wait(lambda: pg.locator('text=Refused').count() >= 5, 60, head=0.6, tail=0.6); r.scroll(420, 1.4); r.scroll(420, 1.4)
        r.end(); r.pulse()
    finally:
        json.dump({'scenes': r.scenes, 'pulses': getattr(r, 'pulses', [])}, open(f'{B}/phone.json', 'w'), indent=1)
        vid = pg.video; pg.close(); ctx.close(); os.replace(vid.path(), f'{B}/phone.webm')
    browser.close()
print('recorded')
