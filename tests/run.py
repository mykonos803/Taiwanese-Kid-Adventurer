#!/usr/bin/env python3
"""台灣小孩冒險家：一鍵回歸測試。

    python3 tests/run.py            # 全部（約 15–25 分鐘）
    python3 tests/run.py --quick    # 快速版：只用 iPad 直拿、每個遊戲少答幾題、不掃語音
    python3 tests/run.py games ui   # 只跑指定項目

會自己在 repo 根目錄開 http://localhost:8765 。結果：全部通過回傳 0，有失敗回傳 1。
「注意」不算失敗，是值得人看一眼的地方。
"""
import importlib
import os
import socket
import subprocess
import sys
import time
import traceback

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)

CHECKS = ['static', 'ui', 'games', 'logic', 'baby', 'parent', 'contrast', 'offline', 'voice', 'voicecov', 'review']


class Report:
    def __init__(self, quick):
        self.quick = quick
        self.fails, self.warns, self.oks = [], [], 0
        self.cur = ''

    def ok(self, n=1):
        self.oks += n

    def fail(self, msg):
        self.fails.append(f'[{self.cur}] {msg}')
        print(f'  ✗ {msg}', flush=True)

    def warn(self, msg):
        self.warns.append(f'[{self.cur}] {msg}')
        print(f'  ! {msg}', flush=True)

    def check(self, cond, msg):
        if cond:
            self.ok()
        else:
            self.fail(msg)
        return cond


def port_open(port):
    with socket.socket() as s:
        return s.connect_ex(('127.0.0.1', port)) == 0


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('-')]
    quick = '--quick' in sys.argv
    names = args or [c for c in CHECKS if not (quick and c == 'voice')]
    srv = None
    if not port_open(8765):
        srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8765'], cwd=ROOT,
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(50):
            if port_open(8765):
                break
            time.sleep(0.1)
    r = Report(quick)
    t0 = time.time()
    try:
        for n in names:
            r.cur = n
            mod = importlib.import_module('check_' + n)
            print(f'▶ {n}：{mod.__doc__.strip().splitlines()[0]}', flush=True)
            t = time.time()
            try:
                mod.run(r)
            except Exception:
                r.fail('測試本身出錯：' + traceback.format_exc(limit=3).replace('\n', ' ')[-400:])
            print(f'  （{time.time() - t:.0f} 秒）', flush=True)
    finally:
        if srv:
            srv.terminate()
    print(f'\n通過 {r.oks} 項，失敗 {len(r.fails)} 項，注意 {len(r.warns)} 項，共 {time.time() - t0:.0f} 秒')
    for f in r.fails:
        print('✗', f)
    for w in r.warns:
        print('!', w)
    sys.exit(1 if r.fails else 0)


if __name__ == '__main__':
    main()
