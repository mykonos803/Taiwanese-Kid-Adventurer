"""產生小屋 16 種房間背景（rooms/<id>.svg）。
畫面 1600×900，地平線在 58%（y=522），寵物站在地面上；遠景→中景→近景分層，近處地面有細節。
用法：python3 tools/build_rooms.py"""
import math, random, pathlib

W, H, HZ = 1600, 900, 522
out = pathlib.Path(__file__).resolve().parent.parent / 'rooms'
out.mkdir(exist_ok=True)


def svg(defs, body):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMid slice"><defs>{defs}</defs>{body}</svg>'


def lg(id, stops, x2=0, y2=1):
    s = ''.join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in stops)
    return f'<linearGradient id="{id}" x1="0" y1="0" x2="{x2}" y2="{y2}">{s}</linearGradient>'


def rg(id, stops, cx=.5, cy=.5, r=.5):
    s = ''.join(f'<stop offset="{o}" stop-color="{c}" stop-opacity="{a}"/>' for o, c, a in stops)
    return f'<radialGradient id="{id}" cx="{cx}" cy="{cy}" r="{r}">{s}</radialGradient>'


def cloud(x, y, s=1, c='#fff', o=.95):
    return (f'<g transform="translate({x} {y}) scale({s})" fill="{c}" opacity="{o}">'
            '<ellipse cx="0" cy="0" rx="70" ry="34"/><ellipse cx="-52" cy="10" rx="48" ry="26"/><ellipse cx="55" cy="12" rx="52" ry="24"/>'
            '<ellipse cx="-10" cy="-26" rx="46" ry="34"/><ellipse cx="30" cy="-14" rx="38" ry="28"/></g>')


def hills(y, amp, n, color, seed, op=1):
    r = random.Random(seed); pts = [(0, H)]
    for i in range(n + 1):
        x = i * W / n; pts.append((x, y - amp * (0.5 + 0.5 * math.sin(i * 1.7 + r.random() * 2)) - r.random() * amp * .3))
    pts.append((W, H))
    d = f'M{pts[0][0]} {pts[0][1]} ' + ' '.join(f'L{x:.0f} {yy:.0f}' for x, yy in pts[1:]) + ' Z'
    return f'<path d="{d}" fill="{color}" opacity="{op}" stroke-linejoin="round"/>'


def smooth_hills(y, amp, color, seed, waves=3, op=1):
    r = random.Random(seed); d = f'M0 {H} L0 {y}'
    seg = W / waves
    for i in range(waves):
        x0 = i * seg; h = y - amp * (0.6 + 0.4 * r.random())
        d += f' C{x0 + seg * .3:.0f} {h:.0f} {x0 + seg * .7:.0f} {h:.0f} {x0 + seg:.0f} {y - amp * .15 * r.random():.0f}'
    return f'<path d="{d} L{W} {H} Z" fill="{color}" opacity="{op}"/>'


def tree(x, y, s, leaf='#4f9d4a', leaf2='#68b85c', trunk='#8a5a35'):
    return (f'<g transform="translate({x} {y}) scale({s})"><rect x="-9" y="-60" width="18" height="62" rx="6" fill="{trunk}"/>'
            f'<circle cx="0" cy="-92" r="48" fill="{leaf}"/><circle cx="-34" cy="-70" r="34" fill="{leaf}"/><circle cx="34" cy="-70" r="34" fill="{leaf}"/>'
            f'<circle cx="-12" cy="-108" r="26" fill="{leaf2}"/><circle cx="20" cy="-84" r="18" fill="{leaf2}" opacity=".8"/></g>')


def pine(x, y, s, c='#2f6e4a', snow=False):
    sn = ''.join(f'<path d="M{-w} {yy} Q0 {yy - 16} {w} {yy} Q0 {yy - 6} {-w} {yy}Z" fill="#fff"/>' for w, yy in [(34, -40), (26, -78), (18, -112)]) if snow else ''
    return (f'<g transform="translate({x} {y}) scale({s})"><rect x="-6" y="-14" width="12" height="16" fill="#6b4a2c"/>'
            f'<path d="M0 -150 L22 -110 L12 -110 L36 -72 L22 -72 L46 -30 L-46 -30 L-22 -72 L-36 -72 L-12 -110 L-22 -110Z" fill="{c}"/>{sn}</g>')


def flowers(seed, n, y0, y1, colors):
    r = random.Random(seed); s = ''
    for _ in range(n):
        x = r.uniform(0, W); y = r.uniform(y0, y1); k = (y - HZ) / (H - HZ) * 1.4 + .4; c = r.choice(colors)
        s += f'<g transform="translate({x:.0f} {y:.0f}) scale({k:.2f})"><path d="M0 0 L0 -14" stroke="#4f8f3a" stroke-width="3"/>' + ''.join(
            f'<circle cx="{6 * math.cos(a):.1f}" cy="{-16 + 6 * math.sin(a):.1f}" r="5" fill="{c}"/>' for a in [i * math.pi * 2 / 5 for i in range(5)]) + '<circle cx="0" cy="-16" r="3.5" fill="#ffd54f"/></g>'
    return s


def tufts(seed, n, color, y0=HZ + 10, y1=H):
    r = random.Random(seed); s = ''
    for _ in range(n):
        x = r.uniform(0, W); y = r.uniform(y0, y1); k = (y - HZ) / (H - HZ) * 1.2 + .3
        s += f'<path transform="translate({x:.0f} {y:.0f}) scale({k:.2f})" d="M-10 0 Q-8 -14 -4 -18 Q-3 -8 0 0 Q2 -16 6 -22 Q6 -8 4 0 Q8 -10 12 -12 Q10 -4 10 0Z" fill="{color}"/>'
    return s


def stars(seed, n, y1, c='#fff'):
    r = random.Random(seed)
    return ''.join(f'<circle cx="{r.uniform(0, W):.0f}" cy="{r.uniform(0, y1):.0f}" r="{r.choice([1, 1.4, 2, 2.6])}" fill="{c}" opacity="{r.uniform(.4, 1):.2f}"/>' for _ in range(n))


def ground_shade(c, o=.18):
    return f'<rect x="0" y="{HZ}" width="{W}" height="{H - HZ}" fill="url(#gshade)" opacity="{o}"/>'


GSH = lg('gshade', [(0, '#000'), (.25, '#0000'), (1, '#0000')])  # 地平線附近稍微暗一點，增加深度
GSH = '<linearGradient id="gshade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".25"/><stop offset=".3" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".12"/></linearGradient>'
R = {}

