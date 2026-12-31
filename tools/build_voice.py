"""用 BreezyVoice（聯發科研究院，Apache 2.0）把 voice/lines.tsv 的固定句子做成音檔。
在 GitHub Actions 裡執行，工作目錄是 BreezyVoice 的資料夾：
    python build_voice.py <repo 路徑>
已經做過的句子會跳過；每做完幾句就更新 voice/manifest.json（句子 → 音檔路徑）。
"""
import re, json
import os
import subprocess
import sys
import time

repo = os.path.abspath(sys.argv[1])
sys.path.insert(0, os.getcwd())
import onnxruntime as _ort  # noqa: E402

# 新版 onnxruntime 要指定執行裝置，g2pw 沒有指定：一律用 CPU
_IS = _ort.InferenceSession


class _CpuSession(_IS):
    def __init__(self, *a, **k):
        k.setdefault('providers', ['CPUExecutionProvider'])
        super().__init__(*a, **k)


_ort.InferenceSession = _CpuSession
from g2pw import G2PWConverter  # noqa: E402
from single_inference import CustomCosyVoice, single_inference  # noqa: E402

PROMPT_WAV = os.environ.get('PROMPT_WAV', 'data/example.wav')
PROMPT_TEXT = os.environ.get('PROMPT_TEXT', '在密碼學中，加密是將明文資訊改變為難以讀取的密文內容，使之不可讀的方法。只有擁有解密方法的對象，經由解密過程，才能將密文還原為正常可讀的內容。')
LIMIT = int(os.environ.get('LIMIT', '0') or 0)

vdir = os.path.join(repo, 'voice')
lines = [l.rstrip('\n').split('\t', 1) for l in open(os.path.join(vdir, 'lines.tsv'), encoding='utf-8') if '\t' in l]
man_path = os.path.join(vdir, 'manifest.json')
man = json.load(open(man_path, encoding='utf-8')) if os.path.exists(man_path) else {}
todo = [(i, t) for i, t in lines if os.environ.get('REDO') == 'yes' or not os.path.exists(os.path.join(vdir, i + '.mp3'))]
if LIMIT:
    todo = todo[:LIMIT]
SHARD = os.environ.get('SHARD', '')
if SHARD:
    k, N = (int(x) for x in SHARD.split('/'))
    todo = todo[k::N]
print(f'共 {len(lines)} 句，這次要做 {len(todo)} 句', flush=True)

model = CustomCosyVoice('MediaTek-Research/BreezyVoice-300M')
conv = G2PWConverter()


def level(src, dst, target=-15.0):
    """每個音檔量一次響度，再補到同樣大聲（短句也不會偏小），最後限制峰值避免破音。"""
    r = subprocess.run(['ffmpeg', '-hide_banner', '-i', src, '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True)
    lufs = None
    for ln in r.stderr.splitlines():
        ln = ln.strip()
        if ln.startswith('I:') and 'LUFS' in ln:
            lufs = float(ln.split()[1])
    gain = 0 if lufs is None or lufs < -60 else max(-6, min(18, target - lufs))
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', src, '-af', f'volume={gain:.1f}dB,alimiter=limit=0.89:level=false',
                    '-ac', '1', '-ar', '24000', '-b:a', '48k', dst], check=True)


