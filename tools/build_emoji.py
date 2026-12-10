"""把 App 用到的表情符號換成 Microsoft Fluent Emoji 3D（MIT 授權，來源 npm @lobehub/fluent-emoji-3d）。
用法：python3 tools/build_emoji.py <解開的 package/assets 資料夾>
會掃 index.html 裡所有表情符號，把對應的 webp（縮成 160px）放到 emoji/，並寫出 emoji/list.json（有哪些可用）。"""
import re, sys, json, pathlib
from PIL import Image
root = pathlib.Path(__file__).resolve().parent.parent
src = pathlib.Path(sys.argv[1])
have = {p.stem for p in src.glob('*.webp')}
text = (root / 'index.html').read_text() + (root / 'pet3d.js').read_text()
EMO = re.compile(r'(?:[\U0001F1E6-\U0001F1FF]{2}|[☀-➿⬀-⯿⌀-⏿←-⇿〰〽㊗㊙©®™\U0001F000-\U0001FAFF][️\U0001F3FB-\U0001F3FF]?(?:‍[☀-➿\U0001F000-\U0001FAFF][️]?)*)')
out = root / 'emoji'; out.mkdir(exist_ok=True)
ok = {}
for e in sorted(set(EMO.findall(text))):
    cps = '-'.join(f'{ord(c):x}' for c in e)
    for cand in (cps, cps.replace('-fe0f', ''), cps + '-fe0f'):
        if cand in have:
            key = cps.replace('-fe0f', '')
            Image.open(src / f'{cand}.webp').resize((160, 160), Image.LANCZOS).save(out / f'{key}.webp', 'WEBP', quality=88)
            ok[key] = 1; break
(out / 'list.json').write_text(json.dumps(sorted(ok)))
print(len(ok), 'emoji')