# 草地
R['grass'] = svg(lg('sky', [(0, '#a9dcf5'), (1, '#e6f6fb')]) + lg('gr', [(0, '#8ccf6a'), (1, '#6db552')]) + GSH,
    f'<rect width="{W}" height="{H}" fill="url(#sky)"/>' + cloud(300, 150, 1.2) + cloud(1150, 110, .9) + cloud(780, 220, .7, o=.8)
    + smooth_hills(HZ + 10, 110, '#b6e09a', 1, 3) + smooth_hills(HZ + 10, 60, '#9fd47f', 2, 4)
    + tree(160, HZ + 6, .9) + tree(1460, HZ + 8, 1.05) + tree(1320, HZ + 4, .7, '#5aa64f')
    + f'<rect x="0" y="{HZ}" width="{W}" height="{H - HZ}" fill="url(#gr)"/>' + ground_shade('#000')
    + tufts(3, 90, '#5da447') + flowers(4, 40, HZ + 30, H, ['#ff8fb1', '#fff', '#ffd54f', '#b39ddb']))

# 木頭小房間
win = ('<g transform="translate(1100 140)"><rect x="-10" y="-10" width="300" height="250" rx="14" fill="#a8743f"/><rect width="280" height="230" rx="8" fill="url(#wsky)"/>'
       + cloud(90, 90, .5) + cloud(200, 150, .35) + '<rect x="134" width="12" height="230" fill="#a8743f"/><rect y="108" width="280" height="12" fill="#a8743f"/>'
       '<path d="M-30 -20 Q40 120 -10 260 L-40 260 L-40 -20Z" fill="#f27c7c"/><path d="M310 -20 Q240 120 290 260 L320 260 L320 -20Z" fill="#f27c7c"/><rect x="-50" y="-30" width="380" height="16" rx="8" fill="#7d5230"/></g>')
frames = ('<g transform="translate(250 150)"><rect width="170" height="130" rx="8" fill="#7d5230"/><rect x="12" y="12" width="146" height="106" fill="#ffe9b8"/>'
          '<circle cx="110" cy="45" r="16" fill="#ffb74d"/><path d="M12 118 L60 60 L95 95 L120 72 L158 118Z" fill="#6db552"/></g>'
          '<g transform="translate(470 210)"><circle r="52" fill="#7d5230"/><circle r="42" fill="#fff8ea"/><text y="14" text-anchor="middle" font-size="40">🐾</text></g>')
planks = ''.join(f'<line x1="{x}" y1="{HZ}" x2="{(x - W / 2) * 2.6 + W / 2:.0f}" y2="{H}" stroke="#9a6334" stroke-width="3" opacity=".5"/>' for x in range(-400, 2100, 110))
rows = ''.join(f'<line x1="0" y1="{y}" x2="{W}" y2="{y}" stroke="#9a6334" stroke-width="2" opacity=".35"/>' for y in [560, 615, 690, 790])
R['wood'] = svg(lg('wall', [(0, '#fbe9cf'), (1, '#f3d9b2')]) + lg('wsky', [(0, '#9fd6f2'), (1, '#e4f5fb')]) + lg('fl', [(0, '#c98c52'), (1, '#b07440')]) + GSH
    + '<pattern id="wp" width="60" height="60" patternUnits="userSpaceOnUse"><circle cx="15" cy="15" r="4" fill="#f0cfa0"/><circle cx="45" cy="45" r="4" fill="#f0cfa0"/></pattern>',
    f'<rect width="{W}" height="{HZ}" fill="url(#wall)"/><rect width="{W}" height="{HZ}" fill="url(#wp)"/>' + win + frames
    + f'<rect y="{HZ - 26}" width="{W}" height="26" fill="#d9a46a"/><rect y="{HZ - 30}" width="{W}" height="6" fill="#b98250"/>'
    + f'<rect y="{HZ}" width="{W}" height="{H - HZ}" fill="url(#fl)"/>' + planks + rows + ground_shade('#000', .5)
    + '<ellipse cx="800" cy="740" rx="420" ry="110" fill="#f6c7c7" opacity=".55"/><ellipse cx="800" cy="740" rx="370" ry="88" fill="none" stroke="#fff" stroke-width="6" stroke-dasharray="14 12" opacity=".7"/>')

# 海邊
waves = ''.join(f'<path d="M{x} {y} q30 -12 60 0 t60 0" stroke="#fff" stroke-width="4" fill="none" opacity=".7"/>' for x, y in [(120, 430), (420, 455), (760, 440), (1080, 462), (1360, 438), (260, 488), (980, 500)])
palm = lambda x, s, f=1: (f'<g transform="translate({x} {HZ + 40}) scale({s * f} {s})"><path d="M0 0 Q20 -150 70 -300" stroke="#9a6a3a" stroke-width="22" fill="none" stroke-linecap="round"/>'
    + ''.join(f'<path d="M70 -300 Q{70 + 120 * math.cos(a):.0f} {-330 + 60 * math.sin(a) - 40:.0f} {70 + 190 * math.cos(a):.0f} {-300 + 120 * math.sin(a) + 30:.0f} Q{70 + 100 * math.cos(a):.0f} {-300 + 40 * math.sin(a):.0f} 70 -300Z" fill="#3f9d5a"/>' for a in [math.pi * k / 5 + .2 for k in range(-1, 7)])
    + '<circle cx="62" cy="-292" r="12" fill="#7a4a24"/><circle cx="80" cy="-286" r="12" fill="#7a4a24"/></g>')
shells = ''.join(f'<g transform="translate({x} {y})"><path d="M-14 0 Q0 -26 14 0Z" fill="{c}"/><path d="M-8 0 L0 -18 M0 0 L0 -20 M8 0 L0 -18" stroke="#fff" stroke-width="1.5" opacity=".7"/></g>'
                 for x, y, c in [(220, 700, '#ffb3a7'), (1300, 760, '#ffd8a8'), (640, 830, '#f8c0d8'), (1480, 640, '#ffe0b2')])
R['beach'] = svg(lg('sky', [(0, '#7cc8ef'), (1, '#dff4fb')]) + lg('sea', [(0, '#3aa6d6'), (1, '#6fd0e6')]) + lg('sand', [(0, '#f5e0ae'), (1, '#ecca86')]) + rg('sun', [(0, '#fff6c2', 1), (.5, '#ffe27a', 1), (1, '#ffe27a', 0)]) + GSH,
    f'<rect width="{W}" height="{H}" fill="url(#sky)"/><circle cx="1260" cy="150" r="140" fill="url(#sun)"/>' + cloud(360, 140, 1) + cloud(820, 90, .7)
    + f'<rect y="380" width="{W}" height="{HZ - 380 + 30}" fill="url(#sea)"/>' + waves
    + '<path d="M1150 395 l18 -40 l18 40z" fill="#fff"/><path d="M1168 355 l0 40" stroke="#7a5a3a" stroke-width="3"/><path d="M1130 395 h80 l-10 14 h-60z" fill="#e85d4a"/>'
    + f'<path d="M0 {HZ - 10} Q400 {HZ + 30} 800 {HZ} T{W} {HZ + 10} L{W} {H} L0 {H}Z" fill="url(#sand)"/>'
    + f'<path d="M0 {HZ - 10} Q400 {HZ + 30} 800 {HZ} T{W} {HZ + 10}" stroke="#fff" stroke-width="10" fill="none" opacity=".7"/>'
    + palm(110, 1.1) + palm(1500, 1.0, -1) + shells
    + '<g transform="translate(1180 640)"><path d="M0 0 L0 -170" stroke="#fff" stroke-width="8"/><path d="M-140 -150 Q0 -260 140 -150Z" fill="#ff6f61"/><path d="M-140 -150 Q-70 -210 0 -255 Q-35 -200 -47 -150Z" fill="#fff"/><path d="M47 -150 Q35 -200 0 -255 Q70 -210 140 -150Z" fill="#fff"/></g>'
    + '<g transform="translate(330 820)"><path d="M-40 0 L-30 -50 L30 -50 L40 0Z" fill="#4fc3f7"/><rect x="-36" y="-60" width="72" height="12" rx="6" fill="#0288d1"/><path d="M20 -60 Q50 -110 70 -80" stroke="#ffb300" stroke-width="6" fill="none"/></g>')

