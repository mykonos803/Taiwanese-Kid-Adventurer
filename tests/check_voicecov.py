"""語音覆蓋率：把每個遊戲的題目各出 80 題，連同開場說明、答對、說明的語音，逐段看有沒有自然語音
沒有的會用 iPad 語音唸（不算失敗，列為注意）。清單寫到 tests/_voicecov.txt。
"""
import os

from kit import Browser, open_app, player, start

COLLECT = """(id)=>{const t=__aud.t(),g=Object.values(t.GAMES).flat().find(x=>x.id===id),out=[];
 const R=t.RULES[id];if(R)out.push(...t.vPlan([[g.n+'。'+R[0]]]),...t.vPlan([[R[0]]]));
 for(let i=0;i<80;i++){let q;try{q=g.gen()}catch(e){continue}if(!q||q.nope)continue;
  for(const k of ['say','ok','rep','whySay'])if(Array.isArray(q[k]))try{out.push(...t.vPlan(q[k]))}catch(e){}}
 return out.filter(x=>x[1]==='zh'&&!x[2]).map(x=>x[0])}"""


def run(r):
    with Browser() as B:
        allmiss = {}
        for lv in (3, 6):
            pg = B.page()
            open_app(pg, [player(level=lv, band=lv)])
            table = pg.evaluate("Object.fromEntries(Object.entries(__aud.t().GAMES).map(([k,v])=>[k,v.filter(g=>!g.custom&&g.id!=='st').map(g=>g.id)]))")
            for sj, ids in table.items():
                for gid in ids:
                    start(pg, sj, gid)
                    pg.wait_for_timeout(300)
                    for t in pg.evaluate(COLLECT, gid):
                        allmiss.setdefault(t, set()).add(f'{sj}/{gid}')
            r.check(not pg.errs, f'程式錯誤 {pg.errs[:3]}')
            pg.close()
    path = os.path.join(os.path.dirname(__file__), '_voicecov.txt')
    with open(path, 'w', encoding='utf-8') as f:
        for t, g in sorted(allmiss.items(), key=lambda x: (sorted(x[1])[0], x[0])):
            f.write(f'{",".join(sorted(g))}\t{t}\n')
    r.ok()
    if allmiss:
        r.warn(f'{len(allmiss)} 段話沒有自然語音、會用 iPad 語音唸（清單在 tests/_voicecov.txt）')
