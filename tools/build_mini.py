"""從教育部《國語小字典》（CC BY-ND 3.0 TW，教育部國語辭典公眾授權網）取出 App 用到的字：部首、筆畫、注音、解釋。
解釋照原文，不改寫（只拿掉頭尾空白）。
用法：python3 tools/build_mini.py <dict_mini_2008_20190331.xls> → data/mini.json  {字: [部首, 筆畫, 注音, 解釋]}"""
import sys, json, glob, re, pathlib
import pandas as pd
root = pathlib.Path(__file__).resolve().parent.parent
d = pd.read_excel(sys.argv[1])
need = set(json.load(open(root / 'data' / 'words.json', encoding='utf-8')))
for f in glob.glob(str(root / 'data' / '*-*.json')):
    for l in json.load(open(f, encoding='utf-8'))['lessons']: need |= set(l['chars'])
out = {}
for _, r in d.iterrows():
    c = str(r['單字']).strip()
    if c in need:
        out[c] = [str(r['部首']).strip(), int(r['單字筆畫']), ' / '.join(x.strip() for x in str(r['注音']).split('\n') if x.strip()), str(r['解釋']).strip()]
(root / 'data' / 'mini.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
print(len(need), 'need', len(out), 'found')
