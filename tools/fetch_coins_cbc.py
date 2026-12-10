"""從中央銀行網站下載現行新臺幣硬幣圖片。中央銀行網站內容採「政府資料開放授權條款－第1版」（OGDL-Taiwan-1.0，與 CC BY 4.0 相容），
使用時要註明出處：中央銀行。圖片存到 img/coins/cbc/，頁面標題和網址寫到 img/coins/cbc/list.txt。
在 GitHub Actions 執行：python3 tools/fetch_coins_cbc.py"""
import os, re, time, urllib.request
UA = {'User-Agent': 'Mozilla/5.0 (TaiwaneseKidAdventurer educational app)'}
B = 'https://www.cbc.gov.tw'
OUT = 'img/coins/cbc'; os.makedirs(OUT, exist_ok=True)
def get(u):
    time.sleep(1)
    return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60).read()
rows = []
for lang, idx in [('en', '/en/np-775-2.html'), ('tw', '/tw/np-775-1.html')]:
    try: h = get(B + idx).decode('utf-8', 'ignore')
    except Exception as e: print('idx fail', idx, e); continue
    print('index size', len(h), 'cp links:', sorted(set(re.findall(r'cp-[0-9]+-[0-9]+-[0-9A-Za-z]+-[0-9]\.html', h)))[:80], flush=True)
    pages = sorted(set(re.findall(r'cp-775-[0-9]+-[0-9A-Za-z]+-[0-9]\.html', h)))
    if lang == 'en': pages = sorted(set(pages) | {'cp-775-26908-6E769-2.html', 'cp-775-26909-F48DD-2.html', 'cp-775-26910-961DB-2.html', 'cp-775-26914-1A4D8-2.html'})
    print(lang, len(pages), pages, flush=True)
    for p in pages:
        u = p if p.startswith('http') else B + (p if p.startswith('/') else f'/{lang}/' + p)
        try: ph = get(u).decode('utf-8', 'ignore')
        except Exception as e: print('page fail', u, e); continue
        t = re.search(r'<title>(.*?)</title>', ph, re.S); t = re.sub(r'\s+', ' ', t.group(1)).strip() if t else ''
        h2 = re.findall(r'<h2[^>]*>(.*?)</h2>', ph, re.S); name = re.sub(r'<[^>]+>|\s+', ' ', h2[-1]).strip() if h2 else t
        imgs = re.findall(r'src="([^"]*(?:Public/Old/Data|Public/Images|Public/Data)[^"]+\.(?:jpe?g|png|gif))"', ph, re.I)
        for k, s in enumerate(i for i in imgs if 'Styles' not in i and '201912/505' not in i and '202006/127' not in i and '201905/876' not in i):
            su = s if s.startswith('http') else B + '/' + s.lstrip('/').replace(f'{lang}/~/', '')
            su = su.replace('/~/', '/')
            fn = f"{lang}-{re.sub(r'[^0-9A-Za-z]+', '_', p.split('/')[-1])}-{k}{os.path.splitext(s)[1].lower()}"
            try: open(os.path.join(OUT, fn), 'wb').write(get(su)); rows.append(f'{fn}\t{name}\t{u}\t{su}')
            except Exception as e: print('img fail', su, e)
open(os.path.join(OUT, 'list.txt'), 'w', encoding='utf-8').write('出處：中央銀行（政府資料開放授權條款－第1版）\n' + '\n'.join(rows) + '\n')
print('\n'.join(rows))