# 雪地
snowfall = ''.join(f'<circle cx="{random.Random(i).uniform(0, W):.0f}" cy="{random.Random(i + 99).uniform(0, H):.0f}" r="{random.Random(i + 7).choice([2, 3, 4, 5])}" fill="#fff" opacity=".85"/>' for i in range(120))
R['snow'] = svg(lg('sky', [(0, '#9fbbe0'), (1, '#e3eefa')]) + lg('sg', [(0, '#f4f8ff'), (1, '#dfe9f7')]) + GSH,
    f'<rect width="{W}" height="{H}" fill="url(#sky)"/>'
    + '<path d="M0 470 L260 230 L380 330 L560 160 L760 360 L900 260 L1100 420 L1260 210 L1450 380 L1600 300 L1600 560 L0 560Z" fill="#b9c9e2"/>'
    + '<path d="M260 230 L300 268 L250 290 L220 266Z M560 160 L610 210 L560 236 L520 200Z M1260 210 L1300 250 L1250 270 L1220 246Z" fill="#fff"/>'
    + ''.join(pine(x, HZ + 12, s, '#3f7a5a', True) for x, s in [(90, 1.2), (220, .9), (1380, 1.1), (1500, 1.3), (1260, .8)])
    + f'<path d="M0 {HZ} Q400 {HZ - 20} 800 {HZ + 6} T{W} {HZ - 4} L{W} {H} L0 {H}Z" fill="url(#sg)"/>' + ground_shade('#000', .4)
    + '<g transform="translate(1150 690)"><circle cy="0" r="62" fill="#fff"/><circle cy="-88" r="46" fill="#fff"/><circle cy="-152" r="34" fill="#fff"/><circle cx="-12" cy="-160" r="4" fill="#333"/><circle cx="12" cy="-160" r="4" fill="#333"/><path d="M0 -150 l26 6 l-26 6z" fill="#ff8a3d"/><path d="M-40 -118 h80 v14 h-80z" fill="#e53935"/><path d="M-26 -186 h52 v-34 h-52z M-36 -186 h72 v8 h-72z" fill="#37474f"/><circle cy="-80" r="5" fill="#333"/><circle cy="-60" r="5" fill="#333"/></g>'
    + snowfall)

# 森林
rays = ''.join(f'<path d="M{x} 0 L{x + 140} 0 L{x + 380} {HZ} L{x + 200} {HZ}Z" fill="#fff8d0" opacity=".16"/>' for x in [200, 620, 1000])
R['forest'] = svg(lg('sky', [(0, '#cfe9d6'), (1, '#eef8ea')]) + lg('fg', [(0, '#6aa84f'), (1, '#4f8f3a')]) + GSH,
    f'<rect width="{W}" height="{H}" fill="url(#sky)"/>'
    + ''.join(pine(x, HZ - 20, .9, '#9cc7a4') for x in range(40, 1600, 110))
    + ''.join(pine(x, HZ, 1.3, '#4f8f62') for x in range(0, 1700, 160))
    + rays + ''.join(tree(x, HZ + 20, s, '#2f7d3a', '#43964c', '#6b4423') for x, s in [(80, 1.4), (300, 1.1), (1300, 1.2), (1520, 1.5)])
    + f'<rect y="{HZ}" width="{W}" height="{H - HZ}" fill="url(#fg)"/>' + ground_shade('#000', .5) + tufts(11, 80, '#3d7a2e')
    + ''.join(f'<g transform="translate({x} {y}) scale({s})"><rect x="-6" y="-22" width="12" height="22" rx="4" fill="#fff3e0"/><path d="M-26 -18 Q0 -54 26 -18Z" fill="#e53935"/><circle cx="-8" cy="-30" r="4" fill="#fff"/><circle cx="8" cy="-26" r="3" fill="#fff"/></g>'
              for x, y, s in [(250, 640, 1.2), (1260, 700, 1.4), (1420, 610, 1), (520, 820, 1.6)]))

# 秋天楓葉
leaves = ''.join(f'<path transform="translate({random.Random(i).uniform(0, W):.0f} {random.Random(i + 50).uniform(0, H):.0f}) rotate({random.Random(i + 3).uniform(0, 360):.0f}) scale({random.Random(i + 9).uniform(.6, 1.3):.2f})" d="M0 -12 L4 -4 L12 -6 L7 2 L10 10 L0 6 L-10 10 L-7 2 L-12 -6 L-4 -4Z" fill="{random.Random(i + 2).choice(["#e0603a", "#f0a43a", "#d9442f", "#f5c242"])}"/>' for i in range(70))
R['autumn'] = svg(lg('sky', [(0, '#f8d7a8'), (1, '#fdf0dc')]) + lg('ag', [(0, '#d9a45a'), (1, '#c48a42')]) + GSH,
    f'<rect width="{W}" height="{H}" fill="url(#sky)"/>' + smooth_hills(HZ, 120, '#e8b87a', 5, 3, .8)
    + ''.join(tree(x, HZ + 14, s, c, c2, '#7a4a28') for x, s, c, c2 in [(120, 1.3, '#d9502f', '#ef7a46'), (380, .9, '#f0a43a', '#f7c15c'), (1180, 1.0, '#e0763a', '#f29a52'), (1450, 1.4, '#c94a2f', '#e06a40')])
    + f'<rect y="{HZ}" width="{W}" height="{H - HZ}" fill="url(#ag)"/>' + ground_shade('#000', .5) + leaves
    + '<g transform="translate(800 600)"><rect x="-150" y="-60" width="300" height="16" rx="6" fill="#8a5a35"/><rect x="-140" y="-44" width="14" height="50" fill="#6b4423"/><rect x="126" y="-44" width="14" height="50" fill="#6b4423"/><rect x="-150" y="-100" width="300" height="12" rx="6" fill="#8a5a35"/></g>')

