"""用 Kokoro-82M（Apache 2.0，美式英文語音）產生英文音檔，放在 voice/en/。
- L-a … L-z：字母名稱（A、B、C…）
- P-a … P-z：自然發音的字母聲音已改用真人／精選錄音（tools/build_phonics.py），這裡不再產生
- W-<單字>：遊戲裡所有英文單字（從 index.html 的 EW、ABC、ETW 主題單字和 DOLCH 常見字清單抓）
- S-<雜湊>：常見字遊戲的看圖句子（SWS）
已經有的檔案會跳過；REDO=yes 全部重做。最後寫 voice/en/manifest.json。"""
import os, re, json, subprocess, sys
import numpy as np, soundfile as sf
from kokoro import KPipeline

R = sys.argv[1] if len(sys.argv) > 1 else '.'
out = os.path.join(R, 'voice', 'en'); os.makedirs(out, exist_ok=True)
sys.path.insert(0, os.path.join(R, 'tools'))
from level_en import level  # 音量統一到 -13 LUFS（和中文一樣清楚）
VOICE = os.environ.get('EN_VOICE', 'af_heart')
REDO = os.environ.get('REDO') == 'yes'
ONLY = tuple(x.strip() for x in os.environ.get('ONLY', '').replace('，', ',').split(',') if x.strip())  # 例如 P- 只重做字母聲音；可以逗號分隔多個：W-,S-
html = open(os.path.join(R, 'index.html'), encoding='utf-8').read()

# 字母名稱：用一般英文拼法，語音會唸成字母本身（不會唸成 Capital A）
LNAME = dict(A='ay', B='bee', C='see', D='dee', E='ee', F='eff', G='gee', H='aitch', I='eye', J='jay', K='kay', L='ell', M='em', N='en', O='oh', P='pee', Q='cue', R='are', S='ess', T='tee', U='you', V='vee', W='double you', X='ex', Y='why', Z='zee')
# 這幾個字母單獨合成會唸錯、聲音也短（家長回報 A、H、I、O 怪，拼法和音標都試過）：
# 改成從真正的單字裡切出那個音，再拉長一點：A ← eight、I ← ice、O ← oak、H ← Rachel 的「eɪtʃ」
# 單字唸錯時，直接指定音標（misaki 美式音標；A=eɪ I=aɪ O=oʊ W=aʊ Y=ɔɪ）；家長回報或語音辨識檢查出來的加在這裡
WPS = {}  # 單字音標覆寫（目前不用；peach 用覆寫反而被聽成 theat）
LCUT = dict(A=('eight', 0, 1), I=('ice', 0, 1), O=('oak', 0, 1), H=('Rachel', 1, 2))
LPS = dict(A='ˈA', H='ˈAʧ', I='ˈI', O='ˈO')  # 切音失敗時的退路
# 自然發音：短母音＋子音本音（塞音後面帶很輕的 ə，持續音拉長一點）
PHON = dict(a='ˈæ', b='bə', c='kə', d='də', e='ˈɛ', f='fff', g='ɡə', h='hə', i='ˈɪ', j='ʤə', k='kə', l='lll', m='mmm', n='nnn', o='ˈɑ', p='pə', q='kwə', r='ɹɹɹ', s='sss', t='tə', u='ˈʌ', v='vvv', w='wə', x='ks', y='jə', z='zzz')
# 母音和可以拉長的子音：從真正的單字裡把第一個（或指定的）音切出來，聲音比單獨合成自然（避免前面多出「阿～」）
CUT = dict(a=('apple', 0, 1), e=('egg', 0, 1), i=('it', 0, 1), o=('octopus', 0, 1), u=('up', 0, 1), f=('fish', 0, 1), l=('lion', 0, 1), m=('moon', 0, 1),
           n=('nose', 0, 1), r=('red', 0, 1), s=('sun', 0, 1), v=('van', 0, 1), z=('zoo', 0, 1), q=('queen', 0, 2), x=('fox', -2, 2), h=('hug', 0, 2))
STRETCH = dict(h=0.35, a=0.42, e=0.42, i=0.4, o=0.45, u=0.4, f=0.5, l=0.45, m=0.5, n=0.5, r=0.45, s=0.55, v=0.5, z=0.55)
# 合成失敗時的退路：用接近的拼法
PHON_TXT = dict(a='a', b='buh', c='kuh', d='duh', e='eh', f='fff', g='guh', h='huh', i='ih', j='juh', k='kuh', l='lll', m='mmm', n='nnn', o='aw', p='puh', q='kwuh', r='rrr', s='sss', t='tuh', u='uh', v='vvv', w='wuh', x='ks', y='yuh', z='zzz')

