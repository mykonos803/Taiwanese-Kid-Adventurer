"""家長區：有紀錄時報告正常顯示、設定改了會存起來、一個月沒存檔會鎖住、家長語音試聽
"""
import json
import re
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
        check_backup_lock(r, B)
        check_vcheck(r, B)


def check_backup_lock(r, B):
    """一個月沒存檔：首頁被擋住、沒有關閉鈕；過了家長門檻選「7 天後再提醒」才解除。"""
    now = int(time.time() * 1000)
    log = [{"pid": "p1", "t": now - 3600000 * k, "g": "數數看", "gid": "ma-m1", "cu": "ma", "s": "ma", "r": 5, "n": 6, "e": 1, "sec": 60}
           for k in range(6)]
    pg = B.page()
    open_app(pg, [player()], log=log, firstUse=now - 40 * 864e5, lastBak=now - 35 * 864e5)
    pg.wait_for_timeout(2500)
    r.check(pg.locator('[data-baklock]').count() == 1, '超過 30 天沒存檔，首頁沒有被擋住')
    r.check(pg.locator('#ov [data-dlg="n"],#ov [data-dlg="x"]').count() == 0, '存檔鎖上面有小朋友可以按掉的按鈕')
    pg.locator('#ov [data-dlg="y"]').click()
    pg.wait_for_timeout(500)
    pg.locator('#ov [data-dlg="x"]').click()           # 小孩在門檻按取消
    pg.wait_for_timeout(2500)
    r.check(pg.locator('[data-baklock]').count() == 1, '在家長門檻按取消後，存檔鎖沒有回來')
    pg.locator('#ov [data-dlg="y"]').click()
    pg.wait_for_timeout(500)
    q = pg.inner_text('#ov')
    m = re.search(r'(\d+) × (\d+)', q)
    if r.check(m, '沒設密碼時，門檻不是乘法題'):
        for ch in str(int(m.group(1)) * int(m.group(2))):
            pg.locator(f'#ov [data-k="{ch}"]').click()
        pg.locator('#ov [data-k="✓"]').click()
        pg.wait_for_timeout(500)
        pg.locator('#ov [data-dlg="s"]').click()
        pg.wait_for_timeout(2500)
        r.check(pg.locator('#ov').count() == 0, '家長選「7 天後再提醒」後，畫面還是被擋住')
        r.check(saved(pg).get('bakSnooze', 0) > now, '延後提醒沒有存起來')
    r.check(not pg.errs, f'存檔鎖：程式錯誤 {pg.errs[:3]}')
    pg.close()


def check_vcheck(r, B):
    """家長語音試聽：打得開、可以翻頁、標記怪怪的會存起來，標記的詞改用 iPad 語音。"""
    pg = B.page()
    open_app(pg, [player()], pick=False)
    pg.evaluate("show('parent')")
    pg.wait_for_timeout(300)
    pg.locator('[data-ptab="set"]').first.click()
    pg.wait_for_timeout(300)
    pg.locator('[data-psec="snd"]').first.click()
    pg.wait_for_timeout(400)
    pg.locator('[data-vcheck]').first.click()
    pg.wait_for_timeout(1500)
    r.check(pg.locator('.vcrow').count() >= 10, '語音試聽清單沒有內容')
    pg.locator('.vcbad').first.click()
    pg.wait_for_timeout(400)
    bad = saved(pg)['set'].get('vbad') or {}
    r.check(len(bad) == 1, '按「怪怪的」沒有存起來')
    pg.locator('#ov [data-vcheck="1"]').first.click()
    pg.wait_for_timeout(600)
    r.check('第 2' in pg.inner_text('#ov h2'), '語音試聽不能翻頁')
    if bad:
        pg.evaluate("window.__vmiss=[]")
        pg.evaluate("w=>__aud.t().say([[w]])", list(bad)[0])
        pg.wait_for_timeout(300)
        r.check(pg.evaluate("window.__vmiss.length") == 1, '標記怪怪的詞還是播自然語音')
    r.check(not pg.errs, f'語音試聽：程式錯誤 {pg.errs[:3]}')
    pg.close()
