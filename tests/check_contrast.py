"""文字對比：每個看得到的字跟背景的對比度，白天和夜間都量
低於 2.0 算失敗（幾乎看不見），2.0–3.0 列為「注意」。科目封面的裝飾字（.cov）不算。
"""
from kit import Browser, baby, go_subject, open_app, player, start

JS = r"""()=>{const pc=c=>{const m=c.match(/[\d.]+/g);return m?m.map(Number):[0,0,0,0]};
const lum=([r,g,b])=>{const f=v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)};return .2126*f(r)+.7152*f(g)+.0722*f(b)};
const bgOf=el=>{let e=el;while(e&&e!==document.documentElement){const cs=getComputedStyle(e);if(cs.backgroundImage&&cs.backgroundImage!=='none'&&!/gradient/.test(cs.backgroundImage))return null;const c=pc(cs.backgroundColor);if(c.length<4||c[3]>0.85)return c.slice(0,3);if(/gradient/.test(cs.backgroundImage))return null;e=e.parentElement}return pc(getComputedStyle(document.body).backgroundColor).slice(0,3)};
const out=[];const seen=new Set();
document.querySelectorAll('body *').forEach(el=>{if(el.closest('svg,canvas,.pet3d,#buddy,z-c rt,.cov'))return;const t=[...el.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent.trim()).join('');if(!t)return;
 const r=el.getBoundingClientRect();if(!r.width||!r.height||r.bottom<0||r.top>innerHeight*3)return;const cs=getComputedStyle(el);if(cs.visibility==='hidden'||+cs.opacity<.5)return;
 const bg=bgOf(el);if(!bg)return;const fg=pc(cs.color);const a=fg[3]===undefined?1:fg[3];const f=fg.slice(0,3).map((v,i)=>v*a+bg[i]*(1-a));
 const L1=lum(f),L2=lum(bg),cr=(Math.max(L1,L2)+.05)/(Math.min(L1,L2)+.05);
 if(cr<3.0){const k=t.slice(0,16)+'|'+cs.color;if(seen.has(k))return;seen.add(k);out.push([t.slice(0,18),cr.toFixed(2),el.className&&String(el.className).slice(0,20)||el.tagName])}});return out}"""

GAMES = [('zy', 'z4'), ('zy', 'z5'), ('hz', 'h3'), ('hz', 'h6'), ('ma', 'm1'), ('ma', 'mg'), ('en', 'e2'), ('en', 'eo'),
         ('lo', 'l1'), ('lo', 'l12'), ('li', 'c13'), ('li', 'c1')]


def measure(r, pg, tag):
    for text, cr, cls in pg.evaluate(JS):
        msg = f'{tag}：「{text}」對比 {cr}（{cls}）'
        if float(cr) < 2.0:
            r.fail(msg)
        else:
            r.warn(msg)
    r.ok()


def run(r):
    with Browser() as B:
        for skin in ['forest', 'space']:
            pg = B.page()
            open_app(pg, [player(inv={"food": {}, "wear": {}, "toy": {}, "furn": {"rug": 1}, "room": {}})], skin=skin)
            pg.evaluate("show('home')"); pg.wait_for_timeout(800)
            measure(r, pg, f'{skin} 首頁')
            for sj in ['zy', 'hz', 'ma', 'lo', 'li', 'en']:
                go_subject(pg, sj); pg.wait_for_timeout(300)
                measure(r, pg, f'{skin} 科目 {sj}')
            have = set(pg.evaluate("Object.values(__aud.t().GAMES).flat().map(g=>g.id)"))
            for sj, gid in GAMES:
                if gid in have:
                    start(pg, sj, gid); pg.wait_for_timeout(500)
                    measure(r, pg, f'{skin} 遊戲 {gid}')
            pg.evaluate("show('home')"); pg.wait_for_timeout(300)
            pg.evaluate("document.querySelector('[data-house]').click()"); pg.wait_for_timeout(2000)
            measure(r, pg, f'{skin} 小屋')
            for tab in ['dash', 'grow', 'set']:
                pg.evaluate("show('parent')"); pg.wait_for_timeout(300)
                pg.locator(f'[data-ptab="{tab}"]').first.click(); pg.wait_for_timeout(600)
                measure(r, pg, f'{skin} 家長 {tab}')
            pg.close()
            pg = B.page()
            open_app(pg, [baby()], skin=skin)
            measure(r, pg, f'{skin} 幼幼首頁')
            pg.locator('[data-baby]').first.click(); pg.wait_for_timeout(1200)
            measure(r, pg, f'{skin} 幼幼遊戲')
            pg.close()
