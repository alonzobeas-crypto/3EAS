#!/usr/bin/env python3
"""Give every DISPATCH a read-aloud: one free, open-source female voice (Kokoro "af_heart"),
put through a pirate-radio filter. No account, no key, no cost.

For each post in posts.json whose spoken text has no matching MP3 yet (new post, or the
text changed), this voices it line by line (pauses at line and paragraph breaks), runs it
through ffmpeg (thin midrange, compression, slapback, faint hiss), saves
dispatch-audio/<id>.mp3, and sets the post's "audio" to "dispatch-audio/<id>.mp3?v=<hash>"
so the site shows a play button.

Needs: pip install kokoro-onnx soundfile; ffmpeg on PATH; the two model files
(kokoro-v1.0.int8.onnx + voices-v1.0.bin from github.com/thewh1teagle/kokoro-onnx releases)
in $KOKORO_DIR (default: .kokoro/). Run by .github/workflows/dispatch-voice.yml whenever
posts.json changes, or by hand:
  python3 scripts/dispatch_voice.py --dry-run     print the text each post would be read as
  python3 scripts/dispatch_voice.py --force 2     re-voice post 2 even if unchanged
To use your own take (Ableton etc.), overwrite dispatch-audio/<id>.mp3 and commit; it is only
regenerated when the post's text changes.
"""
import hashlib, html, json, os, re, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
POSTS = ROOT / 'posts.json'
OUT = ROOT / 'dispatch-audio'
MANIFEST = OUT / 'manifest.json'
MODELS = Path(os.environ.get('KOKORO_DIR', ROOT / '.kokoro'))

VOICE, SPEED = 'af_heart', 0.8
LINE_GAP, PARA_GAP = 0.32, 0.85          # seconds of silence between lines / paragraphs
SENT_GAP = 0.22                           # between sentences inside one long line
GLITCH = 'g3'   # bump to re-voice everything after changing glitch()
# How names read aloud. Edit to change pronunciation; posts re-voice automatically.
# Commas make her space the letters ("Three E A S" ran together: the A was read as the word "a").
SAY = {'3EAS': 'Three, E, A, S,'}
# Kept in capitals so the voice spells them out letter by letter.
# Spanish words and phrases get Latin American Spanish pronunciation (espeak es-419) inside the same
# voice. Any word with an accent (á é í ó ú ñ ü) is treated as Spanish automatically. Add more here.
SPANISH = {'veladora', 'veladoras', 'curandera', 'curandero', 'maseca', 'pacificos', 'ayahuasquero', 'icaros',
           'san marcos', 'san pedro', 'tortilla', 'tortillas', 'barrio', 'carnal', 'vato', 'ese', 'chola', 'cholo',
           'abuela', 'abuelo', 'mija', 'mijo', 'bruja', 'brujo', 'ofrenda', 'ofrendas', 'tepito', 'aztlan',
           'selexiones', 'mexica', 'chicano', 'chicana', 'pocho', 'pocha', 'nopal', 'nopales', 'menudo', 'pozole',
           'cempasuchil', 'calavera', 'calaveras', 'santa muerte', 'virgen', 'guadalupe', 'pan dulce', 'paleta',
           'paletas', 'raza', 'la raza', 'que', 'mi vida', 'corazon', 'cumbia', 'sonidero', 'lowrider', 'firme'}
SPANISH -= {'lowrider', 'que', 'ese'}   # too ambiguous in English text
_ES = re.compile(r"(?i)\b(" + '|'.join(sorted((re.escape(w) for w in SPANISH), key=len, reverse=True)) +
                 r")\b|\b\w*[áéíóúñü]\w*\b")


def spanish_hits(text):
    return sorted({m.group(0).lower() for m in _ES.finditer(text)})


