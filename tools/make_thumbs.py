"""商店縮圖：用 App 本身的 3D 預覽（PET3D.viewer）把每個有 Kenney 模型的商品拍成 models/thumbs/<id>.png。
用法：在 repo 根目錄先跑 python3 -m http.server 8765，再跑 python3 tools/make_thumbs.py"""
import json, pathlib, sys
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
out = root / 'models' / 'thumbs'; out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 400, 'height': 400}, device_scale_factor=1)
    pg.goto('http://localhost:8765/'); pg.wait_for_timeout(1500)
    have = [f.stem for f in out.glob('*.png')]  # 已經有縮圖的商品（含聖誕玩具）也一起重拍
    items = pg.evaluate("(have)=>{const S=__shop(),G=PET3D.GLB||{};const o=[];for(const k of ['food','toy'])for(const [id] of S[k])if(G[id]||have.includes(id))o.push([k,id]);return o}", have)
    print(len(items), 'items')
    for k, id in items:
        pg.evaluate("([k,id])=>{document.body.innerHTML='<div id=tv style=\"width:320px;height:320px;background:transparent\"></div>';document.body.style.background='transparent';window.__v&&window.__v.destroy();window.__v=PET3D.viewer(document.getElementById('tv'),{k,id,noGround:1})}", [k, id])
        pg.wait_for_timeout(2500)
        pg.locator('#tv canvas').screenshot(path=str(out / f'{id}.png'), omit_background=True)
    b.close()

# 裁掉透明邊、置中放大成 256×256，商店格子裡看起來一樣大
from PIL import Image
for f in out.glob('*.png'):
    im = Image.open(f).convert('RGBA'); a = im.split()[3].point(lambda v: 255 if v > 40 else 0); bb = a.getbbox()
    if not bb: continue
    im = im.crop(bb); s = max(im.size); c = Image.new('RGBA', (s, s), (0, 0, 0, 0)); c.paste(im, ((s - im.size[0]) // 2, (s - im.size[1]) // 2))
    c = c.resize((212, 212), Image.LANCZOS); o = Image.new('RGBA', (256, 256), (0, 0, 0, 0))
    # 底下畫一個柔和的橢圓影子（取代 3D 地面陰影）
    from PIL import ImageDraw, ImageFilter
    sh = Image.new('RGBA', (256, 256), (0, 0, 0, 0)); ImageDraw.Draw(sh).ellipse((58, 214, 198, 238), fill=(60, 40, 20, 70)); sh = sh.filter(ImageFilter.GaussianBlur(6))
    o.alpha_composite(sh); o.alpha_composite(c, (22, 14)); o.save(f, optimize=True)
