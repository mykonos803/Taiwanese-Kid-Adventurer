"""英文音檔音量統一：每個檔量「整體響度」，調到 -13 LUFS（比中文語音的 -15.5 大聲一點，家長回報英文偏小），
再用限幅器避免爆音。太短量不到響度的，用峰值補到 -1 dB。
用法：python3 tools/level_en.py [檔案…]（不給就處理 voice/en/*.mp3）；做完記得更新 manifest 雜湊。"""
import glob, re, subprocess, sys, os

TARGET = -13.0


def lufs(f):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-i', f, '-af', 'ebur128=framelog=quiet', '-f', 'null', '-'], capture_output=True, text=True).stderr
    m = re.findall(r'I:\s*([-0-9.]+) LUFS', r)
    return float(m[-1]) if m else -70.0


def peak(f):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-i', f, '-af', 'volumedetect', '-f', 'null', '-'], capture_output=True, text=True).stderr
    return next((float(l.split('max_volume:')[1].split()[0]) for l in r.splitlines() if 'max_volume' in l), -1.0)


def level(f):
    i = lufs(f)
    g = TARGET - i if i > -60 else -1.0 - peak(f)
    g = max(-6.0, min(12.0, g))
    tmp = f + '.tmp.mp3'
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', f, '-af', f'volume={g:.1f}dB,alimiter=limit=0.89:attack=2:release=40:level=false', '-ac', '1', '-ar', '24000', '-b:a', '48k', tmp], check=True)
    os.replace(tmp, f)
    return i, g


if __name__ == '__main__':
    fs = sys.argv[1:] or sorted(glob.glob('voice/en/*.mp3'))
    for f in fs:
        i, g = level(f)
        print(f'{os.path.basename(f)}  {i:.1f} LUFS  {g:+.1f} dB', flush=True)
