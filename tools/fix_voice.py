"""依照 voice/_audit.txt（tools/audit_voice.py 的結果）修語音檔：
  峰值太高（可能破音）、音量跟其他差太多 → 重新調音量、限制峰值在 -1.5 dB
  句子中間停太久（> 1 秒）→ 縮短成約 0.8 秒
  中文每字太快（常是漏唸）→ 刪掉，下次「產生自然語音」時重做（重做時有語音辨識把關）
修完更新 manifest 的雜湊，iPad 會重新下載。
    python3 tools/fix_voice.py
"""
import hashlib
import json
import os
import re
import subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MANS = {'中文': 'voice/manifest.json', '英文': 'voice/en/manifest.json', '注音': 'voice/zy/manifest.json'}


def lufs(path):
    e = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', path, '-af', 'ebur128', '-f', 'null', '-'],
                       capture_output=True, text=True).stderr
    v = re.findall(r'I:\s+([-\d.]+) LUFS', e)
    return float(v[-1]) if v else None


def process(path, target, squeeze):
    tmp = path + '.tmp.mp3'
    af = []
    if squeeze:
        af.append('silenceremove=stop_periods=-1:stop_duration=0.5:stop_threshold=-42dB:stop_silence=0.3,apad=pad_dur=0.15')
    cur = lufs(path)
    gain = 0 if cur is None or cur < -60 or target is None else max(-8, min(24, target - cur))
    af.append(f'volume={gain:.1f}dB,alimiter=limit={os.environ.get("LIMIT", "0.84")}:level=false')
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', path, '-af', ','.join(af),
                    '-ac', '1', '-ar', '24000', '-b:a', '48k', tmp], check=True)
    os.replace(tmp, path)


def main():
    rows = [l.rstrip('\n').split('\t') for l in open(os.path.join(ROOT, 'voice', '_audit.txt'), encoding='utf-8').readlines()[1:]]
    mans = {k: json.load(open(os.path.join(ROOT, v), encoding='utf-8')) for k, v in MANS.items()}
    # 各組的目標音量：用整組的中位數（中文 -15、英文跟著原本的）
    target = {'中文': -15.0, '英文': None, '注音': None}
    for k in ('英文', '注音'):
        vals = sorted(x for x in (lufs(os.path.join(ROOT, v.split('?')[0])) for v in list(mans[k].values())[:80]) if x)
        target[k] = vals[len(vals) // 2] if vals else -16.0
    n = {'調整': 0, '刪掉': 0}
    for grp, f, text, why in rows:
        path = os.path.join(ROOT, f)
        if not os.path.exists(path):
            continue
        if grp == '中文' and '太快' in why:
            os.remove(path)
            mans[grp].pop(text, None)
            n['刪掉'] += 1
            continue
        squeeze = '中間停' in why
        if squeeze or '峰值' in why or '音量' in why:
            process(path, target[grp], squeeze)
            mans[grp][text] = f + '?h=' + hashlib.md5(open(path, 'rb').read()).hexdigest()[:8]
            n['調整'] += 1
    for k, v in MANS.items():
        json.dump(mans[k], open(os.path.join(ROOT, v), 'w', encoding='utf-8'), ensure_ascii=False, indent=0, sort_keys=True)
    print(n)


if __name__ == '__main__':
    main()
