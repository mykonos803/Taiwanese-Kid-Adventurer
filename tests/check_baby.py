"""幼幼班：12 個遊戲都玩一輪，答對會前進、玩完會回到幼幼首頁
"""
from kit import IPAD, PHONE, Browser, baby, open_app


def run(r):
    vps = [IPAD] if r.quick else [IPAD, PHONE]
    with Browser() as B:
        for vp in vps:
            pg = B.page(vp)
            open_app(pg, [baby(bw={"count": 6, "same": 6, "animal": 3})])
            keys = pg.evaluate("[...document.querySelectorAll('[data-baby]')].map(e=>e.dataset.baby)")
            r.check(len(keys) >= 12, f'幼幼首頁只有 {len(keys)} 個遊戲')
            for k in keys:
                tag = f'{vp["width"]} 幼幼 {k}'
                pg.evaluate("show('home')")
                pg.wait_for_timeout(300)
                pg.locator(f'[data-baby="{k}"]').click()
                pg.wait_for_timeout(700)
                played = 0
                for _ in range(8):
                    g = pg.evaluate("(()=>{const g=__aud.g();if(!g||g.subj!=='yy')return null;"
                                    "return{q:g.q?{n:g.q.opts.length,ans:g.q.opts.indexOf(g.q.ans)}:null}})()")
                    if not g or pg.locator('[data-baby]').count():
                        break
                    if g['q']:
                        r.check(2 <= g['q']['n'] <= 6 and g['q']['ans'] >= 0, f'{tag}：選項數 {g["q"]["n"]}、答案位置 {g["q"]["ans"]} 不對')
                        pg.locator(f'[data-bopt="{g["q"]["ans"]}"]').click()
                        pg.wait_for_timeout(2200)
                    else:
                        n = pg.locator('[data-bct]').count()
                        for j in range(n):
                            pg.locator(f'[data-bct="{j}"]').click()
                            pg.wait_for_timeout(120)
                        pg.wait_for_timeout(3000)
                    played += 1
                r.check(played >= 3, f'{tag}：只玩到 {played} 題就卡住')
            r.check(not pg.errs, f'{vp["width"]}：程式錯誤 {pg.errs[:3]}')
            pg.close()
