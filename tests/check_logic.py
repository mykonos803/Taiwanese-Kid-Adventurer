"""題目對錯：破音字與同音字選項、句子排排看、單字書收集、特殊遊戲都打得開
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