# 花園
fence = ''.join(f'<path d="M{x} {HZ + 6} v-110 l18 -22 l18 22 v110z" fill="#fff" stroke="#e0d2bd" stroke-width="3"/>' for x in range(0, 1600, 54)) + f'<rect y="{HZ - 70}" width="{W}" height="14" fill="#fff" stroke="#e0d2bd" stroke-width="2"/>'
butter = lambda x, y, c: f'<g transform="translate({x} {y})"><ellipse cx="-10" cy="-6" rx="12" ry="9" fill="{c}"/><ellipse cx="10" cy="-6" rx="12" ry="9" fill="{c}"/><ellipse cx="-8" cy="8" rx="8" ry="6" fill="{c}"/><ellipse cx="8" cy="8" rx="8" ry="6" fill="{c}"/><rect x="-2" y="-12" width="4" height="24" rx="2" fill="#5d4037"/></g>'
R['garden'] = svg(lg('sky', [(0, '#bfe6fb'), (1, '#f1fbff')]) + lg('gg', [(0, '#86c96a'), (1, '#68b052')]) + GSH,
    f'<rect width="{W}" height="{H}" fill="url(#sky)"/>' + cloud(260, 130, .9) + cloud(1300, 170, 1.1)
    + '<g transform="translate(1400 160)"><circle r="60" fill="#ffd54f"/>' + ''.join(f'<path d="M0 -80 L8 -66 L-8 -66Z" fill="#ffd54f" transform="rotate({a})"/>' for a in range(0, 360, 30)) + '</g>'
    + fence + ''.join(f'<g transform="translate({x} {HZ})"><circle r="70" cy="-30" fill="#5aa64f"/><circle r="50" cx="-60" cy="-10" fill="#4f9d4a"/><circle r="50" cx="60" cy="-10" fill="#4f9d4a"/>{flowers(x, 6, -60, 0, ["#ff6f91", "#ffd54f", "#fff"]).replace("translate(", "translate(" if False else "translate(")}</g>' for x in [150, 1450])
    + f'<rect y="{HZ}" width="{W}" height="{H - HZ}" fill="url(#gg)"/>' + ground_shade('#000', .4)
    + f'<path d="M640 {H} Q760 {HZ + 60} 800 {HZ} Q840 {HZ + 60} 960 {H}Z" fill="#e8d6b0" opacity=".85"/>'
    + flowers(21, 130, HZ + 20, H, ['#ff6f91', '#ffb3c7', '#fff', '#ffd54f', '#b39ddb', '#ff8a65']) + butter(420, 330, '#ff9ec7') + butter(1120, 380, '#ffd54f') + butter(820, 250, '#9fd8ff'))

# 糖果屋
lolli = lambda x, s, c: f'<g transform="translate({x} {HZ + 10}) scale({s})"><rect x="-6" y="-200" width="12" height="200" fill="#fff" stroke="#eee"/><circle cy="-240" r="62" fill="{c}"/><path d="M0 -240 m-50 0 a50 50 0 1 1 100 0 a38 38 0 1 1 -76 0 a26 26 0 1 1 52 0" stroke="#fff" stroke-width="10" fill="none"/></g>'
R['candy'] = svg(lg('sky', [(0, '#ffd1e6'), (1, '#fff0f7')]) + lg('cg', [(0, '#f8a9c8'), (1, '#f08ab5')]) + GSH
    + '<pattern id="cs" width="80" height="80" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="40" height="80" fill="#ffffff55"/></pattern>',
    f'<rect width="{W}" height="{H}" fill="url(#sky)"/>' + cloud(300, 150, 1, '#fff7fb') + cloud(1200, 120, .8, '#fff7fb')
    + smooth_hills(HZ, 130, '#ffb8d6', 31, 3) + ''.join(f'<g transform="translate({x} {HZ - 6})"><path d="M-80 0 Q-80 -120 0 -130 Q80 -120 80 0Z" fill="{c}"/><path d="M-90 -40 Q0 -200 90 -40 Q60 -70 30 -50 Q0 -80 -30 -50 Q-60 -70 -90 -40Z" fill="#fff"/><circle cx="0" cy="-150" r="16" fill="#e53935"/></g>' for x, c in [(500, '#c58a5a'), (1100, '#a86b45')])
    + lolli(150, 1, '#ff6f91') + lolli(1460, 1.1, '#7ec8f0') + lolli(1320, .8, '#ffd54f')
    + f'<rect y="{HZ}" width="{W}" height="{H - HZ}" fill="url(#cg)"/><rect y="{HZ}" width="{W}" height="{H - HZ}" fill="url(#cs)"/>' + ground_shade('#000', .3)
    + ''.join(f'<g transform="translate({random.Random(i).uniform(0, W):.0f} {random.Random(i + 40).uniform(HZ + 40, H):.0f}) rotate({random.Random(i).uniform(0, 180):.0f})"><rect x="-14" y="-5" width="28" height="10" rx="5" fill="{random.Random(i + 1).choice(["#ff6f91", "#7ec8f0", "#ffd54f", "#9ccc65", "#ba68c8"])}"/></g>' for i in range(40)))

# 海底世界
bubbles = ''.join(f'<circle cx="{random.Random(i).uniform(0, W):.0f}" cy="{random.Random(i + 9).uniform(0, HZ):.0f}" r="{random.Random(i + 4).uniform(4, 14):.0f}" fill="none" stroke="#fff" stroke-width="2.5" opacity=".6"/>' for i in range(40))
weed = lambda x, h, c: f'<path d="M{x} {HZ + 40} q-30 -{h / 4} 0 -{h / 2} q30 -{h / 4} 0 -{h / 2}" stroke="{c}" stroke-width="16" fill="none" stroke-linecap="round"/>'
fish = lambda x, y, s, c: f'<g transform="translate({x} {y}) scale({s})"><ellipse rx="34" ry="20" fill="{c}"/><path d="M30 0 L56 -18 L56 18Z" fill="{c}"/><circle cx="-16" cy="-4" r="5" fill="#fff"/><circle cx="-17" cy="-4" r="2.5" fill="#222"/></g>'
R['ocean'] = svg(lg('sea', [(0, '#3fb4e0'), (.7, '#1d6fae'), (1, '#165e96')]) + lg('sf', [(0, '#e8d49a'), (1, '#d8bd7a')]) + GSH,
    f'<rect width="{W}" height="{H}" fill="url(#sea)"/>' + ''.join(f'<path d="M{x} 0 L{x + 90} 0 L{x + 260} {HZ} L{x + 120} {HZ}Z" fill="#fff" opacity=".08"/>' for x in [100, 480, 900, 1250])
    + fish(380, 210, 1, '#ffb74d') + fish(1180, 170, -.8, '#ff8a80') + fish(860, 330, .6, '#ffee58') + fish(1400, 300, -1.1, '#4dd0e1')
    + ''.join(weed(x, h, c) for x, h, c in [(80, 260, '#2e7d32'), (130, 200, '#43a047'), (1460, 280, '#2e7d32'), (1520, 210, '#66bb6a'), (380, 160, '#43a047'), (1240, 170, '#388e3c')])
    + f'<path d="M0 {HZ} Q400 {HZ - 24} 800 {HZ + 4} T{W} {HZ} L{W} {H} L0 {H}Z" fill="url(#sf)"/>' + ground_shade('#000', .4)
    + ''.join(f'<g transform="translate({x} {y})"><path d="M0 0 C-30 -40 -10 -70 -20 -100 M0 0 C10 -50 30 -60 25 -110 M0 0 C-5 -30 5 -50 0 -80" stroke="{c}" stroke-width="14" fill="none" stroke-linecap="round"/></g>' for x, y, c in [(260, 680, '#ff7a8a'), (1320, 720, '#ffab91'), (560, 840, '#ce93d8')])
    + '<g transform="translate(1050 800)"><path d="M-40 0 Q0 -60 40 0Z" fill="#ffccbc"/><path d="M-40 0 Q0 -20 40 0" stroke="#e57373" stroke-width="3" fill="none"/></g><text x="760" y="760" font-size="46">⭐</text>' + bubbles)