ACRONYMS = {'TSCM', 'MAO', 'MK', 'FOIA', 'LED', 'CIA', 'FBI', 'NSA', 'DEA', 'ICE', 'USA', 'LA', 'AI', 'DJ', 'UFO', 'UAP', 'MKULTRA'}
# Lo-fi, barely-there signal: thin AM-radio band, crushed bits, tape wow, the signal fading in and
# out, under hiss, crackle and mains hum. The voice should feel like a struggle to hear.
# asetrate+atempo: pitch down ~2 semitones (x0.89) without changing length, so read-along timings hold
# Computerized: most of the voice goes through an FFT "robotizer" (phases zeroed -> flat, buzzy machine
# pitch) plus a small frequency shift (inharmonic, metallic), then flanger + phaser; a little natural voice under it.
RADIO = ('[0:a]asetrate=21360,aresample=24000,atempo=1.1235955,asplit=2[nat][rob];'
         "[rob]afftfilt=real='hypot(re,im)':imag='0':win_size=512:overlap=0.75,afreqshift=shift=-35,volume=0.95[robo];"
         '[nat][robo]amix=inputs=2:weights=0.28 0.85:normalize=0,flanger=delay=1.2:depth=2:regen=60:speed=0.5:width=70,'
         'aphaser=in_gain=0.6:out_gain=0.9:delay=2:decay=0.5:speed=0.6:type=t,volume=21dB,'   # the robot/flanger/phaser stage costs ~21dB; win it back before the noise bed
         'highpass=f=320,lowpass=f=3400,acompressor=threshold=-22dB:ratio=5:attack=4:release=80,'
         'acrusher=bits=11:mode=log:aa=1:samples=2:mix=0.08,vibrato=f=0.7:d=0.12,tremolo=f=0.23:d=0.25,'
         'aecho=0.8:0.35:42|83:0.18|0.09,volume=1.3[v];'
         '[1:a]highpass=f=700,lowpass=f=6000,volume=0.1[n];'
         '[2:a]volume=0.06[c];[3:a]volume=0.008[h];'
         '[v][n][c][h]amix=inputs=4:duration=first:normalize=0,apad=pad_dur=0.6')
# Level is set afterwards with one fixed gain (two-pass loudnorm, linear): a single-pass loudnorm acts
# like an AGC and pumps the hiss up in the pauses between lines.


def spoken(p):
    t = p.get('body') or ''
    t = re.sub(r'<br\s*/?>', '\n', t, flags=re.I)
    t = re.sub(r'</(p|div|h\d|li)>', '\n\n', t, flags=re.I)
    t = html.unescape(re.sub(r'<[^>]+>', '', t))
    title = p.get('title') or ''
    def clean(s):
        s = re.sub(r'(//|!!)\s*', '', s)                    # terminal markers
        s = re.sub(r'\s*::\s*', '. ', s).replace('_', ' ')
        s = re.sub(r'\b[A-Z]{2,}\b', lambda m: m.group(0) if m.group(0) in ACRONYMS else m.group(0).title(), s)   # ALL-CAPS words would get spelled out (real acronyms stay, so they're spelled)
        W = 'zero one two three four five six seven eight nine'.split()
        s = re.sub(r'\b0\d+\b', lambda m: ' '.join(W[int(c)] for c in m.group(0)), s)   # 002 -> zero zero two
        for k, v in SAY.items(): s = s.replace(k, v).replace(k.title(), v)
        return s.strip()
    # each line as (raw, spoken): raw is the text as it shows on the page, so the site can
    # light up the matching line while it is read
    paras = [[(l.strip(), clean(l)) for l in para.split('\n') if clean(l)] for para in re.split(r'\n\s*\n', t)]
    paras = [ls for ls in paras if ls]
    return [[(title.strip(), clean(title.replace('//', '.')).replace(' .', '.'))]] + paras


def as_text(paras):
    return '\n\n'.join('\n'.join(c for _, c in ls) for ls in paras)


