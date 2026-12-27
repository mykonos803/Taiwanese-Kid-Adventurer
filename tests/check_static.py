"""靜態檢查：程式語法、JSON、語音檔、離線清單、禁用字（不用開瀏覽器）
"""
import glob
import hashlib
import json
import os
import re
import subprocess
import tempfile

from kit import ROOT

FORBIDDEN = ['菲菲', 'kids-learn-c9b27']   # 朋友的名字與 Firebase 專案不能出現


def p(*a):
    return os.path.join(ROOT, *a)


def run(r):
    html = open(p('index.html'), encoding='utf-8').read()

    # 1. 程式語法：把 index.html 裡的 <script> 拿出來給 node 檢查
    scripts = re.findall(r'<script(?![^>]*\bsrc=)[^>]*>(.*?)</script>', html, re.S)
    for i, js in enumerate(scripts + [open(p('pet3d.js'), encoding='utf-8').read(), open(p('sw.js'), encoding='utf-8').read()]):
        if 'import ' in js[:2000] and 'export ' in js:
            continue
        with tempfile.NamedTemporaryFile('w', suffix='.js', delete=False, encoding='utf-8') as f:
            f.write(js)
        res = subprocess.run(['node', '--check', f.name], capture_output=True, text=True)
        os.unlink(f.name)
        r.check(res.returncode == 0, f'第 {i + 1} 段程式語法錯誤：{res.stderr.strip()[:300]}')

    # 2. 版本號
    r.check(re.search(r"const VERSION = 'tka-\d+';", open(p('sw.js'), encoding='utf-8').read()), 'sw.js 找不到 VERSION')
    r.check(re.search(r'pet3d\.js\?v=\d+', html), 'index.html 沒有帶版本號載入 pet3d.js')

    # 3. JSON 都能讀
    files = (glob.glob(p('data', '**', '*.json'), recursive=True) + glob.glob(p('stories', '**', '*.json'), recursive=True)
             + glob.glob(p('voice', '**', '*.json'), recursive=True) + [p('emoji', 'list.json'), p('offline.json'), p('manifest.webmanifest')])
    bad = []
    for f in files:
        try:
            json.load(open(f, encoding='utf-8'))
        except Exception as e:
            bad.append(f'{os.path.relpath(f, ROOT)}：{e}')
    r.check(not bad, 'JSON 讀不了：' + '；'.join(bad[:5]))
    r.ok(len(files) - len(bad))

    # 4. 語音：lines.tsv 每句都有檔案；三份 manifest 指到的檔案都存在
    missing = []
    for line in open(p('voice', 'lines.tsv'), encoding='utf-8'):
        if '\t' in line:
            k, t = line.rstrip('\n').split('\t', 1)
            if not os.path.exists(p('voice', k + '.mp3')):
                missing.append(t)
    if missing:
        r.warn(f'{len(missing)} 句還沒產生語音（會改用 iPad 語音）：{"、".join(missing[:8])}')
    for man in ('voice/manifest.json', 'voice/en/manifest.json', 'voice/zy/manifest.json'):
        m = json.load(open(p(man), encoding='utf-8'))
        gone = [t for t, u in m.items() if not os.path.exists(p(u.split('?')[0]))]
        r.check(not gone, f'{man} 有 {len(gone)} 個檔案不存在：{gone[:5]}')

    # 5. offline.json 跟實際檔案一致（新增圖片、模型、資料後要重跑 tools/build_offline.py）
    want = {}
    for d in ['emoji', 'img', 'icons', 'models', 'rooms', 'stories', 'data', 'vendor']:
        for base, _, names in os.walk(p(d)):
            for n in names:
                if n.startswith('.') or os.path.splitext(n)[1].lower() in {'.log', '.txt', '.md', '.py'}:
                    continue
                f = os.path.join(base, n)
                want[os.path.relpath(f, ROOT).replace(os.sep, '/')] = hashlib.md5(open(f, 'rb').read()).hexdigest()[:8]
    have = dict(json.load(open(p('offline.json')))['files'])
    diff = sorted(set(want.items()) ^ set(have.items()))
    r.check(not diff, f'offline.json 過期（{len(diff)} 處不同，例如 {diff[:3]}）→ 請跑 python3 tools/build_offline.py')

    # 6. 禁用字
    tracked = subprocess.run(['git', 'ls-files'], cwd=ROOT, capture_output=True, text=True).stdout.split()
    hits = []
    for f in tracked:
        if os.path.splitext(f)[1] in {'.html', '.js', '.json', '.tsv', '.md', '.txt', '.py', '.yml'} and not f.startswith('tests/'):
            try:
                t = open(p(f), encoding='utf-8').read()
            except Exception:
                continue
            hits += [f'{f}：{w}' for w in FORBIDDEN if w in t]
    r.check(not hits, '出現不該有的字：' + '；'.join(hits[:5]))
