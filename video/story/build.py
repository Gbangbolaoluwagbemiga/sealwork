# Animated story video for X: story.html scrubbed frame by frame (deterministic, in sync with the voice),
# real app clips from the desktop demo in the "live" scene, narration and burned-in captions.
#   CHROME=<chrome-headless-shell> <venv>/bin/python video/story/build.py
# Your own takes: video/voice/S_<scene id>.wav (meet, standoff, middle, quantum, twist, seal, unlock, attack, live, end)
import html, json, os, shutil, subprocess
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__)); V = os.path.dirname(HERE)
B = f'{V}/build/story'; F = f'{B}/frames'
os.makedirs(F, exist_ok=True)
S = json.load(open(f'{HERE}/story.json'))
# voice: your own take at video/voice/S_<id>.(wav|m4a|mp3|aiff) wins, else the Mac voice reads the line
os.makedirs(f'{B}/voice', exist_ok=True); D = {}
for sc in S['scenes']:
    mine = next((f'{V}/voice/S_{sc["id"]}.{e}' for e in ('wav', 'm4a', 'mp3', 'aiff') if os.path.exists(f'{V}/voice/S_{sc["id"]}.{e}')), None)
    src = mine or f'{B}/voice/{sc["id"]}.aiff'
    if not mine: subprocess.run(['say', '-v', S['voice']['name'], '-r', str(S['voice']['rate']), '-o', src, sc.get('speak', sc['text'])], check=True)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', src, '-af', 'silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse,loudnorm=I=-16:TP=-1.5:LRA=11', '-ar', '48000', '-ac', '2', f'{B}/voice/{sc["id"]}.wav'], check=True)
    D[sc['id']] = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f'{B}/voice/{sc["id"]}.wav']).decode())
EXE = os.environ.get('CHROME')
FPS = 30
LEAD = 0.35
MIN = {'meet': 5.6, 'standoff': 9.0, 'middle': 6.6, 'quantum': 9.0, 'twist': 4.6, 'seal': 9.6, 'unlock': 10.2, 'attack': 9.0, 'live': 7.5, 'end': 5.5}

# ---------------------------------------------------------------- timeline
t, starts, ends = 0.0, [], []
for s in S['scenes']:
    d = max(MIN[s['id']], D[s['id']] + LEAD + 0.9)
    starts.append(t); t += d; ends.append(t)
TOTAL = t
vars_css = ':root{' + ''.join(f'--s{i+1}:{a:.3f}s;--e{i+1}:{b:.3f}s;' for i, (a, b) in enumerate(zip(starts, ends))) + '}'
caps = ''.join(f'<div class="cap" style="animation:in .4s calc(var(--s{i+1}) + .15s) both, out .3s calc(var(--e{i+1}) - .35s) forwards"><span>{html.escape(s["text"])}</span></div>'
               for i, s in enumerate(S['scenes']) if s['id'] != 'end')
page = open(f'{HERE}/story.html').read().replace('/*VARS*/', vars_css).replace('<!--CAPTIONS-->', caps)
open(f'{B}/story.html', 'w').write(page)
shutil.copy(f'{V}/assets/brandkit_full.png', f'{B}/brandkit.png')
print(f'timeline {TOTAL:.1f}s', {s['id']: round(a, 1) for s, a in zip(S['scenes'], starts)}, flush=True)

# ---------------------------------------------------------------- frames
for f in os.listdir(F): os.remove(f'{F}/{f}')
n = int(TOTAL * FPS)
with sync_playwright() as pw:
    b = pw.chromium.launch(**({'executable_path': EXE} if EXE else {}))
    pg = b.new_page(viewport={'width': 1920, 'height': 1080})
    pg.goto(f'file://{B}/story.html'); pg.wait_for_timeout(2500); pg.evaluate('document.fonts.ready')
    pg.evaluate('document.getAnimations().forEach(a => a.pause())')
    if os.environ.get('PREVIEW'):  # comma-separated "scene:offset" pairs, e.g. standoff:5,unlock:5.5
        ids = [x['id'] for x in S['scenes']]
        for k, spec in enumerate(os.environ['PREVIEW'].split(',')):
            sid, off = spec.split(':'); tt = starts[ids.index(sid)] + float(off)
            pg.evaluate(f'document.getAnimations().forEach(a => {{ a.currentTime = {tt * 1000:.1f}; }})')
            pg.screenshot(path=f'{B}/preview_{k:02d}_{sid}.jpg', type='jpeg', quality=85)
        b.close(); raise SystemExit(0)
    for i in range(n):
        pg.evaluate(f'document.getAnimations().forEach(a => {{ a.currentTime = {i * 1000 / FPS:.3f}; }})')
        pg.screenshot(path=f'{F}/f{i:05d}.jpg', type='jpeg', quality=92)
        if i % 300 == 0: print(f'frame {i}/{n}', flush=True)
    b.close()

# ---------------------------------------------------------------- audio: each line at its scene start
inputs, filt = [], []
for i, s in enumerate(S['scenes']):
    inputs += ['-i', f'{B}/voice/{s["id"]}.wav']
    ms = int((starts[i] + LEAD) * 1000)
    filt.append(f'[{i}:a]adelay={ms}|{ms}[a{i}]')
filt.append(''.join(f'[a{i}]' for i in range(len(S['scenes']))) + f'amix=inputs={len(S["scenes"])}:normalize=0,apad,atrim=duration={TOTAL:.3f}[aout]')
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', *inputs, '-filter_complex', ';'.join(filt), '-map', '[aout]', '-ar', '48000', '-ac', '2', f'{B}/voice.wav'], check=True)

# ---------------------------------------------------------------- real app clips in the live scene's window
DS = f'{V}/build/dscenes'
li = [s['id'] for s in S['scenes']].index('live')
ls, le = starts[li] + 0.5, ends[li] - 0.5
picks = [('L06', 0.58), ('L08', 0.52), ('L14', 0.72), ('L15', 0.82)]
seg = (le - ls) / len(picks)
clip_inputs, cf = [], []
for j, (k, frac) in enumerate(picks):
    dur = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f'{DS}/{k}.mp4']).decode())
    st = max(0, dur * frac - seg / 2)
    clip_inputs += ['-ss', f'{st:.3f}', '-t', f'{seg:.3f}', '-i', f'{DS}/{k}.mp4']
    cf.append(f'[{j + 1}:v]crop=1520:855:200:70,scale=1152:648,setpts=PTS-STARTPTS[c{j}]')
cf.append(''.join(f'[c{j}]' for j in range(len(picks))) + f'concat=n={len(picks)}:v=1:a=0,setpts=PTS+{ls:.3f}/TB[clips]')
cf.append(f"[0:v][clips]overlay=384:106:eof_action=pass:enable='between(t,{ls:.3f},{le:.3f})'[v]")
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(FPS), '-i', f'{F}/f%05d.jpg', *clip_inputs, '-i', f'{B}/voice.wav',
                '-filter_complex', ';'.join(cf), '-map', '[v]', '-map', f'{len(picks) + 1}:a', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p',
                '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-t', f'{TOTAL:.3f}', f'{V}/out/sealwork-story.mp4'], check=True)
print(f'video/out/sealwork-story.mp4  {TOTAL:.1f}s')
