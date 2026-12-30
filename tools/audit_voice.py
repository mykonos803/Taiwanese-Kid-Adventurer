"""語音細節體檢（聲學）：不用語音辨識，逐檔量長度、靜音、音量、破音，找出聽起來會怪的檔案。
    python3 tools/audit_voice.py            # 檢查中文、英文、注音三組，結果寫到 voice/_audit.txt
需要 ffmpeg。每一項的標準：
  中文每字太快（< 0.17 秒，常是漏唸）或太慢（> 0.70 秒，常是拖長或多唸）
  開頭靜音 > 0.35 秒（按了要等才出聲）、結尾靜音 > 0.8 秒
  句子中間停頓 > 1.0 秒（常是亂唸或卡住）
  整體音量跟同一組中位數差 4 LU 以上（忽大忽小）
  峰值 > -0.3 dBFS（可能破音）
"""
import json
import os
import re
import statistics
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HAN = re.compile(r'[\u4e00-\u9fff]')


def measure(path):
    e = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', path, '-af',
                        'silencedetect=n=-42dB:d=0.25,ebur128=peak=true', '-f', 'null', '-'],
                       capture_output=True, text=True).stderr
    d = re.search(r'Duration: (\d+):(\d+):([\d.]+)', e)
    dur = int(d.group(2)) * 60 + float(d.group(3)) if d else 0
    starts = [float(x) for x in re.findall(r'silence_start: ([-\d.]+)', e)]
    ends = [float(x) for x in re.findall(r'silence_end: ([-\d.]+)', e)]
    lead = ends[0] if starts and starts[0] <= 0.02 and ends else 0.0
    trail = dur - starts[-1] if starts and (len(ends) < len(starts)) else 0.0
    inner = [en - st for st, en in zip(starts, ends) if st > 0.02 and en < dur - 0.05]
    lufs = re.findall(r'I:\s+([-\d.]+) LUFS', e)
    peak = re.findall(r'Peak:\s+([-\d.]+) dBFS', e)
    return {'dur': dur, 'lead': lead, 'trail': max(trail, 0), 'gap': max(inner, default=0),
            'lufs': float(lufs[-1]) if lufs else -99, 'peak': float(peak[-1]) if peak else -99}


def run_set(name, items, zh):
    with ThreadPoolExecutor(os.cpu_count() or 2) as ex:
        res = list(ex.map(lambda kv: (kv[0], kv[1], measure(os.path.join(ROOT, kv[1]))), items))
    med = statistics.median(m['lufs'] for _, _, m in res if m['lufs'] > -70)
    out = []
    for text, f, m in res:
        why = []
        n = len(HAN.findall(text)) if zh else 0
        if zh and n >= 4:
            per = m['dur'] / n
            if per < 0.17:
                why.append(f'太快（每字 {per:.2f} 秒，可能漏唸）')
            elif per > 0.70:
                why.append(f'太慢（每字 {per:.2f} 秒，可能拖長或多唸）')
        if m['lead'] > 0.35:
            why.append(f'開頭靜音 {m["lead"]:.2f} 秒')
        if m['trail'] > 0.8:
            why.append(f'結尾靜音 {m["trail"]:.2f} 秒')
        if m['gap'] > 1.0:
            why.append(f'中間停 {m["gap"]:.2f} 秒')
        if m['lufs'] > -70 and abs(m['lufs'] - med) > 4:
            why.append(f'音量 {m["lufs"]:.1f}（中位數 {med:.1f}）')
        if m['peak'] > -0.3:
            why.append(f'峰值 {m["peak"]:.1f} dBFS')
        if m['dur'] < 0.15:
            why.append(f'只有 {m["dur"]:.2f} 秒')
        if why:
            out.append((name, text, f, '；'.join(why)))
    return res, out


def main():
    man = json.load(open(os.path.join(ROOT, 'voice', 'manifest.json'), encoding='utf-8'))
    en = json.load(open(os.path.join(ROOT, 'voice', 'en', 'manifest.json'), encoding='utf-8'))
    zy = json.load(open(os.path.join(ROOT, 'voice', 'zy', 'manifest.json'), encoding='utf-8'))
    sets = [('中文', [(k, v.split('?')[0]) for k, v in man.items() if k != '_tail'], True),
            ('英文', [(k, v.split('?')[0]) for k, v in en.items()], False),
            ('注音', [(k, v.split('?')[0]) for k, v in zy.items()], False)]
    if len(sys.argv) > 1:
        sets = [s for s in sets if s[0] in sys.argv[1:]]
    lines, total = [], 0
    for name, items, zh in sets:
        items = [(t, f) for t, f in items if os.path.exists(os.path.join(ROOT, f))]
        total += len(items)
        _, out = run_set(name, items, zh)
        lines += out
        print(name, len(items), '個檔案，可疑', len(out), flush=True)
    with open(os.path.join(ROOT, 'voice', '_audit.txt'), 'w', encoding='utf-8') as o:
        o.write(f'語音聲學體檢：可疑 {len(lines)} 個（共 {total} 個檔案）\n')
        for name, t, f, why in lines:
            o.write(f'{name}\t{f}\t{t}\t{why}\n')


if __name__ == '__main__':
    main()
