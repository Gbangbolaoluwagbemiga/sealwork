# 60-90 s pitch video: the deck's slides for the story, the real testnet recording for the product.
#   <venv>/bin/python video/pitch.py      (after record.py; your own takes go in video/voice/P01.wav ... P10.wav)
# Output: video/out/sealwork-pitch.mp4
import json, os, subprocess, html
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.abspath(__file__))
B = f'{ROOT}/build'; R = f'{B}/rec'; P = f'{B}/pitch'
for d in (P, f'{P}/voice', f'{P}/cards', f'{P}/scenes', f'{ROOT}/out'): os.makedirs(d, exist_ok=True)
S = json.load(open(f'{ROOT}/pitch.json'))
EXE = os.environ.get('CHROME')
DECK = os.environ.get("DECK", f"{ROOT}/deck")  # folder holding the deck project/ (deck.css + slides/)
PX, PY, PW, PH = 262, 53, 450, 974
LEAD = 0.2
def ff(*a): subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', *a], check=True)
def dur(f): return float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).decode())

# ---------------------------------------------------------------- voice (your takes win)
D = {}
for l in S['lines']:
    mine = next((f'{ROOT}/voice/{l["id"]}.{e}' for e in ('wav', 'm4a', 'mp3', 'aiff') if os.path.exists(f'{ROOT}/voice/{l["id"]}.{e}')), None)
    src = mine or f'{P}/voice/{l["id"]}.aiff'
    if not mine: subprocess.run(['say', '-v', S['voice']['name'], '-r', str(S['voice']['rate']), '-o', src, l['text']], check=True)
    ff('-i', src, '-af', 'silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse,loudnorm=I=-16:TP=-1.5:LRA=11', '-ar', '48000', '-ac', '2', f'{P}/voice/{l["id"]}.wav')
    D[l['id']] = dur(f'{P}/voice/{l["id"]}.wav')

