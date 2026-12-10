"""用 Whisper 語音辨識（MIT 授權）把故事的中文音檔「聽」一遍，跟原文比對拼音，找出唸錯、漏念或亂念的句子。
比拼音而不是比字：同音字、簡繁體差異都不算錯。結果寫到 voice/_check_zh.txt（只列可疑的）。
在 GitHub Actions 執行：python tools/check_zh.py   （ALL=yes 會檢查全部中文音檔，比較久）"""
import json, os, re, difflib
from faster_whisper import WhisperModel
from pypinyin import lazy_pinyin

man = json.load(open('voice/manifest.json', encoding='utf-8'))
st = json.load(open('stories/stories.json', encoding='utf-8'))
st = st if isinstance(st, list) else st['stories']
want = set()
for s in st:
    want.add(s['t']); want.update(s['p'])
    for l in s['p']:
        want.update(x.strip() for x in re.findall(r'[^。！？]*[。！？]+[」』]?|[^。！？]+$', l) if x.strip())
keys = [k for k in man if k != '_tail' and (os.environ.get('ALL') == 'yes' or k in want)]
han = lambda t: ''.join(re.findall(r'[一-鿿]', t))
py = lambda t: lazy_pinyin(han(t))
model = WhisperModel(os.environ.get('MODEL', 'small'), device='cpu', compute_type='int8')
bad = []
for k in sorted(keys):
    if not han(k): continue
    f = man[k].split('?')[0]
    if not os.path.exists(f): continue
    segs, _ = model.transcribe(f, language='zh', beam_size=5, initial_prompt='以下是繁體中文的兒童故事句子。')
    h = ''.join(s.text for s in segs)
    r = difflib.SequenceMatcher(None, py(k), py(h)).ratio()
    ok = r >= 0.85
    print(('ok ' if ok else '?? ') + f'{r:.2f}  {k}  聽到：{h}', flush=True)
    if not ok: bad.append(f'{r:.2f}\t{f}\t應該是：{k}\t聽到：{h}')
bad.sort()
open('voice/_check_zh.txt', 'w', encoding='utf-8').write(f'中文語音辨識檢查：可疑 {len(bad)} 個（共 {len(keys)} 句，分數越低越可能唸錯）\n' + '\n'.join(bad) + '\n')
print('可疑', len(bad))
