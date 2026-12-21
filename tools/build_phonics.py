"""自然發音的字母聲音（voice/en/P-a.mp3 … P-z.mp3），家長試聽後選定的來源：
- 23 個字母：Open Letter Sounds（Purple Computer，https://github.com/tavinathanson/nemophones），CC0
- l、r、v：LettersPractice 的 Colin Kennedy 真人錄音（https://github.com/patched-network/letterspractice-audio），CC BY-NC 4.0
  （家長覺得 AI 的 l、r、v 和女聲真人都不自然，這三個改用 Colin）
做法：切掉前後空白、淡入，音量用 level_en 統一，寫進 voice/en/ 並更新 manifest 雜湊。來源和授權寫在 voice/en/phonics-credits.txt。
用法：python3 tools/build_phonics.py <nemophones 資料夾> <letterspractice-audio 資料夾>
"""
import hashlib, json, os, subprocess, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__)))
from level_en import level

OLS, LP = sys.argv[1], sys.argv[2]
OUT = 'voice/en'
HUMAN = {'l': 'cons_l', 'r': 'cons_r', 'v': 'cons_v'}  # Colin 的 phonemes/ 檔名
TRIM = ('silenceremove=start_periods=1:start_threshold=-30dB:start_silence=0.04,areverse,'
        'silenceremove=start_periods=1:start_threshold=-32dB:start_silence=0.1,afade=t=in:d=0.06,areverse')

for l in 'abcdefghijklmnopqrstuvwxyz':
    if l in HUMAN:
        src, af = os.path.join(LP, 'voices', 'c', 'phonemes', HUMAN[l] + '.mp3'), TRIM
    else:
        src, af = os.path.join(OLS, 'sounds', 'en-us', 'marin', l + '.wav'), 'anull'  # 已經修剪好、音量一致
    dst = os.path.join(OUT, f'P-{l}.mp3')
    subprocess.run(['ffmpeg', '-nostdin', '-loglevel', 'error', '-y', '-i', src, '-af', af, '-ac', '1', '-ar', '24000', '-b:a', '64k', dst], check=True)
    i, g = level(dst)
    print(f'P-{l}  {"Colin" if l in HUMAN else "OLS"}  {i:.1f} LUFS {g:+.1f} dB', flush=True)

man = {f[:-4]: f'voice/en/{f}?h=' + hashlib.md5(open(os.path.join(OUT, f), 'rb').read()).hexdigest()[:8]
       for f in sorted(os.listdir(OUT)) if f.endswith('.mp3')}
json.dump(man, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=0, sort_keys=True)