def glitch(a, sr, rng, state):
    """Corrupt the signal now and then (every ~2.5-6s, only where she is speaking):
    stutter repeats, hard dropouts, bit-crushed bursts, tape-stop dips, reversed slivers.
    Works one line at a time (state carries the countdown to the next glitch across lines),
    so each line's start and end in the final audio are known exactly. Seeded per post."""
    import numpy as np
    a = a.astype(np.float32).copy()
    out, i, n = [], 0, len(a)
    nxt = state['nxt']
    while i < n:
        if i < nxt:
            j = min(n, nxt); out.append(a[i:j]); i = j; continue
        nxt = i + int(sr * rng.uniform(2.5, 6))
        seg_len = int(sr * rng.uniform(.06, .16))
        seg = a[i:i + seg_len]
        if len(seg) < seg_len or np.abs(seg).mean() < .01:   # don't glitch silence
            continue
        kind = rng.choice(['stutter', 'drop', 'crush', 'tape', 'rev'], p=[.34, .2, .2, .14, .12])
        if kind == 'stutter':                               # same sliver 2-4 times, then carry on
            out += [seg] * int(rng.integers(2, 5))
        elif kind == 'drop':                                # signal cuts out
            out.append(np.zeros(int(seg_len * rng.uniform(.6, 1.4)), np.float32)); i += seg_len
        elif kind == 'crush':                               # sample-rate + bit crush burst
            L = int(seg_len * 2.5); b = a[i:i + L].copy(); k = int(rng.integers(6, 14))
            b = np.repeat(b[::k], k)[:len(b)]; q = 2 ** int(rng.integers(3, 6)); b = np.round(b * q) / q
            out.append(b); i += len(b)
        elif kind == 'tape':                                # pitch sags like a dying tape
            L = int(seg_len * 3); b = a[i:i + L]
            idx = np.cumsum(np.linspace(1, .45, int(len(b) * 1.4))); idx = idx[idx < len(b) - 1]
            out.append(np.interp(idx, np.arange(len(b)), b).astype(np.float32)); i += len(b)
        else:                                               # a reversed sliver
            out.append(seg[::-1]); i += seg_len
    state['nxt'] = nxt - n
    return np.concatenate(out) if out else a


