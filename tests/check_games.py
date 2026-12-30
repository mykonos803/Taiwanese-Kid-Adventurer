"""每個遊戲都玩幾題：能出題、答對能過、按鈕夠大、沒有超出畫面、沒有程式錯誤
"""
import os

from kit import IPAD, PHONE, Browser, answer_right, open_app, player, question, start, DK

MEASURE = """()=>{const vw=innerWidth,vh=innerHeight,small=[],over=[];
 document.querySelectorAll('.opt,[data-opt],button').forEach(e=>{const b=e.getBoundingClientRect();if(!b.width||!b.height)return;
  const st=getComputedStyle(e);if(st.visibility==='hidden'||st.display==='none')return;
  const lab=(e.innerText||e.getAttribute('aria-label')||e.className).trim().slice(0,14);
  if(e.matches('.opt,[data-opt]')&&(b.width<58||b.height<58))small.push(lab+' '+Math.round(b.width)+'x'+Math.round(b.height));
  if(b.right>vw+2||b.left<-2)over.push(lab);});
 const opts=[...document.querySelectorAll('[data-opt]')].map(e=>e.getBoundingClientRect()).filter(b=>b.height);
 const low=opts.length?Math.max(...opts.map(b=>b.bottom)):0;
 return{small,over,hscroll:document.scrollingElement.scrollWidth>vw+2,below:low>vh+2?Math.round(low-vh):0}}"""


def run(r):
    vps = [('iPad', IPAD)] if r.quick else [('iPad', IPAD), ('手機', PHONE)]
    rounds = 3 if r.quick else 5
    with Browser() as B:
        for vname, vp in vps:
            pg = B.page(vp)
            open_app(pg, [player()], set={"limit": 600, "brk": False},
                     days={"p1": {DK: {"app": 1, "study": 1, "bonus": 0, "subj": {}, "items": {}, "wrongs": {}}}})
            pg.evaluate("window.__vmiss=[]")  # 記錄沒有自然語音、改用 iPad 語音唸的句子
            table = pg.evaluate("Object.fromEntries(Object.entries(__aud.t().GAMES).map(([k,v])=>[k,v.filter(g=>!g.custom&&g.id!=='st').map(g=>g.id)]))")
            total = 0
            for sj, ids in table.items():
                for gid in ids:
                    if os.environ.get('TKA_ONLY') and f'{sj}/{gid}' not in os.environ['TKA_ONLY'].split(','):
                        continue
                    total += 1
                    tag = f'{vname} {sj}/{gid}'
                    try:
                        start(pg, sj, gid)
                        if not r.check(question(pg) is not None, f'{tag}：沒有出題'):
                            continue
                        m = pg.evaluate(MEASURE)
                        items, plain = [], 0
                        for k in range(rounds):
                            q = question(pg)
                            if not q:
                                break
                            items.append(q['item'])
                            if not answer_right(pg):
                                break
                            plain += 1
                            if k == 1:
                                m2 = pg.evaluate(MEASURE)
                                for kk in ('small', 'over'):
                                    m[kk] = list(dict.fromkeys(m[kk] + m2[kk]))
                                m['below'] = max(m['below'], m2['below'])
                        if plain:
                            right = pg.evaluate("__aud.g()&&__aud.g().right")
                            r.check(right and right >= 1, f'{tag}：點了正確答案卻沒有算對（right={right}）')
                        r.check(not m['small'], f'{tag}：選項太小 {m["small"][:3]}')
                        r.check(not m['over'] and not m['hscroll'], f'{tag}：有東西超出畫面 {m["over"][:3]}')
                        if m['below']:
                            r.warn(f'{tag}：選項在畫面下方 {m["below"]}px，要捲動才看得到')
                        if len(items) - len(set(items)) > 1:
                            r.warn(f'{tag}：{len(items)} 題裡有重複 {items}')
                    except Exception as e:
                        r.fail(f'{tag}：{str(e)[:160]}')
            miss = pg.evaluate("[...new Set((window.__vmiss||[]).map(x=>x[1]+'\\t'+x[0]))]")
            if miss:
                open(os.path.join(os.path.dirname(__file__), f'_vmiss_{vname}.txt'), 'w', encoding='utf-8').write('\n'.join(sorted(miss)) + '\n')
                r.warn(f'{vname}：玩的過程有 {len(miss)} 句沒有自然語音、用 iPad 語音唸（清單在 tests/_vmiss_{vname}.txt）')
            r.check(total >= 50 or os.environ.get('TKA_ONLY'), f'{vname}：只找到 {total} 個遊戲')
            r.check(not pg.errs, f'{vname}：程式錯誤 {pg.errs[:3]}')
            pg.close()
