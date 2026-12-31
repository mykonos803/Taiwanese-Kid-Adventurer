"""用 Whisper 語音辨識（MIT 授權）把中文音檔「聽」一遍，跟原文比對拼音，找出唸錯、漏唸或亂唸的句子。
比拼音而不是比字：同音字、簡繁體差異都不算錯。

在 GitHub Actions 執行（.github/workflows/check-zh-voice.yml）：
    ALL=yes SHARD=3/10 python tools/check_zh.py    # 檢查全部音檔的第 3 份（共 10 份）
    SUSPECT=yes ASR_MODEL=medium ...               # 只用比較準的模型重聽上次可疑的
結果寫到 voice/_check_zh_<份>.tsv：分數、檔案、應該是、聽到（每一句都寫，收集時再挑出可疑的）。
ALL 不是 yes 時只檢查故事的句子。
"""
import json
import os
import re

from asr_zh import Judge

man = json.load(open('voice/manifest.json', encoding='utf-8'))
keys = sorted(k for k in man if k != '_tail')
if os.environ.get('ALL') != 'yes':
    st = json.load(open('stories/stories.json', encoding='utf-8'))
    st = st if isinstance(st, list) else st['stories']
    want = set()
    for s in st:
        want.add(s['t'])
        want.update(s['p'])
        for l in s['p']:
            want.update(x.strip() for x in re.findall(r'[^。！？]*[。！？]+[」』]?|[^。！？]+$', l) if x.strip())
    keys = [k for k in keys if k in want]
if os.environ.get('SUSPECT') == 'yes':  # 只重聽上次可疑的（用比較準的模型再確認一次）
    sus = {l.split('\t')[2][4:] for l in open('voice/_check_zh.txt', encoding='utf-8').readlines()[1:] if l.count('\t') >= 2}
    keys = [k for k in keys if k in sus]
if os.environ.get('USED') == 'yes':  # 只聽 App 實際會播的片段（tests/check_voicecov.py 產生 voice/_used.txt）
    used = set(open('voice/_used.txt', encoding='utf-8').read().split('\n'))
    keys = [k for k in keys if k in used]
k, n = (int(x) for x in os.environ.get('SHARD', '0/1').split('/'))
keys = keys[k::n]
judge = Judge()
out = open(f'voice/_check_zh_{k}.tsv', 'w', encoding='utf-8')
for i, t in enumerate(keys, 1):
    f = man[t].split('?')[0]
    if not os.path.exists(f) or not judge.han(t):
        continue
    r, heard = judge.score(f, t, strict=True)
    out.write(f'{r:.2f}\t{f}\t{t}\t{heard}\t{judge.tone(t, heard):.2f}\n')
    out.flush()
    print(f'[{i}/{len(keys)}] {"ok" if r >= 0.85 else "??"} {r:.2f}  {t}  聽到：{heard}', flush=True)
out.close()