def voice(paras, dest, seed=0):
    import numpy as np, soundfile as sf
    from kokoro_onnx import Kokoro
    k = voice.k = getattr(voice, 'k', None) or Kokoro(str(MODELS / 'kokoro-v1.0.int8.onnx'), str(MODELS / 'voices-v1.0.bin'))
    out, sr, pos, cues = [], 24000, 0, []
    rng = np.random.default_rng(seed); state = {'nxt': int(sr * rng.uniform(1.5, 4))}
    for pi, lines in enumerate(paras):
        for li, (raw, line) in enumerate(lines):
            # long lines (prose paragraphs) are voiced sentence by sentence so the read-along can
            # follow each sentence; raw and spoken are split at the same punctuation
            cut = lambda x: [y for y in re.split(r'(?<=[.?!:])\s+', x) if y.strip()]
            rs, ss = cut(raw), cut(line)
            if len(rs) != len(ss): rs, ss = [raw], [line]
            parts, t_line = [], pos
            for si, (r_, s_) in enumerate(zip(rs, ss)):
                if spanish_hits(s_):   # mixed sentence: English and Spanish pieces phonemized apart, one voice
                    ph, last = [], 0
                    for m in _ES.finditer(s_):
                        if s_[last:m.start()].strip(): ph.append(k.tokenizer.phonemize(s_[last:m.start()], 'en-us'))
                        ph.append(k.tokenizer.phonemize(m.group(0), 'es-419')); last = m.end()
                    if s_[last:].strip(): ph.append(k.tokenizer.phonemize(s_[last:], 'en-us'))
                    b, sr = k.create(' '.join(x.strip() for x in ph if x.strip()), voice=VOICE, speed=SPEED, is_phonemes=True)
                else:
                    b, sr = k.create(s_, voice=VOICE, speed=SPEED, lang='en-us')
                b = glitch(b, sr, rng, state)
                if si < len(ss) - 1:
                    b = np.concatenate([b, np.zeros(int(sr * SENT_GAP), dtype=np.float32)]); state['nxt'] -= int(sr * SENT_GAP)
                parts.append({'text': r_, 't0': round(pos / sr, 3), 't1': round((pos + len(b)) / sr, 3)})
                out.append(b); pos += len(b)
            cue = {'text': raw, 't0': round(t_line / sr, 3), 't1': round(pos / sr, 3)}
            if len(parts) > 1: cue['parts'] = parts
            cues.append(cue)
            gap = np.zeros(int(sr * (PARA_GAP if li == len(lines) - 1 else LINE_GAP)), dtype=np.float32)
            state['nxt'] -= len(gap)
            out.append(gap); pos += len(gap)
    with tempfile.TemporaryDirectory() as td:
        wav = Path(td) / 'v.wav'
        sf.write(wav, np.concatenate(out), sr)
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', str(wav),
                        '-f', 'lavfi', '-i', f'anoisesrc=color=pink:amplitude=0.03:sample_rate={sr}',
                        '-f', 'lavfi', '-i', f"aevalsrc='if(lt(random(0),0.0006),(random(1)-0.5)*1.2,0)':s={sr}",
                        '-f', 'lavfi', '-i', f'sine=frequency=60:sample_rate={sr}',
                        '-filter_complex', RADIO, '-ar', '44100', str(Path(td) / 'mix.wav')], check=True)
        mix = str(Path(td) / 'mix.wav')
        probe = subprocess.run(['ffmpeg', '-hide_banner', '-i', mix, '-af', 'loudnorm=I=-19:TP=-1.5:print_format=json',
                                '-f', 'null', '-'], capture_output=True, text=True).stderr
        m = json.loads(probe[probe.rindex('{'):probe.rindex('}') + 1])
        ln = (f"loudnorm=I=-19:TP=-1.5:linear=true:measured_I={m['input_i']}:measured_TP={m['input_tp']}:"
              f"measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}")
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', mix, '-af', ln, '-ar', '44100', '-b:a', '128k', str(dest)], check=True)
    # line timings for the read-along highlight on the site
    dest.with_suffix('.json').write_text(json.dumps({'cues': cues}, ensure_ascii=False, indent=1) + '\n')


def main():
    dry = '--dry-run' in sys.argv
    force = sys.argv[sys.argv.index('--force') + 1] if '--force' in sys.argv else None
    data = json.loads(POSTS.read_text())
    man = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {}
    changed = False
    for p in data.get('posts', []):
        paras = spoken(p)
        es = spanish_hits(as_text(paras))   # only posts with Spanish in them re-voice when this changes
        h = hashlib.sha1((VOICE + str(SPEED) + GLITCH + RADIO + as_text(paras) + ('es419:' + ','.join(es) if es else '')).encode()).hexdigest()[:10]
        f = OUT / f"{p['id']}.mp3"
        want = f"dispatch-audio/{p['id']}.mp3?v={h}"
        if man.get(p['id']) == h and f.exists() and f.with_suffix('.json').exists() and force != str(p['id']):
            if p.get('audio') != want: p['audio'] = want; changed = True
            continue
        if dry:
            print(f"--- DISP-{p['id']}\n{as_text(paras)}\n"); continue
        print(f"DISP-{p['id']}: voicing {sum(len(l) for l in paras)} lines…", flush=True)
        OUT.mkdir(exist_ok=True)
        voice(paras, f, seed=int(hashlib.sha1(str(p['id']).encode()).hexdigest()[:8], 16))
        man[p['id']] = h; p['audio'] = want; changed = True
        print(f"  wrote {f.relative_to(ROOT)} ({f.stat().st_size // 1024} KB)")
    if changed and not dry:
        OUT.mkdir(exist_ok=True)
        MANIFEST.write_text(json.dumps(man, indent=2) + '\n')
        POSTS.write_text(json.dumps(data, indent=2, ensure_ascii=False) + '\n')
        print('posts.json updated')
    elif not dry:
        print('nothing to do')


if __name__ == '__main__':
    main()