def save():
    import hashlib  # 網址加上內容雜湊：重做的音檔網址會變，iPad 不會一直播舊的快取
    keep = {t: f'voice/{i}.mp3?h=' + hashlib.md5(open(os.path.join(vdir, i + '.mp3'), 'rb').read()).hexdigest()[:8] for i, t in lines if os.path.exists(os.path.join(vdir, i + '.mp3'))}
    if man.get('_tail') or os.environ.get('REDO') == 'yes': keep['_tail'] = 1
    json.dump(keep, open(man_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=0, sort_keys=True)


# 注音符號照台灣小朋友的習慣唸（家長確認）：ㄅㄆㄇㄈ、ㄉㄊㄋㄌㄍㄎㄏ 帶ㄜ、ㄐㄑㄒ 帶ㄧ，都唸一聲；
# 用 BreezyVoice 的手動注音標記「字[:注音聲調]」指定讀音，前面的字只是佔位
# 台灣課本的唸法：ㄅㄆㄇㄈ 帶ㄛ（玻坡摸佛）、ㄉㄊㄋㄌㄍㄎㄏ 帶ㄜ（得特訥勒哥科喝）、ㄐㄑㄒ 帶ㄧ（基欺希），其餘唸本音
SYM = {c: c + 'ㄛ' for c in 'ㄅㄆㄇㄈ'}
SYM.update({c: c + 'ㄜ' for c in 'ㄉㄊㄋㄌㄍㄎㄏ'})
SYM.update({c: c + 'ㄧ' for c in 'ㄐㄑㄒ'})
SYM.update({c: c for c in 'ㄓㄔㄕㄖㄗㄘㄙㄧㄨㄩㄚㄛㄜㄝㄞㄟㄠㄡㄢㄣㄤㄥㄦ'})


# 家長確認：舊的「科」（ㄎㄜ 一聲）是對的唸法，所以聲母都照這個方式（帶ㄜ、一聲）；ㄖ 要唸輕聲（5）
TONE = {'ㄖ': 5}


# 「數」當動詞（數一數、數數看、只數魚）唸三聲 ㄕㄨˇ；後面接字學量…或前面是位單雙次分總…才是名詞四聲（家長回報）
SHU_N_AFTER, SHU_N_BEFORE = set('字學量目據值線'), set('位單雙次分總個倍多少人歲算函係指整奇偶')
def shu_verb(t, k):
    return not ((k + 1 < len(t) and t[k + 1] in SHU_N_AFTER) or (k > 0 and t[k - 1] in SHU_N_BEFORE and not (k + 1 < len(t) and t[k + 1] in '一數看')))


def clean(t):
    # 引號、冒號、刪節號容易讓模型亂唸（語音辨識檢查找出來的），合成前換成一般停頓；連續的標點只留一個
    t = re.sub(r'[「」『』“”"]', '', t).replace('：', '，').replace('……', '，').replace('…', '，')
    return re.sub(r'([，。！？])[，。！？]+', r'\1', t).strip('，')


def mark(t):
    t = clean(t)
    return ''.join(f'他[:{SYM[ch]}{TONE.get(ch, 1)}]' if ch in SYM else '數[:ㄕㄨ3]' if ch == '數' and shu_verb(t, k) else ch for k, ch in enumerate(t))


def stats(path):
    """長度（秒）和平均音量（dB）"""
    r = subprocess.run(['ffmpeg', '-hide_banner', '-i', path, '-af', 'volumedetect', '-f', 'null', '-'], capture_output=True, text=True).stderr
    m = re.search(r'mean_volume: ([-\d.]+)', r)
    d = re.search(r'Duration: (\d+):(\d+):([\d.]+)', r)
    return (int(d.group(2)) * 60 + float(d.group(3)) if d else 0), (float(m.group(1)) if m else -99)


def good(path, t):
    """不能是靜音，也不能短到不像唸完（一個字至少約 0.12 秒）"""
    n = len(re.sub(r'[，。？！、：；\s]', '', clean(t)))
    dur, mv = stats(path)
    return mv > -40 and dur >= max(0.35, 0.12 * n)


def first_part(wav, out):
    """「出，出，出」只留第一次：找第一段夠長的停頓，切在停頓中間"""
    r = subprocess.run(['ffmpeg', '-hide_banner', '-i', wav, '-af', 'silencedetect=noise=-35dB:d=0.12', '-f', 'null', '-'], capture_output=True, text=True).stderr
    starts = [float(x) for x in re.findall(r'silence_start: ([\d.]+)', r)]
    ends = [float(x) for x in re.findall(r'silence_end: ([\d.]+)', r)]
    cut = None
    for a in starts:
        if a > 0.2:  # 前面的是開頭的靜音
            e = next((x for x in ends if x > a), a + 0.1)
            cut = (a + e) / 2
            break
    if cut is None:
        return False
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', wav, '-t', f'{cut:.3f}', out], check=True)
    return True


def synth(t, wav):
    # 只有一兩個字時，模型常唸不出來（變成靜音）：改唸三次，再切下第一次（家長回報單字沒聲音）
    core = re.sub(r'[，。？！、\s]', '', clean(t))
    if len(core) <= 4:  # 三、四個字（兔子的、老虎的）也常唸不清楚，一樣唸三次切第一次
        single_inference(PROMPT_WAV, f'{mark(core)}，{mark(core)}，{mark(core)}。', '/tmp/_rep.wav', model, conv, PROMPT_TEXT)
        if first_part('/tmp/_rep.wav', wav):
            return
    single_inference(PROMPT_WAV, mark(t) + '。', wav, model, conv, PROMPT_TEXT)  # 句尾多一個停頓，最後幾個字才不會被吞掉（家長回報語音不完整）


# 語音辨識把關：BreezyVoice 偶爾會亂唸（家長聽到「久聞」「像如」）。每句做完用 Whisper 聽一遍，
# 拼音相似度不到 0.85 就重做，最多做 3 次留最好的；五個字以上、最好的也不到 0.75 就不存（App 改用 iPad 語音）。
try:
    sys.path.insert(0, os.path.join(repo, 'tools'))
    from asr_zh import Judge
    judge = Judge()
except Exception as e:  # 沒裝 faster-whisper 也能照舊產生
    print('沒有語音辨識，不做發音把關：', e, flush=True)
    judge = None
# 句中停頓超過 0.5 秒的縮成約 0.8 秒：BreezyVoice 常在逗號停 1～2 秒，聽起來卡住，語音辨識也常在那裡就停（誤判成漏唸）
POST = 'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05,areverse,silenceremove=start_periods=1:start_threshold=-58dB:start_silence=0.3,areverse,silenceremove=stop_periods=-1:stop_duration=0.5:stop_threshold=-42dB:stop_silence=0.3,apad=pad_dur=0.15,'


def make_once(t, out, first):
    """做一次，處理成 out；回傳是否通過靜音／長度檢查"""
    wav = '/tmp/_raw.wav'
    if first:
        synth(t, wav)
        af = POST + 'acompressor=threshold=-26dB:ratio=4:attack=4:release=80:makeup=2,loudnorm=I=-15:TP=-1.2:LRA=7'
    else:  # 重做時直接唸整句
        single_inference(PROMPT_WAV, mark(t) + '。', wav, model, conv, PROMPT_TEXT)
        af = POST + 'loudnorm=I=-15:TP=-1.2:LRA=7'
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', wav, '-af', af, '-ac', '1', '-ar', '24000', out], check=True)
    return good(out, t)


t0 = time.time()
for n, (i, t) in enumerate(todo, 1):
    try:
        best, best_r, heard, tries = None, -1, '', 0
        for k in range(3):
            tries += 1
            out = f'/tmp/_try{k}.wav'
            if not make_once(t, out, k == 0):
                continue
            if judge is None:
                best, best_r = out, 1.0
                break
            r, h = judge.score(out, t, strict=True)
            if r > best_r:
                best, best_r, heard = out, r, h
            if r >= 0.85:
                break
        # 語音辨識判斷不準的不擋（仍然重做幾次挑分數最好的）：五到七個字的句子、
        # 狀聲詞（嗡嗡、哞哞）、含注音的句子——這些常常其實唸對了，是辨識聽不懂
        trust = judge is not None and (len(Judge.han(t)) >= 8 or len(Judge.han(t)) <= 4) and not re.search(r'([\u4e00-\u9fff])\1', t) and not re.search(r'[\u3105-\u3129]', t)
        if best is None or (best_r < 0.75 and trust):
            print(f'[{n}/{len(todo)}] 不合格（做了 {tries} 次，辨識分數 {best_r:.2f}，聽到：{heard}），不存 {t}', flush=True)
            continue
        level(best, os.path.join(vdir, i + '.mp3'))
        print(f'[{n}/{len(todo)}] {time.time() - t0:.0f}s  {best_r:.2f}  {t}' + (f'  （做了 {tries} 次）' if tries > 1 else ''), flush=True)
    except Exception as e:  # 單句失敗不影響其他句
        print(f'[{n}/{len(todo)}] 失敗 {t}: {e}', flush=True)
    if n % 10 == 0:
        save()
save()
print('完成', flush=True)