words = set()
for m in re.finditer(r"const (?:EW|ABC|ETW)=\[(.*?)\];", html, re.S):  # ETW：英文主題單字
    words |= {w.lower() for w in re.findall(r"'([A-Za-z][a-z ]+)'", m.group(1)) if len(w) > 1}
m = re.search(r"const DOLCH=\[(.*?)\]\.map", html, re.S)
if m:
    for line in re.findall(r'"([^"]+)"', m.group(1)):
        words |= {w.lower() for w in line.split() if len(w) > 1}
# 常見字的看圖句子：檔名用 djb2 雜湊（和 index.html 的 djb() 一樣）
def djb(t):
    h = 5381
    for c in t: h = ((h * 33) ^ ord(c)) & 0xffffffff
    return format(h, 'x')
sents = {}
m = re.search(r"const SWS=\[(.*?)\];", html, re.S)
if m:
    for sen in re.findall(r"\['[^']*','([^']+)'", m.group(1)): sents['S-' + djb(sen)] = sen
m = re.search(r"const ETS=\[(.*?)\];", html, re.S)  # 英文短句（聽句子選圖）：句子在第一欄
if m:
    for sen in re.findall(r"\['([A-Z][^']+)','", m.group(1)): sents['S-' + djb(sen)] = sen
print('單字', len(words))
print('句子', len(sents))

pipe = KPipeline(lang_code='a')


def wav_text(t, speed=0.85):
    return np.concatenate([np.asarray(r.audio) for r in pipe(t, voice=VOICE, speed=speed)])


def wav_ps(ps, speed=0.8):
    return np.concatenate([np.asarray(r.audio) for r in pipe.generate_from_tokens(ps, voice=VOICE, speed=speed)])


PRE = 'ðə wˈɜɹd ɪz, '  # 「the word is,」：前面先說一小段再停頓，單字本身的開頭就不會被模型加料或被切掉


def wav_word(val, kind, speed=0.8):
    """單字：Kokoro 單獨唸一個字時開頭常多一個「a」的音（家長聽到 a bread、a sheep）；直接切開頭又會切掉 h、sh、f 這類輕的子音。
    改成唸「the word is, 單字」，再用模型自己的每個音長度（pred_dur）從逗號後面切出單字，逗號的停頓讓單字開頭是乾淨的。"""
    try:
        wps = val if kind == 'ps' else pipe.g2p(val)[0]
        rs = list(pipe.generate_from_tokens(PRE + wps, voice=VOICE, speed=speed))
        r = rs[0]; audio = np.asarray(r.audio).astype(np.float32); dur = [int(x) for x in r.pred_dur]
        toks = list(r.phonemes); assert len(rs) == 1 and len(dur) == len(toks) + 2, (len(dur), len(toks))
        k = toks.index(','); spf = len(audio) / sum(dur); bound = np.cumsum([0] + dur)
        a0 = int(bound[k + 2] * spf); a1 = min(len(audio), int(bound[-2] * spf) + 1200)
        seg = audio[a0:a1].copy(); f = min(96, len(seg) // 8); seg[:f] *= np.linspace(0, 1, f)
        return seg
    except Exception as e:
        print('前導句切字失敗，改直接唸', val, e)
        return wav_text(val, speed) if kind != 'ps' else wav_ps(val, speed)


def cut_from_word(word, start, n):
    rs = list(pipe(word, voice=VOICE, speed=0.8)); r = rs[0]
    audio = np.asarray(r.audio); ps = r.phonemes; dur = [int(x) for x in r.pred_dur]
    toks = list(ps); assert len(dur) == len(toks) + 2, (len(dur), len(toks))
    spf = len(audio) / sum(dur); bound = np.cumsum([0] + dur)  # bound[k] = 第 k 個 token 的開頭（含開頭的 BOS）
    idx = [k for k, c in enumerate(toks) if c not in 'ˈˌː ']
    pick = idx[start:start + n] if start >= 0 else idx[start:][:n]
    a0, a1 = int(bound[pick[0] + 1] * spf), int(bound[pick[-1] + 2] * spf)
    seg = audio[max(0, a0 - 240):min(len(audio), a1 + 240)].astype(np.float32)
    f = min(360, len(seg) // 4); ramp = np.linspace(0, 1, f); seg[:f] *= ramp; seg[-f:] *= ramp[::-1]
    return seg


def stretch(audio, target):
    cur = len(audio) / 24000
    if cur >= target: return audio
    tmp, out2 = '/tmp/_s.wav', '/tmp/_s2.wav'; sf.write(tmp, audio, 24000); r = cur / target; f = []
    while r < 0.5: f.append('atempo=0.5'); r /= 0.5
    f.append(f'atempo={r:.3f}')
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', tmp, '-af', ','.join(f), out2], check=True)
    return sf.read(out2)[0]


def save(key, audio):
    tmp = f'/tmp/{key}.wav'; sf.write(tmp, audio, 24000)
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', tmp, '-af',
                    'silenceremove=start_periods=1:start_threshold=-62dB:start_silence=0.03,areverse,silenceremove=start_periods=1:start_threshold=-55dB:start_silence=0.2,areverse,apad=pad_dur=0.1,acompressor=threshold=-24dB:ratio=3:attack=3:release=60:makeup=3',
                    '-ac', '1', '-ar', '24000', '/tmp/_n.wav'], check=True)
    # 短音用「峰值」補到一樣大聲（loudnorm 對很短的聲音不準，L、P、S、Z 才會偏小）
    r = subprocess.run(['ffmpeg', '-hide_banner', '-i', '/tmp/_n.wav', '-af', 'volumedetect', '-f', 'null', '-'], capture_output=True, text=True)
    mx = next((float(l.split('max_volume:')[1].split()[0]) for l in r.stderr.splitlines() if 'max_volume' in l), -1.0)
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', '/tmp/_n.wav', '-af', f'volume={-1.5 - mx:.1f}dB', '-b:a', '48k', os.path.join(out, key + '.mp3')], check=True)
    level(os.path.join(out, key + '.mp3'))


