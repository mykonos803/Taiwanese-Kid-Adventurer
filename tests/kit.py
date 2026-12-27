"""測試共用工具：開瀏覽器、塞假資料、選小朋友、進遊戲、答題。

App 的程式變數不是全域的，測試透過 index.html 留的掛勾讀狀態：
  __aud.g()      目前這一局（題目、對幾題…）
  __aud.t()      GAMES、BABY 等表
  __q()          目前題目
  startGame(id)  直接開某個遊戲
  show(view)     切畫面
"""
import datetime
import json
import os
import shutil

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = os.environ.get('TKA_URL', 'http://localhost:8765/')
DK = datetime.date.today().isoformat()

IPAD = {'width': 744, 'height': 1133}      # iPad mini 直拿
IPAD_LAND = {'width': 1133, 'height': 744}  # iPad mini 橫拿
PHONE = {'width': 390, 'height': 844}

ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
        '--autoplay-policy=no-user-gesture-required']


def chrome_path():
    for p in ('/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', shutil.which('chromium') or ''):
        if p and os.path.exists(p):
            return p
    return None  # 用 Playwright 自己的 Chromium


class Browser:
    def __enter__(self):
        self.pw = sync_playwright().start()
        exe = chrome_path()
        self.b = self.pw.chromium.launch(executable_path=exe, args=ARGS) if exe else self.pw.chromium.launch(args=ARGS)
        return self

    def __exit__(self, *a):
        self.b.close()
        self.pw.stop()

    def page(self, vp=IPAD, touch=True):
        pg = self.b.new_page(viewport=vp, has_touch=touch)
        pg.errs = []
        pg.on('pageerror', lambda e: pg.errs.append(str(e)[:200]))
        return pg


def player(**kw):
    p = {"id": "p1", "name": "哥哥", "level": 3, "band": 3, "color": "#e88", "pet": "🐶", "petName": "小可愛",
         "stars": 180, "love": 40, "inv": {"food": {}, "wear": {}, "toy": {}, "furn": {}, "room": {}},
         "place": {}, "room": "grass", "seen": {}, "sl": {}, "lastIn": 1, "taught": {}}
    p.update(kw)
    return p


def baby(**kw):
    return player(name="妹妹", level=0, band=0, baby=True, **kw)


def open_app(pg, players=None, pick=True, **state):
    """塞好資料後打開 App；pick=True 會直接選第一個小朋友進首頁。"""
    st = {"players": players if players is not None else [player()], "cur": None,
          "set": {"limit": 0, "brk": False, "ratio": 3}, "days": {}, "log": []}
    st.update(state)
    pg.goto(BASE)
    pg.evaluate("s=>localStorage.setItem('tka-v1',s)", json.dumps(st))
    pg.reload()
    pg.wait_for_timeout(1200)
    if pick and st['players']:
        pg.locator(f'[data-pick="{st["players"][0]["id"]}"]').first.click()
        pg.wait_for_timeout(1200)


def saved(pg):
    return pg.evaluate("JSON.parse(localStorage.getItem('tka-v1'))")


def go_subject(pg, sj):
    pg.evaluate("show('home')")
    pg.wait_for_timeout(300)
    pg.locator(f'[data-subj="{sj}"]').first.click()
    pg.wait_for_timeout(500)


def start(pg, sj, gid):
    go_subject(pg, sj)
    pg.evaluate(f"startGame('{gid}')")
    pg.wait_for_timeout(500)
    if pg.locator('[data-begin]').count():
        pg.locator('[data-begin]').first.click()
    pg.wait_for_timeout(900)


def question(pg):
    return pg.evaluate("(()=>{const q=__q();return q?{item:q.item,ans:q.ans,opts:q.opts}:null})()")


def answer_right(pg, wait=6000):
    """點正確答案，等到下一題出來（最多 wait 毫秒）。
    回傳 False 表示這題不是一般選擇題（排句子、寫字…選項是藏起來的）。"""
    q = question(pg)
    if not q or q.get('ans') is None or pg.evaluate("!!(__aud.g().q&&__aud.g().q.sb)"):
        return False
    el = pg.locator(f'[data-opt="{q["ans"]}"]')
    if not el.count() or not el.first.is_visible():
        return False
    i0 = pg.evaluate("__aud.g().i")
    el.first.click(force=True)
    for _ in range(wait // 200):
        pg.wait_for_timeout(200)
        if pg.evaluate("(()=>{const g=__aud.g();return !g||g.i!==%d||!document.querySelector('[data-opt]')})()" % i0):
            break
    pg.wait_for_timeout(400)
    return True


def page_text_problems(pg):
    t = pg.inner_text('body')
    return [w for w in ('undefined', 'NaN', '[object Object]') if w in t]
