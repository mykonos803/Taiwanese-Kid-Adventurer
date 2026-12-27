"""離線：裝好 Service Worker 後斷網，App 還能開、用過的圖片和語音還在
（GitHub Pages 是 https 才會自動註冊，這裡手動註冊）
"""
import json
import os

from kit import BASE, ROOT, Browser, player

PLAY = """async u=>{const a=new Audio(u);a.muted=true;return await new Promise(res=>{a.onended=()=>res('ended');
 a.onerror=()=>res('error');a.play().catch(e=>res('playfail '+e.name));setTimeout(()=>res('timeout'),15000)})}"""
IMG = """async u=>await new Promise(res=>{const i=new Image();i.onload=()=>res(i.naturalWidth>0);i.onerror=()=>res(false);i.src=u})"""


def run(r):
    man = json.load(open(os.path.join(ROOT, 'voice', 'manifest.json'), encoding='utf-8'))
    u = list(man.values())[100]
    pic = 'emoji/' + json.load(open(os.path.join(ROOT, 'emoji', 'list.json')))[0] + '.webp'
    with Browser() as B:
        ctx = B.b.new_context()
        pg = ctx.new_page()
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        pg.goto(BASE)
        pg.evaluate("s=>localStorage.setItem('tka-v1',s)", json.dumps({"players": [player()], "cur": None, "set": {"limit": 0}, "days": {}, "log": []}))
        pg.evaluate("navigator.serviceWorker.register('sw.js').then(()=>navigator.serviceWorker.ready).then(()=>1)")
        pg.reload()
        pg.wait_for_timeout(2000)
        r.check(pg.evaluate("!!navigator.serviceWorker.controller"), 'Service Worker 沒有接管頁面')
        r.check(pg.evaluate(PLAY, u) == 'ended', '連網時語音播不出來')
        r.check(pg.evaluate(IMG, pic), '連網時圖片載不出來')
        pg.wait_for_timeout(1500)
        ctx.set_offline(True)
        pg.reload()
        pg.wait_for_timeout(2000)
        r.check(pg.locator('[data-pick]').count() > 0, '斷網後 App 打不開')
        r.check(pg.evaluate(PLAY, u) == 'ended', '斷網後，播過的語音播不出來')
        r.check(pg.evaluate(IMG, pic), '斷網後，看過的圖片變破圖')
        r.check(not errs, f'程式錯誤 {errs[:3]}')
        ctx.close()
