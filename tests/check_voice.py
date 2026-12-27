"""語音檔品質：每個中文語音檔都不能是空白、太短或太小聲（需要 ffmpeg）
標準：平均音量低於 -40dB、短於 0.35 秒、或每個字不到 0.12 秒，都算壞掉。
"""
import json
import os
import re
import shutil
import subprocess
from concurrent.futures import ThreadPoolExecutor

from kit import ROOT


def probe(item):
    t, u = item
    f = os.path.join(ROOT, u.split('?')[0])
    e = subprocess.run(['ffmpeg', '-hide_banner', '-i', f, '-af', 'volumedetect', '-f', 'null', '-'],
                       capture_output=True, text=True).stderr
    m = re.search(r'mean_volume: ([-\d.]+)', e)
    d = re.search(r'Duration: (\d+):(\d+):([\d.]+)', e)
    dur = float(d.group(3)) + 60 * int(d.group(2)) if d else 0
    return t, float(m.group(1)) if m else -99, dur


def run(r):
    if not shutil.which('ffmpeg'):
        r.warn('沒有 ffmpeg，跳過語音掃描')
        return
    man = json.load(open(os.path.join(ROOT, 'voice', 'manifest.json'), encoding='utf-8'))
    with ThreadPoolExecutor(8) as ex:
        res = list(ex.map(probe, man.items()))
    bad = []
    for t, mv, dur in res:
        n = len(re.sub(r'[，。？！、：；「」\s]', '', t))
        if mv < -40 or dur < 0.35 or dur < 0.12 * n:
            bad.append(f'{t}（{mv}dB {dur:.2f}s）')
    r.ok(len(res) - len(bad))
    r.check(not bad, f'{len(bad)} 個語音檔有問題：{"、".join(bad[:10])}')
