"""第一步：在維基共享資源（Wikimedia Commons）找新臺幣硬幣（1、5、10、50 元）的照片，只收開放授權的檔案，
把候選縮圖存到 img/coins/cand/，清單（檔名、作者、授權）寫到 img/coins/cand/list.txt，之後挑選、去背再放進遊戲。
在 GitHub Actions 執行（需要網路）：python3 tools/fetch_coins.py"""
import json, os, re, time, urllib.error, urllib.parse, urllib.request
UA = {'User-Agent': 'TaiwaneseKidAdventurer/1.0 (https://github.com/mykonos803/Taiwanese-Kid-Adventurer; educational app)'}
OK_LIC = re.compile(r'^(public domain|pd|cc0|cc[- ]by(-sa)?[- ]\d)', re.I)
API = 'https://commons.wikimedia.org/w/api.php'
OUT = 'img/coins/cand'; os.makedirs(OUT, exist_ok=True)

def get(url):
    for k in range(5):
        time.sleep(1.2)
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r: return r.read()
        except urllib.error.HTTPError as e:
            if e.code != 429 or k == 4: raise
            time.sleep(15 * (k + 1))

def api(**q):
    q.update(format='json', formatversion='2'); return json.loads(get(API + '?' + urllib.parse.urlencode(q)))

files = set()
for s in ['New Taiwan dollar coin', 'NT$1 coin', 'NT$5 coin', 'NT$10 coin', 'NT$50 coin', 'TWD coin', '新臺幣 硬幣', '新台幣 硬幣',
          'Taiwan 1 dollar coin', 'Taiwan 5 dollar coin', 'Taiwan 10 dollar coin', 'Taiwan 50 dollar coin', 'NTD coins', '壹圓', '伍圓', '拾圓', '伍拾圓']:
    try:
        for r in api(action='query', list='search', srsearch=s, srnamespace=6, srlimit=50)['query']['search']: files.add(r['title'])
    except Exception as e: print('search fail', s, e)
cats = ['Category:Coins of the New Taiwan dollar', 'Category:Coins of Taiwan', 'Category:New Taiwan dollar coins']
seen = set()
while cats:
    c = cats.pop()
    if c in seen or len(seen) > 40: continue
    seen.add(c)
    try:
        d = api(action='query', list='categorymembers', cmtitle=c, cmlimit=500, cmtype='file|subcat')
        for m in d['query']['categorymembers']:
            if m['ns'] == 14: cats.append(m['title'])
            else: files.add(m['title'])
    except Exception as e: print('cat fail', c, e)
files = sorted(f for f in files if re.search(r'\.(jpe?g|png|webp|tif?f)$', f, re.I))
print('files', len(files), flush=True)
rows = []; n = 0
for i in range(0, len(files), 40):
    d = api(action='query', titles='|'.join(files[i:i + 40]), prop='imageinfo', iiprop='url|extmetadata|size', iiurlwidth=360)
    for p in d['query']['pages']:
        ii = (p.get('imageinfo') or [{}])[0]; md = ii.get('extmetadata', {})
        lic = md.get('LicenseShortName', {}).get('value', '')
        if not OK_LIC.match(lic): continue
        n += 1; fn = f'{n:03d}.jpg'
        try: open(os.path.join(OUT, fn), 'wb').write(get(ii['thumburl']))
        except Exception as e: print('dl fail', p['title'], e); continue
        art = re.sub('<[^>]+>', '', md.get('Artist', {}).get('value', '')).strip()
        rows.append(f"{fn}\t{p['title']}\t{lic}\t{art}\t{ii.get('width')}x{ii.get('height')}\t{ii.get('url')}")
open(os.path.join(OUT, 'list.txt'), 'w', encoding='utf-8').write('\n'.join(rows) + '\n')
print('candidates', len(rows))
