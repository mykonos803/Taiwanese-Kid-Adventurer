"""家長區：有紀錄時報告正常顯示、設定改了會存起來
"""
import json
import time

from kit import DK, Browser, baby, open_app, page_text_problems, player, saved


def run(r):
    now = int(time.time() * 1000)
    log = [{"pid": "p1", "t": now - 60000 * k, "g": n, "gid": gid, "cu": cu, "s": s, "r": rr, "n": tot, "e": 1, "sec": 70}
           for k, (gid, n, cu, s, rr, tot) in enumerate([
               ('zy-z4', '聽音選注音', 'zy', 'zy', 5, 6), ('ma-m1', '數數看', 'ma', 'ma', 6, 6),
               ('en-e2', '看圖選字', 'en', 'en', 4, 6), ('yy-animal', '找動物', 'baby', 'yy', 6, 6)])]
    days = {"p1": {DK: {"app": 600, "study": 420, "bonus": 0, "subj": {"zy": 200, "ma": 120, "en": 100},
                        "items": {"z:ㄅ": 2, "e:cat": 1}, "wrongs": {"z:ㄅ": 1, "e:cat": 1}}}}
    with Browser() as B:
        for who, pl in [('大孩子', player(wb={"cat": DK})), ('幼幼', baby(bw={"animal": 4}))]:
            pg = B.page()
            open_app(pg, [pl], pick=False, days=days, log=log)
            for tab in ['dash', 'today', 'grow', 'review']:
                pg.evaluate("show('parent')")
                pg.wait_for_timeout(300)
                pg.locator(f'[data-ptab="{tab}"]').first.click()
                pg.wait_for_timeout(700)
                bad = page_text_problems(pg)
                r.check(not bad, f'{who} 報告 {tab}：出現 {bad}')
                r.check(len(pg.inner_text('body')) > 80, f'{who} 報告 {tab}：幾乎是空白')
            r.check(not pg.errs, f'{who}：程式錯誤 {pg.errs[:3]}')
            pg.close()

        # 設定：切換語音選項會存進 localStorage
        pg = B.page()
        open_app(pg, [player()], pick=False)
        pg.evaluate("show('parent')")
        pg.wait_for_timeout(300)
        pg.locator('[data-ptab="set"]').first.click()
        pg.wait_for_timeout(300)
        pg.locator('[data-psec="snd"]').first.click()
        pg.wait_for_timeout(400)
        pg.evaluate("document.querySelectorAll('details.sub').forEach(d=>d.open=true)")
        before = json.dumps(saved(pg)['set'], sort_keys=True)
        if r.check(pg.locator('[data-lvar]').count() > 0, '設定裡找不到語音選項'):
            pg.locator('[data-lvar]').last.click()
            pg.wait_for_timeout(400)
            r.check(json.dumps(saved(pg)['set'], sort_keys=True) != before, '改了語音設定卻沒有存起來')
        r.check(not pg.errs, f'設定：程式錯誤 {pg.errs[:3]}')
