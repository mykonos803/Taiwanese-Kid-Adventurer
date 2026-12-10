"""找 37 個注音符號的真人錄音（維基詞典 en/zh 的「ㄅ」等頁面用到的音檔、維基共享資源搜尋），只收開放授權。
候選轉成 mp3 存到 voice/zy/cand/，清單（符號、檔名、授權、作者、音高）寫到 voice/zy/cand/list.txt，之後挑選再接進 App。
在 GitHub Actions 執行：python3 tools/fetch_zhuyin.py"""
import os, re, sys, subprocess, urllib.parse
sys.path.insert(0, 'tools')
from fetch_letters_lib import get, api, pitch, info, OK_LIC
OUT = 'voice/zy/cand'; os.makedirs(OUT, exist_ok=True)
SYMS = 'ㄅㄆㄇㄈㄉㄊㄋㄌㄍㄎㄏㄐㄑㄒㄓㄔㄕㄖㄗㄘㄙㄧㄨㄩㄚㄛㄜㄝㄞㄟㄠㄡㄢㄣㄤㄥㄦ'
AUD = re.compile(r'\.(ogg|oga|wav|mp3|flac|opus|webm)$', re.I)
rows = []
for k, s in enumerate(SYMS):
    files = set()
    for base in ['https://en.wiktionary.org/w/api.php', 'https://zh.wiktionary.org/w/api.php']:
        try:
            d = api(base, action='parse', page=s, prop='images', redirects=1)
            files |= {f for f in d.get('parse', {}).get('images', []) if AUD.search(f)}
        except Exception as e: print('page fail', base, s, e)
    try:
        d = api('https://commons.wikimedia.org/w/api.php', action='query', list='search', srsearch=f'"{s}" filetype:audio', srnamespace=6, srlimit=20)
        files |= {r['title'][5:] for r in d['query']['search']}
    except Exception as e: print('search fail', s, e)
    print(s, len(files), sorted(files)[:12], flush=True)
    for j, f in enumerate(sorted(files)[:8]):
        m = info(f)
        if not m or not OK_LIC.search(m['license'] or ''): print('  授權不符', f, m and m['license']); continue
        src = f'/tmp/_z{k}_{j}' + os.path.splitext(f)[1]
        try: open(src, 'wb').write(get(m['url']))
        except Exception as e: print('  dl fail', f, e); continue
        dst = os.path.join(OUT, f'{k:02d}-{j}.mp3')
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', src, '-ac', '1', '-ar', '24000', '-b:a', '48k', dst])
        dur = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', dst], capture_output=True, text=True).stdout.strip()
        rows.append(f'{s}\t{k:02d}-{j}.mp3\t{f}\t{m["license"]}\t{m["artist"]}\t{pitch(src):.0f}Hz\t{dur}s\t{m["page"]}')
open(os.path.join(OUT, 'list.txt'), 'w', encoding='utf-8').write('\n'.join(rows) + '\n')
print('\n'.join(rows)); print('候選', len(rows))
