"""從維基詞典（Wiktionary）找 26 個英文字母名稱的真人錄音（美國腔），從維基共享資源（Wikimedia Commons）下載。
只收開放授權（公眾領域、CC0、CC BY、CC BY-SA）的檔案，作者和授權寫進 voice/en/letters-credits.txt。
存成 voice/en/L4-<字母>.mp3，並更新 voice/en/manifest.json（網址加內容雜湊）。
在 GitHub Actions 執行（需要網路）：python3 tools/fetch_letters.py
"""
import hashlib, json, os, re, subprocess, urllib.parse, urllib.request

OUT = 'voice/en'
UA = {'User-Agent': 'TaiwaneseKidAdventurer/1.0 (https://github.com/mykonos803/Taiwanese-Kid-Adventurer; educational app)'}
OK_LIC = re.compile(r'^(public domain|pd|cc0|cc[- ]by(-sa)?[- ]\d)', re.I)


def get(url):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def api(base, **q):
    q.update(format='json', formatversion='2')
    return json.loads(get(base + '?' + urllib.parse.urlencode(q)))


def files_on_page(title):
    """維基詞典頁面上用到的所有音檔"""
    d = api('https://en.wiktionary.org/w/api.php', action='parse', page=title, prop='images', redirects=1)
    return [f for f in d.get('parse', {}).get('images', []) if re.search(r'\.(ogg|oga|wav|mp3|flac)$', f, re.I)]


def pick(letter, files):
    """美國腔、檔名就是這個字母的錄音優先（例：En-us-a.ogg、LL-Q1860 (eng)-xxx-A.wav）"""
    L = letter.lower()
    pats = [rf'^En-us-{L}\.(ogg|oga)$', rf'^En-us-{L}-letter', rf'^En-us-letter[-_ ]{L}\b', rf'^LL-Q1860 \(eng\)-.*-{L}\.(wav|ogg|flac)$', rf'^En-(uk|au|ca)-{L}\.(ogg|oga)$']
    for p in pats:
        for f in files:
            if re.search(p, f, re.I):
                return f
    return None


def info(fname):
    d = api('https://commons.wikimedia.org/w/api.php', action='query', titles='File:' + fname, prop='imageinfo', iiprop='url|extmetadata')
    pages = d['query']['pages']
    if not pages or 'imageinfo' not in pages[0]:
        return None
    ii = pages[0]['imageinfo'][0]; m = ii.get('extmetadata', {})
    val = lambda k: re.sub(r'<[^>]+>', '', (m.get(k) or {}).get('value', '')).strip()
    return {'url': ii['url'], 'license': val('LicenseShortName'), 'artist': val('Artist') or val('Credit'), 'page': 'https://commons.wikimedia.org/wiki/File:' + urllib.parse.quote(fname.replace(' ', '_'))}


def to_mp3(src, dst):
    # 去頭尾靜音、單聲道、音量和其他字母一樣（峰值 -1.5 dB）
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', src, '-af',
                    'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.1,areverse,apad=pad_dur=0.1',
                    '-ac', '1', '-ar', '24000', '/tmp/_l.wav'], check=True)
    r = subprocess.run(['ffmpeg', '-hide_banner', '-i', '/tmp/_l.wav', '-af', 'volumedetect', '-f', 'null', '-'], capture_output=True, text=True)
    mx = next((float(l.split('max_volume:')[1].split()[0]) for l in r.stderr.splitlines() if 'max_volume' in l), -1.0)
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', '/tmp/_l.wav', '-af', f'volume={-1.5 - mx:.1f}dB', '-b:a', '48k', dst], check=True)


credits = ['英文字母真人錄音（L4-*.mp3）來自維基共享資源 Wikimedia Commons，依各檔案的開放授權使用，音量和頭尾靜音經過調整：', '']
got = []
for c in 'ABCDEFGHIJKLMNOPQRSTUVWXYZ':
    try:
        f = pick(c, files_on_page(c))
        if not f:
            print('找不到錄音', c); continue
        meta = info(f)
        if not meta or not OK_LIC.search(meta['license'] or ''):
            print('授權不符或查不到', c, f, meta and meta['license']); continue
        ext = os.path.splitext(f)[1]
        open('/tmp/_src' + ext, 'wb').write(get(meta['url']))
        to_mp3('/tmp/_src' + ext, os.path.join(OUT, f'L4-{c.lower()}.mp3'))
        credits.append(f'{c}：{f}｜{meta["license"]}｜{meta["artist"]}｜{meta["page"]}')
        got.append(c); print('ok', c, f, meta['license'])
    except Exception as e:
        print('失敗', c, e)

open(os.path.join(OUT, 'letters-credits.txt'), 'w', encoding='utf-8').write('\n'.join(credits) + '\n')
man = {f[:-4]: f'voice/en/{f}?h=' + hashlib.md5(open(os.path.join(OUT, f), 'rb').read()).hexdigest()[:8] for f in sorted(os.listdir(OUT)) if f.endswith('.mp3')}
json.dump(man, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=0, sort_keys=True)
print('完成：', ''.join(got), f'{len(got)}/26')
