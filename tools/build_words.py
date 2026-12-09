"""從教育部《重編國語辭典修訂本》（CC BY-ND 3.0 TW，g0v/moedict-data 轉成 JSON）整理課本生字的解釋與造詞。
用法：python3 tools/build_words.py <dict-revised.json> → data/words.json
每個字：z 注音、d 解釋（照辭典原文，不改寫）、w 造詞 [[詞, 注音], ...]
"""
import glob, json, re, sys
src = sys.argv[1]
D = json.load(open(src, encoding='utf-8'))
by = {e['title']: e for e in D}
books = [json.load(open(f, encoding='utf-8')) for f in sorted(glob.glob('data/*.json')) if not f.endswith('words.json')]
chars, zy, order = [], {}, {}
for b in sorted(books, key=lambda b: (int(b.get('grade') or 9), str(b.get('sem') or ''))):
    lv = int(b.get('grade') or 9) * 2 + (0 if str(b.get('sem')) in ('1', '上', 'a') else 1)
    for l in b['lessons']:
        for c in l['chars']:
            if c not in order:
                order[c] = lv; chars.append(c)
    for c, z in (b.get('zy') or {}).items():
        zy.setdefault(c, z)
known = set(chars)
corpus = '\n'.join(q['s'].replace('___', q['a']) for b in books for q in b.get('questions', []))
freq = lambda w: corpus.count(w)
norm = lambda s: re.sub(r'\s+', ' ', (s or '').replace('　', ' ')).strip()
clean = lambda s: re.sub(r'（[^）]*）|\([^)]*\)', '', s).strip()
def wzy(w):
    e = by.get(w)
    if not e: return ''
    h = e['heteronyms'][0]
    return norm(h.get('bopomofo', ''))
out = {}
for c in chars:
    e = by.get(c)
    if not e: continue
    hs = e['heteronyms']; want = norm(zy.get(c, ''))
    h = next((h for h in hs if norm(h.get('bopomofo')) == want), None) or next((h for h in hs if '讀音' not in json.dumps(h, ensure_ascii=False)), hs[0])
    defs = [d for d in h.get('definitions', []) if d.get('def') and not d['def'].startswith('(')]
    d0 = defs[0]['def'] if defs else ''
    d0 = re.split(r'(?<=。)', d0)[0]  # 只取第一句
    BAD = ('古', '舊時', '文言', '佛', '書札', '帝王', '詈', '罵', '戲稱', '譏', '鴉片', '死', '殺', '屍', '賭', '酒', '菸', '煙', '色情', '妓', '馬屁', '奉承')
    def ok(w):
        if not re.fullmatch(r'[一-鿿]{2,4}', w) or c not in w: return False
        if any(x not in known for x in w): return False
        ee = by.get(w)
        if ee:
            t = json.dumps(ee['heteronyms'][0].get('definitions', [])[:1], ensure_ascii=False)
            if any(k in t for k in BAD): return False
        return not any(k in w for k in ('死', '殺', '酒', '煙', '菸', '賭', '屁'))
    cand = {}
    for d in defs:
        for ex in d.get('example', []):
            for w in re.findall(r'「([^「」]{2,4})」', ex):
                if ok(w): cand[w] = (0 if freq(w) else 1, -freq(w), max(order.get(x, 30) for x in w), len(w))
    for w in by:
        if 2 <= len(w) <= 3 and c in w and w not in cand and ok(w):
            f = freq(w)
            if f >= 2: cand[w] = (0, -f, max(order.get(x, 30) for x in w), len(w))
    words = [w for w, _ in sorted(cand.items(), key=lambda kv: kv[1])][:4]
    out[c] = {'z': norm(h.get('bopomofo', '')), 'd': d0, 'w': [[w, wzy(w)] for w in words[:4]]}
json.dump(out, open('data/words.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('字數', len(out), '/', len(chars))
