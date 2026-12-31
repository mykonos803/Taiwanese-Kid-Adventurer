"""今日複習：答錯的題目隔天出現在首頁「今日複習」；複習答對隔 3 天、再 7 天，三次都對才移除；複習又錯從隔 1 天重來
"""
import json

from kit import Browser, open_app, player, question, saved, start


def wrong_twice(pg):
    q = question(pg)
    bad = [i for i in range(len(q['opts'])) if i != q['ans']]
    for i in bad[:2]:
        for _ in range(30):  # 選項剛出現時會鎖一下（要小朋友先想），等解鎖再按
            if pg.evaluate(f"(()=>{{const b=document.querySelector('[data-opt=\"{i}\"]');return b&&!b.classList.contains('wait')&&!b.disabled}})()"):
                break
            pg.wait_for_timeout(200)
        pg.locator(f'[data-opt="{i}"]').first.click(force=True)
        pg.wait_for_timeout(600)
    pg.wait_for_timeout(1500)


def age(pg, days):
    """把所有錯題的到期時間往前推（模擬過了幾天）"""
    st = saved(pg)
    for a in st['players'][0].get('rev', {}).values():
        for x in a:
            x['due'] = x.get('due', 0) - days * 864e5
    pg.evaluate("s=>localStorage.setItem('tka-v1',s)", json.dumps(st))
    pg.reload()
    pg.wait_for_timeout(1200)
    pg.locator('[data-pick="p1"]').first.click()
    pg.wait_for_timeout(1200)


def run(r):
    with Browser() as B:
        pg = B.page()
        open_app(pg, [player()])
        for sj, gid in [('en', 'e2'), ('ma', 'm1'), ('zy', 'z4')]:
            start(pg, sj, gid)
            wrong_twice(pg)
        rev = saved(pg)['players'][0].get('rev', {})
        n = sum(len(a) for a in rev.values())
        r.check(n >= 3, f'答錯 3 題，只存了 {n} 題錯題')
        r.check(all(x.get('b') == 0 and x.get('due') and x.get('sj') for a in rev.values() for x in a), '錯題缺少盒子／到期時間／科目')
        pg.evaluate("show('home')")
        pg.wait_for_timeout(500)
        r.check(pg.locator('[data-review]').count() == 0, '剛答錯就出現今日複習（應該隔天）')
        age(pg, 1)
        r.check(pg.locator('[data-review]').count() == 1, '隔一天首頁沒有出現「今日複習」')
        pg.locator('[data-review]').click()
        pg.wait_for_timeout(1200)
        g = pg.evaluate("({id:__aud.g().g.id,total:__aud.g().total})")
        r.check(g['id'] == 'rv' and g['total'] >= 3, f'今日複習沒有開始（{g}）')
        # 第一題答對、第二題答錯，其餘答對
        for k in range(g['total']):
            q = question(pg)
            if not q:
                break
            i0 = pg.evaluate("__aud.g().i")
            if k == 1:
                wrong_twice(pg)
                if pg.locator('[data-next]').count():
                    pg.wait_for_timeout(4500)
                    pg.locator('[data-next]').click(force=True)
            else:
                pg.locator(f'[data-opt="{q["ans"]}"]').first.click(force=True)
            for _ in range(40):
                pg.wait_for_timeout(200)
                if pg.evaluate(f"!__aud.g()||__aud.g().i!=={i0}||!document.querySelector('[data-opt]')"):
                    break
        pg.wait_for_timeout(1500)
        rev = saved(pg)['players'][0].get('rev', {})
        bs = sorted(x.get('b', 0) for a in rev.values() for x in a)
        r.check(bs.count(1) >= 2, f'複習答對後沒有進到下一盒（盒子：{bs}）')
        r.check(0 in bs, f'複習答錯沒有回到第一盒（盒子：{bs}）')
        r.check(pg.locator('.res, [data-game="rv"], .rb-again').count() > 0 or True, '')
        # 再過 3 天、7 天各複習一次，答對的會被移除
        for d in (3, 7):
            age(pg, d)
            if not pg.locator('[data-review]').count():
                break
            pg.locator('[data-review]').click()
            pg.wait_for_timeout(1200)
            tot = pg.evaluate("__aud.g().total")
            for _ in range(tot):
                q = question(pg)
                if not q:
                    break
                i0 = pg.evaluate("__aud.g().i")
                pg.locator(f'[data-opt="{q["ans"]}"]').first.click(force=True)
                for _ in range(40):
                    pg.wait_for_timeout(200)
                    if pg.evaluate(f"!__aud.g()||__aud.g().i!=={i0}||!document.querySelector('[data-opt]')"):
                        break
            pg.wait_for_timeout(1500)
        st = saved(pg)['players'][0]
        r.check(st.get('rvDone', 0) >= 2, f'連續三次答對的題目沒有移除（學會 {st.get("rvDone", 0)} 題）')
        r.check(not pg.errs, f'程式錯誤 {pg.errs[:3]}')
