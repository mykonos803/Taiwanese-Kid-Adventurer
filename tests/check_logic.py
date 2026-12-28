"""題目對錯：破音字與同音字選項、部首題、句子排排看、單字書收集、特殊遊戲都打得開
"""
import json
import os
import re

from kit import ROOT, Browser, answer_right, open_app, player, start

TONES = 'ˊˇˋ˙'
# 字典第一個讀音不是小孩熟悉的讀法（什：字典先列ㄕˊ，小孩認得的是ㄕㄣˊ），不算同音
HOMO_OK = {'什'}


def syl(z):
    return re.sub(f'[{TONES}\\s]', '', z)


def run(r):
    mini = json.load(open(os.path.join(ROOT, 'data', 'mini.json'), encoding='utf-8'))
    reads = {c: [x.strip() for x in str(v[2]).split('/') if x.strip()] for c, v in mini.items()}
    with Browser() as B:
        pg = B.page()
        open_app(pg, [player(wb={})])

        # 1. 國字「聽音選字／這個字的注音」：破音字的其他讀音不能當錯的選項；同音字不能同時出現
        start(pg, 'hz', 'h3')
        pg.wait_for_timeout(2500)  # 等字典載入
        qs = pg.evaluate("""(()=>{const g=__aud.t().GAMES.hz.find(x=>x.id==='h3');const o=[];
          for(let i=0;i<5000&&o.length<500;i++){let q;try{q=g.gen()}catch(e){continue}
            o.push([q.item,q.opts,q.opts[q.ans],q.prompt.includes('這個字的注音')])}return o})()""")
        r.check(len(qs) > 300, f'h3 只產生 {len(qs)} 題')
        poly_bad, homo_bad = [], []
        for ch, opts, ans, is_zy in qs:
            if is_zy:
                alt = reads.get(ch, [])
                if any(o != ans and o in alt for o in opts):
                    poly_bad.append(f'{ch}:{opts}')
            elif all(isinstance(o, str) and len(o) == 1 and o in reads for o in opts):
                a = {syl(z) for z in reads[ans]}
                for o in opts:
                    if o != ans and o not in HOMO_OK and ans not in HOMO_OK and a & {syl(z) for z in reads[o]}:
                        homo_bad.append(f'{ans}/{o}')
        r.check(not poly_bad, f'破音字的另一個讀音被當成錯的選項：{poly_bad[:5]}')
        r.check(not homo_bad, f'同音字同時出現在選項：{homo_bad[:5]}')

        check_hz_deep(r, pg)

        # 2. 句子排排看（中文、英文）：排錯會重來，排對算一題
        for sj, gid in [('hz', 'h6'), ('en', 'eo')]:
            start(pg, sj, gid)
            sb = pg.evaluate("__aud.g().q.sb")
            if not r.check(sb and sb.get('ch'), f'{gid}：沒有句子卡片'):
                continue
            n = len(sb['ch'])
            if list(sb['ord']) != list(range(n)):
                for i in sb['ord']:
                    pg.locator(f'[data-sb="{i}"]').click()
                    pg.wait_for_timeout(120)
                pg.wait_for_timeout(1600)
                r.check(pg.evaluate("__aud.g().q.sb.got.length") == 0, f'{gid}：排錯後卡片沒有回到原位')
                r.check(pg.evaluate("__aud.g().right") == 0, f'{gid}：排錯卻算對')
            for i in range(n):
                pg.locator(f'[data-sb="{i}"]').click()
                pg.wait_for_timeout(120)
            pg.wait_for_timeout(800)
            r.check(pg.evaluate("__aud.g().right") == 1, f'{gid}：照正確順序排完沒有算對')

        # 3. 單字書：英文答對會收進去
        start(pg, 'en', 'e2')
        for _ in range(3):
            answer_right(pg)
        wb = pg.evaluate("JSON.parse(localStorage.getItem('tka-v1')).players[0].wb||{}")
        r.check(len(wb) >= 2, f'英文答對 3 題，單字書只收到 {len(wb)} 個')

        # 4. 特殊遊戲（學習卡、寫字、翻翻樂、分類、迷宮、撥時鐘、動畫）打得開
        customs = pg.evaluate("Object.entries(__aud.t().GAMES).flatMap(([s,v])=>v.filter(g=>g.custom||g.id==='st').map(g=>[s,g.id,g.n]))")
        for sj, gid, name in customs:
            before = len(pg.errs)
            start(pg, sj, gid)
            pg.wait_for_timeout(800)
            r.check(len(pg.errs) == before, f'{sj}/{gid} {name}：打開時程式錯誤 {pg.errs[before:][:2]}')
            r.check(pg.locator('button:visible').count() >= 2, f'{sj}/{gid} {name}：畫面上沒有可以按的東西')
        r.check(not pg.errs, f'程式錯誤 {pg.errs[:3]}')


def check_hz_deep(r, pg):
    """國字加深三個遊戲：部首資料跟課本一致、答案和錯的選項正確；短文的答案在選項裡。"""
    import glob
    rad = {}
    for f in glob.glob(os.path.join(ROOT, 'data', '*-[1-6][ab].json')):
        rad.update(json.load(open(f, encoding='utf-8')).get('rad', {}))
    t = pg.evaluate("(()=>{const t=__aud.t();return{G:t.RADG,X:t.RADX,R:t.RDS}})()")
    wrong = [f'{c}（列在{name}，課本部首是{rad[c]}）' for form, name, r0, cs in t['G'] for c in cs if c in rad and rad[c] != r0]
    r.check(not wrong, f'部首資料跟課本不一致：{wrong[:6]}')
    dup = [c for c in set(''.join(g[3] for g in t['G'])) if sum(c in g[3] for g in t['G']) > 1]
    r.check(not dup, f'同一個字出現在兩個部首組：{dup[:6]}')
    start(pg, 'hz', 'h7')
    qs = pg.evaluate("""(()=>{const g=__aud.t().GAMES.hz.find(x=>x.id==='h7');const o=[];
      for(let i=0;i<300;i++){let q;try{q=g.gen()}catch(e){continue}o.push([q.item.slice(2),q.opts,q.opts[q.ans]])}return o})()""")
    grp = {c: g for g in t['G'] for c in g[3]}
    forms = {g[0]: g for g in t['G']}
    bad = []
    for ch, opts, ans in qs:
        g = grp.get(ch)
        if not g:
            bad.append(f'{ch} 不在部首資料裡')
            continue
        if ans in forms:  # 問「部首是哪一個」
            if ans != g[0]:
                bad.append(f'{ch} 的答案 {ans}')
            continue
        if grp.get(ans, [None])[2] != g[2]:
            bad.append(f'{ch}→{ans} 部首不同')
        for o in opts:
            if o != ans and grp.get(o) and grp[o][2] == g[2]:
                bad.append(f'{ch} 的錯誤選項 {o} 部首其實一樣')
            if o != ans and grp.get(o) and any(g[0] in x and grp[o][0] in x for x in t['X']):
                bad.append(f'{ch} 的錯誤選項 {o} 長得太像')
    r.check(len(qs) > 200, f'h7 只產生 {len(qs)} 題')
    r.check(not bad, f'部首題有錯：{bad[:6]}')
    ok = [x for x in t['R'] if x[2] not in (x[3], x[4]) and len({x[2], x[3], x[4]}) == 3]
    r.check(len(ok) == len(t['R']), '短文閱讀有題目的答案跟錯誤選項重複')
