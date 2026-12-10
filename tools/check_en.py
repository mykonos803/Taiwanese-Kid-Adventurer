"""用語音辨識（Whisper，MIT 授權）把每個英文音檔「聽」一次，看聽到的字對不對，找出可能唸錯的單字和句子。
結果寫到 voice/en/_check.txt（只列可疑的）。在 GitHub Actions 執行：python tools/check_en.py"""
import glob, json, os, re, subprocess
from faster_whisper import WhisperModel

html = open('index.html', encoding='utf-8').read()
words = set()
for m in re.finditer(r"const (?:EW|ABC)=\[(.*?)\];", html, re.S):
    words |= {w.lower() for w in re.findall(r"'([A-Za-z][a-z ]+)'", m.group(1)) if len(w) > 1}
m = re.search(r"const DOLCH=\[(.*?)\]\.map", html, re.S)
for line in re.findall(r'"([^"]+)"', m.group(1)):
    words |= {w.lower() for w in line.split() if len(w) > 1}
def djb(t):
    h = 5381
    for c in t: h = ((h * 33) ^ ord(c)) & 0xffffffff
    return format(h, 'x')
sents = {}
m = re.search(r"const SWS=\[(.*?)\];", html, re.S)
for sen in re.findall(r"\['[^']*','([^']+)'", m.group(1)): sents['S-' + djb(sen)] = sen

model = WhisperModel('small.en', device='cpu', compute_type='int8')
norm = lambda t: re.sub(r"[^a-z' ]", '', t.lower().replace('-', ' ')).strip()
# 同音字或辨識常見的寫法差異，不算錯
SAME = {'two': {'to', 'too', '2'}, 'to': {'two', 'too'}, 'too': {'to', 'two'}, 'four': {'for', '4'}, 'for': {'four'}, 'eight': {'ate', '8'}, 'ate': {'eight', '8'},
        'one': {'won', '1'}, 'right': {'write'}, 'write': {'right'}, 'red': {'read'}, 'read': {'red', 'reed'}, 'see': {'sea', 'c'}, 'by': {'buy', 'bye'}, 'buy': {'by', 'bye'},
        'their': {'there', "they're"}, 'there': {'their', "they're"}, 'know': {'no'}, 'no': {'know'}, 'its': {"it's"}, 'i': {'eye', 'aye'}, 'eye': {'i', 'aye'},
        'three': {'3'}, 'five': {'5'}, 'six': {'6'}, 'seven': {'7'}, 'ten': {'10'}, 'bee': {'b', 'be'}, 'be': {'bee', 'b'}, 'pen': {'pin'}, 'well': {'will'}}
bad = []
def heard(path, kind):
    segs, _ = model.transcribe(path, language='en', beam_size=5, vad_filter=False,
                               initial_prompt=None if kind == 'S' else 'A single English word for children:')
    return norm(' '.join(s.text for s in segs))
for w in sorted(words):
    f = f'voice/en/W-{w}.mp3'
    if not os.path.exists(f): continue
    h = heard(f, 'W'); hw = h.split()
    ok = w in hw or h.replace(' ', '') == w.replace(' ', '') or any(x in SAME.get(w, ()) for x in hw)
    print(('ok ' if ok else '?? ') + f'W-{w}  聽到：{h}', flush=True)
    if not ok: bad.append(f'W-{w}\t應該是：{w}\t聽到：{h}')
for k, sen in sorted(sents.items()):
    f = f'voice/en/{k}.mp3'
    if not os.path.exists(f): continue
    h = heard(f, 'S'); want = norm(sen).split(); got = h.split()
    miss = [x for x in want if x not in got and not (SAME.get(x, set()) & set(got))]
    print(('ok ' if not miss else '?? ') + f'{k}  {sen}  聽到：{h}', flush=True)
    if miss: bad.append(f'{k}\t應該是：{sen}\t聽到：{h}\t少了：{" ".join(miss)}')
open('voice/en/_check.txt', 'w', encoding='utf-8').write(f'語音辨識檢查：可疑 {len(bad)} 個（單字 {len(words)}、句子 {len(sents)}）\n' + '\n'.join(bad) + '\n')
print('可疑', len(bad))
