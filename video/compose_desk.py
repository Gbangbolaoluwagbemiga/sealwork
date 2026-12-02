# Desktop edition: the landing page full screen, then Ada's and Tunde's browser windows, captions under the window.
#   python3 video/voice.py          (re-run after dropping your own recordings into video/voice/<ID>.wav)
#   <venv>/bin/python video/compose.py
# Output: video/out/sealwork-demo.mp4 (1920x1080, 30 fps, exported at 1.25x speed)
import json, os, subprocess, html
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.abspath(__file__))
B = f'{ROOT}/build'; R = f'{B}/desk'; C = f'{B}/dcards'; S = f'{B}/dscenes'
for d in (C, S, f'{ROOT}/out'): os.makedirs(d, exist_ok=True)
SCRIPT = json.load(open(f'{ROOT}/script.json'))
LINES = {l['id']: l for l in SCRIPT['lines']}
DUR = json.load(open(f'{B}/durations.json'))
import struct

def sync_map(rec, video):
    # find the magenta corner pulses in the recording and map recorder wall time to video time through them
    w = 2
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', video, '-vf', f'crop={w}:{w}:1:1,scale=1:1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True, check=True).stdout
    fps = eval(subprocess.check_output(['ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=r_frame_rate', '-of', 'csv=p=0', video]).decode().strip())
    hits, prev = [], False
    for i in range(len(raw) // 3):
        r_, g, b_ = raw[3 * i:3 * i + 3]
        on = r_ > 200 and b_ > 200 and g < 80
        if on and not prev: hits.append(i / fps)
        prev = on
    pulses = rec['pulses']
    # pair each recorded pulse with the detected one nearest to where it should be; a pulse the screencast
    # dropped (an idle background window may skip that frame) is simply left out
    pairs, off, used = [], (hits[0] - pulses[0]) if hits else 0, set()
    for a in pulses:
        cand = [(abs(h - (a + off)), k, h) for k, h in enumerate(hits) if k not in used and abs(h - (a + off)) < 12]
        if not cand: print(f'{os.path.basename(video)}: pulse at {a:.1f}s not found, skipped'); continue
        _, k, h = min(cand); used.add(k); pairs.append((a, h)); off = h - a
    if len(pairs) < 2 or len(pairs) < len(pulses) - 1: raise SystemExit(f'{video}: found {len(hits)} sync pulses, expected {len(pulses)}')
    def f(t):
        for (a0, v0), (a1, v1) in zip(pairs, pairs[1:]):
            if t <= a1: return v0 + (t - a0) * (v1 - v0) / (a1 - a0)
        (a0, v0), (a1, v1) = pairs[-2], pairs[-1]
        return v1 + (t - a1) * (v1 - v0) / (a1 - a0)
    out = {}
    for k, sc in rec['scenes'].items():
        if 'end' not in sc: continue  # a scene the take didn't finish (re-recorded separately)
        out[k] = {'start': f(sc['start']), 'end': f(sc['end']), 'cuts': [(f(a), f(b)) for a, b in sc['cuts']]}
    print(f'{os.path.basename(video)}: {len(pairs)}/{len(pulses)} sync pulses, drift {pairs[-1][1] - pairs[-1][0]:+.1f}s by the end')
    return out

REC = {}; SRC = {}
for name in ('landing', 'ada', 'tunde'):
    m = sync_map(json.load(open(f'{R}/{name}.json')), f'{R}/{name}.webm'); REC.update(m); SRC.update({k: f'{R}/{name}.webm' for k in m})
# hand fixes where heavy in-browser crypto stalled a window's screencast and the linear sync drifts inside a scene:
# video/build/desk/fixes.json, e.g. {"L14b": {"end": 5.5, "nocuts": true}} (seconds added to the scene end)
FIX = json.load(open(f'{R}/fixes.json')) if os.path.exists(f'{R}/fixes.json') else {}
for k, fx in FIX.items():
    if k in REC:
        REC[k]['end'] += fx.get('end', 0); REC[k]['start'] += fx.get('start', 0)
        if fx.get('nocuts'): REC[k]['cuts'] = []
WIN = {l['id']: l.get('win') for l in SCRIPT['lines']}
EXE = os.environ.get('CHROME')
SPEED = 1.25
LEAD = 0.25
WX, WY, WW, WH, TB = 200, 24, 1520, 855, 46   # window content 1520x855 (1440x810 scaled), title bar 46 px

FONTS = '<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">'
LOGO = '<div style="display:flex;align-items:center;gap:14px"><div style="width:52px;height:52px;border-radius:50%;background:#16181f;border:1px solid rgba(255,255,255,.12);display:grid;place-items:center"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#F2B544" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg></div><div style="font:600 34px Fraunces;color:#fff">Sealwork</div></div>'
WHO_COLOR = {'Ada': '#7aa7ff', 'Tunde': '#F2B544', 'Q-Day': '#ff7a7a', 'The problem': '#ff9f7a', 'The idea': '#4fd1a5'}

def color(who): return next((c for k, c in WHO_COLOR.items() if who.startswith(k)), '#F2B544')

TITLES = {'ada': ('Ada · client', '#7aa7ff'), 'tunde': ('Tunde · freelancer', '#F2B544')}
def win_card(l):
    t, c = TITLES[WIN[l['id']]]; who = l['who']
    return f'''<html><head>{FONTS}</head><body style="margin:0;width:1920px;height:1080px;overflow:hidden;font-family:Inter;
    background:radial-gradient(1000px 700px at 80% 10%,rgba(242,181,68,.10),transparent 60%),radial-gradient(900px 700px at 0% 100%,rgba(139,92,246,.10),transparent 60%),#0b0c10">
    <div style="position:absolute;left:{WX}px;top:{WY}px;width:{WW}px;height:{WH + TB}px;border-radius:14px;background:#1d1f27;box-shadow:0 40px 120px rgba(0,0,0,.65),0 0 0 1px rgba(255,255,255,.08);overflow:hidden">
      <div style="height:{TB}px;display:flex;align-items:center;padding:0 18px;gap:9px;background:#22252e;border-bottom:1px solid rgba(255,255,255,.06)">
        <span style="width:13px;height:13px;border-radius:50%;background:#ff5f57"></span><span style="width:13px;height:13px;border-radius:50%;background:#febc2e"></span><span style="width:13px;height:13px;border-radius:50%;background:#28c840"></span>
        <div style="flex:1;display:flex;justify-content:center"><div style="display:flex;align-items:center;gap:10px;padding:6px 18px;border-radius:9px;background:#15171d;color:#c9ccd4;font:500 17px Inter"><span style="width:9px;height:9px;border-radius:50%;background:{c}"></span>{html.escape(t)} — sealwork-pq.vercel.app</div></div><span style="width:57px"></span>
      </div></div>
    <div style="position:absolute;left:{WX}px;top:{WY + TB + WH + 22}px;width:{WW}px;display:flex;align-items:flex-start;gap:20px">
      <div style="flex-shrink:0;display:inline-flex;align-items:center;gap:9px;padding:7px 16px;border-radius:999px;border:1px solid {color(who)}55;background:{color(who)}14;color:{color(who)};font:600 21px Inter;margin-top:2px"><span style="width:9px;height:9px;border-radius:50%;background:{color(who)}"></span>{html.escape(who)}</div>
      <div style="font:600 29px/1.32 Inter;color:#f1f1f4">{html.escape(l["text"])}</div></div>
    </body></html>'''

def desk_card(l):
    who = l['who']
    return f'''<html><head>{FONTS}</head><body style="margin:0;width:1920px;height:1080px;background:transparent;font-family:Inter">
    <div style="position:absolute;left:50%;bottom:44px;transform:translateX(-50%);width:1400px;box-sizing:border-box;padding:22px 36px;border-radius:26px;background:rgba(8,9,12,.82);border:1px solid rgba(255,255,255,.08);backdrop-filter:blur(8px);box-shadow:0 20px 60px rgba(0,0,0,.5)">
      {f'<div style="color:{color(who)};font:600 22px Inter;margin-bottom:10px">{html.escape(who)}</div>' if who else ''}
      <div style="font:600 34px/1.32 Inter;color:#f4f4f6">{html.escape(l["text"])}</div></div></body></html>'''

def closing_card():
    c = SCRIPT['closing']
    return f'''<html><head>{FONTS}</head><body style="margin:0;width:1920px;height:1080px;display:grid;place-items:center;font-family:Inter;
    background:radial-gradient(900px 600px at 50% 40%,rgba(242,181,68,.16),transparent 65%),#0b0c10;color:#fff;text-align:center">
    <div><div style="display:flex;justify-content:center;transform:scale(1.5);margin-bottom:70px">{LOGO}</div>
    <div style="font:500 40px Inter;color:#b9bcc6">{html.escape(c["problem"])}</div>
    <div style="margin-top:26px;font:600 84px/1.1 Fraunces;letter-spacing:-.02em">Get paid the moment<br>they <span style="color:#F2B544">unlock</span> it.</div>
    <div style="margin-top:80px;font:500 34px Inter;color:#8b8f9a">{html.escape(c["thanks"])}</div>
    <div style="margin-top:22px;font:500 24px Inter;color:#5d616c">sealwork-pq.vercel.app</div></div></body></html>'''

# ---------------------------------------------------------------- render cards
desk_ids = [k for k in LINES if WIN.get(k) == 'desk' and k in REC]; win_ids = [k for k in LINES if WIN.get(k) in ('ada', 'tunde') and k in REC]
with sync_playwright() as pw:
    b = pw.chromium.launch(**({'executable_path': EXE} if EXE else {}))
    pg = b.new_page(viewport={'width': 1920, 'height': 1080})
    def shot(markup, path, transparent=False):
        pg.set_content(markup); pg.wait_for_timeout(1200); pg.screenshot(path=path, omit_background=transparent)
    for k in win_ids: shot(win_card(LINES[k]), f'{C}/{k}.png')
    for k in desk_ids: shot(desk_card(LINES[k]), f'{C}/{k}.png', True)
    shot(closing_card(), f'{C}/closing.png')
    b.close()

# ---------------------------------------------------------------- scene clips
def ff(*a): subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', *a], check=True)

def segments(sc):
    segs, t = [], sc['start']
    for a, b in sorted(sc['cuts']):
        if a > t: segs.append((t, a))
        t = max(t, b)
    if sc['end'] > t: segs.append((t, sc['end']))
    return segs

def scene(k, src, sc, phone):
    segs = segments(sc)
    raw = sum(b - a for a, b in segs)
    # where the action runs well past the line, play it a little faster (never more than 1.7x) to keep the pace human
    k_speed = min(2.0, raw / (DUR[k] + LEAD + 1.6)) if raw > DUR[k] + LEAD + 2.2 else 1.0
    vlen = raw / k_speed
    T = max(vlen, DUR[k] + LEAD + 0.45)
    parts = ''.join(f'[0:v]trim=start={a:.3f}:end={b:.3f},setpts=PTS-STARTPTS[s{i}];' for i, (a, b) in enumerate(segs))
    cat = ''.join(f'[s{i}]' for i in range(len(segs))) + f'concat=n={len(segs)}:v=1:a=0,setpts=PTS/{k_speed:.4f},fps=30,tpad=stop_mode=clone:stop_duration={T - vlen + 0.1:.3f},trim=duration={T:.3f}'
    if phone:
        fc = f'{parts}{cat},scale={WW}:{WH}:flags=lanczos[v];[1:v][v]overlay={WX}:{WY + TB},fade=t=in:st=0:d=0.35,fade=t=out:st={T - 0.35:.3f}:d=0.35,format=yuv420p[out]'
        inputs = ['-i', src, '-loop', '1', '-i', f'{C}/{k}.png']
        an = 2
    else:
        fc = f'{parts}{cat},scale=1920:1080[v];[v][1:v]overlay=0:0,fade=t=in:st=0:d=0.35,fade=t=out:st={T - 0.35:.3f}:d=0.35,format=yuv420p[out]'
        inputs = ['-i', src, '-loop', '1', '-i', f'{C}/{k}.png']
        an = 2
    fc += f';[{an}:a]adelay={int(LEAD * 1000)}|{int(LEAD * 1000)},apad,atrim=duration={T:.3f},afade=t=out:st={T - 0.3:.3f}:d=0.3[au]'
    ff(*inputs, '-i', f'{B}/voice/{k}.wav', '-filter_complex', fc, '-map', '[out]', '-map', '[au]', '-t', f'{T:.3f}', '-r', '30', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', f'{S}/{k}.mp4')
    print(f'{k}: video {vlen:5.1f}s (x{k_speed:.2f}, cut {sc["end"] - sc["start"] - raw:4.1f}s of waiting), voice {DUR[k]:4.1f}s, scene {T:4.1f}s', flush=True)

for k in desk_ids: scene(k, SRC[k], REC[k], False)
for k in win_ids: scene(k, SRC[k], REC[k], True)
last = SCRIPT['lines'][-1]['id']
T = DUR[last] + LEAD + 1.6
if WIN.get(last) == 'card': ff('-loop', '1', '-i', f'{C}/closing.png', '-i', f'{B}/voice/{last}.wav', '-filter_complex', f'[0:v]fps=30,fade=t=in:st=0:d=0.6,fade=t=out:st={T - 0.8:.3f}:d=0.8,format=yuv420p[out];[1:a]adelay={int(LEAD * 1000)}|{int(LEAD * 1000)},apad,atrim=duration={T:.3f}[au]', '-map', '[out]', '-map', '[au]', '-t', f'{T:.3f}', '-r', '30', '-c:v', 'libx264', '-crf', '18', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', f'{S}/{last}.mp4')

# ---------------------------------------------------------------- join, then 1.25x
order = [l['id'] for l in SCRIPT['lines']]
open(f'{S}/list.txt', 'w').write(''.join(f"file '{S}/{k}.mp4'\n" for k in order))
ff('-f', 'concat', '-safe', '0', '-i', f'{S}/list.txt', '-c', 'copy', f'{B}/dfull.mp4')
ff('-i', f'{B}/dfull.mp4', '-filter_complex', f'[0:v]setpts=PTS/{SPEED},fps=30[v];[0:a]atempo={SPEED}[a]', '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', f'{ROOT}/out/sealwork-demo-desktop.mp4')
d = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f'{ROOT}/out/sealwork-demo-desktop.mp4']).decode())
print(f'video/out/sealwork-demo-desktop.mp4  {d:.1f}s at {SPEED}x')
