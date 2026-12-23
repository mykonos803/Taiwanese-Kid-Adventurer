"""體檢：每個科目、每個玩法都檢查一遍，列出缺漏。
- 說明卡（RULES）、小藍小提示（BTIPS）、首頁分組（GLV）、圖示
- 語音：讓每個玩法出 N 題、每張學習卡都唸一次，把 App 的「播放音檔」和「iPad 語音」換成記錄器；
  落到 iPad 語音的句子就是缺語音檔的（中文缺 voice/lines.tsv，英文缺 voice/en）
- 出題程式出錯也會列出

用法（repo 根目錄先開 python3 -m http.server 8765）：
    python3 tools/audit.py [--n 30] [--level 3] [--skip ma] [--json out.json] [--lines missing.txt]
--lines 會把缺語音的中文句子（不含數字的）寫成一行一句，可以挑過再加進 voice/lines.tsv。
需要 playwright 和 Chrome（/usr/bin/google-chrome）。
"""
import argparse, json, re, sys
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument('--n', type=int, default=30, help='每個玩法出幾題')
ap.add_argument('--level', type=int, default=3)
ap.add_argument('--skip', default='', help='略過的科目，逗號分隔，例如 ma')
ap.add_argument('--url', default='http://localhost:8765/')
ap.add_argument('--json')
ap.add_argument('--lines')
a = ap.parse_args()

JS = """async([N,SKIP])=>{
 const miss=new Map(),hit=new Set();window.__vmiss=[];
 const {GAMES,RULES,BTIPS,GLV,GEM,COVER,LEARN,ETH,P,say,VQ}=__aud.t();
 __aud.hook((src,done)=>{hit.add(src);setTimeout(done,0)},(t,lang,done)=>{const v=__vmiss.pop();const k=(lang||'zh')+'|'+(v?v[0]:t);miss.set(k,(miss.get(k)||0)+1);setTimeout(done,0)});
 const sayAll=async parts=>{if(!Array.isArray(parts)||!parts.length)return;try{say(parts)}catch(e){};for(let i=0;i<parts.length*3+6&&VQ.busy;i++)await new Promise(r=>setTimeout(r,2))};
 const meta=[],gameMiss={};
 for(const [sid,list] of Object.entries(GAMES)){if(SKIP.includes(sid))continue;for(const g of list){
   const m={s:sid,id:g.id,n:g.n,rules:!!RULES[g.id],tips:!!BTIPS[g.id],glv:!!GLV[g.id],icon:!!(GEM[g.id]||COVER[g.id]||g.ic),type:g.custom||'gen'};meta.push(m);
   const before=new Set(miss.keys());
   if(RULES[g.id])await sayAll([[`${g.n}。${RULES[g.id][0]}`]]);
   for(const t of BTIPS[g.id]||[])await sayAll([[t]]);
   if(g.story)m.skip='要先選一本故事才會出題，題目語音沒檢查';
   else if(g.gen)for(let k=0;k<N;k++){let q;try{q=g.gen()}catch(e){m.genErr=String(e).slice(0,120);break}
     for(const f of ['say','ok','rep','whySay'])await sayAll(q[f]);if(Array.isArray(q.ansSay))await sayAll([q.ansSay])}
   gameMiss[g.id]=[...miss.keys()].filter(k=>!before.has(k));
 }}
 const learnMiss={};
 for(const [k,L] of Object.entries(LEARN)){const before=new Set(miss.keys());let n=0;
   const doAll=async()=>{for(const w of L.all()){let c;try{c=L.card(w)}catch(e){continue}if(c&&c.say){await sayAll(c.say);n++}}};
   if(k==='et'){const t0=P().thm;for(let t=0;t<ETH.length;t++){P().thm=t;await doAll()}P().thm=t0}else await doAll();
   learnMiss[k]=[[...miss.keys()].filter(x=>!before.has(x)),n]}
 return {meta,gameMiss,learnMiss,hits:hit.size}}"""

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 744, 'height': 1133})
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto(a.url)
    pl = [{"id": "p1", "name": "體檢", "level": a.level, "band": a.level, "color": "#e88", "pet": "🐶", "petName": "小可愛", "stars": 5, "love": 40,
           "inv": {"food": {}, "wear": {}, "toy": {}, "furn": {}, "room": {}}, "place": {}, "room": "grass", "seen": {}, "sl": {}, "lastIn": 1, "taught": {}}]
    pg.evaluate("s=>localStorage.setItem('tka-v1',s)", json.dumps({"players": pl, "cur": "p1", "set": {"limit": 0, "brk": False}, "days": {}, "log": []}))
    pg.reload()
    pg.wait_for_timeout(2500)
    r = pg.evaluate(JS, [a.n, [x for x in a.skip.split(',') if x]])
    b.close()

if a.json:
    json.dump(r, open(a.json, 'w'), ensure_ascii=False)
zh = set()
print(f"玩法 {len(r['meta'])} 個，播到的音檔 {r['hits']} 個")
for m in r['meta']:
    probs = [{'rules': '缺說明卡', 'tips': '缺小提示', 'glv': '沒排分組', 'icon': '缺圖示'}[k] for k in ('rules', 'tips', 'glv', 'icon') if not m[k]]
    if 'genErr' in m:
        probs.append('出題出錯：' + m['genErr'])
    if 'skip' in m:
        probs.append('略過：' + m['skip'])
    gm = r['gameMiss'].get(m['id'], [])
    zh |= {x.split('|', 1)[1] for x in gm if x.startswith('zh')}
    if probs or gm:
        print(f"{m['s']} {m['id']} {m['n']}：{'、'.join(probs) or '—'}；缺語音 {len(gm)} 句 {gm[:3]}")
for k, (v, n) in r['learnMiss'].items():
    zh |= {x.split('|', 1)[1] for x in v if x.startswith('zh')}
    if v:
        print(f"學習卡 {k}（{n} 張）：缺語音 {len(v)} 句 {v[:3]}")
nodig = sorted(x for x in zh if not re.search(r'\d', x))
print(f"缺語音的中文共 {len(zh)} 句，其中不含數字 {len(nodig)} 句")
if a.lines:
    open(a.lines, 'w', encoding='utf-8').write('\n'.join(nodig) + '\n')
if errs:
    print('頁面錯誤：', errs)
    sys.exit(1)
