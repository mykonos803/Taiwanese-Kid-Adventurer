"""把 EXTRA（逗號分隔的句子）和 BOOKS（課本代號）的字句加進 voice/lines.tsv。在 BreezyVoice 資料夾執行。"""
import hashlib, os
R = os.environ.get('REPO', '../repo')
p = f'{R}/voice/lines.tsv'
have = {l.split('\t', 1)[1].strip() for l in open(p, encoding='utf-8') if '\t' in l}
import json
add = []
def a(t):
    t = t.strip()
    if t and t not in have and t not in add:
        add.append(t)
for t in os.environ.get('EXTRA', '').replace('，', ',').split(','):
    a(t)
for k in os.environ.get('BOOKS', '').replace('，', ',').split(','):
    k = k.strip()
    if not k or not os.path.exists(f'{R}/data/{k}.json'):
        continue
    d = json.load(open(f'{R}/data/{k}.json', encoding='utf-8'))
    for l in d['lessons']:
        for c in l['chars']:
            a(c)
    for q in d['questions']:
        a(q['s'].replace('___', q['a']))
with open(p, 'a', encoding='utf-8') as f:
    for t in add:
        f.write('v' + hashlib.md5(t.encode()).hexdigest()[:10] + '\t' + t + '\n')
print('新增句子：', add)