jobs = [(f'L-{k.lower()}', 'ps', LPS[k]) if k in LPS else (f'L-{k.lower()}', 'text', v) for k, v in LNAME.items()]
# A、H、I、O 多做兩個版本讓家長在 App 裡試聽挑選：L2 = 音標合成、L3 = 拼法合成（L = 從單字切出來）
jobs += [(f'L2-{k.lower()}', 'ps', LPS[k]) for k in LPS] + [(f'L3-{k.lower()}', 'text', LNAME[k]) for k in LPS] + [(f'W-{w}', 'ps', WPS[w]) if w in WPS else (f'W-{w}', 'text', w) for w in sorted(words)] + [(k, 'text', v) for k, v in sorted(sents.items())]
for key, kind, val in jobs:
    redo = REDO or (ONLY and key.startswith(ONLY))
    if not redo and os.path.exists(os.path.join(out, key + '.mp3')):
        continue
    try:
        if key.startswith('L-') and key[2:].upper() in LCUT:
            try:
                w, st, n = LCUT[key[2:].upper()]; a = stretch(cut_from_word(w, st, n), 0.5)
            except Exception as e:
                print('切音失敗，改用音標', key, e); a = wav_ps(val)
        elif kind == 'ps' and key.startswith('P-') and key[2:] in CUT:
            try:
                w, st, n = CUT[key[2:]]; a = cut_from_word(w, st, n)
                if key[2:] in STRETCH: a = stretch(a, STRETCH[key[2:]])
            except Exception as e:
                print('切音失敗，改用音標', key, e); a = wav_ps(val)
        else:
            # 單字和句子唸慢一點、字和字分開一點（家長回報太快、有點黏音）：句子 0.72 倍速、單字 0.8 倍速
            a = wav_word(val, kind) if key.startswith('W-') else wav_ps(val) if kind == 'ps' else wav_text(val, 0.72)
    except Exception as e:
        print('音標合成失敗，改用拼法', key, e)
        a = (wav_text(LNAME[key[2:].upper()]) if key.startswith('L-') else wav_text(PHON_TXT[key[2:]])) if kind == 'ps' else None
    if a is None or len(a) < 600:
        print('沒有聲音', key); continue
    save(key, a); print('ok', key, f'{len(a) / 24000:.2f}s', flush=True)

import hashlib  # 網址加上內容雜湊：重做的音檔網址會變，iPad 不會一直播舊的快取
man = {f[:-4]: f'voice/en/{f}?h=' + hashlib.md5(open(os.path.join(out, f), 'rb').read()).hexdigest()[:8] for f in sorted(os.listdir(out)) if f.endswith('.mp3')}
json.dump(man, open(os.path.join(out, 'manifest.json'), 'w'), indent=0, sort_keys=True)
print('英文音檔', len(man))
