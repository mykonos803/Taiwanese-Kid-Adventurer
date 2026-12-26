#!/usr/bin/env python3
"""產生 offline.json：App「下載離線資料」要抓的檔案清單（語音另外由 voice/*manifest.json 決定）。

新增或刪除圖片、模型、房間、故事、課本資料後，重跑一次：
    python3 tools/build_offline.py
"""
import hashlib
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIRS = ['emoji', 'img', 'icons', 'models', 'rooms', 'stories', 'data', 'vendor']
SKIP_EXT = {'.log', '.txt', '.md', '.py'}


def main():
    files, total = [], 0
    for d in DIRS:
        for base, _, names in os.walk(os.path.join(ROOT, d)):
            for n in sorted(names):
                if n.startswith('.') or os.path.splitext(n)[1].lower() in SKIP_EXT:
                    continue
                p = os.path.join(base, n)
                rel = os.path.relpath(p, ROOT).replace(os.sep, '/')
                data = open(p, 'rb').read()
                total += len(data)
                files.append([rel, hashlib.md5(data).hexdigest()[:8]])
    files.sort()
    out = {'bytes': total, 'files': files}
    with open(os.path.join(ROOT, 'offline.json'), 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    print(f'offline.json: {len(files)} 個檔案，{total / 1e6:.1f} MB')


if __name__ == '__main__':
    main()
