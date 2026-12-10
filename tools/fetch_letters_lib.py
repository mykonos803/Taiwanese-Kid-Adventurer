"""fetch_letters.py 的共用函式（下載、維基 API、音高、授權資訊）。"""
import hashlib, json, os, re, subprocess, time, urllib.error, urllib.parse, urllib.request
import numpy as np
import sys; sys.path.insert(0, 'tools')

OUT = 'voice/en'
UA = {'User-Agent': 'TaiwaneseKidAdventurer/1.0 (https://github.com/mykonos803/Taiwanese-Kid-Adventurer; educational app)'}
OK_LIC = re.compile(r'^(public domain|pd|cc0|cc[- ]by(-sa)?[- ]\d)', re.I)


def get(url):
    # 維基有流量限制：每次請求間隔一下，被擋（429）就等久一點再試
    for k in range(5):
        time.sleep(1.5)
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code != 429 or k == 4: raise
            print('  被限流，等一下再試', flush=True); time.sleep(15 * (k + 1))


def api(base, **q):
    q.update(format='json', formatversion='2')
    return json.loads(get(base + '?' + urllib.parse.urlencode(q)))


def files_on_page(title):
    """維基詞典頁面上用到的所有音檔"""
    d = api('https://en.wiktionary.org/w/api.php', action='parse', page=title, prop='images', redirects=1)
    return [f for f in d.get('parse', {}).get('images', []) if re.search(r'\.(ogg|oga|wav|mp3|flac)$', f, re.I)]


def candidates(letter, files):
    """這個字母名稱的所有錄音（En-us-a.ogg、En-uk-a.ogg、LL-Q1860 (eng)-某人-A.wav…）"""
    L = letter.lower()
    pats = [rf'^En-(us|uk|au|ca|nz)-{L}\.(ogg|oga)$', rf'^En-us-{L}-letter', rf'^En-us-letter[-_ ]{L}\b', rf'^LL-Q1860 \(eng\)-.*-{L}\.(wav|ogg|flac)$']
    return [f for f in files if any(re.search(p, f, re.I) for p in pats)]


def pitch(path):
    """說話聲音的音高（Hz）：女生約 155～260，男生約 90～150"""
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', path, '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], capture_output=True).stdout
    x = np.frombuffer(raw, np.float32); sr = 16000; N = 640; f0 = []
    for i in range(0, len(x) - N, N // 2):
        fr = x[i:i + N] - np.mean(x[i:i + N])
        if np.sqrt(np.mean(fr ** 2)) < 0.03: continue
        ac = np.correlate(fr, fr, 'full')[N - 1:]; lo, hi = sr // 400, sr // 70
        k = lo + int(np.argmax(ac[lo:hi]))
        if ac[k] > 0.4 * ac[0]: f0.append(sr / k)
    return float(np.median(f0)) if f0 else 0.0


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