# ---------------------------------------------------------------- recording time map (same sync pulses as compose.py)
def sync_map(rec, video):
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', video, '-vf', 'crop=2:2:1:1,scale=1:1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True, check=True).stdout
    fps = eval(subprocess.check_output(['ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=r_frame_rate', '-of', 'csv=p=0', video]).decode().strip())
    hits, prev = [], False
    for i in range(len(raw) // 3):
        r_, g, b_ = raw[3 * i:3 * i + 3]; on = r_ > 200 and b_ > 200 and g < 80
        if on and not prev: hits.append(i / fps)
        prev = on
    pairs = list(zip(rec['pulses'], hits))
    def f(t):
        for (a0, v0), (a1, v1) in zip(pairs, pairs[1:]):
            if t <= a1: return v0 + (t - a0) * (v1 - v0) / (a1 - a0)
        (a0, v0), (a1, v1) = pairs[-2], pairs[-1]; return v1 + (t - a1) * (v1 - v0) / (a1 - a0)
    return {k: {'start': f(s['start']), 'end': f(s['end']), 'cuts': [(f(a), f(b)) for a, b in s['cuts']]} for k, s in rec['scenes'].items() if 'end' in s}
SC = {}; SRC = {}
for name in ('phone', 'qday'):
    if os.path.exists(f'{R}/{name}.json'):
        m = sync_map(json.load(open(f'{R}/{name}.json')), f'{R}/{name}.webm'); SC.update(m); SRC.update({k: f'{R}/{name}.webm' for k in m})
def segments(sc):
    segs, t = [], sc['start']
    for a, b in sorted(sc['cuts']):
        if a > t: segs.append((t, a))
        t = max(t, b)
    if sc['end'] > t: segs.append((t, sc['end']))
    return segs

# ---------------------------------------------------------------- cards
FONTS = '<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">'
LOGO = '<div style="display:flex;align-items:center;gap:14px"><div style="width:52px;height:52px;border-radius:50%;background:#16181f;border:1px solid rgba(255,255,255,.12);display:grid;place-items:center"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#F2B544" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg></div><div style="font:600 34px Fraunces;color:#fff">Sealwork</div></div>'
def phone_card(l):
    return f'''<html><head>{FONTS}</head><body style="margin:0;width:1920px;height:1080px;overflow:hidden;font-family:Inter;background:radial-gradient(900px 700px at 78% 30%,rgba(242,181,68,.13),transparent 60%),radial-gradient(800px 700px at 10% 90%,rgba(139,92,246,.10),transparent 60%),#0b0c10">
    <div style="position:absolute;left:{PX-26}px;top:{PY-26}px;width:{PW+52}px;height:{PH+52}px;border-radius:70px;background:#1b1d24;box-shadow:0 40px 120px rgba(0,0,0,.6),0 0 0 2px rgba(255,255,255,.06)"></div>
    <div style="position:absolute;left:860px;top:90px">{LOGO}</div>
    <div style="position:absolute;left:860px;top:320px;width:930px"><div style="display:inline-flex;align-items:center;gap:10px;padding:8px 18px;border-radius:999px;border:1px solid #F2B54455;background:#F2B54414;color:#F2B544;font:600 24px Inter"><span style="width:10px;height:10px;border-radius:50%;background:#F2B544"></span>{html.escape(l["who"])}</div>
    <div style="margin-top:34px;font:600 52px/1.26 Inter;color:#f4f4f6;letter-spacing:-.01em">{html.escape(l["text"])}</div></div>
    <div style="position:absolute;left:860px;bottom:70px;display:flex;align-items:center;gap:12px;color:#8b8f9a;font:500 22px Inter"><span style="width:10px;height:10px;border-radius:50%;background:#4fd1a5;box-shadow:0 0 12px #4fd1a5"></span>Real transactions on the QoreChain testnet</div></body></html>'''
FRAME = f'<html><body style="margin:0;width:1920px;height:1080px;background:transparent"><div style="position:absolute;left:{PX}px;top:{PY}px;width:{PW}px;height:{PH}px;border-radius:46px;box-shadow:0 0 0 16px #1b1d24"></div></body></html>'
css = open(f'{DECK}/project/deck.css').read() + '\nsection{width:1920px;height:1080px;position:relative;overflow:hidden} .rise{animation:none!important} x-icon{display:inline-block;border-radius:8px;background:currentColor;opacity:.55} aside{display:none}'
with sync_playwright() as pw:
    b = pw.chromium.launch(**({'executable_path': EXE} if EXE else {})); pg = b.new_page(viewport={'width': 1920, 'height': 1080})
    def shot(markup, path, transparent=False): pg.set_content(markup); pg.wait_for_timeout(1300); pg.screenshot(path=path, omit_background=transparent)
    for l in S['lines']:
        if 'slide' in l: shot(f'<html><head>{FONTS}<style>body{{margin:0}}{css}</style></head><body>{open(DECK + "/project/slides/" + l["slide"] + ".html").read()}</body></html>', f'{P}/cards/{l["id"]}.png')
        else: shot(phone_card(l), f'{P}/cards/{l["id"]}.png')
    shot(FRAME, f'{P}/cards/frame.png', True); b.close()

# ---------------------------------------------------------------- scenes
order = []
for l in S['lines']:
    k = l['id']; T = D[k] + LEAD + 0.55; out = f'{P}/scenes/{k}.mp4'; order.append(out)
    audio = f'[1:a]adelay={int(LEAD*1000)}|{int(LEAD*1000)},apad,atrim=duration={T:.3f}[au]'
    if 'slide' in l:  # the slide with a slow push-in
        ff('-loop', '1', '-i', f'{P}/cards/{k}.png', '-i', f'{P}/voice/{k}.wav', '-filter_complex',
           f"[0:v]scale=2304:1296,zoompan=z='1+0.035*on/({T:.3f}*30)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={int(T*30)+2}:s=1920x1080:fps=30,fade=t=in:st=0:d=0.3,fade=t=out:st={T-0.3:.3f}:d=0.3,format=yuv420p[v];{audio}",
           '-map', '[v]', '-map', '[au]', '-t', f'{T:.3f}', '-c:v', 'libx264', '-crf', '18', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', out)
    else:
        parts, n, raw, srcs = '', 0, 0, []
        for sid in l['clip']:
            srcs.append(SRC[sid])
        inputs = []
        for sid in l['clip']:
            inputs += ['-i', SRC[sid]]
        for j, sid in enumerate(l['clip']):
            for a, bb in segments(SC[sid]):
                parts += f'[{j}:v]trim=start={a:.3f}:end={bb:.3f},setpts=PTS-STARTPTS[s{n}];'; n += 1; raw += bb - a
        ni = len(l['clip'])
        k_speed = max(1.0, min(2.4, raw / T))  # fit the action to the line, never slow-mo
        vlen = raw / k_speed
        fc = (parts + ''.join(f'[s{i}]' for i in range(n)) + f'concat=n={n}:v=1:a=0,setpts=PTS/{k_speed:.4f},fps=30,tpad=stop_mode=clone:stop_duration={max(0, T - vlen) + 0.1:.3f},trim=duration={T:.3f},scale={PW}:{PH}:flags=lanczos[ph];'
              f'[{ni}:v][ph]overlay={PX}:{PY}[a];[a][{ni+1}:v]overlay=0:0,fade=t=in:st=0:d=0.25,fade=t=out:st={T-0.25:.3f}:d=0.25,format=yuv420p[v];'
              f'[{ni+2}:a]adelay={int(LEAD*1000)}|{int(LEAD*1000)},apad,atrim=duration={T:.3f}[au]')
        ff(*inputs, '-loop', '1', '-i', f'{P}/cards/{k}.png', '-loop', '1', '-i', f'{P}/cards/frame.png', '-i', f'{P}/voice/{k}.wav', '-filter_complex', fc,
           '-map', '[v]', '-map', '[au]', '-t', f'{T:.3f}', '-r', '30', '-c:v', 'libx264', '-crf', '18', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', out)
    print(f'{k}: {T:4.1f}s  {l["text"][:60]}', flush=True)
open(f'{P}/list.txt', 'w').write(''.join(f"file '{o}'\n" for o in order))
ff('-f', 'concat', '-safe', '0', '-i', f'{P}/list.txt', '-c:v', 'libx264', '-crf', '18', '-preset', 'slow', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', f'{ROOT}/out/sealwork-pitch.mp4')
print(f'video/out/sealwork-pitch.mp4  {dur(ROOT + "/out/sealwork-pitch.mp4"):.1f}s')