# 日月潭
R['sunmoon'] = svg(lg('sky', [(0, '#bfe3f5'), (1, '#f4fbff')]) + lg('lake', [(0, '#3f9fc4'), (1, '#7cc6dc')]) + lg('shore', [(0, '#86c96a'), (1, '#6aa84f')]) + GSH,
    f'<rect width="{W}" height="{H}" fill="url(#sky)"/>' + cloud(400, 120, 1) + cloud(1250, 160, .8)
    + '<path d="M0 360 C200 210 380 250 520 300 C700 180 900 200 1080 290 C1250 200 1450 230 1600 320 L1600 440 L0 440Z" fill="#5f9a7a"/>'
    + '<path d="M0 400 C260 300 480 330 700 380 C900 320 1200 340 1600 390 L1600 450 L0 450Z" fill="#3f7f5a"/>'
    + '<g transform="translate(1180 300)"><rect x="-14" y="-10" width="28" height="70" fill="#f5e6c8"/>' + ''.join(f'<path d="M{-30 + i * 4} {-10 - i * 18} h{60 - i * 8} l-8 -10 h{-44 + i * 8}z" fill="#c0392b"/>' for i in range(4)) + '<path d="M0 -92 v-20" stroke="#c0392b" stroke-width="4"/></g>'
    + f'<rect y="430" width="{W}" height="{HZ - 430 + 30}" fill="url(#lake)"/>'
    + ''.join(f'<path d="M{x} {y} h70" stroke="#fff" stroke-width="3" opacity=".6"/>' for x, y in [(200, 460), (600, 480), (1000, 470), (1350, 495), (420, 505)])
    + '<g transform="translate(800 470)"><ellipse rx="70" ry="16" fill="#6aa84f"/><path d="M-20 -8 Q0 -40 20 -8Z" fill="#4f8f3a"/></g>'
    + '<g transform="translate(450 470)"><path d="M-50 0 h100 l-16 18 h-68z" fill="#8d5a2b"/><path d="M0 0 v-50 l34 40 h-34" fill="#fff" stroke="#ccc"/></g>'
    + f'<path d="M0 {HZ + 10} Q400 {HZ - 14} 800 {HZ + 6} T{W} {HZ} L{W} {H} L0 {H}Z" fill="url(#shore)"/>' + ground_shade('#000', .4) + tufts(41, 60, '#4f8f3a')
    + flowers(42, 30, HZ + 30, H, ['#fff', '#ffd54f', '#ff8fb1']))

# 阿里山日出
R['alishan'] = svg(lg('sky', [(0, '#5b6fa8'), (.45, '#f6a86b'), (.7, '#ffe3a3'), (1, '#fff3d6')]) + rg('sun', [(0, '#fff7cc', 1), (.35, '#ffd36b', 1), (1, '#ffb04a', 0)]) + lg('mt', [(0, '#e7b98f'), (1, '#c99b7c')]) + lg('ag', [(0, '#6a9a5a'), (1, '#4f7f42')]) + GSH,
    f'<rect width="{W}" height="{H}" fill="url(#sky)"/><circle cx="800" cy="330" r="200" fill="url(#sun)"/>'
    + '<path d="M0 360 L180 250 L330 320 L520 200 L700 330 L900 260 L1080 340 L1260 220 L1450 320 L1600 260 L1600 420 L0 420Z" fill="#8a7fa8" opacity=".8"/>'
    + ''.join(cloud(x, 400, s, '#fff4ea', .95) for x, s in [(100, 1.4), (360, 1.1), (620, 1.5), (900, 1.2), (1180, 1.5), (1460, 1.3)])
    + f'<rect y="400" width="{W}" height="40" fill="#fff4ea" opacity=".95"/>'
    + ''.join(f'<g transform="translate({x} {HZ + 10}) scale({s})"><path d="M-8 0 L-6 -240 L6 -240 L8 0Z" fill="#6b4a2c"/>' + ''.join(f'<ellipse cx="{dx}" cy="{-120 - k * 40}" rx="{60 - k * 8}" ry="22" fill="#3f6e4a"/>' for k, dx in enumerate([0, -10, 10, -6, 4])) + '</g>' for x, s in [(110, 1.2), (1480, 1.3), (1340, .9)])
    + f'<rect y="{HZ}" width="{W}" height="{H - HZ}" fill="url(#ag)"/>' + ground_shade('#000', .4)
    + f'<path d="M0 {HZ + 60} L{W} {HZ + 40}" stroke="#7a5a3a" stroke-width="10"/><path d="M0 {HZ + 80} L{W} {HZ + 60}" stroke="#7a5a3a" stroke-width="10"/>'
    + ''.join(f'<rect x="{x}" y="{HZ + 52 - x / 80:.0f}" width="40" height="10" fill="#5d4037"/>' for x in range(0, 1600, 70))
    + '<g transform="translate(260 560)"><rect x="-90" y="-60" width="180" height="60" rx="10" fill="#c0392b"/><rect x="-80" y="-50" width="40" height="24" rx="4" fill="#ffe9b8"/><rect x="-24" y="-50" width="40" height="24" rx="4" fill="#ffe9b8"/><rect x="32" y="-50" width="40" height="24" rx="4" fill="#ffe9b8"/><circle cx="-56" r="14" fill="#333"/><circle cx="56" r="14" fill="#333"/><rect x="-96" y="-66" width="192" height="10" rx="4" fill="#8e2a20"/></g>')

