"""破音字單獨唸時語音常唸錯（例：乾→幹）。找一個「只有一種讀音、讀音相同」的常見字代替發音。
用法：python3 tools/build_homo.py <dict-revised.json> → data/homo.json  {字: 代唸字}"""
import glob, json, re, sys
D = json.load(open(sys.argv[1], encoding='utf-8'))
norm = lambda s: re.sub(r'\s+', ' ', (s or '').replace('　', ' ')).strip()
single = {}
for e in D:
    t = e['title']
    if len(t) == 1 and re.fullmatch(r'[一-鿿]', t):
        single[t] = [norm(h.get('bopomofo')) for h in e['heteronyms'] if h.get('bopomofo')]
books = [json.load(open(f, encoding='utf-8')) for f in sorted(glob.glob('data/*.json')) if re.search(r'/[a-z]+-\d[ab]\.json$', f)]
order, zy = {}, {}
for b in books:
    for l in b['lessons']:
        for c in l['chars']:
            order.setdefault(c, len(order))
    for c, z in (b.get('zy') or {}).items():
        zy.setdefault(c, norm(z))
by_sound = {}
for t, zs in single.items():
    if len(set(zs)) == 1:
        by_sound.setdefault(zs[0], []).append(t)
out = {}
for c in order:
    zs = set(single.get(c, []))
    if len(zs) < 2 or not zy.get(c): continue
    cand = [d for d in by_sound.get(zy[c], []) if d != c and d in order]
    if not cand: continue
    cand.sort(key=lambda d: (order.get(d, 10**6), d))
    out[c] = cand[0]
json.dump(out, open('data/homo.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('破音字代唸', len(out))
