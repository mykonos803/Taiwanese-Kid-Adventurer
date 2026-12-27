"""畫面巡禮：首頁、各科、小屋、冒險地圖、單字書、家長區，白天夜間、直拿橫拿都打開看
不能有程式錯誤、不能出現 undefined／NaN、不能左右捲動。
"""
from kit import IPAD, IPAD_LAND, PHONE, Browser, go_subject, open_app, page_text_problems, player

SUBJ = ['zy', 'hz', 'ma', 'lo', 'li', 'en']
HSCROLL = "document.scrollingElement.scrollWidth>innerWidth+2"


def views(pg):
    """依序打開各畫面，每打開一個 yield 名字。"""
    pg.evaluate("show('home')")
    pg.wait_for_timeout(500)
    yield '首頁'
    for sj in SUBJ:
        go_subject(pg, sj)
        yield f'科目 {sj}'
    go_subject(pg, 'en')
    if pg.locator('.wbbtn').count():
        pg.locator('.wbbtn').click()
        pg.wait_for_timeout(800)
        yield '單字書'
    pg.evaluate("show('home')")
    pg.wait_for_timeout(300)
    pg.evaluate("document.querySelector('[data-house]').click()")
    pg.wait_for_timeout(2500)
    yield '小屋'
    for t in ['food', 'wear', 'toy', 'furn', 'room']:
        if pg.locator(f'[data-stab="{t}"]').count():
            pg.locator(f'[data-stab="{t}"]').first.click()
            pg.wait_for_timeout(600)
            yield f'小屋 {t}'
    pg.evaluate("show('home')")
    pg.wait_for_timeout(300)
    if pg.locator('[data-go="adv"]').count():
        pg.locator('[data-go="adv"]').first.click()
        pg.wait_for_timeout(900)
        yield '冒險地圖'
    for tab in ['dash', 'today', 'grow', 'review']:
        pg.evaluate("show('parent')")
        pg.wait_for_timeout(300)
        pg.locator(f'[data-ptab="{tab}"]').first.click()
        pg.wait_for_timeout(600)
        yield f'家長 {tab}'
    for sec in ['kid', 'learn', 'time', 'snd', 'bak', 'look']:
        pg.evaluate("show('parent')")
        pg.wait_for_timeout(300)
        pg.locator('[data-ptab="set"]').first.click()
        pg.wait_for_timeout(400)
        if pg.locator(f'[data-psec="{sec}"]').count():
            pg.locator(f'[data-psec="{sec}"]').first.click()
            pg.wait_for_timeout(400)
            pg.evaluate("document.querySelectorAll('details').forEach(d=>d.open=true)")
            pg.wait_for_timeout(200)
            yield f'設定 {sec}'


def run(r):
    combos = [('forest', IPAD), ('space', IPAD)] if r.quick else \
        [('forest', IPAD), ('space', IPAD), ('forest', IPAD_LAND), ('forest', PHONE)]
    pl = player(inv={"food": {"🍎": 2}, "wear": {"🎀": 1}, "toy": {"⚽": 1}, "furn": {"rug": 1, "lamp": 1}, "room": {}},
                wb={"apple": "2026-12-20", "red": "2026-12-21"})
    with Browser() as B:
        for skin, vp in combos:
            pg = B.page(vp)
            open_app(pg, [pl], skin=skin)
            tag = f'{skin} {vp["width"]}x{vp["height"]}'
            n = 0
            for v in views(pg):
                n += 1
                bad = page_text_problems(pg)
                r.check(not bad, f'{tag} {v}：畫面出現 {bad}')
                r.check(not pg.evaluate(HSCROLL), f'{tag} {v}：畫面可以左右捲動（有東西超出）')
            r.check(n >= 20, f'{tag}：只打開了 {n} 個畫面，有按鈕找不到')
            r.check(not pg.errs, f'{tag}：程式錯誤 {pg.errs[:3]}')
            pg.close()
