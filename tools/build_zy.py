"""產生 data/zy.json：App 裡出現的國字 → 注音。
c：每個字最常用的讀音；r：原始碼裡整段詞句的讀音（處理破音字，例如 長大、重新）。
用 pypinyin 依詞判斷讀音，再套用台灣教育部讀音的少數修正（OVR）。"""
import re, json, sys, pathlib
from collections import Counter, defaultdict
from pypinyin import pinyin, Style, load_phrases_dict
root = pathlib.Path(__file__).resolve().parent.parent
OVR = {'垃圾': ['ㄌㄜˋ', 'ㄙㄜˋ'], '長頸鹿': ['ㄔㄤˊ', 'ㄐㄧㄥˇ', 'ㄌㄨˋ'], '餅乾': ['ㄅㄧㄥˇ', 'ㄍㄢ'], '蘿蔔': ['ㄌㄨㄛˊ', '˙ㄅㄛ'], '葡萄': ['ㄆㄨˊ', '˙ㄊㄠ'], '衣服': ['ㄧ', '˙ㄈㄨ'], '企鵝': ['ㄑㄧˋ', 'ㄜˊ'], '企鵝': ['ㄑㄧˋ', 'ㄜˊ'], '星期': ['ㄒㄧㄥ', 'ㄑㄧˊ'], '期': None,
       # 故事書：助詞「地」、倒、落、覺、種、傍、狀聲詞
       '快地': ['ㄎㄨㄞˋ', '˙ㄉㄜ'], '心心地': ['ㄒㄧㄣ', 'ㄒㄧㄣ', '˙ㄉㄜ'], '呼呼地': ['ㄏㄨ', 'ㄏㄨ', '˙ㄉㄜ'], '絆倒': ['ㄅㄢˋ', 'ㄉㄠˇ'], '推倒': ['ㄊㄨㄟ', 'ㄉㄠˇ'],
       '落了': ['ㄌㄨㄛˋ', '˙ㄌㄜ'], '睡覺': ['ㄕㄨㄟˋ', 'ㄐㄧㄠˋ'], '午覺': ['ㄨˇ', 'ㄐㄧㄠˋ'], '種種子': ['ㄓㄨㄥˋ', 'ㄓㄨㄥˇ', '˙ㄗ'], '種子': ['ㄓㄨㄥˇ', '˙ㄗ'], '種下': ['ㄓㄨㄥˋ', 'ㄒㄧㄚˋ'],
       '傍晚': ['ㄅㄤ', 'ㄨㄢˇ'], '嘩啦': ['ㄏㄨㄚ', 'ㄌㄚ'], '啪啦': ['ㄆㄚ', 'ㄌㄚ']}
def fix(z):  # 台灣寫法：輕聲符號放前面
    return '˙' + z[:-1] if z.endswith('˙') else z
src = (root / 'index.html').read_text() + (root / 'stories' / 'stories.json').read_text()  # 故事書的文字也要有注音
runs = set(re.findall(r'[一-鿿]{1,}', src))
char = defaultdict(Counter); rmap = {}
# pypinyin 是大陸讀音（帆 ㄈㄢ、期 ㄑㄧ、蝸 ㄨㄛ、熟 ㄕㄨˊ…家長回報帆船注音錯）：
# 不在教育部字典（data/mini.json）讀音裡的，改成字典讀音——同音節只差聲調就換聲調，否則用字典第一個讀音。
# 輕聲（˙）只要音節對就保留（我們、衣服）。差、括 字典資料不完整，照原本。
MINI = json.loads((root / 'data' / 'mini.json').read_text())
TONE_RE = re.compile('[ˊˇˋ˙]')
def moe(ch, z):
    if ch not in MINI or ch in '差括一不的得著':
        return z
    rs = [x.strip() for x in str(MINI[ch][2]).split('/') if x.strip()]
    if not rs or z in rs:
        return z
    b = TONE_RE.sub('', z)
    if z.startswith('˙') and any(TONE_RE.sub('', x) == b for x in rs):
        return z
    return next((x for x in rs if TONE_RE.sub('', x) == b), rs[0])
for r in runs:
    zs = [fix(x[0]) for x in pinyin(r, style=Style.BOPOMOFO, heteronym=False)]
    for k, v in OVR.items():
        if v and k in r:
            i = r.find(k)
            while i >= 0: zs[i:i + len(k)] = v; i = r.find(k, i + 1)
    for i, ch in enumerate(r):  # 課本標本調：一、不 標原本的聲調；的、得 當助詞讀輕聲
        if ch == '一': zs[i] = 'ㄧ'
        elif ch == '不': zs[i] = 'ㄅㄨˋ'
        elif ch == '的' and not r[max(0, i - 1):i + 1] == '目的': zs[i] = '˙ㄉㄜ'
        elif ch == '著' and r[i:i + 2] not in ('著名', '著作') and r[max(0, i - 1):i + 1] != '顯著': zs[i] = '˙ㄓㄜ'
        elif ch == '得' and r[i:i + 2] not in ('得到', '得獎', '得分'): zs[i] = '˙ㄉㄜ'
    zs = [moe(ch, z) for ch, z in zip(r, zs)]
    for ch, z in zip(r, zs): char[ch][z] += 1
    rmap[r] = zs
c = {ch: cnt.most_common(1)[0][0] for ch, cnt in char.items()}
c.update({'茄': 'ㄑㄧㄝˊ', '期': 'ㄑㄧˊ', '著': '˙ㄓㄜ', '一': 'ㄧ', '不': 'ㄅㄨˋ', '的': '˙ㄉㄜ', '得': 'ㄉㄜˊ'})
r = {k: v for k, v in rmap.items() if len(k) > 1 and any(c[ch] != z for ch, z in zip(k, v))}
(root / 'data' / 'zy.json').write_text(json.dumps({'c': c, 'r': r}, ensure_ascii=False, separators=(',', ':')))
print(len(c), 'chars', len(r), 'runs')