# 夜市
lant = ''.join(f'<g transform="translate({x} {90 + 26 * math.sin(x / 130):.0f})"><path d="M0 -14 v10" stroke="#333" stroke-width="2"/><ellipse rx="22" ry="28" fill="#ff5a3a"/><ellipse rx="22" ry="28" fill="url(#lg)"/><rect x="-10" y="24" width="20" height="8" fill="#ffd54f"/><rect x="-10" y="-30" width="20" height="8" fill="#ffd54f"/></g>' for x in range(40, 1600, 90))
stall = lambda x, c, t: (f'<g transform="translate({x} {HZ})"><rect x="-130" y="-190" width="260" height="190" fill="#5d3a2a"/><rect x="-120" y="-120" width="240" height="120" fill="#ffcf7a" opacity=".9"/>'
    + ''.join(f'<path d="M{-140 + i * 40} -200 h40 v30 q-20 18 -40 0z" fill="{c if i % 2 == 0 else "#fff"}"/>' for i in range(7))
    + f'<rect x="-110" y="-260" width="220" height="56" rx="10" fill="#fff4d6" stroke="#e53935" stroke-width="5"/><text y="-219" text-anchor="middle" font-size="36" font-weight="800" fill="#c62828" font-family="sans-serif">{t}</text>'
    + '<rect x="-130" y="-14" width="260" height="14" fill="#3e2418"/></g>')
R['nightmarket'] = svg(lg('sky', [(0, '#1f1a46'), (1, '#4a3a7a')]) + lg('ng', [(0, '#6b4a3a'), (1, '#4e342e')]) + rg('lg', [(0, '#fff3', 1), (1, '#fff0', 0)], .4, .35) + rg('glow', [(0, '#ffcf7a', .5), (1, '#ffcf7a', 0)]) + GSH,
    f'<rect width="{W}" height="{H}" fill="url(#sky)"/>' + stars(5, 60, 260) + '<circle cx="1420" cy="120" r="46" fill="#fff6d0"/><circle cx="1440" cy="108" r="46" fill="#2a2256"/>'
    + '<path d="M0 100 Q400 160 800 100 T1600 100" stroke="#333" stroke-width="3" fill="none"/>' + lant
    + stall(230, '#e53935', '雞排') + stall(620, '#43a047', '珍奶') + stall(1000, '#1e88e5', '撈魚') + stall(1390, '#fb8c00', '烤玉米')
    + ''.join(f'<ellipse cx="{x}" cy="{HZ - 60}" rx="170" ry="110" fill="url(#glow)"/>' for x in [230, 620, 1000, 1390])
    + f'<rect y="{HZ}" width="{W}" height="{H - HZ}" fill="url(#ng)"/>' + ground_shade('#000', .3)
    + ''.join(f'<rect x="{x}" y="{HZ}" width="4" height="{H - HZ}" fill="#5d4037" opacity=".4" transform="skewX({(x - 800) / 40:.0f})"/>' for x in range(0, 1600, 160)))

# 台北101夜景
def b101(x, y, s):
    g = f'<g transform="translate({x} {y}) scale({s})"><rect x="-26" y="-60" width="52" height="60" fill="#4a5f8f"/>'
    for i in range(8):
        yy = -60 - i * 46; g += f'<path d="M-30 {yy} L30 {yy} L38 {yy - 46} L-38 {yy - 46}Z" fill="#5f78ad" stroke="#9fb6e6" stroke-width="2"/>' + ''.join(f'<rect x="{-24 + k * 12}" y="{yy - 36}" width="6" height="8" fill="#ffe082" opacity=".85"/>' for k in range(5))
    return g + '<rect x="-18" y="-460" width="36" height="40" fill="#4a5f8f"/><rect x="-10" y="-500" width="20" height="40" fill="#5f78ad"/><path d="M0 -500 v-90" stroke="#9fb6e6" stroke-width="6"/><circle cy="-596" r="6" fill="#ff5252"/></g>'
