"""用 Kokoro-82M（Apache 2.0，美式英文語音）產生英文音檔，放在 voice/en/。
- L-a … L-z：字母名稱（A、B、C…）
- P-a … P-z：自然發音（Phonics）的字母聲音，用音標直接合成，例如 B 是 /b/、C 是 /k/
- W-<單字>：遊戲裡所有英文單字（從 index.html 的 EW 和 ABC 清單抓）
已經有的檔案會跳過；REDO=yes 全部重做。最後寫 voice/en/manifest.json。"""
import os, re, json, subprocess, sys
import numpy as np, soundfile as sf
from kokoro import KPipeline

R = sys.argv[1] if len(sys.argv) > 1 else '.'
out = os.path.join(R, 'voice', 'en'); os.makedirs(out, exist_ok=True)
VOICE = os.environ.get('EN_VOICE', 'af_heart')
REDO = os.environ.get('REDO') == 'yes'
html = open(os.path.join(R, 'index.html'), encoding='utf-8').read()

# 字母名稱：用一般英文拼法，語音會唸成字母本身（不會唸成 Capital A）
LNAME = dict(A='ay', B='bee', C='see', D='dee', E='ee', F='eff', G='gee', H='aitch', I='eye', J='jay', K='kay', L='ell', M='em', N='en', O='oh', P='pee', Q='cue', R='are', S='ess', T='tee', U='you', V='vee', W='double you', X='ex', Y='why', Z='zee')
# 自然發音：短母音＋子音本音（塞音後面帶很輕的 ə，持續音拉長一點）
PHON = dict(a='ˈæ', b='bə', c='kə', d='də', e='ˈɛ', f='fff', g='ɡə', h='hə', i='ˈɪ', j='ʤə', k='kə', l='lll', m='mmm', n='nnn', o='ˈɑ', p='pə', q='kwə', r='ɹɹɹ', s='sss', t='tə', u='ˈʌ', v='vvv', w='wə', x='ks', y='jə', z='zzz')
# 合成失敗時的退路：用接近的拼法
PHON_TXT = dict(a='a', b='buh', c='kuh', d='duh', e='eh', f='fff', g='guh', h='huh', i='ih', j='juh', k='kuh', l='lll', m='mmm', n='nnn', o='aw', p='puh', q='kwuh', r='rrr', s='sss', t='tuh', u='uh', v='vvv', w='wuh', x='ks', y='yuh', z='zzz')

words = set()
for m in re.finditer(r"const (?:EW|ABC)=\[(.*?)\];", html, re.S):
    words |= {w.lower() for w in re.findall(r"'([A-Za-z][a-z ]+)'", m.group(1)) if len(w) > 1}
print('單字', len(words))

pipe = KPipeline(lang_code='a')


def wav_text(t, speed=0.85):
    return np.concatenate([np.asarray(r.audio) for r in pipe(t, voice=VOICE, speed=speed)])


def wav_ps(ps, speed=0.8):
    return np.concatenate([np.asarray(r.audio) for r in pipe.generate_from_tokens(ps, voice=VOICE, speed=speed)])


def save(key, audio):
    tmp = f'/tmp/{key}.wav'; sf.write(tmp, audio, 24000)
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', tmp, '-af',
                    'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.03,areverse,silenceremove=start_periods=1:start_threshold=-55dB:start_silence=0.2,areverse,apad=pad_dur=0.1,loudnorm=I=-15:TP=-1.2:LRA=7',
                    '-ac', '1', '-ar', '24000', '-b:a', '48k', os.path.join(out, key + '.mp3')], check=True)


jobs = [(f'L-{k.lower()}', 'text', v) for k, v in LNAME.items()] + [(f'P-{k}', 'ps', v) for k, v in PHON.items()] + [(f'W-{w}', 'text', w) for w in sorted(words)]
for key, kind, val in jobs:
    if not REDO and os.path.exists(os.path.join(out, key + '.mp3')):
        continue
    try:
        a = wav_ps(val) if kind == 'ps' else wav_text(val)
    except Exception as e:
        print('音標合成失敗，改用拼法', key, e)
        a = wav_text(PHON_TXT[key[2:]]) if kind == 'ps' else None
    if a is None or len(a) < 600:
        print('沒有聲音', key); continue
    save(key, a); print('ok', key, f'{len(a) / 24000:.2f}s', flush=True)

man = {f[:-4]: f'voice/en/{f}' for f in sorted(os.listdir(out)) if f.endswith('.mp3')}
json.dump(man, open(os.path.join(out, 'manifest.json'), 'w'), indent=0, sort_keys=True)
print('英文音檔', len(man))