city = ''.join(f'<g><rect x="{x}" y="{HZ - h}" width="{w}" height="{h}" fill="{c}"/>' + ''.join(f'<rect x="{x + 8 + i * 16}" y="{HZ - h + 14 + j * 22}" width="8" height="10" fill="#ffe082" opacity="{random.Random(x + i + j).choice([.2, .85, .85])}"/>' for i in range(max(1, (w - 10) // 16)) for j in range(max(1, (h - 20) // 22))) + '</g>'
               for x, w, h, c in [(0, 120, 180, '#2e3a66'), (130, 90, 250, '#36437a'), (240, 140, 150, '#2e3a66'), (400, 100, 220, '#3a4880'), (520, 130, 170, '#2e3a66'), (980, 120, 200, '#36437a'), (1110, 90, 260, '#2e3a66'), (1210, 150, 160, '#3a4880'), (1370, 110, 230, '#2e3a66'), (1490, 110, 180, '#36437a')])
R['taipei101'] = svg(lg('sky', [(0, '#16204a'), (.7, '#3d4f99'), (1, '#6a5fa8')]) + lg('tg', [(0, '#3b4466'), (1, '#262c44')]) + GSH,
    f'<rect width="{W}" height="{H}" fill="url(#sky)"/>' + stars(8, 90, 330) + '<circle cx="300" cy="130" r="40" fill="#fff6d0"/>'
    + b101(800, HZ, 1.0) + city
    + ''.join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{c}" opacity=".85"/>' for x, y, r, c in [(600, 160, 30, '#ff8a80'), (640, 140, 18, '#ffd54f'), (1000, 120, 26, '#80d8ff'), (1040, 150, 16, '#ff80ab')])
    + f'<rect y="{HZ}" width="{W}" height="{H - HZ}" fill="url(#tg)"/>' + ground_shade('#000', .3)
    + ''.join(f'<rect x="{x}" y="{HZ + 140}" width="60" height="8" fill="#ffe082" opacity=".5"/>' for x in range(20, 1600, 130))
    + ''.join(f'<g transform="translate({x} {HZ + 30})"><rect x="-3" y="-90" width="6" height="90" fill="#555"/><circle cy="-94" r="12" fill="#ffe082"/><circle cy="-94" r="40" fill="#ffe082" opacity=".15"/></g>' for x in [140, 520, 1080, 1460]))

# 彩虹城堡
rainbow = ''.join(f'<path d="M{200 + i * 28} {HZ} A{600 - i * 28} {520 - i * 28} 0 0 1 {1400 - i * 28} {HZ}" stroke="{c}" stroke-width="28" fill="none" opacity=".85"/>' for i, c in enumerate(['#ff6f61', '#ffa94d', '#ffe066', '#8ce99a', '#74c0fc', '#b197fc']))
tower = lambda x, h, w, c: f'<g transform="translate({x} {HZ})"><rect x="{-w / 2}" y="{-h}" width="{w}" height="{h}" fill="{c}"/><path d="M{-w / 2 - 10} {-h} L0 {-h - w * 1.1} L{w / 2 + 10} {-h}Z" fill="#b197fc"/><path d="M0 {-h - w * 1.1} v-40 l30 10 l-30 10" fill="#ff6f91" stroke="#888" stroke-width="2"/><rect x="-12" y="{-h + 30}" width="24" height="34" rx="12" fill="#6a4c93"/></g>'
R['castle'] = svg(lg('sky', [(0, '#ffd6ec'), (1, '#e8f4ff')]) + lg('cg2', [(0, '#a5e0a0'), (1, '#86c96a')]) + GSH,
    f'<rect width="{W}" height="{H}" fill="url(#sky)"/>' + rainbow + cloud(180, HZ - 60, 1.3) + cloud(1420, HZ - 60, 1.3) + cloud(800, 120, .8)
    + tower(560, 260, 80, '#f7c6e0') + tower(1040, 260, 80, '#f7c6e0') + tower(800, 330, 100, '#f3b5d6')
    + f'<g transform="translate(800 {HZ})"><rect x="-200" y="-180" width="400" height="180" fill="#f7c6e0"/>' + ''.join(f'<rect x="{-200 + i * 40}" y="-200" width="24" height="24" fill="#f7c6e0"/>' for i in range(10)) + '<path d="M-50 0 v-90 a50 50 0 0 1 100 0 v90z" fill="#8e5ea2"/><circle cx="-120" cy="-110" r="22" fill="#fff"/><circle cx="120" cy="-110" r="22" fill="#fff"/></g>'
    + f'<rect y="{HZ}" width="{W}" height="{H - HZ}" fill="url(#cg2)"/>' + ground_shade('#000', .3)
    + f'<path d="M720 {HZ} L640 {H} L960 {H} L880 {HZ}Z" fill="#fff3d6" opacity=".9"/>' + flowers(61, 80, HZ + 20, H, ['#ff8fb1', '#fff', '#b197fc', '#ffd54f']))

# 外太空
R['space'] = svg(lg('sky', [(0, '#0b0f2e'), (1, '#2a1f5c')]) + rg('neb', [(0, '#b388ff', .5), (1, '#b388ff', 0)]) + rg('neb2', [(0, '#4fc3f7', .4), (1, '#4fc3f7', 0)]) + lg('moon', [(0, '#cfd3dc'), (1, '#9aa1b0')]) + GSH,
    f'<rect width="{W}" height="{H}" fill="url(#sky)"/><ellipse cx="400" cy="200" rx="420" ry="200" fill="url(#neb)"/><ellipse cx="1200" cy="300" rx="380" ry="180" fill="url(#neb2)"/>' + stars(13, 220, HZ)
    + '<g transform="translate(1250 170)"><circle r="90" fill="#f2a65a"/><path d="M-70 -30 Q0 -10 70 -40" stroke="#e08a3a" stroke-width="12" fill="none"/><path d="M-80 20 Q0 40 80 10" stroke="#e08a3a" stroke-width="10" fill="none"/><ellipse rx="160" ry="30" fill="none" stroke="#ffd59a" stroke-width="10" transform="rotate(-15)"/></g>'
    + '<circle cx="330" cy="330" r="44" fill="#4fc3f7"/><path d="M300 310 q20 -10 30 10 q10 20 30 10" stroke="#81c784" stroke-width="12" fill="none"/>'
    + '<g transform="translate(780 230) rotate(30)"><path d="M0 -60 Q22 -30 22 30 L-22 30 Q-22 -30 0 -60Z" fill="#eceff1"/><circle cy="-10" r="10" fill="#4fc3f7"/><path d="M-22 10 L-40 40 L-22 30Z M22 10 L40 40 L22 30Z" fill="#e53935"/><path d="M-14 30 L0 70 L14 30Z" fill="#ffb74d"/></g>'
    + f'<path d="M0 {HZ} Q400 {HZ - 20} 800 {HZ + 4} T{W} {HZ - 6} L{W} {H} L0 {H}Z" fill="url(#moon)"/>' + ground_shade('#000', .5)
    + ''.join(f'<ellipse cx="{x}" cy="{y}" rx="{r}" ry="{r * .35:.0f}" fill="#8a91a0"/><ellipse cx="{x}" cy="{y - r * .08:.0f}" rx="{r * .8:.0f}" ry="{r * .25:.0f}" fill="#b0b6c3"/>' for x, y, r in [(200, 640, 70), (1300, 700, 90), (700, 820, 110), (1100, 600, 40), (450, 560, 30)])
    + '<g transform="translate(1450 600)"><path d="M0 0 v-120" stroke="#bbb" stroke-width="5"/><path d="M0 -120 h70 v44 h-70z" fill="#e53935"/><path d="M0 -112 h70 M0 -98 h70 M0 -84 h70" stroke="#fff" stroke-width="5"/></g>')

# 運河城堡：紅磚歐風城堡、深灰斜屋頂、兩座時鐘塔、運河倒影、岸邊欄杆和古典路燈（原創插畫）
def _canal_building():
    B, BD, ST, SL, SL2, WN = '#b65b44', '#9c4a36', '#f1e4cf', '#4b5468', '#6b768c', '#5b6d86'
    y0 = 448; g = []
    def block(x, w, top, roof_h, roof='mansard', dormers=0):
        h = y0 - top; o = [f'<rect x="{x}" y="{top}" width="{w}" height="{h}" fill="{B}"/>']
        for yy in range(top + 26, y0, 34): o.append(f'<rect x="{x}" y="{yy}" width="{w}" height="4" fill="{ST}" opacity=".85"/>')
        cols = max(2, int(w // 26))
        for i in range(cols):
            wx = x + 8 + i * (w - 16) / cols + 3; ww = (w - 16) / cols - 8
            for yy in range(top + 34, y0 - 40, 34): o.append(f'<rect x="{wx:.1f}" y="{yy}" width="{ww:.1f}" height="22" rx="2" fill="{WN}"/><rect x="{wx:.1f}" y="{yy}" width="{ww:.1f}" height="22" rx="2" fill="none" stroke="#fff" stroke-width="2" opacity=".85"/><line x1="{wx + ww / 2:.1f}" y1="{yy}" x2="{wx + ww / 2:.1f}" y2="{yy + 22}" stroke="#fff" stroke-width="1.5" opacity=".7"/>')
            o.append(f'<path d="M{wx:.1f} {y0} v-24 a{ww / 2:.1f} {ww / 2:.1f} 0 0 1 {ww:.1f} 0 v24z" fill="{WN}" stroke="#fff" stroke-width="2"/>')
        if roof == 'mansard':
            o.append(f'<path d="M{x - 6} {top} L{x + 14} {top - roof_h} L{x + w - 14} {top - roof_h} L{x + w + 6} {top}Z" fill="{SL}"/><path d="M{x + 14} {top - roof_h} h{w - 28}" stroke="{SL2}" stroke-width="5"/><rect x="{x - 8}" y="{top - 4}" width="{w + 16}" height="7" fill="{ST}"/>')
            for i in range(dormers):
                dx = x + 18 + i * (w - 36) / max(1, dormers - 1) if dormers > 1 else x + w / 2
                o.append(f'<path d="M{dx - 11:.1f} {top - 6} v-{roof_h - 20} l11 -12 l11 12 v{roof_h - 20}z" fill="{ST}"/><rect x="{dx - 6:.1f}" y="{top - roof_h + 14}" width="12" height="{roof_h - 28}" fill="{WN}"/>')
        return ''.join(o)
    def tower(x, w, top):
        o = [block(x, w, top, 0, roof='none')]
        rh = 86
        o.append(f'<path d="M{x - 8} {top} L{x + 6} {top - rh} L{x + w - 6} {top - rh} L{x + w + 8} {top}Z" fill="{SL}"/><path d="M{x + 6} {top - rh} h{w - 12}" stroke="{SL2}" stroke-width="5"/><rect x="{x - 10}" y="{top - 5}" width="{w + 20}" height="8" fill="{ST}"/>')
        o.append(f'<rect x="{x + w / 2 - 14}" y="{top - rh - 22}" width="28" height="22" fill="{ST}"/><path d="M{x + w / 2 - 18} {top - rh - 22} L{x + w / 2} {top - rh - 52} L{x + w / 2 + 18} {top - rh - 22}Z" fill="{SL}"/><line x1="{x + w / 2}" y1="{top - rh - 52}" x2="{x + w / 2}" y2="{top - rh - 74}" stroke="{SL}" stroke-width="3"/>')
        cx, cy = x + w / 2, top + 40
        o.append(f'<circle cx="{cx}" cy="{cy}" r="21" fill="#fdfbf3" stroke="{ST}" stroke-width="5"/>' + ''.join(f'<circle cx="{cx + 16 * math.sin(a * math.pi / 6):.1f}" cy="{cy - 16 * math.cos(a * math.pi / 6):.1f}" r="1.8" fill="#4b5468"/>' for a in range(12)) + f'<path d="M{cx} {cy} v-12 M{cx} {cy} l9 4" stroke="#2b2b33" stroke-width="3" stroke-linecap="round"/>')
        return ''.join(o)
    g.append(block(250, 280, 300, 52, dormers=5))
    g.append(block(1010, 250, 306, 50, dormers=4))
    g.append(block(1260, 110, 340, 40, dormers=2))
    g.append(block(640, 220, 262, 60, dormers=3))
    g.append(f'<path d="M700 202 L750 150 L800 202Z" fill="{SL}"/><rect x="742" y="120" width="16" height="36" fill="{ST}"/><path d="M738 120 L750 86 L762 120Z" fill="{SL}"/>')
    g.append(tower(530, 120, 190)); g.append(tower(890, 120, 196))
    return ''.join(g)

_canal_trees = ''.join(tree(x, 470, s, leaf, leaf2) for x, s, leaf, leaf2 in [(180, .9, '#4f9d4a', '#68b85c'), (300, .7, '#5aa64a', '#7cc26a'), (420, .8, '#e08a3a', '#f2a65a'), (560, .75, '#4f9d4a', '#68b85c'), (700, .65, '#d9b04a', '#ecc96a'), (840, .8, '#5aa64a', '#7cc26a'), (980, .7, '#4f9d4a', '#68b85c'), (1110, .85, '#e08a3a', '#f2a65a'), (1240, .7, '#5aa64a', '#7cc26a')])
def _lamp(x, s=1):
    k = s
    return (f'<g transform="translate({x} {HZ}) scale({k})"><rect x="-9" y="-16" width="18" height="16" fill="#23262d"/><rect x="-5" y="-250" width="10" height="236" fill="#2b2f38"/>'
            f'<path d="M-46 -214 q46 -26 92 0" stroke="#2b2f38" stroke-width="6" fill="none"/>'
            + ''.join(f'<g transform="translate({dx} -214)"><path d="M-12 0 h24 l-4 -30 h-16z" fill="#fff5d6" stroke="#2b2f38" stroke-width="4"/><path d="M-16 -30 h32 l-16 -14z" fill="#2b2f38"/></g>' for dx in (-46, 46))
            + '<g transform="translate(0 -262)"><path d="M-15 0 h30 l-5 -40 h-20z" fill="#fff5d6" stroke="#2b2f38" stroke-width="4"/><path d="M-20 -40 h40 l-20 -22z" fill="#2b2f38"/><circle cy="-66" r="5" fill="#2b2f38"/></g></g>')
_rail = (f'<rect x="980" y="{HZ - 46}" width="{W - 980}" height="7" fill="#2b2f38"/><rect x="980" y="{HZ - 14}" width="{W - 980}" height="5" fill="#2b2f38"/>'
         + ''.join(f'<rect x="{x}" y="{HZ - 46}" width="4" height="40" fill="#2b2f38"/>' for x in range(990, W, 22))
         + ''.join(f'<rect x="{x - 8}" y="{HZ - 62}" width="16" height="62" fill="#2b2f38"/><circle cx="{x}" cy="{HZ - 70}" r="11" fill="#2b2f38"/>' for x in range(1000, W + 1, 150)))
_bld = _canal_building()
R['canal'] = svg(lg('sky', [(0, '#7fbde8'), (.7, '#cfe8f7'), (1, '#eef7fc')]) + lg('wat', [(0, '#5d97b8'), (1, '#86bcd6')]) + lg('cg2', [(0, '#c97a5e'), (1, '#b2654a')]) + GSH
    + '<clipPath id="wclip"><rect x="0" y="452" width="1600" height="70"/></clipPath>',
    f'<rect width="{W}" height="{H}" fill="url(#sky)"/>' + cloud(150, 130, 1.6) + cloud(520, 80, 1.1) + cloud(1050, 120, 1.5) + cloud(1420, 210, 1.2) + cloud(820, 300, .8, o=.8)
    + hills(450, 16, 5, '#7fa88a', 31, .7)
    + f'<g id="bld">{_bld}</g>' + _canal_trees
    + f'<rect x="0" y="452" width="{W}" height="70" fill="url(#wat)"/>'
    + '<g clip-path="url(#wclip)" opacity=".28"><use href="#bld" transform="translate(0 904) scale(1 -1)"/></g>'
    + ''.join(f'<rect x="{x}" y="{y}" width="{w}" height="3" rx="1.5" fill="#fff" opacity=".55"/>' for x, y, w in [(120, 470, 80), (400, 488, 120), (760, 476, 70), (980, 500, 110), (1300, 484, 90), (560, 508, 60)])
    + f'<rect x="0" y="446" width="{W}" height="8" fill="#9aa4a8"/>'
    + _rail + _lamp(1130, .95) + _lamp(1470, 1.05)
    + f'<rect y="{HZ}" width="{W}" height="{H - HZ}" fill="url(#cg2)"/>' + ground_shade('#000', .3)
    + ''.join(f'<path d="M0 {y} H{W}" stroke="#a65a42" stroke-width="2" opacity=".5"/>' for y in range(HZ + 30, H, 34)))

for k, v in R.items():
    (out / f'{k}.svg').write_text(v, encoding='utf-8')
print(len(R), 'rooms', sum(len(v) for v in R.values()) // 1024, 'KB')
