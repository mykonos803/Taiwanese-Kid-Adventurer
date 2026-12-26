/* 台灣小孩冒險家：3D 寵物（霧面黏土公仔）
 * 需要先載入 vendor/three.min.js（r128）。
 * 用法：
 *   PET3D.mount(el, {pet:'🐶', wear:'👑', toy:'⚽', name:'麻糬', mood:'sleep', onStatus:txt=>{}})
 *   PET3D.act('jump' | 'pet' | 'feed')
 *   PET3D.unmount()
 *   PET3D.snapshot('🐶', '👑', 'face' | 'full' | 'sleep', 256) -> dataURL（頭像用）
 * 裝置不支援 WebGL 時 window.PET3D 為 null，App 會改用 emoji。
 */
window.PET3D = (function () {
  if (!window.THREE) return null;
  try { const c = document.createElement('canvas'); if (!(c.getContext('webgl') || c.getContext('experimental-webgl'))) return null; } catch (e) { return null; }
  const T = THREE;
  const KIND = { '🐶': 'dog', '🐱': 'cat', '🐰': 'rabbit', '🐼': 'panda', '🦊': 'fox', '🐧': 'penguin', '🐻': 'bear', '🐨': 'koala' };
  const COL = {
    dog: { main: 0xe8955a, light: 0xfff3e2, dark: 0x3a2a22 },
    cat: { main: 0xa9a4b8, light: 0xf7f4ff, dark: 0x2a2346 },
    rabbit: { main: 0xfdfbf7, light: 0xffffff, dark: 0x2a2346, inner: 0xffc2d6 },
    panda: { main: 0xfdfbf7, light: 0xffffff, dark: 0x2b2b33 },
    fox: { main: 0xf07a3a, light: 0xfff6ea, dark: 0x3a2418 },
    penguin: { main: 0x2f3550, light: 0xfdfbf7, dark: 0x1c2033, beak: 0xffa53a },
    bear: { main: 0x9a6b4a, light: 0xe8c9a4, dark: 0x3a2418 },
    koala: { main: 0xa7adb8, light: 0xf2f3f6, dark: 0x2b2b33 }
  };
  const CHEEK = 0xff9dbf;

  /* ---------- 材質與基本形狀 ---------- */
  const mats = {};
  function M(hex) { return mats[hex] || (mats[hex] = new T.MeshStandardMaterial({ color: hex, roughness: 0.85, metalness: 0 })); }
  function sph(r, c, s, p, seg) { seg = seg || 36; const m = new T.Mesh(new T.SphereGeometry(r, seg, Math.round(seg * 0.7)), M(c)); if (s) m.scale.set(s[0], s[1], s[2]); if (p) m.position.set(p[0], p[1], p[2]); m.castShadow = true; return m; }
  function cone(r, h, c, p, rot) { const m = new T.Mesh(new T.ConeGeometry(r, h, 28), M(c)); m.position.set(p[0], p[1], p[2]); m.rotation.set(rot[0], rot[1], rot[2]); m.castShadow = true; return m; }
  function cyl(rt, rb, h, c, p, seg) { const m = new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg || 28), M(c)); m.position.set(p[0], p[1], p[2]); m.castShadow = true; return m; }
  function ctex(w, h, draw, rx, ry) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx || 1, ry || 1); return t; }
  function rbox(w, h, d, r, c, p) { r = Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3); const sh = new T.Shape(), x = -w / 2 + r, y = -h / 2 + r, W = w - 2 * r, H = h - 2 * r; sh.moveTo(x, y - r); sh.lineTo(x + W, y - r); sh.quadraticCurveTo(x + W + r, y - r, x + W + r, y); sh.lineTo(x + W + r, y + H); sh.quadraticCurveTo(x + W + r, y + H + r, x + W, y + H + r); sh.lineTo(x, y + H + r); sh.quadraticCurveTo(x - r, y + H + r, x - r, y + H); sh.lineTo(x - r, y); sh.quadraticCurveTo(x - r, y - r, x, y - r);
    const bv = Math.min(r, d / 2 - 1e-3), geo = new T.ExtrudeGeometry(sh, { depth: Math.max(1e-3, d - 2 * bv), bevelEnabled: true, bevelThickness: bv, bevelSize: 0, bevelSegments: 3, curveSegments: 6 }); geo.center(); const m = new T.Mesh(geo, M(c)); m.position.set(p[0], p[1], p[2]); m.castShadow = true; return m; }
  function box(w, h, d, c, p) { const m = new T.Mesh(new T.BoxGeometry(w, h, d), M(c)); m.position.set(p[0], p[1], p[2]); m.castShadow = true; return m; }
  function tube(pts, r, c) { const g = new T.Group(); const curve = new T.CatmullRomCurve3(pts.map(p => new T.Vector3(p[0], p[1], p[2]))); const m = new T.Mesh(new T.TubeGeometry(curve, 28, r, 12, false), M(c)); m.castShadow = true; g.add(m, sph(r, c, null, pts[pts.length - 1], 14)); return g; }
  function eye(x, y, z) { const g = new T.Group(); g.add(sph(0.13, 0x2a2346, [1, 1.15, 0.7], [0, 0, 0], 20), sph(0.045, 0xffffff, null, [0.04, 0.05, 0.08], 10)); g.position.set(x, y, z); return g; }

  /* ---------- 8 種動物 ---------- */
  function build(kind) {
    const C = COL[kind] || COL.dog;
    const root = new T.Group(), body = new T.Group(), head = new T.Group();
    root.add(body); body.add(head);
    const peng = kind === 'penguin';
    body.add(sph(1, C.main, peng ? [1, 1.05, 1] : [1, 0.92, 1], [0, 0.95, 0]));
    body.add(sph(peng ? 0.82 : 0.62, C.light, peng ? [1, 1.12, 0.62] : [1, 1, 0.6], [0, peng ? 0.9 : 0.85, peng ? 0.58 : 0.55]));
    const legC = kind === 'panda' ? C.dark : peng ? C.beak : kind === 'fox' ? C.dark : C.main;
    const legPos = peng ? [[-0.38, 0.08, 0.45], [0.38, 0.08, 0.45]] : [[-0.48, 0.2, 0.42], [0.48, 0.2, 0.42], [-0.5, 0.22, -0.35], [0.5, 0.22, -0.35]];
    const legs = legPos.map(p => { const l = sph(peng ? 0.22 : 0.27, legC, peng ? [1.3, 0.45, 1.5] : [1, 0.8, 1.1], p, 20); l.userData.y = p[1]; l.userData.z = p[2]; body.add(l); return l; });
    if (kind === 'panda') [-1, 1].forEach(s => { const a = sph(0.32, C.dark, [0.9, 1.5, 0.9], [s * 0.82, 1.15, 0.2], 20); a.rotation.z = s * 0.35; body.add(a); });
    const flaps = [];
    if (peng) [-1, 1].forEach(s => { const f = new T.Group(); f.position.set(s * 0.92, 1.25, 0); f.add(sph(0.22, C.main, [0.45, 1.5, 0.9], [0, -0.3, 0], 18)); f.rotation.z = s * 0.25; body.add(f); flaps.push(f); });
    // 頭
    head.position.set(0, peng ? 1.95 : 2.05, 0.15); head.userData.y = head.position.y;
    head.add(sph(0.92, C.main, [1.05, 0.95, 0.95]));
    if (kind === 'dog' || kind === 'bear') { head.add(sph(0.5, C.light, [1.15, 0.8, 0.9], [0, -0.22, 0.52])); head.add(sph(0.15, C.dark, [1.25, 0.9, 1], [0, -0.06, 0.98], 18)); }
    else if (kind === 'fox') { head.add(sph(0.5, C.light, [1.2, 0.85, 1.05], [0, -0.25, 0.52])); head.add(sph(0.12, C.dark, [1.2, 0.9, 1], [0, -0.12, 1.02], 16)); [-1, 1].forEach(s => head.add(sph(0.36, C.light, [1, 0.8, 0.6], [s * 0.42, -0.3, 0.5], 18))); }
    else if (kind === 'koala') { head.add(sph(0.22, C.dark, [0.9, 1.25, 0.8], [0, -0.12, 0.88], 20)); }
    else if (peng) { head.add(sph(0.62, C.light, [1.15, 0.95, 0.75], [0, -0.1, 0.42])); head.add(cone(0.14, 0.34, C.beak, [0, -0.2, 1.02], [Math.PI / 2, 0, 0])); }
    else { head.add(sph(0.42, C.light, [1.25, 0.85, 0.8], [0, -0.25, 0.55])); head.add(sph(0.09, kind === 'panda' ? C.dark : 0xff8fa8, [1.3, 1, 1], [0, -0.12, 0.86], 14)); }
    if (kind === 'panda') [-1, 1].forEach(s => { const p = sph(0.24, C.dark, [0.9, 1.25, 0.5], [s * 0.33, 0.06, 0.7], 20); p.rotation.z = s * -0.5; head.add(p); });
    const eyes = [eye(-0.32, 0.08, 0.8), eye(0.32, 0.08, 0.8)];
    eyes.forEach(e => head.add(e));
    const cheeks = [-1, 1].map(s => { const c = new T.Mesh(new T.SphereGeometry(0.15, 14, 10), new T.MeshStandardMaterial({ color: CHEEK, roughness: 0.85, transparent: true, opacity: 0.85 })); c.scale.set(1.2, 0.7, 0.4); c.position.set(s * 0.55, -0.22, 0.68); head.add(c); return c; });
    if (!peng && kind !== 'koala') head.add(tube([[-0.1, -0.42, 0.82], [0, -0.48, 0.85], [0.1, -0.42, 0.82]], 0.022, C.dark));
    // 耳朵
    const ears = [];
    const earG = (x, y, z) => { const e = new T.Group(); e.position.set(x, y, z); head.add(e); ears.push(e); return e; };
    if (kind === 'dog' || kind === 'fox') [-1, 1].forEach(s => { const e = earG(s * 0.52, 0.7, 0); const big = kind === 'fox' ? 1.2 : 1; e.add(cone(0.3 * big, 0.6 * big, C.main, [0, 0.22, 0], [0, 0, s * -0.35])); e.add(cone(0.17 * big, 0.36 * big, C.dark, [s * -0.02, 0.16, 0.1], [0, 0, s * -0.35])); });
    if (kind === 'cat') { [-1, 1].forEach(s => { const e = earG(s * 0.5, 0.68, 0); e.add(cone(0.3, 0.55, C.main, [0, 0.22, 0], [0, 0, s * -0.25])); e.add(cone(0.17, 0.32, 0xffb3cc, [0, 0.15, 0.12], [0, 0, s * -0.25])); });
      [-1, 1].forEach(s => [0, 1].forEach(i => { const w = cyl(0.012, 0.012, 0.55, C.dark, [s * 0.62, -0.2 + i * 0.1, 0.62], 6); w.rotation.z = Math.PI / 2 + s * (i ? 0.15 : -0.1); head.add(w); })); }
    if (kind === 'rabbit') [-1, 1].forEach(s => { const e = earG(s * 0.32, 0.7, -0.05); e.add(sph(0.24, C.main, [1, 2.6, 0.6], [0, 0.55, 0], 24)); e.add(sph(0.13, C.inner, [1, 2.2, 0.4], [0, 0.52, 0.1], 18)); e.rotation.z = s * -0.18; });
    if (kind === 'panda') [-1, 1].forEach(s => earG(s * 0.62, 0.66, -0.05).add(sph(0.26, C.dark, [1, 1, 0.7], [0, 0, 0], 20)));
    if (kind === 'bear') [-1, 1].forEach(s => { const e = earG(s * 0.62, 0.66, -0.05); e.add(sph(0.27, C.main, [1, 1, 0.7], [0, 0, 0], 20), sph(0.15, C.light, [1, 1, 0.5], [0, 0, 0.1], 16)); });
    if (kind === 'koala') [-1, 1].forEach(s => { const e = earG(s * 0.82, 0.45, -0.05); e.add(sph(0.42, C.main, [1, 1, 0.6], [0, 0, 0], 22), sph(0.26, C.light, [1, 1, 0.5], [0, 0, 0.12], 18)); });
    // 尾巴
    let tail = null;
    if (kind === 'dog') { tail = new T.Group(); tail.add(tube([[0, 0, 0], [0, 0.35, -0.2], [0.15, 0.55, 0], [0.05, 0.45, 0.15]], 0.13, C.main)); tail.position.set(0, 1.25, -0.85); }
    if (kind === 'cat') { tail = new T.Group(); tail.add(tube([[0, 0, 0], [0.1, 0.3, -0.4], [0.35, 0.85, -0.5], [0.25, 1.2, -0.3]], 0.1, C.main)); tail.position.set(0, 0.8, -0.85); }
    if (kind === 'fox') { tail = new T.Group(); tail.add(sph(0.36, C.main, [0.9, 0.9, 1.6], [0, 0.25, -0.45], 22), sph(0.24, C.light, [0.9, 0.9, 1.1], [0, 0.35, -1.0], 18)); tail.position.set(0, 0.75, -0.7); tail.rotation.x = -0.5; }
    if (kind === 'rabbit') tail = sph(0.26, C.light, null, [0, 0.75, -0.95], 18);
    if (kind === 'panda' || kind === 'bear' || kind === 'koala') tail = sph(0.18, C.main, null, [0, 0.6, -0.98], 14);
    if (peng) tail = sph(0.2, C.main, [1, 0.5, 1], [0, 0.35, -0.95], 14);
    if (tail) body.add(tail);
    const wear = new T.Group(); head.add(wear);
    const neck = new T.Group(); neck.userData.ry = peng ? 1.05 : 0.92; body.add(neck); // 脖子、背上的配件掛在身體上，不跟著頭轉，也不會插進身體
    return { root, body, head, eyes, ears, tail, legs, flaps, wear, neck, kind, cheeks };
  }

  /* ---------- 衣服配件（戴在頭上） ---------- */

  // 15 種新裝扮（掛在頭上：頭頂 y≈0.86、臉前 z≈0.86、脖子 y≈-0.6）
  const brimHat = (c1, c2, r, h, brim) => { const g = new T.Group(); g.add(cyl(brim, brim, 0.05, c1, [0, 0, 0], 32), cyl(r * 0.92, r, h, c1, [0, h / 2, 0], 30), cyl(r * 1.01, r * 1.01, 0.09, c2, [0, 0.07, 0], 30)); return g; };
  const NECK = ['scarf', 'bowtie', 'bell', 'cape'];
  const neckR = (y, ry) => Math.sqrt(Math.max(0, 1 - ((y - 0.95) / (ry || 0.92)) ** 2));
  // 脖子那一圈：前面低（下巴下面）、後面高（頭的後面），貼著身體繞一圈，不會插進臉或身體
  const NY = 1.33, ND = 0.12;
  function collar(ry, gap, thick, col) { const pts = []; for (let i = 0; i < 48; i++) { const t = i / 48 * Math.PI * 2, y = NY - ND * Math.cos(t), r = neckR(y, ry) + gap; pts.push(new T.Vector3(Math.sin(t) * r, y, Math.cos(t) * r)); }
    const m = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts, true), 64, thick, 10, true), M(col)); m.castShadow = true; return m; }
  const WEAR_MAKERS = {
    /* ---- 便宜配件重做：更精緻，戴著會動 ---- */
    scarf(ry) { /* 圍巾：毛線針織紋路、白色條紋，垂下來的一端有流蘇、會跟著擺 */ const g = new T.Group(), tex = ctex(64, 16, (x, w, h) => { for (let i = 0; i < w; i += 4) { x.fillStyle = i % 8 ? '#3fa66b' : '#35935c'; x.fillRect(i, 0, 4, h); } x.fillStyle = '#fdfbf7'; [14, 40].forEach(p => x.fillRect(p, 0, 6, h)); }, 6, 1);
      const c = collar(ry, 0.1, 0.15, 0x3fa66b); c.material = new T.MeshStandardMaterial({ map: tex, roughness: 0.95 }); g.add(c); const y = NY - ND;
      const tl = new T.Group(); tl.position.set(0.3, y - 0.02, neckR(y - 0.3, ry) + 0.12); tl.rotation.set(-0.35, 0, 0.18); g.add(tl); let par = tl; const segs = []; const SM = new T.MeshStandardMaterial({ map: ctex(32, 32, (x, w, h) => { for (let i = 0; i < w; i += 4) { x.fillStyle = i % 8 ? '#3fa66b' : '#35935c'; x.fillRect(i, 0, 4, h); } x.fillStyle = '#fdfbf7'; x.fillRect(0, 12, w, 6); }), roughness: 0.95 });
      for (let i = 0; i < 3; i++) { const s = new T.Group(); s.position.y = i ? -0.17 : 0; const m = new T.Mesh(new T.BoxGeometry(0.26, 0.18, 0.09), SM); m.position.y = -0.09; s.add(m); par.add(s); segs.push(s); par = s; } for (let i = 0; i < 6; i++) par.add(cyl(0.012, 0.008, 0.09, 0xfdfbf7, [-0.11 + i * 0.044, -0.22, 0], 5));
      let lt = 0, sv = 0, sw = 0, prev = null; g.userData.anim = t => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const wp = g.getWorldPosition(new T.Vector3()); if (prev) sv -= (wp.x - prev.x + wp.z - prev.z) * 12; prev = wp; sv += (-sw * 25 - sv * 3) * dt; sw += sv * dt; segs.forEach((s, i) => { s.rotation.x = Math.max(-0.6, Math.min(0.6, sw)) * (0.5 + i * 0.3) + Math.sin(t * 1.4 + i) * 0.03; s.rotation.z = Math.sin(t * 1.1 + i * 0.5) * 0.04; }); }; return g; },
    bowtie(ry) { /* 領結：有摺痕的紅底白點蝴蝶結、中間打結；寵物開心時會一跳一跳 */ const g = new T.Group(); g.add(collar(ry, 0.03, 0.05, 0xb02a2e)); const y = NY - ND, R = neckR(y, ry); const b = new T.Group(); const BM = new T.MeshStandardMaterial({ map: ctex(32, 32, (x, w, h) => { x.fillStyle = '#e0393e'; x.fillRect(0, 0, w, h); x.fillStyle = '#fdfbf7'; [[6, 6], [22, 10], [12, 22], [27, 27], [3, 18]].forEach(([a, c]) => { x.beginPath(); x.arc(a, c, 2.6, 0, 7); x.fill(); }); }, 2, 2), roughness: 0.6 });
      [-1, 1].forEach(sd => { const w = new T.Mesh(new T.ConeGeometry(0.17, 0.32, 4, 3), BM); w.rotation.z = sd * Math.PI / 2; w.scale.set(1, 1, 0.45); w.position.x = sd * 0.17; const ps = w.geometry.attributes.position; for (let i = 0; i < ps.count; i++) { const yy = ps.getY(i); ps.setX(i, ps.getX(i) * (1 + Math.sin(yy * 18) * 0.06)); } w.geometry.computeVertexNormals(); b.add(w); });
      b.add(sph(0.075, 0xb02a2e, [1, 1.1, 0.8], [0, 0, 0.03], 12)); b.position.set(0, y, R + 0.08); b.rotation.x = -0.35; g.add(b);
      g.userData.anim = (t, S) => { const on = S && S.B && ['wave', 'flip', 'heart', 'dance', 'bow', 'jump', 'spin'].includes(S.B.name); b.rotation.z = on ? Math.sin(t * 14) * 0.2 : Math.sin(t * 1.2) * 0.03; b.scale.setScalar(on ? 1 + Math.abs(Math.sin(t * 7)) * 0.1 : 1); }; return g; },
    bell(ry) { /* 鈴鐺項圈：紅色皮項圈加金色鉚釘、掛環、有開口和小珠子的金鈴鐺；會像鐘擺一樣晃，開心時晃更大 */ const g = new T.Group(); g.add(collar(ry, 0.05, 0.07, 0xc8323a)); const y = NY - ND, R = neckR(y, ry);
      for (let i = 0; i < 12; i++) { const tt = i / 12 * Math.PI * 2, yy = NY - ND * Math.cos(tt), r = neckR(yy, ry) + 0.05 + 0.065; if (Math.abs(Math.sin(tt / 2)) < 0.3) continue; g.add(sph(0.022, 0xffd54f, null, [Math.sin(tt) * r, yy, Math.cos(tt) * r], 8)); }
      const bl = new T.Group(); bl.position.set(0, y + 0.02, R + 0.12); const ring = new T.Mesh(new T.TorusGeometry(0.04, 0.012, 6, 14), M(0xd9b030)); ring.position.y = -0.04; bl.add(ring); const GM = new T.MeshStandardMaterial({ color: 0xffcc33, metalness: 0.3, roughness: 0.25, emissive: 0x6a4a00, emissiveIntensity: 0.35 }); const bb = new T.Mesh(new T.SphereGeometry(0.16, 22, 16), GM); bb.position.y = -0.17; bl.add(bb); const band = new T.Mesh(new T.TorusGeometry(0.14, 0.012, 6, 28), GM); band.rotation.x = Math.PI / 2; band.position.y = -0.17; bl.add(band);
      const slot = box(0.2, 0.02, 0.05, 0x5a4300, [0, -0.24, 0.1]); slot.rotation.x = 0.5; bl.add(slot, sph(0.022, 0x5a4300, null, [0, -0.215, 0.125], 8)); const gl = new T.Sprite(new T.SpriteMaterial({ map: glowTex('rgba(255,250,210,1)', 'rgba(255,240,180,0)'), transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0 })); gl.scale.setScalar(0.12); gl.position.set(-0.05, -0.12, 0.13); bl.add(gl); g.add(bl);
      g.userData.anim = (t, S) => { const on = S && S.B && ['wave', 'flip', 'heart', 'dance', 'jump', 'spin', 'run', 'toy'].includes(S.B.name); bl.rotation.z = Math.sin(t * (on ? 11 : 2.2)) * (on ? 0.35 : 0.08); bl.rotation.x = Math.sin(t * 1.7) * 0.05; gl.material.opacity = Math.max(0, Math.sin(t * 1.3)) ** 8; }; return g; },
    '🎀'() { /* 蝴蝶結：兩個立體圓圈、兩條帶尾巴、粉紅白點，中間打結；會輕輕晃 */ const b = new T.Group(); const BM = new T.MeshStandardMaterial({ map: ctex(32, 32, (x, w, h) => { x.fillStyle = '#ff5c8a'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff0f5'; [[6, 6], [22, 12], [12, 24], [28, 28], [2, 18]].forEach(([a, c]) => { x.beginPath(); x.arc(a, c, 2.4, 0, 7); x.fill(); }); }, 2, 2), roughness: 0.55 });
      [-1, 1].forEach(sd => { const lp = new T.Mesh(new T.TorusGeometry(0.13, 0.06, 10, 24), BM); lp.scale.set(1.25, 1, 0.55); lp.position.x = sd * 0.17; lp.rotation.z = sd * 0.25; b.add(lp); const tl = new T.Mesh(new T.BoxGeometry(0.09, 0.22, 0.025), BM); tl.position.set(sd * 0.07, -0.15, -0.01); tl.rotation.z = sd * 0.35; b.add(tl); }); b.add(sph(0.075, 0xff2d6a, [1, 1.1, 0.8], [0, 0, 0.03], 12));
      const g = new T.Group(); g.add(b); g.position.set(0.5, 0.62, 0.35); g.rotation.z = -0.3; g.userData.anim = t => { b.rotation.z = Math.sin(t * 1.6) * 0.05; b.rotation.y = Math.sin(t * 1.1) * 0.08; }; return g; },
    '🕶️'() { /* 太陽眼鏡：圓角鏡框、帶點紫藍反光的鏡片、鼻橋、往後伸的鏡腳；鏡片偶爾閃一道亮光 */ const s = new T.Group(); const FM = new T.MeshStandardMaterial({ color: 0x1c1c26, roughness: 0.35 }), LM = new T.MeshStandardMaterial({ color: 0x2a2440, metalness: 0.6, roughness: 0.08, emissive: 0x3a2a7a, emissiveIntensity: 0.25 });
      [-1, 1].forEach(x => { const fr = new T.Mesh(new T.TorusGeometry(0.19, 0.035, 10, 32), FM); fr.scale.set(1.12, 0.92, 1); fr.position.x = x * 0.3; s.add(fr); const l = new T.Mesh(new T.CircleGeometry(0.185, 32), LM); l.scale.set(1.12, 0.92, 1); l.position.set(x * 0.3, 0, 0.005); s.add(l); const arm = box(0.03, 0.035, 0.55, 0x1c1c26, [x * 0.5, 0.05, -0.27]); arm.rotation.y = x * 0.25; s.add(arm); });
      const br = new T.Mesh(new T.TorusGeometry(0.07, 0.022, 6, 12, Math.PI), FM); br.position.y = 0.04; s.add(br); const gl = new T.Mesh(new T.PlaneGeometry(0.06, 0.5), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })); gl.rotation.z = 0.6; gl.position.z = 0.012; s.add(gl);
      s.position.set(0, 0.1, 0.86); s.userData.anim = t => { const k = (t % 4) / 4; gl.position.x = -0.6 + k * 2.4; gl.material.opacity = k < 0.5 && Math.abs(gl.position.x) < 0.52 ? 0.45 : 0; }; return s; },
    '👑'() { /* 王冠：金色冠身、刻花裝飾、五個尖角頂著小珍珠、切面寶石，裡面有紅絨布；寶石會一閃一閃 */ const c = new T.Group(), GM = new T.MeshStandardMaterial({ color: 0xffcc33, metalness: 0.3, roughness: 0.3, emissive: 0x6a4a00, emissiveIntensity: 0.35 });
      const vel = new T.Mesh(new T.SphereGeometry(0.38, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new T.MeshStandardMaterial({ color: 0xb01e2e, roughness: 0.9 })); vel.scale.y = 0.42; vel.position.y = -0.02; c.add(vel);
      const band = new T.Mesh(new T.CylinderGeometry(0.42, 0.42, 0.22, 40, 1, true), GM); band.material.side = T.DoubleSide; c.add(band); [-0.1, 0.1].forEach(y => { const r = new T.Mesh(new T.TorusGeometry(0.425, 0.018, 8, 48), GM); r.rotation.x = Math.PI / 2; r.position.y = y; c.add(r); });
      const gems = []; const GC = [0xe0393e, 0x3d8fe0, 0x2fbf6a, 0xb46cf0, 0xe0393e];
      for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; const sp = new T.Shape(); sp.moveTo(-0.13, 0); sp.quadraticCurveTo(-0.05, 0.08, 0, 0.27); sp.quadraticCurveTo(0.05, 0.08, 0.13, 0); sp.closePath(); const pt = new T.Mesh(new T.ExtrudeGeometry(sp, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2 }), GM); pt.position.set(Math.sin(a) * 0.41, 0.1, Math.cos(a) * 0.41); pt.rotation.y = a; c.add(pt); const pearl = sph(0.035, 0xfdfbf7, null, [Math.sin(a) * 0.42, 0.39, Math.cos(a) * 0.42], 10); pearl.material = new T.MeshStandardMaterial({ color: 0xfdfbf7, roughness: 0.2, metalness: 0.1 }); c.add(pearl);
        const gm = new T.Mesh(new T.OctahedronGeometry(0.055), new T.MeshStandardMaterial({ color: GC[i], metalness: 0.3, roughness: 0.1, emissive: GC[i], emissiveIntensity: 0.2 })); gm.scale.set(1, 1.2, 0.6); gm.position.set(Math.sin(a + 0.63) * 0.44, 0, Math.cos(a + 0.63) * 0.44); gm.rotation.y = a + 0.63; c.add(gm); gems.push(gm); }
      c.add(sph(0.06, 0xffc21a, null, [0, 0.33, 0], 12)); c.position.set(0, 0.86, 0); c.rotation.z = -0.12;
      c.userData.anim = t => { gems.forEach((g2, i) => g2.material.emissiveIntensity = 0.15 + Math.max(0, Math.sin(t * 2.2 + i * 1.3)) ** 6 * 1.4); }; return c; },
    party() { /* 生日帽：螺旋彩色條紋加點點、頂上一團亮亮的彩球、細鬆緊帶；寵物開心時會噴小彩紙 */ const g = new T.Group(); const tex = ctex(64, 64, (x, w, h) => { x.fillStyle = '#9b6cf0'; x.fillRect(0, 0, w, h); x.save(); x.translate(w / 2, h / 2); x.rotate(-0.6); x.translate(-w, -h); for (let i = 0; i < 8; i++) { x.fillStyle = ['#ffc21a', '#ff6b9a', '#4fd1c5', '#ffffff'][i % 4]; x.fillRect(0, i * 16, w * 2, 6); } x.restore(); x.fillStyle = '#fff'; [[10, 50], [40, 30], [50, 56], [22, 18]].forEach(([a, c2]) => { x.beginPath(); x.arc(a, c2, 2.5, 0, 7); x.fill(); }); }, 2, 1);
      const c = new T.Mesh(new T.ConeGeometry(0.3, 0.75, 32, 1, true), new T.MeshStandardMaterial({ map: tex, roughness: 0.6, side: T.DoubleSide })); c.position.y = 0.37; c.castShadow = true; g.add(c); const rim = new T.Mesh(new T.TorusGeometry(0.3, 0.025, 6, 32), M(0xffc21a)); rim.rotation.x = Math.PI / 2; rim.position.y = 0.0; g.add(rim);
      const pom = new T.Group(); pom.position.y = 0.78; for (let i = 0; i < 14; i++) { const a = i * 2.4, e = i / 14 * 2 - 1, cc = [0xffc21a, 0xff6b9a, 0x4fd1c5][i % 3]; const m = new T.Mesh(new T.SphereGeometry(0.045, 8, 6), new T.MeshStandardMaterial({ color: cc, metalness: 0.5, roughness: 0.3 })); m.position.set(Math.cos(a) * 0.06 * Math.sqrt(1 - e * e), e * 0.06, Math.sin(a) * 0.06 * Math.sqrt(1 - e * e)); pom.add(m); } g.add(pom);
      const conf = []; for (let i = 0; i < 12; i++) { const m = new T.Mesh(new T.PlaneGeometry(0.05, 0.03), new T.MeshStandardMaterial({ color: [0xffc21a, 0xff6b9a, 0x4fd1c5, 0x9b6cf0][i % 4], side: T.DoubleSide })); m.visible = false; g.add(m); conf.push({ m, v: new T.Vector3(), life: 0 }); }
      let lt = 0; g.userData.anim = (t, S) => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const on = S && S.B && ['wave', 'flip', 'heart', 'dance', 'jump', 'spin'].includes(S.B.name); pom.rotation.y = t * 0.8; pom.position.y = 0.78 + Math.sin(t * 3) * 0.01;
        if (on && Math.random() < dt * 8) { const q = conf.find(q => q.life <= 0); if (q) { q.m.position.set(0, 0.8, 0); q.v.set((Math.random() - 0.5) * 1.2, 1 + Math.random() * 0.6, (Math.random() - 0.5) * 1.2); q.life = 1.2; q.m.visible = true; } } conf.forEach(q => { if (q.life <= 0) return; q.life -= dt; q.v.y -= 3 * dt; q.m.position.addScaledVector(q.v, dt); q.m.rotation.x += dt * 9; q.m.rotation.z += dt * 7; if (q.life <= 0) q.m.visible = false; }); };
      g.position.set(0.12, 0.84, 0); g.rotation.z = -0.22; return g; },
    cap() { /* 棒球帽：六片縫線、頂扣、微彎帽簷、前面一顆星星、後面調整帶；寵物揮手或鞠躬時會壓壓帽簷 */ const g = new T.Group(), C = 0x2f7de1, inner = new T.Group(); g.add(inner); const d = new T.Mesh(new T.SphereGeometry(0.5, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), new T.MeshStandardMaterial({ color: C, roughness: 0.8 })); d.castShadow = true; inner.add(d);
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, pts = []; for (let k = 0; k <= 12; k++) { const e = k / 12 * Math.PI / 2; pts.push([Math.sin(a) * Math.cos(e) * 0.505, Math.sin(e) * 0.505, Math.cos(a) * Math.cos(e) * 0.505]); } inner.add(tube(pts, 0.008, 0x1f5fb0)); }
      inner.add(sph(0.05, 0x1f5fb0, [1, 0.6, 1], [0, 0.5, 0], 10)); const bg = new T.CylinderGeometry(0.36, 0.36, 0.035, 28), bp = bg.attributes.position; for (let i = 0; i < bp.count; i++) { const x = bp.getX(i); bp.setY(i, bp.getY(i) - x * x * 0.35); } bg.computeVertexNormals(); const v = new T.Mesh(bg, M(0x1f5fb0)); v.position.set(0, 0.03, 0.44); v.scale.set(1, 1, 0.75); v.rotation.x = 0.08; inner.add(v);
      const st = new T.Shape(); for (let k = 0; k < 10; k++) { const a = Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 0.045 : 0.1; k ? st.lineTo(Math.cos(a) * r, Math.sin(a) * r) : st.moveTo(Math.cos(a) * r, Math.sin(a) * r); } const sm = new T.Mesh(new T.ShapeGeometry(st), M(0xffc21a)); sm.position.set(0, 0.22, 0.455); sm.rotation.x = -0.45; inner.add(sm); inner.add(box(0.18, 0.05, 0.02, 0xd9dde6, [0, 0.06, -0.495]));
      let tip = 0; g.userData.anim = (t, S) => { const on = S && S.B && ['wave', 'bow'].includes(S.B.name); tip += ((on ? 1 : 0) - tip) * 0.15; inner.rotation.x = tip * 0.25 + Math.sin(t * 9) * 0.03 * tip; }; g.position.set(0, 0.8, 0); return g; },
    beanie() { /* 毛線帽：直條針織紋、反摺的帽緣、超大毛球會跟著彈 */ const g = new T.Group(); const rib = (a, b) => ctex(64, 32, (x, w, h) => { for (let i = 0; i < w; i += 4) { x.fillStyle = i % 8 ? a : b; x.fillRect(i, 0, 4, h); } }, 6, 1);
      const d = new T.Mesh(new T.SphereGeometry(0.52, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), new T.MeshStandardMaterial({ map: rib('#e05a5a', '#c94a4a'), roughness: 0.95 })); d.scale.y = 1.12; g.add(d); const cuff = new T.Mesh(new T.CylinderGeometry(0.545, 0.545, 0.17, 40, 1, true), new T.MeshStandardMaterial({ map: rib('#f3e7d3', '#e2d3b8'), roughness: 0.95, side: T.DoubleSide })); cuff.position.y = 0.04; g.add(cuff); const ct = new T.Mesh(new T.TorusGeometry(0.545, 0.03, 8, 48), M(0xf3e7d3)); ct.rotation.x = Math.PI / 2; ct.position.y = 0.125; g.add(ct);
      const pom = new T.Group(); pom.position.y = 0.62; for (let i = 0; i < 18; i++) { const a = i * 2.4, e = i / 18 * 2 - 1; pom.add(sph(0.08, 0xf3e7d3, null, [Math.cos(a) * 0.1 * Math.sqrt(1 - e * e), e * 0.1, Math.sin(a) * 0.1 * Math.sqrt(1 - e * e)], 8)); } g.add(pom);
      let lt = 0, sv = 0, sw = 0, prev = null; g.userData.anim = t => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const wp = g.getWorldPosition(new T.Vector3()); if (prev) sv -= (wp.y - prev.y) * 40; prev = wp; sv += (-sw * 60 - sv * 4) * dt; sw += sv * dt; pom.position.y = 0.62 + Math.max(-0.06, Math.min(0.06, sw)); pom.scale.set(1 - sw * 0.6, 1 + sw * 1.2, 1 - sw * 0.6); }; g.position.set(0, 0.8, 0); return g; },
    straw() { /* 草帽：編織紋路、波浪帽沿、紅緞帶加會飄的帶尾、一朵小花 */ const g = new T.Group(); const weave = ctex(64, 64, (x, w, h) => { x.fillStyle = '#f0d58c'; x.fillRect(0, 0, w, h); for (let i = 0; i < w; i += 8) for (let j = 0; j < h; j += 8) { x.fillStyle = (i + j) % 16 ? '#e2c272' : '#f7e3a6'; x.fillRect(i, j, 8, 4); } }, 6, 3); const SM = new T.MeshStandardMaterial({ map: weave, roughness: 0.95, side: T.DoubleSide });
      const bg = new T.CylinderGeometry(0.8, 0.8, 0.03, 48, 1), bp = bg.attributes.position; for (let i = 0; i < bp.count; i++) { const x = bp.getX(i), z = bp.getZ(i), r = Math.hypot(x, z); if (r > 0.4) bp.setY(i, bp.getY(i) + Math.sin(Math.atan2(z, x) * 6) * 0.03 * ((r - 0.4) / 0.4) - ((r - 0.4) / 0.4) ** 2 * 0.06); } bg.computeVertexNormals(); g.add(new T.Mesh(bg, SM));
      const cr = new T.Mesh(new T.CylinderGeometry(0.33, 0.36, 0.3, 32), SM); cr.position.y = 0.15; cr.castShadow = true; g.add(cr); const tp = new T.Mesh(new T.SphereGeometry(0.33, 32, 8, 0, Math.PI * 2, 0, Math.PI / 2), SM); tp.scale.y = 0.25; tp.position.y = 0.3; g.add(tp);
      const band = new T.Mesh(new T.CylinderGeometry(0.362, 0.365, 0.08, 32, 1, true), M(0xe0504a)); band.position.y = 0.05; g.add(band); const tails = []; [-1, 1].forEach(sd => { const tl = new T.Group(); tl.position.set(-0.3, 0.05, -0.18 + sd * 0.03); tl.add(box(0.06, 0.22, 0.012, 0xe0504a, [0, -0.11, 0])); tl.rotation.z = 0.2 + sd * 0.15; g.add(tl); tails.push(tl); });
      const fl = new T.Group(); fl.position.set(0.25, 0.12, 0.26); for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; fl.add(sph(0.045, 0xfdfbf7, [1, 0.5, 1], [Math.cos(a) * 0.05, Math.sin(a) * 0.05, 0], 8)); } fl.add(sph(0.03, 0xffc21a, null, [0, 0, 0.015], 8)); fl.rotation.y = 0.8; g.add(fl);
      g.userData.anim = t => { tails.forEach((tl, i) => { tl.rotation.x = Math.sin(t * 2.6 + i) * 0.25; tl.rotation.z = 0.2 + (i ? 0.15 : -0.15) + Math.sin(t * 1.9 + i) * 0.1; }); }; g.position.set(0, 0.86, 0); g.rotation.z = -0.1; return g; },
    helmet() { /* 工程安全帽：亮面黃色、中間凸起的稜線、帽簷，前面有頭燈：晚上會亮、照出一道光 */ const g = new T.Group(), Y = new T.MeshStandardMaterial({ color: 0xffc21a, roughness: 0.25, metalness: 0.05 }); const d = new T.Mesh(new T.SphereGeometry(0.56, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), Y); d.castShadow = true; g.add(d);
      const ridge = new T.Mesh(new T.TorusGeometry(0.565, 0.05, 8, 32, Math.PI), Y); ridge.rotation.y = Math.PI / 2; g.add(ridge); [-1, 1].forEach(sd => { const r2 = new T.Mesh(new T.TorusGeometry(0.562, 0.025, 6, 32, Math.PI), Y); r2.rotation.set(0, Math.PI / 2, sd * 0.35); g.add(r2); });
      const bg = new T.CylinderGeometry(0.66, 0.66, 0.04, 40), bp = bg.attributes.position; for (let i = 0; i < bp.count; i++) { const z = bp.getZ(i), x = bp.getX(i), r = Math.hypot(x, z); if (r > 0.5) bp.setY(i, bp.getY(i) + (z < 0 ? -0.03 : 0)); } bg.computeVertexNormals(); const br = new T.Mesh(bg, Y); br.scale.z = 1.08; br.position.z = 0.05; g.add(br);
      const lamp = new T.Group(); lamp.position.set(0, 0.28, 0.5); lamp.rotation.x = 0.35; lamp.add(rbox(0.16, 0.12, 0.08, 0.03, 0x2b2b33, [0, 0, 0])); const LM = new T.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffe08a, emissiveIntensity: 0.1 }); const lens = new T.Mesh(new T.CircleGeometry(0.045, 18), LM); lens.position.z = 0.042; lamp.add(lens);
      const beam = new T.Mesh(new T.ConeGeometry(0.35, 1.4, 20, 1, true), new T.MeshBasicMaterial({ color: 0xfff3c4, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide })); beam.rotation.x = -Math.PI / 2; beam.position.z = 0.75; lamp.add(beam); g.add(lamp);
      g.userData.anim = (t, S) => { const night = S && (S.hour !== undefined) && lampAuto(S.hour); LM.emissiveIntensity = night ? 1.6 : 0.1; beam.material.opacity = night ? 0.12 + Math.sin(t * 3) * 0.02 : 0; }; g.position.set(0, 0.78, 0); return g; },
    flower() { /* 花圈：扭成一圈的藤蔓、五瓣小花和葉子，還有一隻小蝴蝶會繞著飛 */ const g = new T.Group(); const vp = []; for (let i = 0; i <= 64; i++) { const a = i / 64 * Math.PI * 2; vp.push(new T.Vector3(Math.sin(a) * (0.5 + Math.sin(a * 9) * 0.015), Math.sin(a * 7) * 0.02, Math.cos(a) * 0.5)); } g.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(vp, true), 120, 0.03, 6, true), M(0x7a9a4a)));
      const FC = [0xff8fb1, 0xffd54f, 0xffffff, 0xb79cff, 0xff8fb1]; for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, fl = new T.Group(), sz = i % 2 ? 0.75 : 1; fl.position.set(Math.sin(a) * 0.5, 0.03, Math.cos(a) * 0.5); fl.lookAt(Math.sin(a) * 2, 1.2, Math.cos(a) * 2); for (let k = 0; k < 5; k++) { const pa = k / 5 * Math.PI * 2, pe = sph(0.06 * sz, FC[i % 5], [1, 0.55, 0.35], [Math.cos(pa) * 0.065 * sz, Math.sin(pa) * 0.065 * sz, 0], 10); pe.rotation.z = pa; fl.add(pe); } fl.add(sph(0.035 * sz, i % 5 === 1 ? 0xff9a3c : 0xffc21a, null, [0, 0, 0.02], 8)); g.add(fl);
        const lf = sph(0.06, 0x6fbf4a, [1.6, 0.3, 0.7], [Math.sin(a + 0.31) * 0.52, 0.0, Math.cos(a + 0.31) * 0.52], 8); lf.rotation.y = a + 0.9; g.add(lf); }
      const bf = new T.Group(), wings = []; [-1, 1].forEach(sd => { const w = new T.Group(); const wm = new T.MeshStandardMaterial({ color: 0x6ec6ff, emissive: 0x3a8fd0, emissiveIntensity: 0.25, side: T.DoubleSide }); const ws = new T.Mesh(new T.CircleGeometry(0.05, 12), wm); ws.scale.set(1, 1.3, 1); ws.position.set(sd * 0.045, 0.02, 0); const ws2 = new T.Mesh(new T.CircleGeometry(0.035, 10), wm); ws2.position.set(sd * 0.035, -0.04, 0); w.add(ws, ws2); bf.add(w); wings.push(w); }); bf.add(cyl(0.008, 0.008, 0.08, 0x2b2b33, [0, 0, 0], 5)); g.add(bf);
      g.userData.anim = t => { const a = t * 0.9; bf.position.set(Math.sin(a) * 0.75, 0.35 + Math.sin(t * 2.3) * 0.12, Math.cos(a) * 0.75); bf.rotation.y = a + Math.PI / 2; wings.forEach((w, i) => w.rotation.y = (i ? -1 : 1) * (0.3 + Math.abs(Math.sin(t * 16)) * 1.1)); }; g.position.set(0, 0.82, 0); g.rotation.x = -0.12; return g; },
    chef() { /* 廚師帽：一圈直褶的帽身、蓬蓬鬆鬆的帽頂，會輕輕晃 */ const g = new T.Group(); g.add(cyl(0.4, 0.4, 0.3, 0xffffff, [0, 0.15, 0], 32)); for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; g.add(cyl(0.012, 0.012, 0.3, 0xeaeaea, [Math.sin(a) * 0.4, 0.15, Math.cos(a) * 0.4], 4)); }
      const top = new T.Group(); top.position.y = 0.3; g.add(top); [[0, 0.16, 0, 0.36], [-0.24, 0.1, 0, 0.26], [0.24, 0.1, 0, 0.26], [0, 0.1, 0.22, 0.24], [0, 0.1, -0.22, 0.24], [-0.17, 0.12, 0.17, 0.22], [0.17, 0.12, -0.17, 0.22], [0.17, 0.12, 0.17, 0.22], [-0.17, 0.12, -0.17, 0.22], [0, 0.32, 0, 0.24]].forEach(([x, y, z, r]) => { const s = sph(r, 0xffffff, null, [x, y, z], 16); s.material = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }); s.castShadow = true; top.add(s); });
      g.add(cyl(0.405, 0.405, 0.04, 0xf3f3f3, [0, 0.29, 0], 32)); g.userData.anim = t => { top.rotation.z = Math.sin(t * 1.5) * 0.04; top.rotation.x = Math.sin(t * 1.2) * 0.03; top.scale.y = 1 + Math.sin(t * 2.4) * 0.015; }; g.position.set(0, 0.8, 0); return g; },
    /* 聖誕帽：會軟軟垂下來擺動的帽尖、毛茸茸的白色帽邊、毛球，帽邊還掛著一個小金鈴鐺；寵物開心時帽尖會甩、鈴鐺會晃 */
    santa() { const g = new T.Group(); const segs = []; let par = g, r0 = 0.47; for (let i = 0; i < 7; i++) { const h = 0.15, r1 = r0 * 0.72, s = new T.Group(); s.position.y = i ? h * 0.92 : 0.06; s.rotation.z = -(i < 2 ? 0.05 : 0.32); const m = new T.Mesh(new T.CylinderGeometry(r1, r0, h, 24), M(0xd8282f)); m.position.y = h / 2; m.castShadow = true; s.add(m); par.add(s); segs.push(s); par = s; r0 = Math.max(0.03, r1); }
      const pom = new T.Group(); pom.position.y = 0.16; par.add(pom); for (let i = 0; i < 9; i++) { const a = i * 2.4, e = i / 9 * 2 - 1; pom.add(sph(0.06, 0xffffff, null, [Math.cos(a) * 0.05 * Math.sqrt(1 - e * e), e * 0.05, Math.sin(a) * 0.05 * Math.sqrt(1 - e * e)], 8)); }
      for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2; g.add(sph(0.095, 0xffffff, [1, 0.85, 1], [Math.cos(a) * 0.48, 0.05 + (i % 2) * 0.015, Math.sin(a) * 0.48], 10)); }
      const bell = new T.Group(); bell.position.set(0.42, -0.02, 0.28); bell.add(cyl(0.004, 0.004, 0.06, 0xd8282f, [0, 0, 0], 4)); const bb = new T.Mesh(new T.SphereGeometry(0.045, 12, 10), new T.MeshStandardMaterial({ color: 0xffc21a, metalness: 0.7, roughness: 0.25 })); bb.position.y = -0.06; bell.add(bb, sph(0.01, 0x5a4300, null, [0, -0.1, 0], 6)); g.add(bell);
      let lt = 0, sv = 0, sw = 0; g.userData.anim = (t, S) => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const happy = S && S.B && ['wave', 'flip', 'heart', 'dance', 'bow', 'jump', 'spin', 'toy', 'run'].includes(S.B.name); if (happy && Math.random() < dt * 3) sv += 3; sv += (-sw * 20 - sv * 2.5) * dt; sw += sv * dt;
        segs.forEach((s, i) => { s.rotation.z = -(i < 2 ? 0.05 : 0.32) - sw * 0.08 * i + Math.sin(t * 1.5 - i * 0.4) * 0.025; s.rotation.x = Math.sin(t * 1.1 - i * 0.5) * 0.03; }); bell.rotation.z = sw * 0.4 + Math.sin(t * 2) * 0.08; }; g.position.set(0, 0.76, 0); return g; },
    /* 魔法帽：彎彎的尖頂、星星月亮圖案、金色帽帶加寶石；星星一閃一閃，寵物開心（揮手、翻跟斗、比愛心、跳舞）時會冒出魔法光點 */
    wizard() { const g = new T.Group(), C = 0x3b3a9e; g.add(cyl(0.64, 0.64, 0.045, C, [0, 0, 0], 40)); const rim = new T.Mesh(new T.TorusGeometry(0.64, 0.025, 8, 40), M(0x2e2d80)); rim.rotation.x = Math.PI / 2; g.add(rim);
      const tipG = new T.Group(); g.add(tipG); const segs = 6; let par = tipG, r0 = 0.4; const segs3 = []; for (let i = 0; i < segs; i++) { const h = 0.18, r1 = r0 * 0.78, s = new T.Group(); s.position.y = i ? 0.17 : 0.02; const m = new T.Mesh(new T.CylinderGeometry(i === segs - 1 ? 0.005 : r1, r0, h, 24), M(C)); m.position.y = h / 2; m.castShadow = true; s.add(m); par.add(s); segs3.push(s); par = s; r0 = r1; }
      const band = new T.Mesh(new T.CylinderGeometry(0.405, 0.405, 0.07, 32, 1, true), M(0xffc21a)); band.position.y = 0.06; g.add(band); const gem = new T.Mesh(new T.OctahedronGeometry(0.05), new T.MeshStandardMaterial({ color: 0xff4d8a, emissive: 0xff2d6a, emissiveIntensity: 0.4, metalness: 0.4, roughness: 0.2 })); gem.position.set(0, 0.06, 0.41); g.add(gem);
      const SM = new T.MeshStandardMaterial({ color: 0xffd54f, emissive: 0xffc21a, emissiveIntensity: 0.5 }); const stars = []; [[0.3, 0.25, 0.6], [1.6, 0.45, 0.5], [2.9, 0.3, 0.55], [4.3, 0.55, 0.4], [5.2, 0.18, 0.6]].forEach(([a, y, s], i) => { const sh = new T.Shape(); for (let k = 0; k < 10; k++) { const aa = Math.PI / 2 + k * Math.PI / 5, rr = (k % 2 ? 0.022 : 0.05) * s * 1.6; k ? sh.lineTo(Math.cos(aa) * rr, Math.sin(aa) * rr) : sh.moveTo(Math.cos(aa) * rr, Math.sin(aa) * rr); } const m = new T.Mesh(new T.ShapeGeometry(sh), SM.clone()); const rr = 0.4 * (1 - y / 1.05) + 0.01; m.position.set(Math.sin(a) * rr, y, Math.cos(a) * rr); m.lookAt(Math.sin(a) * 2, y, Math.cos(a) * 2); g.add(m); stars.push(m); });
      const ms = new T.Shape(); ms.absarc(0, 0, 0.07, Math.PI * 0.3, Math.PI * 1.7, false); ms.absarc(0.035, 0, 0.055, Math.PI * 1.55, Math.PI * 0.45, true); const moon = new T.Mesh(new T.ShapeGeometry(ms), new T.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffe08a, emissiveIntensity: 0.5, side: T.DoubleSide })); moon.position.set(0, 0.38, 0.27); moon.rotation.x = -0.35; g.add(moon);
      const sparks = []; for (let i = 0; i < 10; i++) { const sp = new T.Sprite(new T.SpriteMaterial({ map: glowTex('rgba(255,240,170,1)', 'rgba(255,220,120,0)'), transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0 })); sp.scale.setScalar(0.14); g.add(sp); sparks.push({ sp, life: 0, a: 0, h: 0 }); }
      let lt = 0; g.userData.anim = (t, S) => { const dt = Math.min(0.1, t - (lt || t)); lt = t; segs3.forEach((s, i) => { s.rotation.z = -0.1 - i * 0.035 + Math.sin(t * 1.6 - i * 0.5) * 0.03; s.rotation.x = Math.sin(t * 1.1 - i * 0.4) * 0.02; });
        stars.forEach((m, i) => m.material.emissiveIntensity = 0.35 + Math.max(0, Math.sin(t * 3 + i * 1.7)) * 1.2); const happy = S && S.B && ['wave', 'flip', 'heart', 'dance', 'bow', 'jump', 'spin'].includes(S.B.name);
        sparks.forEach(q => { if (q.life > 0) { q.life -= dt; q.a += dt * 2.5; q.h += dt * 0.35; const k = q.life / 1.2; q.sp.position.set(Math.cos(q.a) * 0.5, 0.2 + q.h, Math.sin(q.a) * 0.5); q.sp.material.opacity = Math.sin(k * Math.PI); } else if (happy && Math.random() < dt * 6) { q.life = 1.2; q.a = Math.random() * 6.28; q.h = 0; } else q.sp.material.opacity = 0; }); };
      g.position.set(0, 0.84, 0); return g; },
    /* 海盜帽：三角翻邊、金色滾邊、骷髏頭徽章、紅羽毛；羽毛會隨風擺 */
    pirate() { const g = new T.Group(), K = 0x1f1f2a, Gd = 0xffc21a; g.add(sph(0.42, K, [1, 0.62, 0.95], [0, 0.08, 0], 24));
      const fl = [[0, 0.42, 0], [2.1, 0.44, 0.35], [-2.1, 0.44, -0.35]].map(([a, r, tilt]) => { const w = new T.Group(); w.rotation.y = a; const p = new T.Mesh(new T.CylinderGeometry(0.5, 0.52, 0.36, 24, 1, true, -0.62, 1.24), new T.MeshStandardMaterial({ color: K, side: T.DoubleSide, roughness: 0.7 })); p.position.y = 0.17; p.rotation.y = Math.PI / 2 - 0.0; w.add(p); const edge = new T.Mesh(new T.TorusGeometry(0.51, 0.014, 6, 24, 1.24), M(Gd)); edge.rotation.set(Math.PI / 2, 0, -0.62 + Math.PI / 2 - Math.PI / 2); edge.position.y = 0.35; w.add(edge); g.add(w); return w; });
      const sk = new T.Group(); sk.position.set(0, 0.2, 0.5); sk.add(sph(0.06, 0xfdfbf7, [1, 0.95, 0.5], [0, 0.01, 0], 12)); [-1, 1].forEach(sd => sk.add(sph(0.014, K, [1, 1, 0.5], [sd * 0.022, 0.015, 0.028], 6))); sk.add(box(0.035, 0.018, 0.01, 0xfdfbf7, [0, -0.045, 0.01])); [-1, 1].forEach(sd => { const bn = cyl(0.008, 0.008, 0.16, 0xfdfbf7, [0, -0.01, -0.005], 6); bn.rotation.z = sd * 0.9; sk.add(bn); }); g.add(sk);
      const fe = new T.Group(); fe.position.set(0.3, 0.28, -0.1); const pts = []; for (let i = 0; i <= 8; i++) pts.push(new T.Vector2(Math.sin(i / 8 * Math.PI) * 0.06, i / 8 * 0.42)); const fm = new T.Mesh(new T.LatheGeometry(pts, 10), M(0xe0393e)); fm.scale.z = 0.25; fe.add(fm, cyl(0.004, 0.004, 0.44, 0xffffff, [0, 0.21, 0.012], 4)); fe.rotation.set(-0.6, 0, -0.5); g.add(fe);
      g.userData.anim = t => { fe.rotation.x = -0.6 + Math.sin(t * 2.3) * 0.12; fe.rotation.z = -0.5 + Math.sin(t * 1.7) * 0.08; }; g.position.set(0, 0.8, 0); return g; },
    /* 牛仔帽：中間凹下去的帽頂、兩側往上翹的帽沿、皮帶扣、帽帶上的星星；寵物揮手或鞠躬時會舉帽致意 */
    cowboy() { const g = new T.Group(), C = 0xb8834f, D = 0x5b3d24; const inner = new T.Group(); g.add(inner);
      const bg = new T.CylinderGeometry(0.72, 0.72, 0.035, 40, 1), bp = bg.attributes.position; for (let i = 0; i < bp.count; i++) { const x = bp.getX(i), z = bp.getZ(i), r = Math.hypot(x, z); if (r > 0.38) bp.setY(i, bp.getY(i) + Math.pow(Math.abs(x) / 0.72, 2.2) * 0.2 * (r / 0.72)); } bg.computeVertexNormals(); const brim = new T.Mesh(bg, M(C)); brim.scale.z = 0.82; brim.castShadow = true; inner.add(brim);
      const cr = new T.Mesh(new T.CylinderGeometry(0.3, 0.37, 0.38, 28), M(C)); cr.position.y = 0.2; cr.scale.z = 0.9; inner.add(cr); const dent = sph(0.2, D, [1.2, 0.3, 0.55], [0, 0.39, 0], 14); inner.add(dent);
      const band = new T.Mesh(new T.CylinderGeometry(0.355, 0.37, 0.07, 28, 1, true), M(D)); band.position.y = 0.06; band.scale.z = 0.9; inner.add(band); inner.add(rbox(0.07, 0.06, 0.012, 0.01, 0xd9dde6, [0, 0.06, 0.335])); const sh = new T.Shape(); for (let k = 0; k < 10; k++) { const aa = Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? 0.016 : 0.038; k ? sh.lineTo(Math.cos(aa) * rr, Math.sin(aa) * rr) : sh.moveTo(Math.cos(aa) * rr, Math.sin(aa) * rr); } const st = new T.Mesh(new T.ShapeGeometry(sh), M(0xffc21a)); st.position.set(0.2, 0.065, 0.28); st.rotation.y = 0.6; inner.add(st);
      let tip = 0; g.userData.anim = (t, S) => { const on = S && S.B && ['wave', 'bow'].includes(S.B.name); tip += ((on ? 1 : 0) - tip) * 0.12; inner.position.y = tip * 0.22; inner.rotation.x = -tip * 0.5; inner.position.z = tip * 0.12; }; g.position.set(0, 0.84, 0); g.rotation.z = 0.08; return g; },
    /* 紳士帽：高帽身、緞面反光、紅帽帶加蝴蝶結、捲邊帽沿；寵物揮手或鞠躬時會舉帽打招呼 */
    '🎩'() { const g = new T.Group(), K = 0x2a2346, inner = new T.Group(); g.add(inner); const sat = new T.MeshStandardMaterial({ color: K, roughness: 0.28, metalness: 0.2 });
      const bg = new T.CylinderGeometry(0.58, 0.58, 0.04, 40), bp = bg.attributes.position; for (let i = 0; i < bp.count; i++) { const x = bp.getX(i), z = bp.getZ(i), r = Math.hypot(x, z); if (r > 0.42) bp.setY(i, bp.getY(i) + Math.pow(Math.abs(x) / 0.58, 3) * 0.08); } bg.computeVertexNormals(); const brim = new T.Mesh(bg, sat); brim.scale.z = 0.88; inner.add(brim);
      const crown = new T.Mesh(new T.CylinderGeometry(0.38, 0.35, 0.6, 32), sat); crown.position.y = 0.32; crown.castShadow = true; inner.add(crown); const top = new T.Mesh(new T.CylinderGeometry(0.385, 0.385, 0.02, 32), sat); top.position.y = 0.62; inner.add(top);
      const band = new T.Mesh(new T.CylinderGeometry(0.356, 0.356, 0.1, 32, 1, true), M(0xc8323a)); band.position.y = 0.09; inner.add(band); const bw = new T.Group(); bw.position.set(0.28, 0.09, 0.22); bw.rotation.y = 0.9; bw.add(sph(0.05, 0xc8323a, [1.5, 0.9, 0.4], [-0.05, 0, 0], 10), sph(0.05, 0xc8323a, [1.5, 0.9, 0.4], [0.05, 0, 0], 10), sph(0.022, 0x9e1c24, null, [0, 0, 0.01], 8)); inner.add(bw);
      let tip = 0; g.userData.anim = (t, S) => { const on = S && S.B && ['wave', 'bow'].includes(S.B.name); tip += ((on ? 1 : 0) - tip) * 0.12; inner.position.y = tip * 0.3; inner.rotation.x = -tip * 0.45; inner.rotation.z = tip * 0.15; }; g.position.set(0, 0.86, -0.02); g.rotation.z = 0.15; return g; },
    /* 博士帽：方形帽板、金色鈕扣、流蘇（寵物動的時候會甩）、帽身縫線 */
    '🎓'() { const g = new T.Group(), K = 0x2a2346; g.add(cyl(0.4, 0.42, 0.22, K, [0, 0, 0], 32)); const st = new T.Mesh(new T.TorusGeometry(0.405, 0.006, 4, 40), M(0x4a4370)); st.rotation.x = Math.PI / 2; st.position.y = -0.07; g.add(st);
      const board = rbox(1.02, 0.05, 1.02, 0.02, K, [0, 0.14, 0]); g.add(board); g.add(sph(0.045, 0xffc21a, [1, 0.5, 1], [0, 0.175, 0], 12));
      const tas = new T.Group(); tas.position.set(0, 0.18, 0); const cord = cyl(0.01, 0.01, 0.5, 0xffc21a, [0, 0, 0.25], 6); cord.rotation.x = Math.PI / 2; tas.add(cord); const hang = new T.Group(); hang.position.set(0, 0, 0.5); hang.add(cyl(0.008, 0.008, 0.28, 0xffc21a, [0, -0.14, 0], 6), sph(0.03, 0xffc21a, null, [0, -0.28, 0], 8), new T.Mesh(new T.ConeGeometry(0.04, 0.13, 10, 1, true), new T.MeshStandardMaterial({ color: 0xffc21a, side: T.DoubleSide }))); hang.children[2].position.y = -0.34; hang.children[2].rotation.x = Math.PI; tas.add(hang); tas.rotation.y = 0.6; g.add(tas);
      let lt = 0, sw = 0, sv = 0, prev = null; g.userData.anim = t => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const wp = g.getWorldPosition(new T.Vector3()); if (prev) { const v = wp.clone().sub(prev); sv -= (v.x + v.z) * 18; } prev = wp; sv += (-sw * 30 - sv * 3) * dt; sw += sv * dt; hang.rotation.x = Math.max(-0.9, Math.min(0.9, sw)) + Math.sin(t * 1.5) * 0.04; hang.rotation.z = Math.sin(t * 1.1) * 0.05; }; g.position.set(0, 0.88, 0); g.rotation.set(-0.1, 0.5, 0.1); return g; },
    cape(ry) { const g = new T.Group(), y1 = 0.22, NU = 24, NV = 18, A = 1.25, pos = [], idx = [];
      for (let j = 0; j <= NV; j++) { const v = j / NV;
        for (let i = 0; i <= NU; i++) { const a = (i / NU * 2 - 1) * A * (0.8 + 0.2 * v), yt = NY + ND * Math.cos(a), y = yt - (yt - y1) * v; const r = (y > 0.95 ? neckR(y, ry) : 1 + (0.95 - y) * 0.2) + 0.06 + 0.04 * v; pos.push(Math.sin(a) * r, y, -Math.cos(a) * r); } }
      for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const k = j * (NU + 1) + i; idx.push(k, k + 1, k + NU + 1, k + 1, k + NU + 2, k + NU + 1); }
      const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
      const c = new T.Mesh(geo, new T.MeshStandardMaterial({ color: 0xe0393e, roughness: 0.85, side: T.DoubleSide })); c.castShadow = true; g.add(c);
      g.add(collar(ry, 0.06, 0.06, 0xffc21a)); const y = NY - ND, R = neckR(y, ry) + 0.06; g.add(sph(0.12, 0xffc21a, [1, 1, 0.45], [-0.3, y + 0.02, R * 0.95], 12), sph(0.12, 0xffc21a, [1, 1, 0.45], [0.3, y + 0.02, R * 0.95], 12)); return g; }
  };
  function setWear(pet, emoji) {
    const g = pet.wear; while (g.children.length) g.remove(g.children[0]); if (pet.neck) while (pet.neck.children.length) pet.neck.remove(pet.neck.children[0]);
    if (pet.tail) pet.tail.visible = emoji !== 'cape'; // 披風蓋住尾巴，尾巴不會穿出來
    if (!emoji) return;
    if (NECK.includes(emoji)) { const w = WEAR_MAKERS[emoji](pet.neck ? pet.neck.userData.ry : 0.92); if (pet.neck) pet.neck.add(w); else g.add(w); return; }
    const W = WEAR_MAKERS[emoji]; if (W) { const w = W(); g.add(w); return; }
  }

  /* ---------- 玩具（放在地上） ---------- */

  /* ---------- Kenney CC0 模型（GLB）：背景載入，好了再放進場景 ---------- */
  const GLB = { apple: 'food-kit/apple', banana: 'food-kit/banana', strawberry: 'food-kit/strawberry', watermelon: 'food-kit/watermelon', grapes: 'food-kit/grapes', cherries: 'food-kit/cherries', orange: 'food-kit/orange', carrot: 'food-kit/carrot', corn: 'food-kit/corn', 'rice-ball': 'food-kit/rice-ball', 'dim-sum': 'food-kit/dim-sum', fish: 'food-kit/fish', 'meat-cooked': 'food-kit/meat-cooked', 'egg-cooked': 'food-kit/egg-cooked', cookie: 'food-kit/cookie', 'donut-sprinkles': 'food-kit/donut-sprinkles', cupcake: 'food-kit/cupcake', pancakes: 'food-kit/pancakes', 'ice-cream': 'food-kit/ice-cream', 'cake-birthday': 'food-kit/cake-birthday',
    };
  const CARS = ['racer', 'monster', 'vintage', 'suv', 'truck', 'train'];
  const glbCache = {}; let glbLoader = null; let glbBase = 'models/kenney/';
  function loadGLB(id) {
    if (!GLB[id]) return Promise.reject('no'); if (glbCache[id]) return glbCache[id];
    if (!glbLoader && T.GLTFLoader) glbLoader = new T.GLTFLoader(); if (!glbLoader) return Promise.reject('no loader');
    return glbCache[id] = new Promise((ok, no) => { setTimeout(() => no('timeout'), 15000); glbLoader.load(glbBase + GLB[id] + '.glb', g => { const o = g.scene; o.traverse(m => { if (m.isMesh) { m.castShadow = true; if (m.material) { m.material.roughness = Math.max(0.75, m.material.roughness || 0); m.material.metalness = 0; } } });
      const bb = new T.Box3().setFromObject(o), sz = bb.getSize(new T.Vector3()), c = bb.getCenter(new T.Vector3()); o.position.set(-c.x, -bb.min.y, -c.z); const w = new T.Group(); w.add(o); w.userData.size = Math.max(sz.x, sz.y, sz.z); ok(w); }, undefined, no); });
  }
  // 放一個 GLB 進 group：size 是最長邊要多長
  /* 模型還沒載好（或載入失敗、網路慢）的時候，先放一張商店縮圖做的立牌，不會只看到空的光圈或碗；模型好了就換掉 */
  const thumbTex = {};
  function thumbSprite(id, size) { const tx = thumbTex[id] || (thumbTex[id] = new T.TextureLoader().load('models/thumbs/' + id + '.png')); tx.encoding = T.sRGBEncoding; const sp = new T.Sprite(new T.SpriteMaterial({ map: tx, transparent: true, depthWrite: false })); sp.scale.setScalar(size * 1.25); sp.position.y = size * 0.6; return sp; }
  function addGLB(g, id, size) { let ph = null; const tm = setTimeout(() => { if (!g.userData.ready) { ph = thumbSprite(id, size); g.add(ph); } }, 700);
    loadGLB(id).then(m => { clearTimeout(tm); if (ph) { g.remove(ph); ph = null; } const c = m.clone(true); c.scale.setScalar(size / (m.userData.size || 1)); g.add(c); g.userData.ready = true; })
      .catch(() => { clearTimeout(tm); delete glbCache[id]; if (!ph) { ph = thumbSprite(id, size); g.add(ph); } }); return g; }
  function makeToy(emoji) {
    const g = new T.Group(); g.userData.kind = emoji;
    if (emoji === 'lantern') { /* 小燈籠：紅色紙燈籠放在金色小架子上，上面有提把、下面有流蘇；晚上自己亮，點一下開／關 */
      const prof = [[0.115, 0], [0.19, 0.05], [0.25, 0.14], [0.27, 0.24], [0.25, 0.34], [0.19, 0.43], [0.115, 0.48]].map(([r, y]) => new T.Vector2(r, y + 0.25));
      const bodyM = new T.MeshStandardMaterial({ color: 0xb8161c, roughness: 0.6, emissive: 0xff3a12, emissiveIntensity: 0.05, side: T.DoubleSide });
      const body = new T.Mesh(new T.LatheGeometry(new T.SplineCurve(prof).getPoints(24), 32), bodyM); body.castShadow = true; g.add(body);
      const ribM = new T.MeshStandardMaterial({ color: 0x8e1416, roughness: 0.7 }); const curve = new T.SplineCurve(prof);
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, pts = curve.getPoints(20).map(p => new T.Vector3(Math.cos(a) * (p.x + 0.004), p.y, Math.sin(a) * (p.x + 0.004))); g.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 24, 0.007, 4, false), ribM)); }
      const gold = new T.MeshStandardMaterial({ color: 0xf2c14e, metalness: 0.65, roughness: 0.3 });
      const ring = (r, y, tube) => { const m = new T.Mesh(new T.TorusGeometry(r, tube || 0.014, 8, 32), gold); m.rotation.x = Math.PI / 2; m.position.y = y; g.add(m); };
      const capT = new T.Mesh(new T.CylinderGeometry(0.1, 0.125, 0.06, 24), gold); capT.position.y = 0.755; const capB = new T.Mesh(new T.CylinderGeometry(0.125, 0.1, 0.06, 24), gold); capB.position.y = 0.225; g.add(capT, capB);
      ring(0.125, 0.73); ring(0.125, 0.25); ring(0.2, 0.31, 0.01); ring(0.2, 0.67, 0.01);
      const knob = new T.Mesh(new T.SphereGeometry(0.035, 12, 8), gold); knob.position.y = 0.8; g.add(knob);
      const bail = new T.Mesh(new T.TorusGeometry(0.1, 0.011, 6, 24, Math.PI), gold); bail.position.y = 0.8; g.add(bail);
      const base = new T.Mesh(new T.CylinderGeometry(0.2, 0.22, 0.035, 28), new T.MeshStandardMaterial({ color: 0x7a4b2a, roughness: 0.8 })); base.position.y = 0.018; base.receiveShadow = true; g.add(base);
      for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.5, leg = new T.Mesh(new T.CylinderGeometry(0.011, 0.011, 0.22, 6), gold); leg.position.set(Math.cos(a) * 0.12, 0.13, Math.sin(a) * 0.12); leg.rotation.set(Math.sin(a) * 0.14, 0, -Math.cos(a) * 0.14); g.add(leg); }
      const tas = new T.Group(); tas.add(new T.Mesh(new T.SphereGeometry(0.022, 10, 8), gold)); const fr = new T.Mesh(new T.ConeGeometry(0.035, 0.12, 10, 1, true), new T.MeshStandardMaterial({ color: 0xc81e24, roughness: 0.9, side: T.DoubleSide })); fr.rotation.x = Math.PI; fr.position.y = -0.075; tas.add(fr); tas.position.y = 0.18; g.add(tas);
      const light = new T.PointLight(0xff8a4a, 0, 4.5, 1.6); light.position.y = 0.49; g.add(light);
      const halo = new T.Sprite(new T.SpriteMaterial({ map: glowTex('rgba(255,140,80,0.9)', 'rgba(255,90,40,0)'), transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0 })); halo.scale.setScalar(1.05); halo.position.y = 0.49; g.add(halo);
      g.userData.lantern = true; g.userData.lit = () => g.userData.man !== undefined ? g.userData.man : !!g.userData.night;
      const set = (on, k) => { bodyM.emissiveIntensity = on ? 0.7 * k : 0.03; light.intensity = on ? 1.3 * k : 0; halo.material.opacity = on ? 0.85 * k : 0; };
      g.userData.anim = t => { const on = g.userData.lit(); set(on, 1 + Math.sin(t * 7.3) * 0.04 + Math.sin(t * 3.1) * 0.05); tas.rotation.z = Math.sin(t * 1.6) * 0.12; };
      set(true, 1); g.scale.setScalar(0.95); return g; }
    /* ---- 比較貴的玩具：自己建模、比較精細，點一下各有反應（短按，不拖曳） ---- */
    const wheel = (r, w, tire, hub, spokes) => { const wg = new T.Group(), tg = new T.Group(); wg.add(tg); const t = new T.Mesh(new T.CylinderGeometry(r, r, w, 22), M(tire)); t.rotation.z = Math.PI / 2; t.castShadow = true; tg.add(t); [-1, 1].forEach(sd => { const h = new T.Mesh(new T.CylinderGeometry(r * 0.62, r * 0.62, 0.012, 18), M(hub)); h.rotation.z = Math.PI / 2; h.position.x = sd * (w / 2 + 0.004); tg.add(h); for (let k = 0; k < (spokes || 0); k++) { const s = box(0.006, r * 1.1, 0.018, tire, [sd * (w / 2 + 0.01), 0, 0]); s.rotation.x = k / spokes * Math.PI; tg.add(s); } const c = sph(r * 0.18, 0xd9dde6, null, [sd * (w / 2 + 0.012), 0, 0], 8); tg.add(c); }); wg.userData.spin = tg; return wg; };
    const puffs = (n, col) => { const a = []; for (let i = 0; i < n; i++) { const m = new T.Mesh(new T.SphereGeometry(0.05, 10, 8), new T.MeshStandardMaterial({ color: col || 0xf4f4f6, transparent: true, opacity: 0, depthWrite: false })); g.add(m); a.push({ m, life: 0 }); } return a; };
    const runPuffs = (P, dt, src, emit) => { P.forEach(q => { if (q.life > 0) { q.life -= dt; const k = 1 - q.life / 1.4; q.m.position.y += dt * 0.35; q.m.position.x += dt * 0.05; q.m.scale.setScalar(0.6 + k * 1.6); q.m.material.opacity = Math.max(0, 0.75 * (1 - k)); } }); if (emit) { const q = P.find(q => q.life <= 0); if (q) { q.life = 1.4; q.m.position.copy(src); q.m.scale.setScalar(0.6); } } };
    const tapBy = (dur) => { g.userData.tap = () => { g.userData.tt = dur; }; };
    const rollWheels = (ws, r) => { let lp = null; return dt => { const p = g.getWorldPosition(new T.Vector3()); if (lp) { const d = p.distanceTo(lp); ws.forEach(w => w.userData.spin.rotation.x += d / r); } lp = p; }; };
    if (emoji === 'train') { /* 小火車：紅色蒸汽火車頭，有煙囪、鈴鐺、車燈、駕駛室、排障器和會轉的大小輪子；點一下嘟嘟冒煙、輪子轉、鈴鐺搖 */
      const b = new T.Group(); g.add(b); const R = 0xd8343a, K = 0x2b2b33, Y = 0xffc21a;
      b.add(rbox(0.36, 0.06, 0.78, 0.02, K, [0, 0.13, 0]));
      const boiler = cyl(0.14, 0.14, 0.46, R, [0, 0.31, 0.12], 24); boiler.rotation.x = Math.PI / 2; b.add(boiler); [0.0, 0.18, 0.34].forEach(z => { const bd = new T.Mesh(new T.TorusGeometry(0.142, 0.012, 6, 24), M(Y)); bd.position.set(0, 0.31, z - 0.06 + 0.0); b.add(bd); });
      const face = cyl(0.12, 0.12, 0.02, K, [0, 0.31, 0.36], 24); face.rotation.x = Math.PI / 2; b.add(face); const lampM = new T.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffd27a, emissiveIntensity: 0.2 }); const lamp = new T.Mesh(new T.CylinderGeometry(0.045, 0.05, 0.05, 14), lampM); lamp.rotation.x = Math.PI / 2; lamp.position.set(0, 0.48, 0.3); b.add(lamp, box(0.08, 0.06, 0.06, K, [0, 0.48, 0.27]));
      b.add(cyl(0.035, 0.05, 0.14, K, [0, 0.5, 0.22], 14), cyl(0.065, 0.04, 0.06, K, [0, 0.6, 0.22], 14)); b.add(sph(0.06, Y, [1, 0.8, 1], [0, 0.46, 0.04], 14));
      const bell = new T.Group(); bell.position.set(0, 0.48, -0.06); bell.add(new T.Mesh(new T.ConeGeometry(0.035, 0.05, 12), M(Y))); bell.children[0].position.y = -0.02; b.add(bell, cyl(0.006, 0.006, 0.04, Y, [0, 0.47, -0.06], 4));
      b.add(rbox(0.34, 0.26, 0.24, 0.02, R, [0, 0.33, -0.22]), rbox(0.38, 0.04, 0.3, 0.015, K, [0, 0.48, -0.22])); [-1, 1].forEach(sd => b.add(rbox(0.012, 0.1, 0.12, 0.01, 0xbfe9ff, [sd * 0.172, 0.37, -0.22])));
      const cc = new T.Mesh(new T.ConeGeometry(0.17, 0.14, 4), M(Y)); cc.rotation.set(Math.PI / 2, Math.PI / 4, 0); cc.scale.set(1, 1, 0.55); cc.position.set(0, 0.14, 0.42); b.add(cc);
      const ws = []; [[0.24, 0.1], [0.08, 0.1], [-0.16, 0.12], [-0.3, 0.12]].forEach(([z, r]) => [-1, 1].forEach(sd => { const w = wheel(r, 0.04, K, R, 6); w.position.set(sd * 0.19, r, z); g.add(w); ws.push(w); })); [-1, 1].forEach(sd => b.add(box(0.012, 0.012, 0.36, 0xc9ccd6, [sd * 0.215, 0.1, 0.06])));
      const P = puffs(7); const roll = rollWheels(ws, 0.1); tapBy(2.5); let lt = 0, acc = 0; g.userData.car = true; g.userData.ball = true;
      g.userData.anim = t => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const u = g.userData, on = u.tt > 0; if (on) u.tt -= dt; roll(dt); if (on) ws.forEach(w => w.userData.spin.rotation.x += dt * 9); b.position.y = on ? Math.abs(Math.sin(t * 18)) * 0.012 : 0; bell.rotation.z = on ? Math.sin(t * 20) * 0.5 : 0; acc += dt;
        runPuffs(P, dt, new T.Vector3(0, 0.66, 0.22), on && acc > 0.22 ? (acc = 0, true) : false); lampM.emissiveIntensity = on ? 1.6 : (u.night ? 1 : 0.2); };
      return g; }
    if (emoji === 'monster') { /* 怪獸卡車：超大有胎紋的輪子、避震彈簧、火焰圖案、防滾架和車燈；點一下彈跳 */
      const body = new T.Group(); g.add(body); const C = 0x2fa35a, K = 0x22222a;
      body.add(rbox(0.42, 0.14, 0.62, 0.04, C, [0, 0.4, 0]), rbox(0.36, 0.13, 0.3, 0.04, C, [0, 0.53, -0.06]), rbox(0.37, 0.08, 0.02, 0.01, 0xbfe9ff, [0, 0.54, 0.09]), rbox(0.02, 0.08, 0.22, 0.01, 0xbfe9ff, [0.181, 0.54, -0.06]), rbox(0.02, 0.08, 0.22, 0.01, 0xbfe9ff, [-0.181, 0.54, -0.06]));
      [-1, 1].forEach(sd => { const fl = new T.Shape(); fl.moveTo(0, 0); fl.quadraticCurveTo(0.08, 0.05, 0.05, 0.1); fl.quadraticCurveTo(0.12, 0.06, 0.16, 0.11); fl.quadraticCurveTo(0.18, 0.04, 0.24, 0.07); fl.quadraticCurveTo(0.2, 0, 0.26, 0); fl.closePath(); const m = new T.Mesh(new T.ShapeGeometry(fl), new T.MeshStandardMaterial({ color: 0xff8a1a, emissive: 0xff5a00, emissiveIntensity: 0.15, side: T.DoubleSide })); m.position.set(sd * 0.213, 0.345, sd > 0 ? 0.12 : -0.14); m.rotation.y = sd * Math.PI / 2; body.add(m); });
      const bar = tube([[-0.15, 0.6, -0.2], [-0.15, 0.68, -0.14], [0.15, 0.68, -0.14], [0.15, 0.6, -0.2]], 0.014, 0xd9dde6); body.add(bar); const LM = new T.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffd27a, emissiveIntensity: 0.2 }); [-0.11, 0.11].forEach(x => { const l = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.02, 12), LM); l.rotation.x = Math.PI / 2; l.position.set(x, 0.41, 0.315); body.add(l); }); [-0.12, -0.04, 0.04, 0.12].forEach(x => { const l = new T.Mesh(new T.SphereGeometry(0.018, 8, 6), LM); l.position.set(x, 0.62, -0.13); body.add(l); });
      const ws = []; [[0.22, 0.2], [-0.22, -0.2]].forEach(([z]) => [-1, 1].forEach(sd => { const w = wheel(0.16, 0.13, K, 0xc9ccd6, 0); w.position.set(sd * 0.28, 0.16, z); for (let k = 0; k < 14; k++) { const tr = box(0.135, 0.03, 0.035, 0x18181e, [0, 0, 0]); const a = k / 14 * Math.PI * 2; tr.position.set(0, Math.cos(a) * 0.162, Math.sin(a) * 0.162); tr.rotation.x = -a; w.userData.spin.add(tr); } g.add(w); ws.push(w);
        const sp = new T.Mesh(new T.TorusGeometry(0.025, 0.007, 4, 10), M(0xffc21a)); for (let k = 0; k < 4; k++) { const s2 = sp.clone(); s2.rotation.x = Math.PI / 2; s2.position.set(sd * 0.17, 0.22 + k * 0.03, z); body.add(s2); } }));
      const roll = rollWheels(ws, 0.16); tapBy(2); let lt = 0; g.userData.car = true; g.userData.ball = true;
      g.userData.anim = t => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const u = g.userData, on = u.tt > 0; if (on) u.tt -= dt; roll(dt); const k = on ? Math.abs(Math.sin(u.tt * 7)) * u.tt / 2 : 0; body.position.y = k * 0.12; body.rotation.x = on ? Math.sin(u.tt * 7) * 0.08 * u.tt / 2 : 0; if (on) ws.forEach(w => w.userData.spin.rotation.x += dt * 8); LM.emissiveIntensity = on ? 1.5 : u.night ? 1 : 0.2; };
      return g; }
    if (emoji === 'vintage') { /* 老爺車：奶油色車身、紅色擋泥板、鍍銀水箱罩、圓車燈、方向盤、備胎和鋼絲輪；點一下車燈一閃一閃、排氣管冒煙、車子抖一抖 */
      const b = new T.Group(); g.add(b); const C = 0xf3e2b8, R = 0xc8323a, K = 0x22222a, S = 0xd9dde6;
      b.add(rbox(0.3, 0.12, 0.64, 0.05, C, [0, 0.22, 0.02]), rbox(0.26, 0.1, 0.26, 0.05, C, [0, 0.3, 0.2]), rbox(0.3, 0.16, 0.2, 0.05, C, [0, 0.31, -0.14]));
      const grill = rbox(0.18, 0.16, 0.03, 0.02, S, [0, 0.27, 0.34]); grill.material = new T.MeshStandardMaterial({ color: S, metalness: 0.8, roughness: 0.25 }); b.add(grill); for (let i = 0; i < 5; i++) b.add(box(0.004, 0.12, 0.01, 0x8a8f99, [-0.06 + i * 0.03, 0.27, 0.357]));
      [-1, 1].forEach(sd => { const fd = new T.Mesh(new T.TorusGeometry(0.1, 0.03, 8, 16, Math.PI), M(R)); fd.rotation.y = Math.PI / 2; fd.scale.set(1, 1, 1); [0.22, -0.2].forEach(z => { const f2 = fd.clone(); f2.position.set(sd * 0.17, 0.1, z); b.add(f2); }); b.add(box(0.06, 0.02, 0.2, R, [sd * 0.17, 0.12, 0.01])); });
      const LM = new T.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffd27a, emissiveIntensity: 0.2 }); [-0.12, 0.12].forEach(x => { b.add(sph(0.045, S, null, [x, 0.33, 0.33], 12)); const l = new T.Mesh(new T.CircleGeometry(0.035, 14), LM); l.position.set(x, 0.33, 0.376); b.add(l); });
      const sw = new T.Mesh(new T.TorusGeometry(0.05, 0.008, 6, 16), M(K)); sw.position.set(0.05, 0.42, -0.02); sw.rotation.x = -0.9; b.add(sw, rbox(0.24, 0.06, 0.1, 0.02, R, [0, 0.36, -0.12]));
      const spare = wheel(0.09, 0.04, K, S, 8); spare.rotation.y = Math.PI / 2; spare.position.set(0, 0.28, -0.28); b.add(spare); b.add(cyl(0.012, 0.016, 0.1, 0x8a8f99, [0.1, 0.12, -0.33], 8)); b.children[b.children.length - 1].rotation.x = Math.PI / 2;
      const ws = []; [[0.21], [-0.2]].forEach(([z]) => [-1, 1].forEach(sd => { const w = wheel(0.1, 0.05, K, S, 10); w.position.set(sd * 0.17, 0.1, z); g.add(w); ws.push(w); }));
      const P = puffs(5, 0xdedee6); const roll = rollWheels(ws, 0.1); tapBy(2.2); let lt = 0, acc = 0; g.userData.car = true; g.userData.ball = true;
      g.userData.anim = t => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const u = g.userData, on = u.tt > 0; if (on) u.tt -= dt; roll(dt); b.position.y = on ? Math.sin(t * 40) * 0.006 : 0; b.rotation.z = on ? Math.sin(t * 23) * 0.02 : 0; LM.emissiveIntensity = on ? (Math.sin(t * 14) > 0 ? 2 : 0.1) : u.night ? 1 : 0.2; acc += dt; runPuffs(P, dt, new T.Vector3(0.1, 0.12, -0.4), on && acc > 0.3 ? (acc = 0, true) : false); };
      return g; }
    if (emoji === '🧸') { /* 小熊娃娃：毛茸茸的身體、耳朵內側、口鼻、亮亮的眼睛、腳掌肉球、領結；點一下揮手、歪頭、被抱緊一樣扁一下 */
      const B = 0xb07a4f, L = 0xe8c9a4, body = new T.Group(); g.add(body);
      body.add(sph(0.24, B, [1, 1.12, 0.92], [0, 0.27, 0], 22), sph(0.14, L, [1, 1.1, 0.5], [0, 0.26, 0.14], 16));
      const head = new T.Group(); head.position.set(0, 0.6, 0.01); body.add(head); head.add(sph(0.2, B, null, [0, 0, 0], 22)); [-1, 1].forEach(sd => { head.add(sph(0.075, B, [1, 1, 0.7], [sd * 0.15, 0.15, -0.01], 12), sph(0.045, L, [1, 1, 0.5], [sd * 0.15, 0.15, 0.03], 10)); head.add(sph(0.026, 0x1a1410, null, [sd * 0.07, 0.04, 0.17], 10), sph(0.008, 0xffffff, null, [sd * 0.07 + 0.008, 0.05, 0.193], 6)); });
      head.add(sph(0.08, L, [1.2, 0.85, 0.8], [0, -0.04, 0.16], 14), sph(0.028, 0x2a1a12, [1.3, 0.9, 0.8], [0, -0.01, 0.225], 10)); const mo = new T.Mesh(new T.TorusGeometry(0.02, 0.005, 4, 12, Math.PI), M(0x2a1a12)); mo.position.set(0, -0.06, 0.215); mo.rotation.z = Math.PI; head.add(mo); [-1, 1].forEach(sd => head.add(sph(0.025, 0xff9aa8, [1.3, 0.8, 0.4], [sd * 0.12, -0.03, 0.15], 8)));
      const arms = [-1, 1].map(sd => { const a = new T.Group(); a.position.set(sd * 0.2, 0.42, 0.02); const m = sph(0.07, B, [1, 1.7, 1], [0, -0.09, 0], 12); a.add(m, sph(0.04, L, [1, 1, 0.5], [0, -0.18, 0.04], 8)); a.rotation.z = sd * 0.5; body.add(a); return a; });
      [-1, 1].forEach(sd => { body.add(sph(0.085, B, [1, 0.8, 1.3], [sd * 0.13, 0.07, 0.08], 12), sph(0.05, L, [1, 1, 0.4], [sd * 0.13, 0.07, 0.19], 10)); for (let k = 0; k < 3; k++) body.add(sph(0.012, 0x8a5a3a, null, [sd * 0.13 - 0.025 + k * 0.025, 0.105, 0.2], 6)); });
      const bt = new T.Group(); bt.position.set(0, 0.45, 0.17); bt.add(sph(0.05, 0xe0504a, [1.4, 0.9, 0.5], [-0.05, 0, 0], 10), sph(0.05, 0xe0504a, [1.4, 0.9, 0.5], [0.05, 0, 0], 10), sph(0.022, 0xc0392b, null, [0, 0, 0.01], 8)); body.add(bt);
      tapBy(2.4); let lt = 0; g.userData.anim = t => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const u = g.userData, on = u.tt > 0; if (on) u.tt -= dt; const k = on ? Math.min(1, u.tt) : 0;
        arms[1].rotation.z = 0.5 - k * (1.6 + Math.sin(t * 12) * 0.35); arms[1].rotation.x = -k * 0.3; head.rotation.z = Math.sin(t * 1.3) * 0.05 + k * 0.25; const sq = on && u.tt > 1.9 ? Math.sin((2.4 - u.tt) / 0.5 * Math.PI) * 0.12 : 0; body.scale.set(1 + sq, 1 - sq, 1 + sq); };
      return g; }
    if (emoji === 'nutcracker') { /* 玩具兵（胡桃鉗）：高高的黑帽子加金帽徽、紅外套金鈕扣、白色交叉肩帶、鬍子、黑靴子、手拿木槍；點一下嘴巴喀喀開合、舉手敬禮 */
      const R = 0xc8323a, K = 0x1f1f2a, Gd = 0xffc21a, Sk = 0xf2c9a0, W = 0xfdfbf7, BL = 0x2f5fb0, b = new T.Group(); g.add(b);
      [-1, 1].forEach(sd => b.add(rbox(0.07, 0.14, 0.1, 0.02, K, [sd * 0.05, 0.07, 0.01]), cyl(0.032, 0.035, 0.14, BL, [sd * 0.05, 0.2, 0], 10)));
      b.add(rbox(0.2, 0.24, 0.14, 0.04, R, [0, 0.39, 0]), rbox(0.21, 0.03, 0.15, 0.01, K, [0, 0.29, 0]), box(0.04, 0.03, 0.02, Gd, [0, 0.29, 0.077])); for (let i = 0; i < 4; i++) b.add(sph(0.011, Gd, null, [0, 0.33 + i * 0.045, 0.072], 6)); [-1, 1].forEach(sd => { const s = box(0.025, 0.28, 0.01, W, [0, 0.39, 0.074]); s.rotation.z = sd * 0.55; b.add(s); });
      [-1, 1].forEach(sd => b.add(sph(0.045, Gd, [1, 0.5, 1], [sd * 0.11, 0.5, 0], 10)));
      const head = new T.Group(); head.position.set(0, 0.58, 0); b.add(head); head.add(cyl(0.075, 0.08, 0.13, Sk, [0, 0, 0], 16)); [-1, 1].forEach(sd => head.add(sph(0.014, K, null, [sd * 0.03, 0.025, 0.074], 6), sph(0.016, 0xff8a8a, null, [sd * 0.05, -0.005, 0.068], 6))); head.add(sph(0.016, Sk, null, [0, 0.005, 0.085], 6));
      const mus = new T.Mesh(new T.TorusGeometry(0.03, 0.01, 6, 12, Math.PI), M(W)); mus.position.set(0, -0.015, 0.078); mus.rotation.z = Math.PI; head.add(mus); [-1, 1].forEach(sd => head.add(sph(0.03, W, [1, 1.4, 0.8], [sd * 0.075, -0.01, 0.01], 8)));
      const jaw = new T.Group(); jaw.position.set(0, -0.045, 0.03); jaw.add(box(0.07, 0.03, 0.06, Sk, [0, -0.012, 0.02]), sph(0.035, W, [1, 1.2, 0.8], [0, -0.04, 0.035], 10)); head.add(jaw);
      head.add(cyl(0.085, 0.08, 0.17, K, [0, 0.15, 0], 16), cyl(0.087, 0.087, 0.02, Gd, [0, 0.075, 0], 16)); const badge = new T.Mesh(new T.CylinderGeometry(0.025, 0.025, 0.01, 12), M(Gd)); badge.rotation.x = Math.PI / 2; badge.position.set(0, 0.15, 0.084); head.add(badge); head.add(sph(0.03, R, [1, 1.6, 1], [0, 0.26, 0], 8));
      const arms = [-1, 1].map(sd => { const a = new T.Group(); a.position.set(sd * 0.125, 0.48, 0); a.add(cyl(0.03, 0.03, 0.16, R, [0, -0.08, 0], 10), sph(0.028, W, null, [0, -0.17, 0], 8)); b.add(a); return a; });
      const gun = new T.Group(); gun.add(cyl(0.012, 0.012, 0.26, 0x8a5a33, [0, 0.05, 0], 6), cyl(0.006, 0.006, 0.08, 0x8a8f99, [0, 0.21, 0], 6)); gun.position.set(0, -0.17, 0.03); arms[1].add(gun);
      b.add(cyl(0.12, 0.13, 0.02, 0x2fa35a, [0, -0.0, 0], 20)); b.children.forEach(c => { if (c.position) c.position.y += 0.02; }); head.position.y = 0.6;
      tapBy(2.4); let lt = 0; g.userData.anim = t => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const u = g.userData, on = u.tt > 0; if (on) u.tt -= dt; jaw.position.y = -0.045 - (on ? Math.max(0, Math.sin(t * 14)) * 0.03 : 0);
        arms[0].rotation.z = -(on ? 2.4 : 0.08); arms[0].rotation.x = on ? -0.3 : 0; arms[1].rotation.z = 0.08; b.rotation.y = on ? 0 : Math.sin(t * 0.7) * 0.05; b.position.y = on && u.tt > 2 ? Math.sin((2.4 - u.tt) / 0.4 * Math.PI) * 0.05 : 0; };
      return g; }
    if (emoji === 'candycane') { /* 拐杖糖：插在小雪堆上，紅白螺旋條紋加綠色細條；點一下轉一圈、跳一下 */
      const cg = new T.Group(); g.add(cg); const H = 0.5, pts = []; for (let i = 0; i <= 12; i++) pts.push(new T.Vector3(0, 0.06 + i / 12 * H, 0)); for (let i = 1; i <= 10; i++) { const a = i / 10 * Math.PI; pts.push(new T.Vector3(-(0.09 - Math.cos(a) * 0.09), 0.06 + H + Math.sin(a) * 0.11, 0)); } const curve = new T.CatmullRomCurve3(pts);
      cg.add(new T.Mesh(new T.TubeGeometry(curve, 80, 0.042, 12, false), new T.MeshStandardMaterial({ color: 0xfdfbf7, roughness: 0.35 }))); [[0xe0393e, 0, 0.014], [0xe0393e, 3.14, 0.014], [0x3fae6b, 1.57, 0.006]].forEach(([c, off, r]) => { const hp = []; for (let i = 0; i <= 160; i++) { const u = i / 160, p = curve.getPointAt(u), tg = curve.getTangentAt(u), n = new T.Vector3(0, 0, 1).cross(tg).normalize(), b2 = tg.clone().cross(n).normalize(), a = u * 30 + off; hp.push(p.clone().addScaledVector(n, Math.cos(a) * 0.041).addScaledVector(b2, Math.sin(a) * 0.041)); } cg.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(hp), 240, r, 5, false), new T.MeshStandardMaterial({ color: c, roughness: 0.35 }))); });
      cg.add(sph(0.042, 0xfdfbf7, null, [-0.18, 0.06 + H, 0], 10)); g.add(sph(0.14, 0xfdfbf7, [1.2, 0.45, 1.1], [0, 0.02, 0], 16), sph(0.07, 0xfdfbf7, [1, 0.6, 1], [0.1, 0.03, 0.06], 10));
      tapBy(1.2); let lt = 0; g.userData.anim = t => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const u = g.userData, on = u.tt > 0; if (on) u.tt -= dt; const k = on ? 1 - u.tt / 1.2 : 0; cg.rotation.y = on ? k * Math.PI * 2 : 0; cg.position.y = on ? Math.sin(k * Math.PI) * 0.12 : 0; }; return g; }
    if (emoji === 'gingerbread') { /* 薑餅人：圓圓的餅乾身體、白色糖霜波浪線、彩色糖果鈕扣、糖霜眼睛和笑臉；點一下跳起來揮手，掉一點餅乾屑 */
      const GB = 0xb8743f, IC = 0xfdfbf7, b = new T.Group(); g.add(b); const sl = (w, h, p, rz) => { const m = rbox(w, h, 0.07, Math.min(w, h) * 0.48, GB, p); if (rz) m.rotation.z = rz; b.add(m); return m; };
      sl(0.24, 0.26, [0, 0.27, 0]); const head = new T.Group(); head.position.set(0, 0.5, 0); b.add(head); head.add(cyl(0.12, 0.12, 0.07, GB, [0, 0, 0], 24)); head.children[0].rotation.x = Math.PI / 2;
      const arm = []; [-1, 1].forEach(sd => { const a = new T.Group(); a.position.set(sd * 0.1, 0.35, 0); const m = rbox(0.18, 0.085, 0.07, 0.04, GB, [sd * 0.08, 0, 0]); a.add(m); a.rotation.z = sd * -0.35; b.add(a); arm.push(a); const icg = tube([[sd * 0.14, 0.03, 0.04], [sd * 0.145, 0, 0.042], [sd * 0.14, -0.03, 0.04]], 0.008, IC); a.add(icg); });
      [-1, 1].forEach(sd => { const l = rbox(0.09, 0.2, 0.07, 0.04, GB, [sd * 0.065, 0.1, 0]); l.rotation.z = sd * 0.15; b.add(l); b.add(tube([[sd * 0.04, 0.06, 0.04], [sd * 0.065, 0.045, 0.042], [sd * 0.09, 0.06, 0.04]], 0.008, IC)); });
      [-0.04, 0.04].forEach(x => head.add(sph(0.016, 0x2a1a12, null, [x, 0.03, 0.04], 8))); const sm = new T.Mesh(new T.TorusGeometry(0.04, 0.007, 4, 14, Math.PI), M(IC)); sm.rotation.z = Math.PI; sm.position.set(0, -0.015, 0.038); head.add(sm); [-1, 1].forEach(sd => head.add(sph(0.018, 0xff8a8a, [1, 1, 0.4], [sd * 0.075, -0.015, 0.035], 8)));
      const hpts = []; for (let i = 0; i <= 24; i++) { const a = Math.PI * 0.15 + i / 24 * Math.PI * 0.7; hpts.push([Math.cos(a) * 0.105 * (1 + 0.06 * Math.sin(i * 2.6)), Math.sin(a) * 0.105 * (1 + 0.06 * Math.sin(i * 2.6)), 0.04]); } head.add(tube(hpts, 0.007, IC));
      [0xe0393e, 0x3fae6b, 0x3d7fe0].forEach((c, i) => b.add(sph(0.022, c, [1, 1, 0.5], [0, 0.34 - i * 0.065, 0.04], 10)));
      const crumbs = []; for (let i = 0; i < 8; i++) { const m = box(0.015, 0.012, 0.015, 0xa0622f, [0, 0, 0]); m.visible = false; g.add(m); crumbs.push({ m, v: new T.Vector3(), life: 0 }); }
      tapBy(1.6); let lt = 0, was = false; g.userData.anim = t => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const u = g.userData, on = u.tt > 0; if (on) u.tt -= dt; const k = on ? 1 - u.tt / 1.6 : 0; b.position.y = on ? Math.abs(Math.sin(k * Math.PI * 2)) * 0.14 : 0; arm[1].rotation.z = 0.35 - (on ? 1.6 + Math.sin(t * 14) * 0.3 : 0); head.rotation.z = on ? Math.sin(t * 8) * 0.12 : Math.sin(t * 1.2) * 0.03;
        if (on && !was) crumbs.forEach(q => { q.m.position.set((Math.random() - 0.5) * 0.15, 0.2, 0.03); q.v.set((Math.random() - 0.5) * 0.8, 0.5 + Math.random() * 0.6, (Math.random() - 0.5) * 0.6); q.life = 1; q.m.visible = true; }); was = on; crumbs.forEach(q => { if (q.life <= 0) return; q.life -= dt; q.v.y -= 4 * dt; q.m.position.addScaledVector(q.v, dt); if (q.m.position.y < 0.006) { q.m.position.y = 0.006; q.v.set(0, 0, 0); } if (q.life <= 0) q.m.visible = false; }); }; return g; }
    if (emoji === 'present') { /* 禮物盒：圓角盒子、星星包裝紙、緞帶大蝴蝶結；點一下蓋子彈開，彈簧跳出一隻笑臉小星星（驚喜盒），再縮回去 */
      const C = 0x9b4fd0, RB = 0xffc21a, W = 0.34, H = 0.3; g.add(rbox(W, H, W, 0.025, C, [0, H / 2, 0])); for (let i = 0; i < 6; i++) { const a = i * 1.1; const s = new T.Mesh(new T.CircleGeometry(0.018, 5), M(0xffe07a)); const f = i % 4; s.position.set(f === 0 ? W / 2 + 0.002 : f === 1 ? -W / 2 - 0.002 : (i * 0.05 % 0.2) - 0.1, 0.06 + (i % 3) * 0.09, f === 2 ? W / 2 + 0.002 : f === 3 ? -W / 2 - 0.002 : (i * 0.07 % 0.2) - 0.1); s.rotation.y = f === 0 ? Math.PI / 2 : f === 1 ? -Math.PI / 2 : f === 3 ? Math.PI : 0; g.add(s); }
      g.add(box(W + 0.01, H - 0.005, 0.05, RB, [0, H / 2, 0]), box(0.05, H - 0.005, W + 0.01, RB, [0, H / 2, 0]));
      const lid = new T.Group(); lid.position.set(0, H, -W / 2 - 0.02); g.add(lid); lid.add(rbox(W + 0.04, 0.06, W + 0.04, 0.02, C, [0, 0.03, W / 2 + 0.02]), box(W + 0.05, 0.062, 0.055, RB, [0, 0.03, W / 2 + 0.02]), box(0.055, 0.062, W + 0.05, RB, [0, 0.03, W / 2 + 0.02])); [-1, 1].forEach(sd => { const lp = new T.Mesh(new T.TorusGeometry(0.055, 0.02, 8, 16), M(RB)); lp.scale.set(1.3, 1, 0.6); lp.position.set(sd * 0.06, 0.1, W / 2 + 0.02); lp.rotation.z = sd * 0.5; lid.add(lp); }); lid.add(sph(0.028, RB, null, [0, 0.09, W / 2 + 0.02], 10));
      const jk = new T.Group(); jk.position.y = H * 0.4; g.add(jk); const springPts = []; for (let i = 0; i <= 120; i++) { const u = i / 120; springPts.push(new T.Vector3(Math.cos(u * 40) * 0.05, u * 0.3, Math.sin(u * 40) * 0.05)); } const spring = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(springPts), 200, 0.007, 5, false), new T.MeshStandardMaterial({ color: 0xd9dde6, metalness: 0.8, roughness: 0.3 })); jk.add(spring);
      const sh = new T.Shape(); for (let k = 0; k < 10; k++) { const a = Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 0.055 : 0.12; k ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, Math.sin(a) * r); } const st = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.01, bevelSegments: 2 }), new T.MeshStandardMaterial({ color: 0xffd54f, emissive: 0xffb300, emissiveIntensity: 0.4, roughness: 0.4 })); st.geometry.center(); const face = new T.Group(); face.position.y = 0.33; face.add(st); [-0.025, 0.025].forEach(x => face.add(sph(0.011, 0x2a1a12, null, [x, 0.012, 0.03], 6))); const smi = new T.Mesh(new T.TorusGeometry(0.02, 0.004, 4, 10, Math.PI), M(0x2a1a12)); smi.rotation.z = Math.PI; smi.position.set(0, -0.012, 0.031); face.add(smi); jk.add(face);
      tapBy(2.6); let lt = 0; jk.scale.set(1, 0.05, 1); jk.visible = false; g.userData.anim = t => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const u = g.userData, on = u.tt > 0; if (on) u.tt -= dt; const open = on && u.tt > 0.5; lid.rotation.x += ((open ? -1.9 : 0) - lid.rotation.x) * Math.min(1, dt * 12);
        const tgt = open && lid.rotation.x < -1 ? 1 : 0.05; jk.scale.y += (tgt - jk.scale.y) * Math.min(1, dt * (tgt > 0.5 ? 14 : 8)); jk.visible = jk.scale.y > 0.08; jk.rotation.z = open ? Math.sin(t * 10) * 0.25 * Math.min(1, u.tt - 0.5) : 0; face.rotation.y = Math.sin(t * 5) * 0.4; face.scale.y = 1 / Math.max(0.05, jk.scale.y); }; return g; }
    if (emoji === 'sled') { /* 雪橇：彎彎的金屬滑板、木條座位、紅色坐墊、拉繩，上面放一個小禮物；點一下前後滑一下、揚起雪花 */
      const b = new T.Group(); g.add(b); const WD = 0xc0603a; [-1, 1].forEach(sd => { const pts = [[sd * 0.17, 0.02, -0.34], [sd * 0.17, 0.0, 0.0], [sd * 0.17, 0.0, 0.26], [sd * 0.17, 0.06, 0.38], [sd * 0.17, 0.16, 0.38], [sd * 0.17, 0.17, 0.3]]; b.add(tube(pts, 0.016, 0xd9dde6)); [-0.22, 0.0, 0.2].forEach(z => b.add(cyl(0.012, 0.012, 0.1, 0xd9dde6, [sd * 0.17, 0.06, z], 6))); });
      for (let i = 0; i < 5; i++) b.add(rbox(0.42, 0.025, 0.1, 0.01, i % 2 ? WD : 0xd07a4a, [0, 0.125, -0.26 + i * 0.12])); [-1, 1].forEach(sd => b.add(rbox(0.025, 0.04, 0.62, 0.01, 0x8a3a2a, [sd * 0.2, 0.15, 0]))); b.add(rbox(0.3, 0.04, 0.3, 0.02, 0xe0393e, [0, 0.16, -0.08]));
      b.add(tube([[-0.15, 0.17, 0.32], [-0.08, 0.22, 0.48], [0.0, 0.18, 0.56], [0.08, 0.22, 0.48], [0.15, 0.17, 0.32]], 0.008, 0xe0393e)); const gf = new T.Group(); gf.position.set(0.02, 0.18, -0.1); gf.rotation.y = 0.4; gf.add(rbox(0.12, 0.1, 0.12, 0.015, 0x3fae6b, [0, 0.05, 0]), box(0.125, 0.105, 0.025, 0xffc21a, [0, 0.05, 0]), box(0.025, 0.105, 0.125, 0xffc21a, [0, 0.05, 0]), sph(0.025, 0xffc21a, [1.5, 0.8, 0.8], [0, 0.11, 0], 8)); b.add(gf);
      const P = puffs(8, 0xffffff); tapBy(1.6); let lt = 0, acc = 0; g.userData.anim = t => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const u = g.userData, on = u.tt > 0; if (on) u.tt -= dt; const k = on ? 1 - u.tt / 1.6 : 0; b.position.z = on ? Math.sin(k * Math.PI * 2) * 0.12 : 0; b.rotation.x = on ? Math.sin(k * Math.PI * 4) * 0.05 : 0; acc += dt; runPuffs(P, dt, new T.Vector3((Math.random() - 0.5) * 0.3, 0.03, -0.3 + b.position.z), on && acc > 0.1 ? (acc = 0, true) : false); }; return g; }
    if (emoji === 'snowman') { /* 雪人玩具：跟小屋裡的雪人同一套細節（圍巾、帽子、紅蘿蔔鼻子、樹枝手）；點一下跳一跳、轉頭，旁邊飄雪花 */
      const d = makeFurn('xsnow'); d.scale.setScalar(0.42); g.add(d); const P = puffs(8, 0xffffff); P.forEach(q => q.m.scale.setScalar(0.3)); tapBy(2); let lt = 0, acc = 0;
      g.userData.anim = t => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const u = g.userData, on = u.tt > 0; if (on) u.tt -= dt; d.position.y = on ? Math.abs(Math.sin(t * 8)) * 0.1 : 0; d.rotation.y = on ? Math.sin(t * 6) * 0.35 : Math.sin(t * 0.7) * 0.08; acc += dt; runPuffs(P, dt, new T.Vector3((Math.random() - 0.5) * 0.5, 0.75, (Math.random() - 0.5) * 0.3), on && acc > 0.15 ? (acc = 0, true) : false); P.forEach(q => { if (q.life > 0) q.m.position.y -= dt * 0.7; }); }; return g; }
    if (emoji === '🪀') { /* 溜溜球：兩片有亮面外圈的圓盤、中間軸心、繩子和手指圈；點一下會往下滾再收回來、一邊轉 */
      const yo = new T.Group(); yo.position.y = 0.24; g.add(yo); const spin = new T.Group(); yo.add(spin); [-1, 1].forEach(sd => { const d = new T.Mesh(new T.CylinderGeometry(0.22, 0.2, 0.07, 32), new T.MeshStandardMaterial({ color: 0x3d8fe0, roughness: 0.25, metalness: 0.15 })); d.rotation.x = Math.PI / 2; d.position.z = sd * 0.06; d.castShadow = true; spin.add(d); const rim = new T.Mesh(new T.TorusGeometry(0.2, 0.025, 8, 32), M(0xfdfbf7)); rim.position.z = sd * 0.098; spin.add(rim); const cap = new T.Mesh(new T.CylinderGeometry(0.09, 0.09, 0.01, 24), M(0xffc21a)); cap.rotation.x = Math.PI / 2; cap.position.z = sd * 0.1; spin.add(cap); const st = new T.Mesh(new T.CircleGeometry(0.05, 5), M(0xe0504a)); st.position.z = sd * 0.106; if (sd < 0) st.rotation.y = Math.PI; spin.add(st); });
      const ax = cyl(0.03, 0.03, 0.06, 0xd9dde6, [0, 0, 0], 10); ax.rotation.x = Math.PI / 2; spin.add(ax); const str = cyl(0.005, 0.005, 1, 0xfdfbf7, [0, 0.5, 0], 4); str.scale.y = 0.001; g.add(str); const ring = new T.Mesh(new T.TorusGeometry(0.04, 0.008, 6, 12), M(0xfdfbf7)); ring.position.set(0, 0.6, 0); ring.visible = false; g.add(ring);
      tapBy(2.2); let lt = 0; g.userData.anim = t => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const u = g.userData, on = u.tt > 0; if (on) u.tt -= dt; const k = on ? Math.sin((1 - u.tt / 2.2) * Math.PI * 2) : 0, y = on ? 0.7 - Math.abs(k) * 0.45 : 0.24; yo.position.y += (y - yo.position.y) * Math.min(1, dt * 10); spin.rotation.z += dt * (on ? 25 : 0); ring.visible = on; ring.position.y = 0.95; str.visible = on; str.scale.y = Math.max(0.001, 0.95 - yo.position.y); str.position.y = (0.95 + yo.position.y) / 2; }; return g; }
    if (emoji === '⚽') { /* 足球：白色球面上 12 塊黑色五角形，縫線分明；點一下彈跳 */
      const ball = new T.Group(); ball.position.y = 0.26; g.add(ball); ball.add(new T.Mesh(new T.IcosahedronGeometry(0.26, 3), new T.MeshStandardMaterial({ color: 0xfdfbf7, roughness: 0.45, flatShading: false }))); ball.children[0].castShadow = true;
      const ico = new T.IcosahedronGeometry(1, 0), vp = ico.attributes.position, seen = []; for (let i = 0; i < vp.count; i++) { const v = new T.Vector3().fromBufferAttribute(vp, i).normalize(); if (seen.some(s => s.distanceTo(v) < 0.01)) continue; seen.push(v); const p = new T.Mesh(new T.CircleGeometry(0.085, 5), new T.MeshStandardMaterial({ color: 0x23202e, roughness: 0.5, side: T.DoubleSide })); p.position.copy(v.clone().multiplyScalar(0.262)); p.lookAt(v.clone().multiplyScalar(2)); ball.add(p); }
      g.userData.ball = true; tapBy(1.4); let lt = 0; g.userData.anim = t => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const u = g.userData, on = u.tt > 0; if (on) u.tt -= dt; const k = on ? 1 - u.tt / 1.4 : 0; ball.position.y = 0.26 + (on ? Math.abs(Math.sin(k * Math.PI * 3)) * 0.35 * (1 - k) : 0); ball.rotation.x += on ? dt * 6 : 0; ball.scale.y = on && ball.position.y < 0.28 ? 0.9 : 1; }; return g; }
    if (emoji === 'dreidel') { /* 陀螺：木頭陀螺，紅黃藍三圈彩色條紋、金屬尖頭和上面的握柄；點一下快速旋轉、晃一晃再慢下來 */
      const tp = new T.Group(); g.add(tp); const pts = [[0.0, 0], [0.04, 0.03], [0.16, 0.14], [0.2, 0.22], [0.19, 0.28], [0.08, 0.32], [0.05, 0.34]].map(([r, y]) => new T.Vector2(r, y)); const body = new T.Mesh(new T.LatheGeometry(pts, 32), new T.MeshStandardMaterial({ color: 0xd9a066, roughness: 0.55 })); body.position.y = 0.04; body.castShadow = true; tp.add(body);
      [[0.15, 0.18, 0xe0504a], [0.2, 0.24, 0xffc21a], [0.18, 0.29, 0x3d8fe0]].forEach(([r, y, c]) => { const b = new T.Mesh(new T.TorusGeometry(r, 0.018, 6, 32), M(c)); b.rotation.x = Math.PI / 2; b.position.y = y + 0.04; tp.add(b); }); tp.add(cyl(0.006, 0.02, 0.05, 0x8a8f99, [0, 0.02, 0], 8), cyl(0.025, 0.03, 0.12, 0x8a5a33, [0, 0.44, 0], 12), sph(0.035, 0xe0504a, null, [0, 0.51, 0], 10));
      tp.rotation.z = 0.35; tp.position.x = 0.05; tapBy(3); let lt = 0, sp = 0; g.userData.anim = t => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const u = g.userData, on = u.tt > 0; if (on) u.tt -= dt; const k = on ? u.tt / 3 : 0; sp = on ? 30 * k : 0; tp.rotation.y += sp * dt; const wob = on ? (0.05 + (1 - k) * 0.15) : 0; tp.rotation.z += ((on ? Math.sin(t * 6) * wob : 0.35) - tp.rotation.z) * Math.min(1, dt * 5); tp.position.x += ((on ? 0 : 0.05) - tp.position.x) * Math.min(1, dt * 5); }; return g; }
    if (emoji === '🪁') { /* 風箏：四色菱形風箏、十字骨架、蝴蝶結尾巴（會飄）、線 */
      const k = new T.Group(); const C = [0xef5da8, 0xffc21a, 0x3d8fe0, 0x5fd36a], V = [[0, 0.4], [0.28, 0.05], [0, -0.45], [-0.28, 0.05]]; for (let i = 0; i < 4; i++) { const s = new T.Shape(); s.moveTo(0, 0.05); s.lineTo(V[i][0], V[i][1]); s.lineTo(V[(i + 1) % 4][0], V[(i + 1) % 4][1]); s.closePath(); const m = new T.Mesh(new T.ShapeGeometry(s), new T.MeshStandardMaterial({ color: C[i], roughness: 0.85, side: T.DoubleSide })); m.castShadow = true; k.add(m); }
      const sp1 = box(0.012, 0.86, 0.012, 0x8a5a33, [0, -0.025, 0.01]), sp2 = box(0.57, 0.012, 0.012, 0x8a5a33, [0, 0.05, 0.01]); k.add(sp1, sp2); const tail = []; let par = new T.Group(); par.position.set(0, -0.45, 0); k.add(par); for (let i = 0; i < 6; i++) { const s = new T.Group(); s.position.y = i ? -0.12 : 0; s.add(cyl(0.004, 0.004, 0.12, 0x3b3222, [0, -0.06, 0], 4)); const bw = new T.Group(); bw.position.y = -0.1; bw.add(sph(0.03, C[i % 4], [1.5, 0.6, 0.3], [-0.03, 0, 0], 6), sph(0.03, C[i % 4], [1.5, 0.6, 0.3], [0.03, 0, 0], 6)); s.add(bw); par.add(s); tail.push(s); par = s; }
      k.add(tube([[0, 0.05, 0.02], [0.05, -0.5, 0.3], [0.0, -1.2, 0.5]], 0.006, 0xfdfbf7)); k.position.set(0, 2.6, -0.4); k.userData.fly = true; g.add(k); g.userData.kite = k;
      g.userData.anim = t => { tail.forEach((s, i) => { s.rotation.z = Math.sin(t * 3 - i * 0.7) * 0.25; s.rotation.x = Math.sin(t * 2.3 - i * 0.6) * 0.15; }); }; return g; }
    const toyCar = (opt) => { const b = new T.Group(); g.add(b); opt.body(b); const LM = new T.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffd27a, emissiveIntensity: 0.2 }); (opt.lights || []).forEach(([x, y, z]) => { const l = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.02, 12), LM); l.rotation.x = Math.PI / 2; l.position.set(x, y, z); b.add(l); });
      const ws = []; opt.wheels.forEach(([x, z, r, w]) => { const wh = wheel(r, w, 0x22222a, opt.hub || 0xd9dde6, 5); wh.position.set(x, r, z); g.add(wh); ws.push(wh); }); const roll = rollWheels(ws, opt.wheels[0][2]); tapBy(1.8); g.userData.car = true; g.userData.ball = true; let lt = 0;
      g.userData.anim = t => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const u = g.userData, on = u.tt > 0; if (on) u.tt -= dt; roll(dt); if (on) ws.forEach(w => w.userData.spin.rotation.x += dt * 10); b.position.y = on ? Math.abs(Math.sin(t * 14)) * 0.03 : 0; b.rotation.z = on ? Math.sin(t * 11) * 0.03 : 0; LM.emissiveIntensity = on ? (Math.sin(t * 12) > 0 ? 2 : 0.3) : u.night ? 1 : 0.2; opt.anim && opt.anim(t, on); }; return g; };
    if (emoji === 'truck') return toyCar({ /* 小卡車：藍色車頭、白色貨櫃印星星、保險桿和後照鏡；點一下閃燈跳一跳 */
      body: b => { b.add(rbox(0.36, 0.12, 0.78, 0.03, 0x2b2b33, [0, 0.13, 0]), rbox(0.36, 0.26, 0.26, 0.05, 0x3d8fe0, [0, 0.3, 0.24]), rbox(0.37, 0.1, 0.02, 0.02, 0xbfe9ff, [0, 0.36, 0.37]), rbox(0.4, 0.05, 0.04, 0.02, 0xd9dde6, [0, 0.15, 0.39]), rbox(0.38, 0.34, 0.48, 0.03, 0xfdfbf7, [0, 0.36, -0.15])); [-1, 1].forEach(sd => { b.add(rbox(0.02, 0.09, 0.16, 0.01, 0xbfe9ff, [sd * 0.182, 0.36, 0.24]), box(0.06, 0.03, 0.02, 0x2b2b33, [sd * 0.21, 0.38, 0.34])); const sh = new T.Shape(); for (let k = 0; k < 10; k++) { const a = Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 0.035 : 0.08; k ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, Math.sin(a) * r); } const st = new T.Mesh(new T.ShapeGeometry(sh), M(0xffc21a)); st.position.set(sd * 0.192, 0.37, -0.15); st.rotation.y = sd * Math.PI / 2; b.add(st); }); },
      lights: [[-0.12, 0.24, 0.375], [0.12, 0.24, 0.375]], wheels: [[-0.17, 0.24, 0.1, 0.06], [0.17, 0.24, 0.1, 0.06], [-0.17, -0.25, 0.1, 0.06], [0.17, -0.25, 0.1, 0.06]], hub: 0x3d8fe0 });
    if (emoji === 'suv') return toyCar({ /* 吉普車：方方的綠色車身、車頂行李架、後面掛備胎、粗輪子、車頭鐵網；點一下閃燈跳一跳 */
      body: b => { b.add(rbox(0.4, 0.18, 0.7, 0.04, 0x5a7d3a, [0, 0.24, 0]), rbox(0.36, 0.16, 0.42, 0.04, 0x6b8f45, [0, 0.4, -0.06]), rbox(0.37, 0.1, 0.02, 0.02, 0xbfe9ff, [0, 0.41, 0.15]), rbox(0.42, 0.06, 0.05, 0.02, 0x2b2b33, [0, 0.17, 0.36]), rbox(0.42, 0.06, 0.05, 0.02, 0x2b2b33, [0, 0.17, -0.36])); [-1, 1].forEach(sd => b.add(rbox(0.02, 0.09, 0.32, 0.01, 0xbfe9ff, [sd * 0.182, 0.41, -0.06]))); for (let i = 0; i < 5; i++) b.add(box(0.01, 0.08, 0.01, 0x2b2b33, [-0.08 + i * 0.04, 0.26, 0.352])); [-0.14, 0.14].forEach(x => b.add(box(0.015, 0.03, 0.4, 0x2b2b33, [x, 0.5, -0.06]))); [-0.18, 0.06].forEach(z => b.add(box(0.3, 0.015, 0.015, 0x2b2b33, [0, 0.515, z]))); b.add(rbox(0.16, 0.05, 0.1, 0.02, 0xe0504a, [0, 0.54, -0.08])); const sp = wheel(0.1, 0.06, 0x22222a, 0x5a7d3a, 5); sp.rotation.y = Math.PI / 2; sp.position.set(0, 0.28, -0.4); b.add(sp); },
      lights: [[-0.13, 0.27, 0.355], [0.13, 0.27, 0.355]], wheels: [[-0.2, 0.22, 0.11, 0.08], [0.2, 0.22, 0.11, 0.08], [-0.2, -0.22, 0.11, 0.08], [0.2, -0.22, 0.11, 0.08]], hub: 0xd9dde6 });
    if (emoji === 'racer') return toyCar({ /* 賽車：低低的紅色流線車身、前後尾翼、駕駛艙和安全帽、車身號碼牌；點一下閃燈、尾翼晃 */
      body: b => { b.add(rbox(0.26, 0.09, 0.8, 0.04, 0xe0393e, [0, 0.13, 0]), rbox(0.2, 0.07, 0.3, 0.03, 0xe0393e, [0, 0.2, 0.22])); const nose = new T.Mesh(new T.ConeGeometry(0.1, 0.22, 4), M(0xe0393e)); nose.rotation.set(Math.PI / 2, Math.PI / 4, 0); nose.scale.set(1, 1, 0.45); nose.position.set(0, 0.13, 0.48); b.add(nose); b.add(rbox(0.44, 0.02, 0.08, 0.01, 0x2b2b33, [0, 0.1, 0.55]), rbox(0.36, 0.025, 0.1, 0.01, 0x2b2b33, [0, 0.32, -0.37]), box(0.02, 0.14, 0.06, 0x2b2b33, [-0.12, 0.25, -0.37]), box(0.02, 0.14, 0.06, 0x2b2b33, [0.12, 0.25, -0.37]));
        b.add(cyl(0.07, 0.07, 0.04, 0x1f1f2a, [0, 0.2, -0.03], 16), sph(0.06, 0xffc21a, null, [0, 0.27, -0.03], 14), rbox(0.08, 0.025, 0.02, 0.01, 0x2b2b33, [0, 0.28, 0.025])); [-1, 1].forEach(sd => { const c = new T.Mesh(new T.CircleGeometry(0.05, 20), M(0xfdfbf7)); c.position.set(sd * 0.131, 0.14, -0.05); c.rotation.y = sd * Math.PI / 2; b.add(c); }); },
      lights: [[-0.07, 0.14, 0.6], [0.07, 0.14, 0.6]], wheels: [[-0.19, 0.33, 0.09, 0.08], [0.19, 0.33, 0.09, 0.08], [-0.2, -0.28, 0.11, 0.11], [0.2, -0.28, 0.11, 0.11]], hub: 0xffc21a });
    if (emoji === 'reindeer') { /* 小馴鹿：跟小屋裡的聖誕小麋鹿同一套細節（分岔的鹿角、紅鼻子、鈴鐺項圈）；點一下跳一跳、鼻子發亮 */
      const d = makeFurn('xdeer'); d.scale.setScalar(0.42); g.add(d); const nose = []; d.traverse(o => { if (o.isMesh && o.material && o.material.color && o.material.color.getHex() === 0xe0202a) nose.push(o); }); nose.forEach(o => { o.material = o.material.clone(); o.material.emissive = new T.Color(0xff2020); });
      tapBy(2.2); let lt = 0; g.userData.anim = t => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const u = g.userData, on = u.tt > 0; if (on) u.tt -= dt; d.position.y = on ? Math.abs(Math.sin(t * 9)) * 0.12 : 0; d.rotation.y = on ? Math.sin(t * 5) * 0.2 : 0; nose.forEach(o => o.material.emissiveIntensity = on ? 1.6 + Math.sin(t * 12) * 0.5 : u.night ? 0.8 : 0.15); };
      return g; }
    if (GLB[emoji]) { addGLB(g, emoji, CARS.includes(emoji) ? 0.85 : ['snowman', 'reindeer', 'nutcracker', 'lantern', 'candycane'].includes(emoji) ? 0.8 : 0.6); if (CARS.includes(emoji)) { g.userData.ball = true; g.userData.car = true; } return g; }
    if (emoji === '🚀') { const r = new T.Group(); r.add(cyl(0.16, 0.16, 0.55, 0xfdfbf7, [0, 0.4, 0], 20), cone(0.16, 0.3, 0xe0504a, [0, 0.82, 0], [0, 0, 0]), sph(0.08, 0x3d8fe0, [1, 1, 0.5], [0, 0.48, 0.14], 10)); [0, 1, 2].forEach(i => { const f = box(0.04, 0.22, 0.2, 0xe0504a, [0, 0.2, 0]); const a = i / 3 * Math.PI * 2; f.position.set(Math.sin(a) * 0.17, 0.2, Math.cos(a) * 0.17); f.rotation.y = a; r.add(f); }); g.add(r); }
    return g;
  }


  /* ---------- 家具與收納 ---------- */
  const WOOD = 0xd39a63, WOOD2 = 0xb07a48;
  // 家具擺放位置：[x, z, 轉向]
  const SPOT = { sofa: [-1.4, -4.4, 0.1], tent: [4.0, -3.5, -0.3], aquarium: [4.7, -0.6, -1.4], table: [3.9, 1.5, -1.0], slide: [-4.4, 0.9, 1.3], swing: [-4.0, -3.9, 0.7], sandbox: [-3.0, 2.7, 0.5], xtree: [-0.1, -5.6, 0], home: [1.5, -3.6, -0.25], rug: [0, 0.15, 0], bed: [-2.5, 0.7, 0.5], shelf: [-2.6, -2.4, 0.35], box: [2.5, -1.9, -0.35], plant: [-2.9, -5.8, 0.3], lamp: [-4.3, -1.3, 0.5], xlights: [-1.4, -6.4, 0.1], xsnow: [-4.6, -2.6, 0.6], xsanta: [3.0, -5.4, -0.35], xgifts: [0.9, -4.9, -0.2], xdeer: [4.6, 1.2, -1.1], xmusic: [1.7, 0.4, -0.3] };
  // 家具相對寵物的大小（原本偏小）
  // 以寵物身高（約 3.4）為基準，照真實比例放大：狗屋、帳篷要比寵物大（進得去），沙發、床、鞦韆、溜滑梯是寵物尺寸，燈和聖誕樹比寵物高
const FSC0 = { sofa: 1.1, tent: 1.2, aquarium: 1.1, table: 1.1, slide: 1.2, swing: 1.2, sandbox: 1.1, xtree: 1.3, home: 1.45, rug: 1.1, bed: 1.3, shelf: 1.35, box: 1.4, plant: 1.55, lamp: 1.35, xlights: 1.4, xsnow: 1.3, xsanta: 1.35, xgifts: 1.2, xdeer: 1.3, xmusic: 1.2 };
const FSC = { sofa: 1.7, tent: 1.9, aquarium: 1.7, table: 1.6, slide: 1.9, swing: 2.0, sandbox: 1.5, xtree: 1.8, home: 2.4, rug: 1.5, bed: 1.6, shelf: 1.75, box: 1.6, plant: 2.0, lamp: 1.9, xlights: 1.9, xsnow: 1.7, xsanta: 1.8, xgifts: 1.4, xdeer: 1.7, xmusic: 1.5 };
const SPOT0 = JSON.parse(JSON.stringify(SPOT));
const KR = id => (FSC[id] || 1) / (FSC0[id] || 1);;
  function makeWearItem(emoji) {
    const holder = { wear: new T.Group() }; setWear(holder, emoji); const g = new T.Group(); const c = holder.wear.children[0]; if (!c) return g;
    if (NECK.includes(emoji)) { c.position.set(0, 0, 0); if (emoji !== 'cape') c.scale.setScalar(0.8); c.updateMatrixWorld(true); const bb = new T.Box3().setFromObject(c); c.position.set(0, -bb.min.y, 0); g.add(c); return g; }
    c.position.set(0, emoji === '🕶️' ? 0.2 : emoji === '🎀' ? 0.18 : 0.1, 0); c.rotation.set(0, 0, 0); g.add(c); return g;
  }

  // 8 種新家具
  // 一整條平滑、越來越細的管子（聖誕老公公的垂帽、麋鹿角用）：沿曲線做管子，再把每一圈縮放成指定粗細
  function taperTube(pts, r0, r1, col, seg) { const cv = new T.CatmullRomCurve3(pts), N = seg || 24, R = 14, geo = new T.TubeGeometry(cv, N, 1, R, false), pos = geo.attributes.position, c = new T.Vector3(), v = new T.Vector3();
    for (let i = 0; i <= N; i++) { cv.getPointAt(i / N, c); const rr = r0 + (r1 - r0) * Math.pow(i / N, 0.9); for (let j = 0; j <= R; j++) { const k = i * (R + 1) + j; v.fromBufferAttribute(pos, k).sub(c).multiplyScalar(rr).add(c); pos.setXYZ(k, v.x, v.y, v.z); } }
    geo.computeVertexNormals(); const m = new T.Mesh(geo, M(col)); m.castShadow = true; return m; }
  const FURN2 = {
    /* ===== 聖誕節 ===== */
    xsnow() { // 雪人（細緻版）：雪堆底座、三顆微扁雪球、木炭眼睛眉毛笑臉、帶紋路的紅蘿蔔鼻子、粉紅臉頰、條紋圍巾＋流蘇、黑帽子插冬青、樹枝手有手指、鈕釦
      const g = new T.Group(), W = 0xf7fbff, BK = 0x26262b;
      [[0, 0.06, 0, 0.62, [1.25, 0.22, 1.2]], [0.35, 0.04, 0.25, 0.25, [1, 0.35, 1]], [-0.38, 0.04, -0.15, 0.22, [1, 0.35, 1]]].forEach(([x, y, z, r, sc]) => g.add(sph(r, 0xeef5ff, sc, [x, y, z], 24))); // 底下的雪堆
      g.add(sph(0.5, W, [1, 0.94, 1], [0, 0.48, 0], 32), sph(0.37, W, [1, 0.95, 1], [0, 1.12, 0], 30), sph(0.28, W, null, [0, 1.6, 0], 28));
      [-1, 1].forEach(sd => { g.add(sph(0.038, BK, [1, 1.1, 0.6], [sd * 0.1, 1.67, 0.245], 10), sph(0.014, 0xffffff, null, [sd * 0.1 + 0.012, 1.685, 0.27], 6), sph(0.05, 0xffb0c0, [1, 0.6, 0.3], [sd * 0.17, 1.56, 0.22], 10));
        const br = box(0.09, 0.022, 0.02, BK, [sd * 0.1, 1.75, 0.235]); br.rotation.z = sd * -0.25; g.add(br); });
      [-2, -1, 0, 1, 2].forEach(i => g.add(sph(0.022, BK, null, [i * 0.055, 1.5 + Math.abs(i) * 0.018, 0.255 - Math.abs(i) * 0.012], 8))); // 木炭笑臉
      const n = new T.Group(); n.position.set(0, 1.6, 0.26); const cr = new T.Mesh(new T.ConeGeometry(0.055, 0.3, 16), M(0xff8a2a)); cr.rotation.x = Math.PI / 2; cr.position.z = 0.14; cr.castShadow = true; n.add(cr); [0.06, 0.13].forEach(z => { const rr = new T.Mesh(new T.TorusGeometry(0.045 - z * 0.15, 0.006, 6, 16), M(0xd96a14)); rr.position.z = z; n.add(rr); }); n.rotation.x = 0.1; g.add(n);
      [0.92, 1.08, 1.24].forEach(y => g.add(sph(0.045, BK, [1, 1, 0.6], [0, y, 0.36 - (y - 1.08) * 0.1], 12))); // 鈕釦
      // 條紋圍巾＋垂下來的尾巴和流蘇
      const sc = new T.Mesh(new T.TorusGeometry(0.27, 0.075, 12, 36), M(0xe0393e)); sc.rotation.x = Math.PI / 2; sc.position.y = 1.35; g.add(sc);
      [0, 1, 2, 3, 4, 5].forEach(k => { const a = k / 6 * Math.PI * 2; const st = new T.Mesh(new T.TorusGeometry(0.075, 0.012, 6, 14), M(0xffffff)); st.position.set(Math.sin(a) * 0.27, 1.35, Math.cos(a) * 0.27); st.rotation.y = a; g.add(st); });
      const tl = new T.Group(); tl.position.set(0.16, 1.32, 0.25); tl.rotation.set(0.25, 0, 0.12); g.add(tl); tl.add(box(0.13, 0.42, 0.05, 0xe0393e, [0, -0.21, 0]), box(0.135, 0.04, 0.055, 0xffffff, [0, -0.12, 0]), box(0.135, 0.04, 0.055, 0xffffff, [0, -0.28, 0]));
      for (let k = 0; k < 4; k++) tl.add(cyl(0.008, 0.008, 0.08, 0xe0393e, [-0.045 + k * 0.03, -0.46, 0], 4));
      // 帽子＋冬青葉＋紅果子
      const hat = new T.Group(); hat.add(cyl(0.3, 0.3, 0.03, BK, [0, 0, 0], 28), cyl(0.19, 0.2, 0.34, BK, [0, 0.18, 0], 28), cyl(0.205, 0.205, 0.07, 0xe0393e, [0, 0.06, 0], 28));
      [-1, 1].forEach(sd => { const lf = sph(0.06, 0x2e8b57, [1.6, 0.35, 0.8], [0.16 + sd * 0.05, 0.1, 0.12], 10); lf.rotation.y = sd * 0.6; hat.add(lf); }); [0, 1, 2].forEach(k => hat.add(sph(0.025, 0xd01f2a, null, [0.15 + (k - 1) * 0.03, 0.12 + (k % 2) * 0.025, 0.16], 8)));
      hat.position.y = 1.85; hat.rotation.z = 0.12; g.add(hat);
      // 樹枝手：主幹＋兩根小手指
      [-1, 1].forEach(sd => { const a = new T.Group(); a.position.set(sd * 0.3, 1.2, 0); a.rotation.z = sd * -0.95; g.add(a); a.add(cyl(0.025, 0.018, 0.6, 0x6e4422, [0, 0.3, 0], 6)); [[0.5, 0.5], [-0.6, 0.45]].forEach(([rz, y]) => { const f = cyl(0.012, 0.01, 0.16, 0x6e4422, [0, y + 0.07, 0], 5); f.rotation.z = rz; a.add(f); }); });
      g.userData.anim = t => { if (g.userData.ex > 0) { g.userData.ex -= 0.016; hat.position.y = 1.85 + Math.abs(Math.sin(t * 9)) * 0.18; hat.rotation.z = 0.12 + Math.sin(t * 9) * 0.2; tl.rotation.z = 0.12 + Math.sin(t * 9) * 0.25; } else { hat.position.y = 1.85; hat.rotation.z = 0.12; tl.rotation.z = 0.12 + Math.sin(t * 1.5) * 0.04; } }; return g; },
    xsanta() { // 聖誕老公公（細緻版）：圓滾滾紅外套＋白毛邊、黑腰帶金扣、黑靴子、白手套、蓬蓬白鬍子和八字鬍、白眉毛、小圓眼鏡、紅臉頰、往後垂的帽子＋毛球、綁好的禮物袋
      const g = new T.Group(), RD = 0xd42a30, RD2 = 0xb01f26, WH = 0xfafafa, FUR = 0xf4f1ea, SK = 0xffd6b8, BK = 0x2a2a2e, GD = 0xf2c230;
      const fluff = (r, p, sc) => { const m = sph(r, FUR, sc, p, 18); return m; };
      // 靴子：黑色圓頭＋白色毛邊
      [-1, 1].forEach(sd => { g.add(cyl(0.13, 0.14, 0.26, BK, [sd * 0.18, 0.13, 0.02], 18), sph(0.14, BK, [1, 0.7, 1.5], [sd * 0.18, 0.07, 0.12], 18), cyl(0.16, 0.16, 0.07, FUR, [sd * 0.18, 0.27, 0.02], 18)); });
      // 褲子
      [-1, 1].forEach(sd => g.add(cyl(0.15, 0.17, 0.16, RD2, [sd * 0.18, 0.36, 0.02], 16)));
      // 身體：上衣圓滾滾、下襬白毛邊
      g.add(sph(0.52, RD, [1, 0.98, 0.92], [0, 0.86, 0], 36));
      g.add(new T.Mesh(new T.TorusGeometry(0.46, 0.075, 12, 40), M(FUR))); g.children[g.children.length - 1].rotation.x = Math.PI / 2; g.children[g.children.length - 1].position.y = 0.48;
      g.add(box(0.13, 0.78, 0.06, FUR, [0, 0.9, 0.44])); // 前襟白毛邊
      [0.62, 1.06, 1.18].forEach(y => g.add(sph(0.03, GD, null, [0.1, y, 0.47], 10))); // 金釦子
      g.add(new T.Mesh(new T.TorusGeometry(0.5, 0.055, 10, 40), M(BK))); g.children[g.children.length - 1].rotation.x = Math.PI / 2; g.children[g.children.length - 1].position.y = 0.8; g.children[g.children.length - 1].scale.set(1.02, 0.92, 1);
      g.add(box(0.2, 0.16, 0.05, GD, [0, 0.8, 0.47]), box(0.12, 0.08, 0.06, BK, [0, 0.8, 0.48])); // 金色皮帶扣
      // 頭：臉、紅臉頰、鼻子、眼睛、眉毛、眼鏡
      const hd = new T.Group(); hd.position.set(0, 1.46, 0.04); g.add(hd);
      hd.add(sph(0.29, SK, null, [0, 0, 0], 30), sph(0.07, 0xff9b8a, null, [0, -0.01, 0.28], 14));
      [-1, 1].forEach(sd => { hd.add(sph(0.06, 0xff9e9e, [1, 0.7, 0.4], [sd * 0.16, -0.04, 0.23], 12), sph(0.03, BK, [1, 1.2, 0.6], [sd * 0.09, 0.06, 0.26], 10), sph(0.06, WH, [1.4, 0.55, 0.6], [sd * 0.1, 0.14, 0.24], 12));
        const gl = new T.Mesh(new T.TorusGeometry(0.06, 0.008, 6, 20), M(GD)); gl.position.set(sd * 0.09, 0.06, 0.28); hd.add(gl); });
      hd.add(cyl(0.006, 0.006, 0.06, GD, [0, 0.06, 0.29], 6)); hd.children[hd.children.length - 1].rotation.z = Math.PI / 2;
      // 鬍子：一層一層蓬蓬的，下面尖尖；八字鬍往兩邊翹
      [[0, -0.14, 0.16, 0.2, [1.25, 0.9, 0.75]], [-0.15, -0.1, 0.12, 0.15, [1, 1, 0.8]], [0.15, -0.1, 0.12, 0.15, [1, 1, 0.8]], [0, -0.3, 0.14, 0.16, [1.05, 1, 0.75]], [-0.1, -0.26, 0.1, 0.12, null], [0.1, -0.26, 0.1, 0.12, null], [0, -0.43, 0.11, 0.1, [1, 1.1, 0.8]]].forEach(([x, y, z, r, sc]) => hd.add(fluff(r, [x, y, z], sc)));
      [-1, 1].forEach(sd => { const m = sph(0.07, WH, [1.6, 0.6, 0.7], [sd * 0.08, -0.07, 0.29], 12); m.rotation.z = sd * -0.35; hd.add(m); });
      [-1, 1].forEach(sd => hd.add(sph(0.08, FUR, [0.8, 1, 0.8], [sd * 0.27, 0.02, -0.02], 12))); // 耳邊的白頭髮
      // 帽子：白毛邊＋往後彎垂下來的紅帽＋毛球
      hd.add(new T.Mesh(new T.TorusGeometry(0.27, 0.075, 12, 36), M(FUR))); hd.children[hd.children.length - 1].rotation.x = Math.PI / 2 - 0.15; hd.children[hd.children.length - 1].position.set(0, 0.2, -0.01);
      const hat = new T.Group(); hat.position.set(0, 0.22, -0.02); hd.add(hat);
      hat.add(taperTube([new T.Vector3(0, -0.02, 0), new T.Vector3(0, 0.2, -0.02), new T.Vector3(0, 0.38, -0.12), new T.Vector3(0, 0.42, -0.3), new T.Vector3(0, 0.3, -0.42)], 0.27, 0.035, RD, 28), sph(0.15, RD, [1.75, 0.4, 1.75], [0, 0.0, 0], 20)); // 一整片平滑的垂帽
      hat.add(sph(0.08, WH, null, [0, 0.27, -0.45], 14));
      // 手臂：袖口白毛邊、白手套；右手會揮
      const arm = sd => { const a = new T.Group(); a.position.set(sd * 0.46, 1.12, 0); a.add(cyl(0.11, 0.12, 0.46, RD, [0, -0.2, 0], 16), cyl(0.13, 0.13, 0.07, FUR, [0, -0.44, 0], 16), sph(0.1, WH, [1, 1.05, 0.9], [0, -0.53, 0], 14), sph(0.045, WH, null, [sd * 0.06, -0.5, 0.05], 10)); a.rotation.z = sd * 0.32; g.add(a); return a; };
      arm(-1); const armR = arm(1);
      // 禮物袋：咖啡色布袋、繩子、袋口露出一個禮物
      const sack = new T.Group(); sack.position.set(0.12, 0.98, -0.48); g.add(sack);
      sack.add(sph(0.4, 0xa0703f, [1, 1.12, 0.85], [0, 0, 0], 26), cyl(0.12, 0.18, 0.14, 0x8a5c30, [0, 0.47, 0], 14), new T.Mesh(new T.TorusGeometry(0.12, 0.025, 8, 20), M(0xd8b26a)));
      sack.children[2].rotation.x = Math.PI / 2; sack.children[2].position.y = 0.43; sack.add(box(0.2, 0.18, 0.2, 0x3fae6b, [0.05, 0.6, 0]), box(0.21, 0.04, 0.05, 0xe0393e, [0.05, 0.68, 0]));
      g.userData.anim = t => { if (g.userData.ex > 0) { g.userData.ex -= 0.016; armR.rotation.z = 2.6 + Math.sin(t * 10) * 0.35; hd.rotation.z = Math.sin(t * 5) * 0.08; } else { armR.rotation.z = 0.32; hd.rotation.z = 0; } hd.rotation.x = Math.sin(t * 0.9) * 0.03; }; return g; },
    xdeer() { // 小麋鹿（細緻版）：圓胸口、淺色肚子和嘴巴、會跑的四條腿（膝蓋＋深色蹄）、紅項圈金鈴鐺、分叉鹿角、亮晶晶的眼睛、會發亮的紅鼻子、白色短尾巴
      const g = new T.Group(), BR = 0xa8703f, LT = 0xf0dcc0, DK = 0x4a2e18, body = new T.Group(); g.add(body);
      body.add(sph(0.44, BR, [0.82, 0.74, 1.3], [0, 0.88, 0], 30), sph(0.32, BR, [0.95, 1, 0.9], [0, 0.98, 0.38], 26), sph(0.22, LT, [1, 0.62, 1.5], [0, 0.72, 0.05], 20), sph(0.17, LT, [1, 1, 0.6], [0, 1.0, 0.6], 18));
      const legs = []; [[-0.2, 0.4], [0.2, 0.4], [-0.2, -0.38], [0.2, -0.38]].forEach(([x, z], k) => { const L = new T.Group(); L.position.set(x, 0.72, z); L.add(cyl(0.075, 0.06, 0.34, BR, [0, -0.17, 0], 12), sph(0.065, BR, null, [0, -0.34, 0], 10), cyl(0.055, 0.05, 0.3, BR, [0, -0.5, 0], 10), cyl(0.06, 0.065, 0.08, DK, [0, -0.68, 0.01], 10)); body.add(L); legs.push(L); });
      const col = new T.Mesh(new T.TorusGeometry(0.21, 0.04, 10, 28), M(0xd42a30)); col.position.set(0, 1.14, 0.42); col.scale.setScalar(1.15); col.rotation.x = Math.PI / 2 - 0.35; body.add(col, sph(0.07, 0xf2c230, null, [0, 1.0, 0.66], 14), cyl(0.012, 0.012, 0.05, 0x8a6a10, [0, 0.94, 0.7], 6));
      const head = new T.Group(); head.position.set(0, 1.38, 0.5); body.add(head);
      head.add(cyl(0.12, 0.16, 0.38, BR, [0, -0.14, -0.06], 14), sph(0.24, BR, [1, 0.95, 1.1], [0, 0.08, 0.04], 26), sph(0.15, LT, [1.05, 0.8, 1], [0, 0.0, 0.22], 20));
      const nose = new T.Mesh(new T.SphereGeometry(0.075, 16, 12), new T.MeshStandardMaterial({ color: 0xe0202a, emissive: 0xff2030, emissiveIntensity: 0.35, roughness: 0.3 })); nose.position.set(0, 0.03, 0.36); head.add(nose);
      [-1, 1].forEach(sd => { head.add(sph(0.045, 0x1e1410, [1, 1.15, 0.6], [sd * 0.11, 0.15, 0.24], 12), sph(0.015, 0xffffff, null, [sd * 0.11 + 0.015, 0.17, 0.27], 6), sph(0.04, 0xff9e9e, [1, 0.6, 0.3], [sd * 0.13, 0.04, 0.27], 8));
        const ear = sph(0.08, BR, [0.45, 1, 0.3], [sd * 0.23, 0.22, -0.02], 12); ear.rotation.z = sd * -0.9; head.add(ear, sph(0.05, LT, [0.35, 0.8, 0.2], [sd * 0.235, 0.215, 0.01], 8));
        const v = (x, y, z) => new T.Vector3(sd * x, y, z); head.add(taperTube([v(0.09, 0.26, -0.02), v(0.14, 0.42, -0.06), v(0.2, 0.56, -0.12), v(0.24, 0.68, -0.2)], 0.035, 0.018, 0x6b4421, 12));
        head.add(taperTube([v(0.15, 0.45, -0.07), v(0.08, 0.55, -0.02), v(0.06, 0.64, 0.02)], 0.022, 0.012, 0x6b4421, 8), taperTube([v(0.2, 0.57, -0.13), v(0.3, 0.62, -0.1), v(0.36, 0.7, -0.08)], 0.02, 0.011, 0x6b4421, 8)); });
      const tail = sph(0.08, 0xffffff, [1, 1.2, 0.8], [0, 1.0, -0.56], 12); body.add(tail);
      g.userData.legs = legs;
      g.userData.anim = t => { if (g.userData.ex > 0) { g.userData.ex -= 0.016; head.rotation.x = Math.sin(t * 8) * 0.25; head.rotation.y = Math.sin(t * 4) * 0.3; tail.rotation.y = Math.sin(t * 20) * 0.5; nose.material.emissiveIntensity = 1 + Math.sin(t * 10) * 0.6; } else { head.rotation.x = Math.sin(t * 0.7) * 0.06; head.rotation.y = 0; nose.material.emissiveIntensity = 0.35; } }; return g; },
    /* 小桌子：木紋圓桌、紅白格子桌巾、兩張軟墊小圓凳，桌上有茶壺、兩個杯子和一盤小蛋糕；點一下或寵物坐下時茶壺冒熱氣 */
    table() { const g = new T.Group(), WD = 0xd39a63, WD2 = 0xb07a48; g.add(cyl(0.62, 0.62, 0.07, WD, [0, 0.62, 0], 40)); for (let i = 1; i < 4; i++) { const r = new T.Mesh(new T.TorusGeometry(0.15 * i, 0.004, 4, 40), M(0xc0864f)); r.rotation.x = Math.PI / 2; r.position.y = 0.657; g.add(r); }
      const cg = new T.CylinderGeometry(0.5, 0.5, 0.012, 36), cl = new T.Mesh(cg, new T.MeshStandardMaterial({ map: (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { x.fillStyle = (i + j) % 2 ? '#fdfbf7' : '#e0504a'; x.fillRect(i * 8, j * 8, 8, 8); } const tx = new T.CanvasTexture(c); tx.encoding = T.sRGBEncoding; return tx; })(), roughness: 0.9 })); cl.position.y = 0.662; cl.rotation.y = 0.4; g.add(cl);
      g.add(cyl(0.07, 0.1, 0.58, WD2, [0, 0.31, 0], 14), cyl(0.09, 0.09, 0.05, WD, [0, 0.36, 0], 14)); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4, ft = rbox(0.38, 0.05, 0.08, 0.02, WD2, [Math.cos(a) * 0.17, 0.03, Math.sin(a) * 0.17]); ft.rotation.y = -a; g.add(ft); }
      [[-0.95, 0], [0.95, 0]].forEach(([x, z]) => { g.add(cyl(0.28, 0.28, 0.06, WD, [x, 0.37, z], 24), sph(0.26, 0xf08a5d, [1, 0.22, 1], [x, 0.41, z], 20)); [0, 1, 2].forEach(k => { const a = k / 3 * Math.PI * 2, l = cyl(0.025, 0.03, 0.36, WD2, [x + Math.cos(a) * 0.17, 0.18, z + Math.sin(a) * 0.17], 8); l.rotation.set(Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12); g.add(l); }); });
      const tp = new T.Group(); tp.position.set(-0.18, 0.67, -0.12); tp.add(sph(0.12, 0xfdfbf7, [1, 0.85, 1], [0, 0.1, 0], 18), cyl(0.05, 0.06, 0.03, 0xfdfbf7, [0, 0.2, 0], 14), sph(0.025, 0x3d8fe0, null, [0, 0.23, 0], 8), cyl(0.09, 0.09, 0.012, 0x3d8fe0, [0, 0.1, 0], 20)); const sp = cyl(0.02, 0.03, 0.14, 0xfdfbf7, [0.13, 0.13, 0], 8); sp.rotation.z = -0.9; tp.add(sp); const hd = new T.Mesh(new T.TorusGeometry(0.06, 0.015, 6, 12, Math.PI * 1.3), M(0xfdfbf7)); hd.position.set(-0.12, 0.12, 0); hd.rotation.z = Math.PI * 0.4; tp.add(hd); g.add(tp);
      [[0.15, -0.2, 0xff9aa8], [0.22, 0.12, 0x9ad6ff]].forEach(([x, z, c]) => { g.add(cyl(0.045, 0.038, 0.07, c, [x, 0.705, z], 14), cyl(0.07, 0.07, 0.008, 0xfdfbf7, [x, 0.67, z], 16)); const h = new T.Mesh(new T.TorusGeometry(0.022, 0.007, 4, 10), M(c)); h.position.set(x + 0.05, 0.71, z); h.rotation.y = Math.PI / 2; g.add(h); });
      g.add(cyl(0.13, 0.13, 0.01, 0xfdfbf7, [-0.05, 0.67, 0.22], 20)); [[-0.1, 0.2], [0.0, 0.25], [-0.04, 0.17]].forEach(([x, z], i) => g.add(cyl(0.035, 0.035, 0.05, [0xffd6a5, 0xff9aa8, 0xc7f0a0][i], [x, 0.7, z], 12), sph(0.012, 0xe0393e, null, [x, 0.735, z], 6)));
      const steam = []; for (let i = 0; i < 4; i++) { const m = new T.Mesh(new T.SphereGeometry(0.03, 8, 6), new T.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })); g.add(m); steam.push({ m, ph: i / 4 }); }
      let lt = 0; g.userData.anim = t => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const u = g.userData; if (u.poke > 0) u.poke -= dt; const on = u.poke > 0 || u.sit; steam.forEach(q => { const k = (t * 0.6 + q.ph) % 1; q.m.position.set(-0.05 + Math.sin(k * 7 + q.ph * 5) * 0.025, 0.82 + k * 0.3, -0.12); q.m.scale.setScalar(0.6 + k * 1.2); q.m.material.opacity = on ? 0.5 * Math.sin(k * Math.PI) : 0.12 * Math.sin(k * Math.PI); }); tp.rotation.z = u.poke > 0.6 ? Math.sin(t * 20) * 0.06 : 0; }; return g; },
    /* 溜滑梯：有扶手的梯子、圓圓的踏階、上面平台加護欄和小三角旗，滑道是有兩側護邊、尾端微微上翹的弧形；點一下小旗子飄 */
    slide() { const g = new T.Group(), BL = 0x3d8fe0, Y = 0xffc21a, R = 0xe0504a;
      [-0.35, 0.35].forEach(x => { g.add(cyl(0.045, 0.045, 1.75, BL, [x, 0.87, -0.72], 12), sph(0.06, Y, null, [x, 1.76, -0.72], 10)); const r2 = cyl(0.03, 0.03, 0.5, BL, [x, 1.5, -0.47], 10); g.add(r2); g.add(cyl(0.04, 0.04, 1.2, BL, [x, 0.6, -0.15], 10)); });
      for (let i = 1; i < 5; i++) { const r = cyl(0.03, 0.03, 0.7, Y, [0, i * 0.25, -0.72], 10); r.rotation.z = Math.PI / 2; g.add(r); }
      g.add(rbox(0.82, 0.07, 0.62, 0.02, Y, [0, 1.22, -0.44])); [-0.38, 0.38].forEach(x => { g.add(cyl(0.02, 0.02, 0.3, R, [x, 1.4, -0.3], 8), cyl(0.02, 0.02, 0.3, R, [x, 1.4, -0.58], 8)); const rl = cyl(0.025, 0.025, 0.32, R, [x, 1.55, -0.44], 8); rl.rotation.x = Math.PI / 2; g.add(rl); });
      const fl = new T.Group(); fl.position.set(0.35, 1.76, -0.72); fl.add(cyl(0.008, 0.008, 0.3, 0x5b4a3a, [0, 0.15, 0], 5)); const fs = new T.Shape(); fs.moveTo(0, 0); fs.lineTo(0.2, -0.05); fs.lineTo(0, -0.1); fs.closePath(); const fm = new T.Mesh(new T.ShapeGeometry(fs), new T.MeshStandardMaterial({ color: R, side: T.DoubleSide })); fm.position.y = 0.29; fl.add(fm); g.add(fl);
      const N = 30, cw = 0.62, prof = i => { const k = i / N, z = -0.14 + k * 1.44, y = 1.2 - 1.1 * (k < 0.85 ? k / 0.85 : 1) + (k > 0.85 ? 0.02 * Math.sin((k - 0.85) / 0.15 * Math.PI) : 0) + 0.12 * Math.sin(k * Math.PI) * (1 - k); return [Math.max(0.08, y), z]; };
      const geo = new T.BufferGeometry(), V = [], I = []; const SEG = 10; for (let i = 0; i <= N; i++) { const [y, z] = prof(i); for (let j = 0; j <= SEG; j++) { const u = j / SEG, x = (u - 0.5) * cw, lift = Math.pow(Math.abs(u - 0.5) * 2, 4) * 0.12; V.push(x, y + lift, z); } } for (let i = 0; i < N; i++) for (let j = 0; j < SEG; j++) { const a = i * (SEG + 1) + j, b = a + SEG + 1; I.push(a, b, a + 1, b, b + 1, a + 1); } geo.setAttribute('position', new T.Float32BufferAttribute(V, 3)); geo.setIndex(I); geo.computeVertexNormals();
      const ch = new T.Mesh(geo, new T.MeshStandardMaterial({ color: R, roughness: 0.35, side: T.DoubleSide })); ch.castShadow = true; ch.receiveShadow = true; g.add(ch);
      [-1, 1].forEach(sd => { const pts = []; for (let i = 0; i <= N; i++) { const [y, z] = prof(i); pts.push(new T.Vector3(sd * cw / 2, y + 0.13, z)); } g.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 60, 0.03, 8, false), M(0xc0392b))); });
      g.add(cyl(0.035, 0.04, 0.1, BL, [-0.25, 0.05, 1.22], 8), cyl(0.035, 0.04, 0.1, BL, [0.25, 0.05, 1.22], 8));
      let lt = 0; g.userData.anim = t => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const u = g.userData; if (u.poke > 0) u.poke -= dt; fm.rotation.y = Math.sin(t * (u.poke > 0 ? 14 : 3)) * (u.poke > 0 ? 0.6 : 0.25); }; return g; },
    /* 鞦韆：木頭 A 字架、條紋小屋頂、彩旗串、麻繩打結、坐墊。沒人坐時微微晃，點一下晃大一點，寵物坐上去就盪起來 */
    swing() { const g = new T.Group(), WD = 0x9b6a3c;
      [-1, 1].forEach(sd => [-1, 1].forEach(fz => { const l = cyl(0.055, 0.065, 1.95, WD, [sd * 0.95, 0.92, fz * 0.32], 10); l.rotation.x = fz * 0.35; g.add(l); }));
      [-1, 1].forEach(sd => { g.add(box(0.12, 0.06, 1.05, 0x7a5230, [sd * 0.95, 0.03, 0])); const br = box(0.06, 0.06, 0.62, WD, [sd * 0.95, 0.75, 0]); g.add(br); });
      const beam = cyl(0.08, 0.08, 2.15, 0x8a5a33, [0, 1.82, 0], 14); beam.rotation.z = Math.PI / 2; g.add(beam); [-1, 1].forEach(sd => { const cp = cyl(0.085, 0.085, 0.02, 0xd9b07a, [sd * 1.08, 1.82, 0], 14); cp.rotation.z = Math.PI / 2; g.add(cp); });
      [-1, 1].forEach(fz => { for (let i = 0; i < 6; i++) { const st = box(0.37, 0.035, 0.5, i % 2 ? 0xfdfbf7 : 0xe0504a, [-0.925 + i * 0.37, 2.02, fz * 0.2]); st.rotation.x = fz * 0.55; g.add(st); } });
      const flags = [], FC = [0xff6b6b, 0xffc21a, 0x5fd36a, 0x4fa3f7, 0xb46cf0, 0xff9a3c, 0xff6b6b];
      for (let i = 0; i < 7; i++) { const x = -0.84 + i * 0.28, fg = new T.Group(); fg.position.set(x, 1.73 - Math.sin(i / 6 * Math.PI) * 0.06, 0.12); const tri = new T.Shape(); tri.moveTo(-0.09, 0); tri.lineTo(0.09, 0); tri.lineTo(0, -0.16); tri.closePath(); const m = new T.Mesh(new T.ShapeGeometry(tri), new T.MeshStandardMaterial({ color: FC[i], side: T.DoubleSide, roughness: 0.8 })); fg.add(m); g.add(fg); flags.push(fg); }
      const seat = new T.Group(); seat.position.y = 1.8; const rope = 0xd9b77a;
      [-0.3, 0.3].forEach(x => { seat.add(cyl(0.018, 0.018, 1.22, rope, [x, -0.62, 0], 6)); for (let k = 1; k < 5; k++) seat.add(sph(0.03, 0xc9a464, null, [x, -k * 0.25, 0], 8)); const lp = new T.Mesh(new T.TorusGeometry(0.05, 0.015, 6, 12), M(rope)); lp.position.set(x, -1.24, 0); seat.add(lp); });
      seat.add(rbox(0.82, 0.07, 0.34, 0.03, 0xc8874a, [0, -1.3, 0]), rbox(0.7, 0.05, 0.28, 0.025, 0xe0504a, [0, -1.25, 0])); g.add(seat);
      [[-1.1, 0.4], [1.12, -0.42], [-0.8, -0.5]].forEach(([x, z], i) => { g.add(cyl(0.008, 0.008, 0.14, 0x4f9a45, [x, 0.07, z], 4), sph(0.045, [0xff8ab0, 0xffd54f, 0xffffff][i], null, [x, 0.15, z], 8)); });
      let amp = 0.05, lt = 0; g.userData.anim = t => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const u = g.userData; if (u.poke > 0) u.poke -= dt; const tgt = u.ride ? 0.35 : u.poke > 0 ? 0.28 : 0.05; amp += (tgt - amp) * Math.min(1, dt * 2); seat.rotation.x = Math.sin(t * 1.6) * amp;
        flags.forEach((f, i) => { f.rotation.x = Math.sin(t * 3 + i) * 0.25 + 0.1; f.rotation.y = Math.sin(t * 2.2 + i * 0.7) * 0.15; }); }; return g; },
    /* 沙坑：木頭框加四個角落小座位、有起伏的沙、城堡（會飄的小旗子）、水桶、鏟子、耙子、海星和貝殼。寵物挖沙時沙子會噴起來 */
    sandbox() { const g = new T.Group(), WD = 0xc08a55, WD2 = 0xa8743f;
      [[0, 0.74, 1.6, 0.12], [0, -0.74, 1.6, 0.12]].forEach(([x, z, w, d]) => g.add(rbox(w, 0.24, d, 0.03, WD, [x, 0.12, z]))); [[0.74, 0], [-0.74, 0]].forEach(([x, z]) => g.add(rbox(0.12, 0.24, 1.36, 0.03, WD2, [x, 0.12, z])));
      [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([sx, sz]) => { const cx = sx * 0.79, cz = sz * 0.79, sh = new T.Shape(); sh.moveTo(cx, -cz); sh.lineTo(cx - sx * 0.36, -cz); sh.lineTo(cx, -(cz - sz * 0.36)); sh.closePath(); const m = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 1 }), M(0xe7b57c)); m.rotation.x = -Math.PI / 2; m.position.y = 0.235; m.castShadow = true; g.add(m); });
      const sg = new T.PlaneGeometry(1.42, 1.42, 26, 26), sp = sg.attributes.position; for (let i = 0; i < sp.count; i++) { const x = sp.getX(i), y = sp.getY(i); sp.setZ(i, 0.025 * Math.sin(x * 9 + y * 4) + 0.02 * Math.cos(y * 11 - x * 3) + 0.06 * Math.exp(-((x - 0.3) ** 2 + (y - 0.25) ** 2) * 18)); } sg.computeVertexNormals();
      const sand = new T.Mesh(sg, new T.MeshStandardMaterial({ color: 0xf0d595, roughness: 1 })); sand.rotation.x = -Math.PI / 2; sand.position.y = 0.15; sand.receiveShadow = true; g.add(sand);
      const cs = new T.Group(); cs.position.set(0.28, 0.17, -0.26); const SC = 0xe9c97e; cs.add(cyl(0.24, 0.27, 0.1, SC, [0, 0.05, 0], 20), cyl(0.09, 0.11, 0.3, SC, [0, 0.25, 0], 14));
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; cs.add(box(0.035, 0.04, 0.035, SC, [Math.cos(a) * 0.08, 0.42, Math.sin(a) * 0.08])); }
      [[0.17, 0.12], [-0.17, 0.12], [0.17, -0.12], [-0.17, -0.12]].forEach(([x, z]) => { cs.add(cyl(0.05, 0.06, 0.2, SC, [x, 0.17, z], 10), cyl(0.0, 0.065, 0.1, 0xd9b26a, [x, 0.32, z], 10)); });
      cs.add(box(0.08, 0.1, 0.02, 0x8a6a3a, [0, 0.13, 0.11])); const pole = cyl(0.007, 0.007, 0.2, 0x6b4a2e, [0, 0.5, 0], 5); cs.add(pole); const fs = new T.Shape(); fs.moveTo(0, 0); fs.lineTo(0.12, -0.035); fs.lineTo(0, -0.07); fs.closePath(); const flag = new T.Mesh(new T.ShapeGeometry(fs), new T.MeshStandardMaterial({ color: 0xff4d4d, side: T.DoubleSide })); flag.position.y = 0.6; cs.add(flag); g.add(cs);
      const bk = new T.Group(); bk.position.set(-0.36, 0.18, 0.22); const bm = new T.Mesh(new T.CylinderGeometry(0.13, 0.095, 0.2, 18, 1, true), new T.MeshStandardMaterial({ color: 0xe0504a, side: T.DoubleSide, roughness: 0.5 })); bm.position.y = 0.1; bk.add(bm, cyl(0.095, 0.095, 0.01, 0xc0392b, [0, 0.005, 0], 18), cyl(0.12, 0.12, 0.02, 0xf0d595, [0, 0.17, 0], 18)); const hd = new T.Mesh(new T.TorusGeometry(0.13, 0.008, 6, 20, Math.PI), M(0xffc21a)); hd.position.y = 0.2; hd.rotation.y = 0.4; bk.add(hd); bk.rotation.z = 0.15; g.add(bk);
      const shv = new T.Group(); shv.add(cyl(0.012, 0.012, 0.32, 0xffc21a, [0, 0, 0.16], 6), rbox(0.11, 0.015, 0.13, 0.005, 0x3d8fe0, [0, 0, -0.06])); shv.children[0].rotation.x = Math.PI / 2; shv.position.set(0.42, 0.2, 0.36); shv.rotation.set(0.12, 0.7, 0); g.add(shv);
      const rk = new T.Group(); rk.add(cyl(0.01, 0.01, 0.3, 0x5fd36a, [0, 0, 0.15], 6), box(0.16, 0.02, 0.02, 0x5fd36a, [0, 0, 0])); rk.children[0].rotation.x = Math.PI / 2; for (let i = 0; i < 5; i++) rk.add(box(0.012, 0.012, 0.04, 0x5fd36a, [-0.064 + i * 0.032, 0, -0.025])); rk.position.set(-0.4, 0.19, -0.35); rk.rotation.y = -0.9; g.add(rk);
      const ssh = new T.Shape(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, r = i % 2 ? 0.025 : 0.065; i ? ssh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : ssh.moveTo(Math.cos(a) * r, Math.sin(a) * r); } const star = new T.Mesh(new T.ExtrudeGeometry(ssh, { depth: 0.015, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 1 }), M(0xff8a4a)); star.rotation.x = -Math.PI / 2; star.position.set(0.0, 0.19, 0.42); g.add(star);
      const shell = new T.Mesh(new T.SphereGeometry(0.055, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), M(0xffd6e6)); shell.scale.set(1, 0.5, 1.1); shell.position.set(0.5, 0.18, -0.05); g.add(shell);
      const grains = []; for (let i = 0; i < 16; i++) { const m = new T.Mesh(new T.SphereGeometry(0.018, 5, 4), M(0xe9c97e)); m.visible = false; g.add(m); grains.push({ m, v: new T.Vector3(), life: 0 }); }
      let lt = 0, gi = 0, acc = 0; g.userData.anim = t => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const u = g.userData; if (u.poke > 0) u.poke -= dt; flag.rotation.y = Math.sin(t * (u.poke > 0 ? 12 : 4)) * 0.4;
        const spray = u.dig || u.poke > 0; acc += dt; if (spray && acc > 0.06) { acc = 0; const q = grains[gi++ % grains.length], o = u.digAt || new T.Vector3(0, 0, 0.1); q.m.position.set(o.x + (Math.random() - 0.5) * 0.15, 0.2, o.z + (Math.random() - 0.5) * 0.15); q.v.set((Math.random() - 0.5) * 1.2, 1.2 + Math.random() * 0.8, (Math.random() - 0.5) * 1.2); q.life = 0.9; q.m.visible = true; }
        grains.forEach(q => { if (q.life <= 0) return; q.life -= dt; q.v.y -= 5 * dt; q.m.position.addScaledVector(q.v, dt); if (q.m.position.y < 0.17 || q.life <= 0) { q.life = 0; q.m.visible = false; } }); }; return g; },
    /* 魚缸：木頭櫃子、黑框玻璃、會擺動的水草、小城堡、寶箱（會打開冒泡泡）、氣泡石、五隻不同的魚（尾巴會擺）。寵物來看時會灑飼料，魚游上來吃；晚上燈會亮 */
    aquarium() { const g = new T.Group(), FR = 0x2b2b33;
      g.add(rbox(1.26, 0.5, 0.62, 0.03, 0x7a5232, [0, 0.25, 0])); [-0.3, 0.3].forEach(x => g.add(rbox(0.56, 0.38, 0.02, 0.02, 0x9a6a42, [x, 0.25, 0.31]), sph(0.025, 0xd9b07a, null, [x + (x < 0 ? 0.22 : -0.22), 0.27, 0.33], 10))); g.add(box(1.3, 0.04, 0.66, 0x5a3a20, [0, 0.52, 0]));
      const glass = new T.Mesh(new T.BoxGeometry(1.18, 0.78, 0.56), new T.MeshStandardMaterial({ color: 0xbfe9ff, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.1, depthWrite: false })); glass.position.y = 0.93; g.add(glass);
      const water = new T.Mesh(new T.BoxGeometry(1.14, 0.66, 0.52), new T.MeshStandardMaterial({ color: 0x4fb3e8, transparent: true, opacity: 0.2, depthWrite: false, roughness: 0.2 })); water.position.y = 0.88; g.add(water);
      [[-0.59, -0.28], [0.59, -0.28], [-0.59, 0.28], [0.59, 0.28]].forEach(([x, z]) => g.add(box(0.03, 0.8, 0.03, FR, [x, 0.93, z]))); [0.55, 1.32].forEach(y => { g.add(box(1.21, 0.03, 0.03, FR, [0, y, 0.28]), box(1.21, 0.03, 0.03, FR, [0, y, -0.28]), box(0.03, 0.03, 0.59, FR, [0.59, y, 0]), box(0.03, 0.03, 0.59, FR, [-0.59, y, 0])); });
      const lid = rbox(1.24, 0.05, 0.6, 0.02, 0x33333d, [0, 1.36, 0]); g.add(lid); const lampM = new T.MeshStandardMaterial({ color: 0xbfe9ff, emissive: 0x7fd4ff, emissiveIntensity: 0.2 }); const strip = new T.Mesh(new T.BoxGeometry(1.0, 0.012, 0.08), lampM); strip.position.set(0, 1.333, 0); g.add(strip);
      g.add(box(1.14, 0.06, 0.52, 0xf2dc9b, [0, 0.58, 0])); const GC = [0xe0504a, 0x4fa3f7, 0xffd54f, 0x5fd36a, 0xffffff, 0xb46cf0]; for (let i = 0; i < 70; i++) g.add(sph(0.018, GC[i % 6], [1, 0.7, 1], [(Math.random() - 0.5) * 1.08, 0.615, (Math.random() - 0.5) * 0.46], 5));
      [[-0.4, -0.12, 0.09], [0.12, -0.16, 0.07], [0.42, 0.1, 0.06]].forEach(([x, z, r]) => { const rk = new T.Mesh(new T.DodecahedronGeometry(r), M(0x8a8f99)); rk.position.set(x, 0.62 + r * 0.4, z); rk.scale.y = 0.7; g.add(rk); });
      const weeds = []; [[-0.48, -0.15, 6, 0x3fa66b], [-0.32, -0.18, 5, 0x5fc27a], [0.3, -0.17, 7, 0x2e8f57], [0.5, -0.1, 5, 0x5fc27a], [-0.05, -0.2, 4, 0x3fa66b]].forEach(([x, z, n, c], wi) => { let par = g, y0 = 0.62; for (let k = 0; k < n; k++) { const s = new T.Group(); s.position.set(k ? 0 : x, k ? 0.09 : y0, k ? 0 : z); const leaf = new T.Mesh(new T.SphereGeometry(0.03, 8, 6), M(c)); leaf.scale.set(0.9, 1.8, 0.45); leaf.position.y = 0.045; s.add(leaf); par.add(s); weeds.push([s, wi, k]); par = s; } });
      const cas = new T.Group(); cas.position.set(-0.22, 0.61, -0.12); cas.add(box(0.2, 0.14, 0.1, 0xb8a6d9, [0, 0.07, 0])); [-0.1, 0.1].forEach(x => cas.add(cyl(0.04, 0.045, 0.22, 0xc9b8ea, [x, 0.11, 0], 10), cyl(0, 0.055, 0.08, 0xff8ab0, [x, 0.26, 0], 10))); cas.add(box(0.05, 0.07, 0.02, 0x4a3a6a, [0, 0.035, 0.05])); g.add(cas);
      const ch = new T.Group(); ch.position.set(0.18, 0.61, 0.08); ch.add(box(0.14, 0.07, 0.09, 0x8a5a33, [0, 0.035, 0]), box(0.145, 0.012, 0.095, 0xffc21a, [0, 0.07, 0])); for (let i = 0; i < 4; i++) ch.add(cyl(0.012, 0.012, 0.004, 0xffd54f, [-0.04 + i * 0.027, 0.074, 0.01], 8)); const chl = new T.Group(); chl.position.set(0, 0.075, -0.045); chl.add(box(0.145, 0.03, 0.095, 0x9a6a42, [0, 0.015, 0.045]), box(0.15, 0.008, 0.1, 0xffc21a, [0, 0.03, 0.045])); ch.add(chl); g.add(ch);
      const bub = []; for (let i = 0; i < 14; i++) { const b = new T.Mesh(new T.SphereGeometry(0.012 + (i % 3) * 0.004, 8, 6), new T.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, roughness: 0.1 })); g.add(b); bub.push({ m: b, ph: i / 14, src: i < 10 ? 0 : 1 }); } g.add(cyl(0.03, 0.035, 0.03, 0x666a77, [0.46, 0.63, -0.16], 10));
      const mkFish = (c, c2, sz, kind) => { const f = new T.Group(), b = sph(0.07 * sz, c, kind === 'tang' ? [1.4, 1.15, 0.5] : [1.5, 1, 0.6], [0, 0, 0], 14); f.add(b);
        if (kind === 'clown') [-0.03, 0.05].forEach(x => { const r = new T.Mesh(new T.TorusGeometry(0.06 * sz, 0.012 * sz, 6, 16), M(0xffffff)); r.rotation.y = Math.PI / 2; r.scale.set(1, 1, 0.7); r.position.x = x * sz; f.add(r); });
        const tail = new T.Group(); tail.position.x = -0.1 * sz; const tm = new T.Mesh(new T.ConeGeometry(0.055 * sz, (kind === 'gold' ? 0.16 : 0.1) * sz, 3), M(c2)); tm.rotation.z = Math.PI / 2; tm.scale.z = 0.25; tm.position.x = -0.04 * sz; tail.add(tm); f.add(tail);
        const dor = new T.Mesh(new T.ConeGeometry(0.03 * sz, 0.06 * sz, 3), M(c2)); dor.scale.z = 0.2; dor.position.set(-0.01, 0.07 * sz, 0); f.add(dor); [-1, 1].forEach(sd => { f.add(sph(0.016 * sz, 0xffffff, null, [0.065 * sz, 0.015 * sz, sd * 0.03 * sz], 8), sph(0.009 * sz, 0x111111, null, [0.075 * sz, 0.016 * sz, sd * 0.036 * sz], 6)); });
        g.add(f); return { f, tail, p: new T.Vector3(), v: new T.Vector3(), ph: Math.random() * 6 }; };
      const fish = [mkFish(0xff7a1a, 0xff7a1a, 1, 'clown'), mkFish(0x2f6fe0, 0xffd54f, 1.1, 'tang'), mkFish(0xffb300, 0xffd27a, 0.95, 'gold'), mkFish(0xb46cf0, 0xd9a6ff, 0.7, 'p'), mkFish(0xff6b9a, 0xffc0d6, 0.7, 'p')];
      fish.forEach((F, i) => { F.f.position.set(-0.32 + i * 0.16, 0.78 + (i % 3) * 0.12, (i % 2 ? 0.08 : -0.06)); F.f.rotation.y = i % 2 ? Math.PI : 0; });
      const flakes = []; for (let i = 0; i < 9; i++) { const m = box(0.02, 0.006, 0.02, [0xe0504a, 0xffc21a, 0x8a5a33][i % 3], [0, 0, 0]); m.visible = false; g.add(m); flakes.push(m); }
      let lt = 0, feed = 0, wasEx = false, chT = 0; g.userData.anim = t => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const u = g.userData, ex = u.ex > 0; if (ex) u.ex -= dt; if (u.poke > 0) u.poke -= dt;
        if ((ex && !wasEx) || (u.poke > 0.95 && feed <= 0)) { feed = 5; flakes.forEach(m => { m.visible = true; m.position.set((Math.random() - 0.5) * 0.8, 1.2 + Math.random() * 0.05, (Math.random() - 0.5) * 0.3); }); } wasEx = ex; if (feed > 0) feed -= dt;
        flakes.forEach((m, i) => { if (!m.visible) return; m.position.y = Math.max(0.64, m.position.y - dt * 0.07); m.rotation.y += dt * 2; m.position.x += Math.sin(t * 2 + i) * dt * 0.02; if (feed <= 0) m.visible = false; });
        fish.forEach((F, i) => { const sp = ex || feed > 0 ? 1.7 : 1, a = t * 0.35 * sp * (0.8 + i * 0.12) + F.ph; let tx = Math.sin(a) * 0.42, ty = 0.86 + Math.sin(a * 1.7 + i) * 0.16, tz = Math.cos(a * 1.3) * 0.13;
          if (feed > 0) { const fl = flakes.filter(m => m.visible).sort((p, q) => F.f.position.distanceTo(p.position) - F.f.position.distanceTo(q.position))[0]; if (fl) { tx = fl.position.x; ty = fl.position.y; tz = fl.position.z; if (F.f.position.distanceTo(fl.position) < 0.05) fl.visible = false; } }
          const tgt = new T.Vector3(Math.max(-0.48, Math.min(0.48, tx)), Math.max(0.68, Math.min(1.16, ty)), Math.max(-0.18, Math.min(0.18, tz))); F.v.lerp(tgt.sub(F.f.position).multiplyScalar(1.6 * sp), Math.min(1, dt * 3)); F.f.position.addScaledVector(F.v, dt);
          if (Math.abs(F.v.x) + Math.abs(F.v.z) > 0.01) F.f.rotation.y += angTo(F.f.rotation.y, Math.atan2(-F.v.z, F.v.x)) * Math.min(1, dt * 5); F.f.rotation.z = Math.max(-0.4, Math.min(0.4, F.v.y * 2)); F.tail.rotation.y = Math.sin(t * (8 + F.v.length() * 20) + F.ph) * 0.5; });
        weeds.forEach(([s, wi, k]) => { s.rotation.z = Math.sin(t * 1.3 + wi * 1.7 + k * 0.5) * 0.12; s.rotation.x = Math.sin(t * 1.1 + wi) * 0.06; });
        chT += dt; const open = (chT % 7) > 5.5; chl.rotation.x += ((open ? -0.9 : 0) - chl.rotation.x) * Math.min(1, dt * 6);
        bub.forEach(B => { const burst = B.src === 1; if (burst && !open) { B.m.visible = false; return; } B.m.visible = true; const k = (t * (burst ? 0.9 : 0.35) + B.ph) % 1, o = burst ? [0.18, 0.7, 0.08] : [0.46, 0.65, -0.16]; B.m.position.set(o[0] + Math.sin(k * 12 + B.ph * 9) * 0.015, o[1] + k * (1.18 - o[1]), o[2]); });
        lampM.emissiveIntensity = u.night ? 1.4 : 0.25; water.material.color.setHex(u.night ? 0x3aa0e0 : 0x4fb3e8); water.material.opacity = u.night ? 0.32 : 0.2; }; return g; },
    /* 沙發：圓角坐墊（寵物坐下會陷下去）、拉扣靠背、捲捲扶手、木腳、兩個抱枕（點一下會彈）、扶手上掛著毛線毯 */
    sofa() { const g = new T.Group(), c = 0x5aa2d8, d = 0x3f85bd, dk = 0x2f6ea8;
      g.add(rbox(1.76, 0.3, 0.84, 0.05, dk, [0, 0.26, 0]));
      const seats = [-0.41, 0.41].map(x => { const s = rbox(0.8, 0.18, 0.7, 0.07, c, [x, 0.49, 0.05]); s.userData.y0 = 0.49; g.add(s); return s; });
      [-0.41, 0.41].forEach(x => { const bk = new T.Group(); bk.position.set(x, 0.8, -0.3); bk.rotation.x = -0.12; bk.add(rbox(0.8, 0.52, 0.2, 0.08, d, [0, 0, 0])); [-0.2, 0, 0.2].forEach(bx => [-0.1, 0.12].forEach(by => bk.add(sph(0.022, 0x2a5f92, null, [bx, by, 0.1], 8)))); g.add(bk); });
      [-0.86, 0.86].forEach(x => { g.add(rbox(0.2, 0.36, 0.84, 0.05, d, [x, 0.5, 0])); const roll = cyl(0.13, 0.13, 0.86, d, [x, 0.7, 0], 20); roll.rotation.x = Math.PI / 2; g.add(roll); [-1, 1].forEach(sz => { const cap = cyl(0.135, 0.135, 0.02, 0x2a5f92, [x, 0.7, sz * 0.43], 20); cap.rotation.x = Math.PI / 2; g.add(cap); }); });
      [-0.78, 0.78].forEach(x => [-0.32, 0.32].forEach(z => g.add(cyl(0.045, 0.03, 0.14, 0x8a5a33, [x, 0.07, z], 10), cyl(0.033, 0.033, 0.02, 0xd9b07a, [x, 0.005, z], 10))));
      const pil = [[0.55, 0xffc21a, -0.3], [-0.55, 0xff8ab0, 0.3]].map(([x, cc, rz]) => { const p = new T.Group(); p.position.set(x, 0.72, -0.12); p.rotation.set(-0.35, 0, rz); const b = sph(0.17, cc, [1, 1, 0.42], [0, 0, 0], 18); const pip = new T.Mesh(new T.TorusGeometry(0.168, 0.012, 6, 28), M(0xfdfbf7)); pip.scale.set(1, 1, 1); p.add(b, pip, sph(0.03, 0xfdfbf7, [1, 1, 0.5], [0, 0, 0.07], 8)); g.add(p); return p; });
      const bl = new T.Group(); [0, 1, 2, 3, 4].forEach(i => { bl.add(box(0.36, 0.025, 0.1, i % 2 ? 0xfdfbf7 : 0xe0504a, [0, 0.845, -0.2 + i * 0.1])); bl.add(box(0.025, 0.4, 0.1, i % 2 ? 0xfdfbf7 : 0xe0504a, [-0.17, 0.645, -0.2 + i * 0.1])); }); for (let i = 0; i < 9; i++) bl.add(cyl(0.006, 0.006, 0.06, 0xe0504a, [-0.17, 0.42, -0.24 + i * 0.06], 4)); bl.position.x = -0.86; g.add(bl);
      let lt = 0; g.userData.anim = t => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const u = g.userData; if (u.poke > 0) u.poke -= dt; seats.forEach((s, i) => { const k = u.sit && i === (u.side || 0) ? 0.75 : 1; s.scale.y += (k - s.scale.y) * Math.min(1, dt * 8); s.position.y = s.userData.y0 - (1 - s.scale.y) * 0.09; });
        pil.forEach((p, i) => { const b = u.poke > 0 ? Math.abs(Math.sin(u.poke * 9 + i)) * 0.12 * u.poke : 0; p.position.y = 0.72 + b; }); }; return g; },
    /* 聖誕燈串：兩根紅白螺旋拐杖糖柱子、柱頂蝴蝶結、垂下來的松枝花圈加大顆復古燈泡（有燈座）；平常輪流慢慢亮，晚上更亮，點一下彩虹追逐閃 */
    xlights() { const g = new T.Group(), W = 1.25, H = 1.5, bulbs = [], cols = [0xff4d4d, 0xffc21a, 0x3fd06b, 0x4fa8ff, 0xff7ad9];
      const cane = sd => { const c = new T.Group(); const pts = []; for (let i = 0; i <= 20; i++) pts.push(new T.Vector3(0, i / 20 * H, 0)); for (let i = 1; i <= 10; i++) { const a = i / 10 * Math.PI; pts.push(new T.Vector3(-sd * (0.14 - Math.cos(a) * 0.14), H + Math.sin(a) * 0.16, 0)); } const curve = new T.CatmullRomCurve3(pts);
        c.add(new T.Mesh(new T.TubeGeometry(curve, 90, 0.06, 12, false), M(0xfdfbf7))); for (let k = 0; k < 3; k++) { const hp = []; for (let i = 0; i <= 200; i++) { const u = i / 200, p = curve.getPointAt(u), tg = curve.getTangentAt(u), nrm = new T.Vector3(0, 0, 1).cross(tg).normalize(), bn = tg.clone().cross(nrm).normalize(), a = u * 34 + k * 2.09; hp.push(p.clone().addScaledVector(nrm, Math.cos(a) * 0.058).addScaledVector(bn, Math.sin(a) * 0.058)); } c.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(hp), 300, 0.018, 5, false), M(0xe0393e))); }
        c.position.x = sd * W; c.children.forEach(m => m.castShadow = true); const bw = new T.Group(); bw.position.set(sd * W, H - 0.12, 0.06); bw.add(sph(0.07, 0xe0393e, [1.4, 0.9, 0.5], [-0.07, 0, 0], 10), sph(0.07, 0xe0393e, [1.4, 0.9, 0.5], [0.07, 0, 0], 10), sph(0.03, 0xb02428, null, [0, 0, 0.02], 8)); [-1, 1].forEach(s2 => { const tl = box(0.035, 0.16, 0.01, 0xe0393e, [s2 * 0.04, -0.1, 0]); tl.rotation.z = s2 * 0.3; bw.add(tl); }); g.add(c, bw); };
      cane(-1); cane(1); g.add(sph(0.16, 0xfdfbf7, [1.3, 0.4, 1], [-W, 0.02, 0], 14), sph(0.16, 0xfdfbf7, [1.3, 0.4, 1], [W, 0.02, 0], 14));
      const yAt = x => H - 0.1 - 0.42 * (1 - Math.pow(x / W, 2)); const pts = []; for (let i = 0; i <= 30; i++) { const x = -W + 2 * W * i / 30; pts.push(new T.Vector3(x, yAt(x), 0)); } g.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 60, 0.04, 8), M(0x1f6a33)));
      for (let i = 0; i < 46; i++) { const x = -W + 0.08 + (2 * W - 0.16) * i / 45, a = i * 2.4, n = new T.Mesh(new T.ConeGeometry(0.035, 0.12, 4), M(i % 2 ? 0x2a8442 : 0x1f6a33)); n.position.set(x, yAt(x) + Math.cos(a) * 0.04, Math.sin(a) * 0.04); n.rotation.set(Math.sin(a) * 1.2, 0, Math.cos(a) * 1.2); g.add(n); }
      for (let i = 1; i < 12; i++) { const x = -W + (2 * W) * i / 12, y = yAt(x), c = cols[i % cols.length]; const bg = new T.Group(); bg.position.set(x, y - 0.06, 0.02); bg.rotation.z = Math.sin(i * 1.7) * 0.25;
        bg.add(cyl(0.032, 0.036, 0.06, 0x2e7d3e, [0, -0.02, 0], 10)); const pts2 = []; for (let k = 0; k <= 8; k++) { const u = k / 8; pts2.push(new T.Vector2(Math.sin(u * Math.PI) * 0.06 * (1 - u * 0.35) + (k === 0 ? 0.03 : 0), -u * 0.17)); } const m = new T.Mesh(new T.LatheGeometry(pts2, 14), new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.6, roughness: 0.25, transparent: true, opacity: 0.92 })); m.position.y = -0.05; bg.add(m); g.add(bg); bulbs.push({ m, bg }); }
      const halo = []; bulbs.forEach(B => { const s = new T.Sprite(new T.SpriteMaterial({ map: glowTex('rgba(255,255,255,0.9)', 'rgba(255,255,255,0)'), transparent: true, depthWrite: false, blending: T.AdditiveBlending, color: B.m.material.color, opacity: 0 })); s.scale.setScalar(0.32); s.position.y = -0.14; B.bg.add(s); halo.push(s); });
      let lt = 0; g.userData.anim = t => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const u = g.userData, ex = u.ex > 0 || u.poke > 0; if (u.ex > 0) u.ex -= dt; if (u.poke > 0) u.poke -= dt; const night = u.night;
        bulbs.forEach((B, i) => { let k; if (ex) { const ph = (t * 10 - i) % bulbs.length; k = Math.max(0, 1 - Math.abs(ph < 0 ? ph + bulbs.length : ph) / 2.5); B.m.material.emissive.setHSL(((t * 0.4 + i / bulbs.length) % 1), 1, 0.55); } else { k = 0.55 + 0.45 * Math.sin(t * 1.6 + i * 1.3); B.m.material.emissive.copy(B.m.material.color); } B.m.material.emissiveIntensity = (night ? 0.6 : 0.25) + k * (night ? 2.0 : 1.0); halo[i].material.opacity = night ? 0.25 + k * 0.6 : ex ? k * 0.4 : 0; B.bg.rotation.z = Math.sin(i * 1.7) * 0.25 + (ex ? Math.sin(t * 9 + i) * 0.12 : Math.sin(t * 1.2 + i) * 0.03); }); }; return g; },
    /* 禮物堆：三個圓角禮物盒（點點、條紋、素色加金邊），緞帶加立體蝴蝶結和小卡片；點一下蓋子彈開，冒出星星和彩色紙花 */
    xgifts() { const g = new T.Group(), lids = [], pops = []; const conf = [];
      [[-0.32, 0, 0.5, 0.45, 0xe0393e, 0xffc21a, 'dot'], [0.3, 0.05, 0.42, 0.38, 0x2f9a5a, 0xfdfbf7, 'stripe'], [0, -0.35, 0.36, 0.6, 0x3d7fe0, 0xffc21a, 'plain']].forEach(([x, z, w, h, c, rb, pat], gi) => {
        const bx = new T.Group(); bx.position.set(x, 0, z); bx.rotation.y = gi * 0.35 - 0.3; g.add(bx); bx.add(rbox(w, h, w, 0.03, c, [0, h / 2, 0]));
        if (pat === 'dot') for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) [[0, w / 2 + 0.002], [w / 2 + 0.002, 0]].forEach(([fx, fz], f) => { const d = new T.Mesh(new T.CircleGeometry(0.03, 12), M(0xfdfbf7)); const o = (i - 1.5) * w * 0.22; d.position.set(fx ? fx : o, 0.08 + j * h * 0.3, fz ? fz : o); d.rotation.y = f ? Math.PI / 2 : 0; bx.add(d); });
        if (pat === 'stripe') for (let i = 0; i < 4; i++) { const st = box(w + 0.006, 0.035, w + 0.006, 0xfdfbf7, [0, 0.07 + i * h * 0.24, 0]); bx.add(st); }
        bx.add(box(w + 0.012, h - 0.01, 0.07, rb, [0, h / 2, 0]), box(0.07, h - 0.01, w + 0.012, rb, [0, h / 2, 0]));
        const lid = new T.Group(); lid.position.set(0, h, 0); lid.add(rbox(w + 0.06, 0.09, w + 0.06, 0.03, c, [0, 0.045, 0]), box(w + 0.07, 0.092, 0.075, rb, [0, 0.045, 0]), box(0.075, 0.092, w + 0.07, rb, [0, 0.045, 0]));
        [-1, 1].forEach(sd => { const lp = new T.Mesh(new T.TorusGeometry(0.07, 0.025, 8, 16), M(rb)); lp.scale.set(1.2, 1, 0.6); lp.position.set(sd * 0.075, 0.15, 0); lp.rotation.z = sd * 0.5; lid.add(lp); const tl = box(0.05, 0.012, 0.14, rb, [sd * 0.04, 0.095, 0.08]); tl.rotation.y = sd * 0.5; lid.add(tl); }); lid.add(sph(0.035, rb, null, [0, 0.13, 0], 10));
        if (gi === 0) { const tag = new T.Group(); tag.position.set(w / 2 + 0.03, 0.02, w / 2 - 0.05); tag.rotation.y = 0.8; tag.add(rbox(0.1, 0.07, 0.008, 0.01, 0xfff3d4, [0, -0.06, 0]), cyl(0.004, 0.004, 0.06, 0xffc21a, [0, -0.01, 0], 4)); lid.add(tag); }
        lid.userData.y = h; bx.add(lid); lids.push(lid);
        const sh = new T.Shape(); for (let k = 0; k < 10; k++) { const a = Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 0.035 : 0.085; k ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, Math.sin(a) * r); } const star = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.008, bevelSegments: 1 }), new T.MeshStandardMaterial({ color: 0xffd54f, emissive: 0xffb300, emissiveIntensity: 0.8, metalness: 0.4, roughness: 0.3 })); star.position.y = h * 0.6; star.visible = false; bx.add(star); pops.push({ star, h }); });
      const CC = [0xff4d4d, 0xffc21a, 0x3fd06b, 0x4fa8ff, 0xff7ad9, 0xfdfbf7]; for (let i = 0; i < 30; i++) { const m = new T.Mesh(new T.PlaneGeometry(0.035, 0.02), new T.MeshStandardMaterial({ color: CC[i % 6], side: T.DoubleSide })); m.visible = false; g.add(m); conf.push({ m, v: new T.Vector3(), life: 0 }); }
      let lt = 0, was = false; g.userData.anim = t => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const u = g.userData, ex = u.ex > 0 || u.poke > 0; if (u.ex > 0) u.ex -= dt; if (u.poke > 0) u.poke -= dt;
        if (ex && !was) conf.forEach((q, i) => { const L = lids[i % 3], p = L.parent.position; q.m.position.set(p.x, L.userData.y + 0.1, p.z); q.v.set((Math.random() - 0.5) * 1.4, 1.6 + Math.random() * 1.2, (Math.random() - 0.5) * 1.4); q.life = 1.6 + Math.random() * 0.6; q.m.visible = true; }); was = ex;
        lids.forEach((l, i) => { const k = ex ? Math.max(0, Math.sin(Math.min(Math.PI / 2, (t * 6 + i)))) : 0; const up = ex ? 0.28 + Math.sin(t * 6 + i * 2) * 0.05 : 0; l.position.y += ((l.userData.y + up) - l.position.y) * Math.min(1, dt * 10); l.rotation.z += ((ex ? Math.sin(t * 7 + i) * 0.35 : 0) - l.rotation.z) * Math.min(1, dt * 8); const P = pops[i]; P.star.visible = ex || P.star.position.y > P.h * 0.62; P.star.position.y += ((ex ? P.h + 0.35 : P.h * 0.6) - P.star.position.y) * Math.min(1, dt * 6); P.star.rotation.y = t * 3; });
        conf.forEach(q => { if (q.life <= 0) return; q.life -= dt; q.v.y -= 3.2 * dt; q.v.multiplyScalar(1 - dt * 0.8); q.m.position.addScaledVector(q.v, dt); q.m.rotation.x += dt * 8; q.m.rotation.y += dt * 6; if (q.m.position.y < 0.01) { q.m.position.y = 0.01; q.v.set(0, 0, 0); } if (q.life <= 0) q.m.visible = false; }); }; return g; },
    /* 聖誕音樂盒：雕花木盒、金色包角、打開的蓋子裡有鏡子、轉盤上一棵小聖誕樹，旁邊有小火車繞著樹跑；轉的時候發條把手會轉、飄出音符 */
    xmusic() { const g = new T.Group(), WD = 0x8a3a2a, Gd = 0xffc21a; g.add(rbox(0.72, 0.36, 0.52, 0.03, WD, [0, 0.2, 0]), rbox(0.76, 0.04, 0.56, 0.015, Gd, [0, 0.02, 0]), rbox(0.74, 0.03, 0.54, 0.012, Gd, [0, 0.38, 0]));
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => g.add(box(0.05, 0.36, 0.05, Gd, [sx * 0.355, 0.2, sz * 0.255])));
      const pnl = rbox(0.5, 0.22, 0.012, 0.03, 0xa84a36, [0, 0.2, 0.262]); g.add(pnl); for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2, lf = sph(0.035, Gd, [1.6, 0.7, 0.3], [Math.cos(a) * 0.08, 0.2 + Math.sin(a) * 0.06, 0.27], 8); lf.rotation.z = a; g.add(lf); } g.add(sph(0.03, 0xe0393e, [1, 1, 0.5], [0, 0.2, 0.275], 10));
      const lid = new T.Group(); lid.position.set(0, 0.395, -0.27); lid.rotation.x = -1.95; lid.add(rbox(0.74, 0.04, 0.54, 0.015, WD, [0, 0.02, 0.27]), rbox(0.5, 0.012, 0.34, 0.02, Gd, [0, -0.002, 0.27])); const mir = new T.Mesh(new T.PlaneGeometry(0.44, 0.3), new T.MeshStandardMaterial({ color: 0xcfe6f7, emissive: 0x9fc8e8, emissiveIntensity: 0.35, metalness: 0.1, roughness: 0.15 })); mir.rotation.x = Math.PI / 2; mir.position.set(0, -0.01, 0.27); lid.add(mir); g.add(lid);
      const crank = new T.Group(); crank.position.set(0.37, 0.22, 0); crank.add(cyl(0.022, 0.022, 0.08, Gd, [0.04, 0, 0], 8)); crank.children[0].rotation.z = Math.PI / 2; crank.add(box(0.025, 0.18, 0.025, Gd, [0.08, 0.08, 0]), cyl(0.03, 0.03, 0.06, 0xfdfbf7, [0.11, 0.17, 0], 10)); crank.children[2].rotation.z = Math.PI / 2; g.add(crank);
      const plat = new T.Group(); plat.position.y = 0.4; g.add(plat); plat.add(cyl(0.22, 0.22, 0.03, 0xfdfbf7, [0, 0.015, 0], 28)); const trk = new T.Mesh(new T.TorusGeometry(0.17, 0.006, 4, 40), M(0x8a8f99)); trk.rotation.x = Math.PI / 2; trk.position.y = 0.034; plat.add(trk);
      const tr = new T.Group(); tr.position.y = 0.03; plat.add(tr); tr.add(cyl(0.02, 0.025, 0.05, 0x7a4b2a, [0, 0.025, 0], 8)); [[0.11, 0.13, 0.1], [0.085, 0.11, 0.19], [0.06, 0.1, 0.27]].forEach(([r, h, y]) => { const c = new T.Mesh(new T.ConeGeometry(r, h, 14), new T.MeshStandardMaterial({ color: 0x2a8442, flatShading: true })); c.position.y = y; c.castShadow = true; tr.add(c); });
      const tb = []; for (let i = 0; i < 9; i++) { const a = i * 2.4, y = 0.08 + (i % 3) * 0.08, r = 0.09 - (i % 3) * 0.025, c = [0xe0393e, 0xffc21a, 0x4fa8ff][i % 3]; const m = new T.Mesh(new T.SphereGeometry(0.012, 6, 5), new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.3 })); m.position.set(Math.sin(a) * r, y, Math.cos(a) * r); tr.add(m); tb.push(m); } const tst = sph(0.022, Gd, null, [0, 0.335, 0], 8); tst.material = new T.MeshStandardMaterial({ color: Gd, emissive: Gd, emissiveIntensity: 0.6 }); tr.add(tst);
      const trn = new T.Group(); plat.add(trn); const loco = new T.Group(); loco.position.set(0.17, 0.05, 0); loco.add(rbox(0.035, 0.03, 0.07, 0.008, 0xe0393e, [0, 0, 0]), cyl(0.008, 0.008, 0.025, 0x2b2b33, [0, 0.025, 0.02], 6)); trn.add(loco); [-0.5, -1.0].forEach((a, i) => { const car = rbox(0.032, 0.025, 0.055, 0.008, [0x3d7fe0, 0xffc21a][i], [Math.cos(a) * 0.17, 0.047, Math.sin(a) * 0.17]); car.rotation.y = -a; trn.add(car); });
      const notes = []; for (let i = 0; i < 6; i++) { const n = new T.Group(); const nm = new T.MeshStandardMaterial({ color: [0xffc21a, 0xff6b9a, 0x4fa8ff][i % 3], emissive: [0xffc21a, 0xff6b9a, 0x4fa8ff][i % 3], emissiveIntensity: 0.5, transparent: true, opacity: 0 }); const hd = new T.Mesh(new T.SphereGeometry(0.028, 10, 8), nm); hd.scale.set(1.2, 0.85, 0.6); const st = new T.Mesh(new T.CylinderGeometry(0.005, 0.005, 0.1, 5), nm); st.position.set(0.028, 0.05, 0); n.add(hd, st); if (i % 2) { const fl = new T.Mesh(new T.BoxGeometry(0.035, 0.012, 0.008), nm); fl.position.set(0.045, 0.09, 0); fl.rotation.z = -0.5; n.add(fl); } g.add(n); notes.push({ n, nm, life: 0 }); }
      let lt = 0, acc = 0, rot = 0; g.userData.anim = t => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const u = g.userData, on = u.ex > 0; if (on) u.ex -= dt; if (on) { rot += dt * 1.6; crank.rotation.x -= dt * 4; } plat.rotation.y = rot; trn.rotation.y = -rot * 2.2; tb.forEach((m, i) => m.material.emissiveIntensity = on ? (Math.sin(t * 6 + i) > 0 ? 1.4 : 0.2) : 0.3); lid.rotation.x = -1.95 + (on ? Math.sin(t * 2) * 0.02 : 0);
        acc += dt; if (on && acc > 0.45) { acc = 0; const q = notes.find(q => q.life <= 0); if (q) { q.life = 2.2; q.n.position.set((Math.random() - 0.5) * 0.3, 0.75, (Math.random() - 0.5) * 0.2); } } notes.forEach(q => { if (q.life <= 0) { q.nm.opacity = 0; return; } q.life -= dt; const k = 1 - q.life / 2.2; q.n.position.y += dt * 0.25; q.n.position.x += Math.sin(t * 3 + q.life * 4) * dt * 0.08; q.n.rotation.z = Math.sin(t * 4 + q.life) * 0.3; q.nm.opacity = Math.min(1, k * 4) * (1 - k); }); }; return g; },
    tent() { // 小木屋形狀的帳篷：前面門簾綁開，寵物可以走進去睡；裡面夠高，長大了也躺得下
      const g = new T.Group(), W = 1.1, H1 = 0.95, H2 = 1.75, D = 0.85, col = 0xf08a24, col2 = 0xffc078;
      const cloth = c => new T.MeshStandardMaterial({ color: c, roughness: 0.9, side: T.DoubleSide });
      const quad = (a, b, c2, d, c) => { const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute([...a, ...b, ...c2, ...d], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]); geo.computeVertexNormals(); const m = new T.Mesh(geo, cloth(c)); m.castShadow = true; m.receiveShadow = true; return m; };
      [-1, 1].forEach(sd => { g.add(quad([sd * W, 0, -D], [sd * W, 0, D], [sd * W, H1, D], [sd * W, H1, -D], col2)); g.add(quad([sd * W, H1, -D], [sd * W, H1, D], [0, H2, D], [0, H2, -D], col)); });
      const back = new T.Shape(); back.moveTo(-W, 0); back.lineTo(W, 0); back.lineTo(W, H1); back.lineTo(0, H2); back.lineTo(-W, H1); back.closePath(); const bk = new T.Mesh(new T.ShapeGeometry(back), cloth(col2)); bk.position.z = -D; bk.castShadow = true; g.add(bk);
      const top = new T.Shape(); top.moveTo(-W, H1); top.lineTo(0, H2); top.lineTo(W, H1); top.lineTo(W * 0.62, H1); top.lineTo(0, H2 - 0.32); top.lineTo(-W * 0.62, H1); top.closePath(); const fr = new T.Mesh(new T.ShapeGeometry(top), cloth(col)); fr.position.z = D; g.add(fr);
      [-1, 1].forEach(sd => { const f = new T.Mesh(new T.CylinderGeometry(0.16, 0.3, H1, 10, 1, true), cloth(col)); f.position.set(sd * (W - 0.18), H1 / 2, D + 0.02); f.scale.z = 0.35; f.castShadow = true; g.add(f, cyl(0.035, 0.035, 0.34, 0xffc21a, [sd * (W - 0.18), H1 * 0.55, D + 0.08], 8)); });
      const mat = box(W * 1.9, 0.04, D * 1.9, 0x8fc6e8, [0, 0.02, 0]); mat.receiveShadow = true; g.add(mat, cyl(0.06, 0.06, 0.18, 0x9e7a52, [0, 0.11, -0.2], 8));
      const pil = sph(0.3, 0xffffff, [1.3, 0.45, 0.9], [0, 0.12, -0.45], 14); g.add(pil);
      g.add(cyl(0.02, 0.02, 0.45, 0x5b4a3a, [0, H2 + 0.2, D], 6), box(0.3, 0.18, 0.02, 0xffc21a, [0.16, H2 + 0.33, D], 6)); return g; },
    /* 聖誕樹：五層有鋸齒邊的枝葉、金色緞帶繞圈、亮晶晶的彩球、會閃的小燈串、立體星星、樹下的紅色樹裙和三個小禮物。點一下會閃爍、星星轉圈；晚上小燈自己亮 */
    xtree() { const g = new T.Group(), rnd = (i => () => (i = (i * 16807) % 2147483647) / 2147483647)(7);
      const skirt = new T.Mesh(new T.CylinderGeometry(0.95, 1.0, 0.04, 40), M(0xc62f36)); skirt.position.y = 0.02; skirt.receiveShadow = true; g.add(skirt);
      const rim = new T.Mesh(new T.TorusGeometry(0.98, 0.045, 8, 48), M(0xfdfbf7)); rim.rotation.x = Math.PI / 2; rim.position.y = 0.04; g.add(rim);
      g.add(cyl(0.11, 0.14, 0.42, 0x7a4b2a, [0, 0.24, 0], 12));
      const fol = new T.Group(); g.add(fol);
      const TIERS = [[0.98, 0.78, 0.62], [0.82, 0.7, 0.98], [0.66, 0.62, 1.32], [0.5, 0.54, 1.62], [0.34, 0.46, 1.88]], GR = [0x1d6a32, 0x22763a, 0x1b632f, 0x278040, 0x207037];
      TIERS.forEach(([r, h, y], k) => { const geo = new T.ConeGeometry(r, h, 18, 3, true), pos = geo.attributes.position, v = new T.Vector3();
        for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); const rr = Math.hypot(v.x, v.z); if (rr > 1e-4) { const a = Math.atan2(v.z, v.x), bottom = v.y < -h / 2 + 1e-3; const j = 1 + (rnd() - 0.5) * 0.08; let x = v.x * j, z = v.z * j, yy = v.y; if (bottom) { const sc = Math.cos(a * 9); yy -= 0.06 + Math.max(0, sc) * 0.07; x *= 1 + Math.max(0, sc) * 0.07; z *= 1 + Math.max(0, sc) * 0.07; } pos.setXYZ(i, x, yy, z); } }
        geo.computeVertexNormals(); const c = new T.Mesh(geo, new T.MeshStandardMaterial({ color: GR[k], roughness: 0.9, flatShading: true })); c.position.y = y; c.castShadow = true; fol.add(c);
        const under = new T.Mesh(new T.CircleGeometry(r * 0.96, 18), M(0x1f5a2b)); under.rotation.x = Math.PI / 2; under.position.y = y - h / 2 - 0.05; fol.add(under); });
      const surf = (y, a, out) => { let r = 0; for (const [tr, th, ty] of TIERS) { const b = ty - th / 2, t = ty + th / 2; if (y >= b && y <= t) r = Math.max(r, tr * (t - y) / th); } return new T.Vector3(Math.cos(a) * (r + out), y, Math.sin(a) * (r + out)); };
      const pts = []; for (let i = 0; i <= 160; i++) { const f = i / 160; pts.push(surf(0.42 + f * 1.62, f * Math.PI * 2 * 3.2, 0.035)); }
      const tinsel = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 320, 0.022, 6, false), new T.MeshStandardMaterial({ color: 0xffcf4a, metalness: 0.7, roughness: 0.3, emissive: 0x6a4a00, emissiveIntensity: 0.25 })); fol.add(tinsel);
      const BC = [0xe0393e, 0xffc21a, 0x3d7fe0, 0xd9dde6, 0xb03ad0], orn = [];
      for (let i = 0; i < 26; i++) { const y = 0.42 + (1 - Math.sqrt(rnd())) * 1.5, a = i * 2.39996 + rnd() * 0.4, c = BC[i % BC.length], rr = 0.055 + rnd() * 0.03, pp = surf(y, a, rr * 0.6);
        const b = new T.Mesh(new T.SphereGeometry(rr, 14, 10), new T.MeshStandardMaterial({ color: c, metalness: 0.55, roughness: 0.22, emissive: c, emissiveIntensity: 0.05 })); b.position.copy(pp); b.castShadow = true; fol.add(b);
        const cap = new T.Mesh(new T.CylinderGeometry(rr * 0.35, rr * 0.35, rr * 0.35, 8), M(0xd8c27a)); cap.position.set(pp.x, pp.y + rr * 0.95, pp.z); fol.add(cap); orn.push(b); }
      const bulbs = []; const LC = [0xffd27a, 0xff6b6b, 0x7ad7ff, 0xa8ff8a, 0xffa3e0];
      for (let i = 0; i < 44; i++) { const f = i / 44, y = 0.4 + f * 1.62, a = -f * Math.PI * 2 * 3.6 + 1.3, c = LC[i % LC.length]; const m = new T.Mesh(new T.SphereGeometry(0.026, 8, 6), new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.15 })); m.position.copy(surf(y, a, 0.03)); m.userData.ph = rnd() * 6.28; fol.add(m); bulbs.push(m); }
      const shp = new T.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.075 : 0.19; i ? shp.lineTo(Math.cos(a) * r, Math.sin(a) * r) : shp.moveTo(Math.cos(a) * r, Math.sin(a) * r); } shp.closePath();
      const sg = new T.ExtrudeGeometry(shp, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 2 }); sg.center();
      const st = new T.Mesh(sg, new T.MeshStandardMaterial({ color: 0xffd54f, metalness: 0.6, roughness: 0.25, emissive: 0xffb300, emissiveIntensity: 0.5 })); st.position.y = 2.28; st.castShadow = true; g.add(st);
      const halo = new T.Sprite(new T.SpriteMaterial({ map: glowTex('rgba(255,220,120,0.85)', 'rgba(255,200,80,0)'), transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0.35 })); halo.scale.setScalar(0.9); halo.position.y = 2.28; g.add(halo);
      [[0.55, 0.32, 0xe0393e, 0xffd54f, 0.26], [-0.5, 0.42, 0x3d7fe0, 0xfdfbf7, 0.22], [0.1, 0.72, 0x2fa35a, 0xe0393e, 0.2]].forEach(([x, z, c, rb, w]) => { const gb = new T.Group(); gb.add(box(w, w * 0.85, w, c, [0, w * 0.43, 0]), box(w + 0.005, w * 0.85 + 0.005, w * 0.18, rb, [0, w * 0.43, 0]), box(w * 0.18, w * 0.85 + 0.005, w + 0.005, rb, [0, w * 0.43, 0]));
        [-1, 1].forEach(sd => { const bw = new T.Mesh(new T.TorusGeometry(w * 0.16, w * 0.05, 6, 12), M(rb)); bw.position.set(sd * w * 0.13, w * 0.9, 0); bw.rotation.y = sd * 0.5; gb.add(bw); }); gb.position.set(x, 0.04, z); gb.rotation.y = x * 2; g.add(gb); });
      let lt = 0; g.userData.anim = t => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const on = g.userData.ex > 0, nt = g.userData.night; if (on) g.userData.ex -= dt;
        bulbs.forEach((b, i) => { b.material.emissiveIntensity = on ? (Math.sin(t * 7 + b.userData.ph) > 0 ? 2.2 : 0.3) : nt ? 1.1 + Math.sin(t * 2 + b.userData.ph) * 0.5 : 0.35 + Math.sin(t * 1.5 + b.userData.ph) * 0.15; });
        orn.forEach((o, i) => { o.material.emissiveIntensity = on ? (Math.sin(t * 5 + i) > 0.3 ? 0.6 : 0.05) : 0.05; });
        st.material.emissiveIntensity = on ? 1.5 + Math.sin(t * 8) * 0.4 : nt ? 1.1 : 0.5; halo.material.opacity = on ? 0.9 : nt ? 0.75 : 0.3; st.rotation.y = on ? t * 3 : Math.sin(t * 0.6) * 0.35;
        fol.rotation.z = on ? Math.sin(t * 25) * 0.025 * Math.min(1, g.userData.ex) : 0; }; return g; }
  };
  // 每種寵物自己的家（面向 +z，門口在前面）
  /* 寵物的家（每種寵物一個造型）：重做成精緻版，各有自己會動的小東西；晚上窗戶或小燈會亮；點一下也會有反應 */
  const glowS = (c1, c2, sc) => { const s = new T.Sprite(new T.SpriteMaterial({ map: glowTex(c1, c2), transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0 })); s.scale.setScalar(sc); return s; };
  const barkTex = () => ctex(64, 64, (x, w, h) => { x.fillStyle = '#8a5a36'; x.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { x.fillStyle = ['#7a4e2e', '#9c6a42', '#6b4428'][i % 3]; x.fillRect((i * 37) % w, (i * 13) % h, 2 + (i % 3), 18 + (i % 5) * 6); } }, 2, 2);
  const lanternOn = (g, parts) => { let lt = 0; return (t, extra) => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const u = g.userData; if (u.poke > 0) u.poke -= dt; const on = u.night || u.poke > 0; parts.forEach(([m, k]) => { if (m.isSprite) m.material.opacity += ((on ? k : 0) - m.material.opacity) * 0.1; else m.material.emissiveIntensity += ((on ? k : 0.05) - m.material.emissiveIntensity) * 0.1; }); extra && extra(dt, u); }; };
  const HOME = {
    dog() { /* 狗屋：紅色木板牆、一片片的屋瓦、拱門加門框、門上骨頭裝飾、門口小燈、旁邊一碗狗糧 */ const g = new T.Group(); const wall = ctex(64, 64, (x, w, h) => { for (let i = 0; i < h; i += 8) { x.fillStyle = i % 16 ? '#c0533a' : '#b04a33'; x.fillRect(0, i, w, 8); x.fillStyle = '#8f3a28'; x.fillRect(0, i + 7, w, 1); } }, 1, 2);
      g.add(box(1.3, 0.95, 1.2, 0xc0533a, [0, 0.48, 0])); g.children[0].material = new T.MeshStandardMaterial({ map: wall, roughness: 0.85 }); const gab = new T.Shape(); gab.moveTo(-0.65, 0); gab.lineTo(0, 0.48); gab.lineTo(0.65, 0); gab.closePath(); [-1, 1].forEach(sd => { const m = new T.Mesh(new T.ShapeGeometry(gab), new T.MeshStandardMaterial({ map: wall, side: T.DoubleSide })); m.position.set(0, 0.95, sd * 0.6); g.add(m); });
      [-1, 1].forEach(s => { for (let r = 0; r < 4; r++) for (let k = 0; k < 7; k++) { const sh = rbox(0.22, 0.04, 0.2, 0.015, r % 2 ? 0x6b4a2e : 0x7a5434, [0, 0, 0]); const t = 0.12 + r * 0.19; sh.position.set(s * (0.72 - t * 0.85), 0.92 + t * 0.6 + 0.04, -0.6 + k * 0.2 + (r % 2) * 0.1); sh.rotation.z = -s * 0.62; if (Math.abs(sh.position.z) < 0.72) g.add(sh); } });
      g.add(rbox(0.14, 0.06, 1.36, 0.02, 0x5b3d24, [0, 1.42, 0])); const dr = new T.Shape(); dr.moveTo(-0.3, 0); dr.lineTo(-0.3, 0.42); dr.absarc(0, 0.42, 0.3, Math.PI, 0, true); dr.lineTo(0.3, 0); dr.closePath(); const door = new T.Mesh(new T.ShapeGeometry(dr), M(0x2a1a10)); door.position.set(0, 0, 0.605); g.add(door);
      const fr = []; for (let i = 0; i <= 20; i++) { const a = Math.PI - i / 20 * Math.PI; fr.push([Math.cos(a) * 0.33, 0.42 + Math.sin(a) * 0.33, 0.62]); } g.add(tube([[-0.33, 0, 0.62], ...fr, [0.33, 0, 0.62]], 0.03, 0xfdfbf7));
      const bone = new T.Group(); bone.position.set(0, 0.9, 0.64); bone.add(cyl(0.035, 0.035, 0.26, 0xfdfbf7, [0, 0, 0], 10)); bone.children[0].rotation.z = Math.PI / 2; [-1, 1].forEach(sd => [-1, 1].forEach(sy => bone.add(sph(0.045, 0xfdfbf7, null, [sd * 0.14, sy * 0.035, 0], 10)))); g.add(bone);
      const LM = new T.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffd27a, emissiveIntensity: 0.05 }); const lp = new T.Group(); lp.position.set(0.5, 0.7, 0.66); lp.add(box(0.03, 0.12, 0.03, 0x2b2b33, [0, 0.06, -0.03]), cyl(0.06, 0.05, 0.12, 0x2b2b33, [0, -0.03, 0.02], 8), new T.Mesh(new T.SphereGeometry(0.045, 12, 8), LM)); lp.children[2].position.set(0, -0.04, 0.02); const hl = glowS('rgba(255,214,120,0.9)', 'rgba(255,190,90,0)', 0.6); hl.position.set(0, -0.04, 0.05); lp.add(hl); g.add(lp);
      const bw = new T.Group(); bw.position.set(-0.85, 0, 0.55); bw.add(cyl(0.18, 0.14, 0.1, 0xe0504a, [0, 0.05, 0], 20)); for (let i = 0; i < 10; i++) bw.add(sph(0.03, 0xa0622f, null, [(i % 4 - 1.5) * 0.06, 0.1 + (i > 6 ? 0.02 : 0), (Math.floor(i / 4) - 1) * 0.06], 6)); g.add(bw);
      g.userData.anim = lanternOn(g, [[LM, 1.6], [hl, 0.8]]); return g; },
    cat() { /* 貓跳台：麻繩纏的柱子、地毯面的平台、有圓洞的小貓屋、吊床，還有一隻用繩子吊著會晃的玩具老鼠 */ const g = new T.Group(); const rope = ctex(16, 64, (x, w, h) => { for (let i = 0; i < h; i += 4) { x.fillStyle = i % 8 ? '#d9c7a3' : '#c4b08a'; x.fillRect(0, i, w, 4); } }, 1, 6); const RM = new T.MeshStandardMaterial({ map: rope, roughness: 1 }), CM = new T.MeshStandardMaterial({ color: 0x9a6fd6, roughness: 1 }), CM2 = new T.MeshStandardMaterial({ color: 0xb48ae8, roughness: 1 });
      const post = (x, z, h, y0) => { const m = new T.Mesh(new T.CylinderGeometry(0.11, 0.11, h, 16), RM); m.position.set(x, y0 + h / 2, z); m.castShadow = true; g.add(m); };
      g.add(rbox(1.4, 0.1, 1.1, 0.04, 0x9a6fd6, [0, 0.05, 0])); g.children[0].material = CM; post(0, -0.15, 1.7, 0.1); post(0.45, 0.15, 0.9, 0.1); post(-0.45, 0.15, 0.55, 0.1);
      [[0.45, 1.05, 0.15, 0.48], [0, 1.82, -0.15, 0.55]].forEach(([x, y, z, r]) => { const p = cyl(r, r, 0.08, 0x9a6fd6, [x, y, z], 28); p.material = CM; g.add(p); const rim = new T.Mesh(new T.TorusGeometry(r, 0.05, 8, 28), CM2); rim.rotation.x = Math.PI / 2; rim.position.set(x, y + 0.05, z); g.add(rim); });
      const cave = rbox(0.6, 0.48, 0.55, 0.12, 0xb48ae8, [-0.45, 0.89, 0.15]); cave.material = CM2; g.add(cave); const hole = cyl(0.15, 0.15, 0.02, 0x3a2a55, [-0.45, 0.87, 0.43], 20); hole.rotation.x = Math.PI / 2; g.add(hole);
      const ham = new T.Mesh(new T.SphereGeometry(0.32, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new T.MeshStandardMaterial({ color: 0xf6d3a8, side: T.DoubleSide })); ham.scale.y = 0.35; ham.position.set(0.45, 0.55, 0.15); g.add(ham); [[0.2, 0.35], [0.7, 0.35]].forEach(([x]) => { const s = cyl(0.008, 0.008, 0.45, 0x888888, [x, 0.8, 0.15], 4); g.add(s); });
      const toy = new T.Group(); toy.position.set(0.3, 1.78, 0.25); toy.add(cyl(0.006, 0.006, 0.45, 0xfdfbf7, [0, -0.22, 0], 4)); const mouse = new T.Group(); mouse.position.y = -0.48; mouse.add(sph(0.07, 0xa8a8b0, [1, 0.8, 1.4], [0, 0, 0], 10), sph(0.03, 0xffb3c6, null, [-0.04, 0.04, -0.06], 6), sph(0.03, 0xffb3c6, null, [0.04, 0.04, -0.06], 6), sph(0.012, 0x2b2b33, null, [0, 0, 0.1], 5)); const tl = cyl(0.006, 0.006, 0.18, 0xffb3c6, [0, 0, -0.17], 4); tl.rotation.x = Math.PI / 2 - 0.3; mouse.add(tl); toy.add(mouse); g.add(toy);
      let lt = 0; g.userData.anim = t => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const u = g.userData; if (u.poke > 0) u.poke -= dt; const a = u.poke > 0 ? 0.6 * u.poke : 0.12; toy.rotation.z = Math.sin(t * 2.4) * a; toy.rotation.x = Math.sin(t * 1.7) * a * 0.6; mouse.rotation.y = t * 0.8; }; return g; },
    rabbit() { /* 兔子小屋：奶油色木屋、斜斜的綠屋頂、圓門、會亮的小窗、門口小菜園（紅蘿蔔葉子會擺）、一堆乾草 */ const g = new T.Group(); g.add(rbox(1.3, 0.85, 1.0, 0.04, 0xf3e1c0, [0, 0.43, 0])); [-0.55, 0.55].forEach(x => g.add(box(0.06, 0.85, 1.02, 0xc9a77a, [x, 0.43, 0]))); g.add(box(1.32, 0.06, 1.02, 0xc9a77a, [0, 0.03, 0]));
      [-1, 1].forEach(s => { for (let r = 0; r < 3; r++) { const sh = rbox(0.78, 0.05, 1.2, 0.02, r % 2 ? 0x6f9f59 : 0x7fb069, [0, 0, 0]); sh.position.set(s * (0.4 - r * 0.12), 0.9 + r * 0.12 + 0.05, 0); sh.rotation.z = -s * 0.45; g.add(sh); } });
      const d = cyl(0.26, 0.26, 0.05, 0x5b3d2a, [0, 0.36, 0.51], 24); d.rotation.x = Math.PI / 2; g.add(d); const dk = sph(0.025, 0xffc21a, null, [0.12, 0.36, 0.55], 8); g.add(dk);
      const WM = new T.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffd27a, emissiveIntensity: 0.05 }); [-0.42, 0.42].forEach(x => { const w = new T.Mesh(new T.PlaneGeometry(0.22, 0.22), WM); w.position.set(x, 0.55, 0.505); g.add(w, box(0.26, 0.025, 0.02, 0x8a5a36, [x, 0.55, 0.512]), box(0.025, 0.26, 0.02, 0x8a5a36, [x, 0.55, 0.512]), box(0.3, 0.03, 0.06, 0x8a5a36, [x, 0.42, 0.52])); });
      const gw = glowS('rgba(255,214,120,0.8)', 'rgba(255,190,90,0)', 1.4); gw.position.set(0, 0.55, 0.6); g.add(gw); g.add(rbox(0.7, 0.06, 0.34, 0.02, 0x7a5434, [0.2, 0.03, 0.82]));
      const leaves = []; for (let i = 0; i < 4; i++) { const x = -0.05 + i * 0.16, cr = new T.Group(); cr.position.set(x, 0.06, 0.82); const c = new T.Mesh(new T.ConeGeometry(0.035, 0.12, 10), M(0xf08a24)); c.rotation.x = Math.PI; c.position.y = 0.02; cr.add(c); const lf = new T.Group(); lf.position.y = 0.08; [-0.3, 0, 0.3].forEach(a => { const l = sph(0.025, 0x4caf50, [0.5, 1.8, 0.5], [Math.sin(a) * 0.03, 0.04, 0], 6); l.rotation.z = -a; lf.add(l); }); cr.add(lf); g.add(cr); leaves.push(lf); }
      const hay = new T.Group(); hay.position.set(-0.85, 0, 0.3); for (let i = 0; i < 24; i++) { const s = cyl(0.006, 0.006, 0.22, i % 2 ? 0xe8c96a : 0xd9b552, [(Math.random() - 0.5) * 0.25, 0.06 + Math.random() * 0.1, (Math.random() - 0.5) * 0.25], 3); s.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3); hay.add(s); } hay.add(sph(0.16, 0xe0c060, [1.3, 0.6, 1.1], [0, 0.06, 0], 10)); g.add(hay);
      g.userData.anim = lanternOn(g, [[WM, 1.3], [gw, 0.6]]); const base = g.userData.anim; g.userData.anim = t => { base(t); leaves.forEach((l, i) => l.rotation.z = Math.sin(t * 2 + i) * (g.userData.poke > 0 ? 0.4 : 0.1)); }; return g; },
    panda() { /* 竹屋：一根根有竹節的竹子圍成一圈、頂端有竹葉、三層茅草屋頂、門口一盆竹筍和小燈籠 */ const g = new T.Group(); const BM = new T.MeshStandardMaterial({ color: 0x6fbf4a, roughness: 0.6 }), BM2 = new T.MeshStandardMaterial({ color: 0x5aa83a, roughness: 0.6 }), NM = M(0x4a8a2a); const tops = [];
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.32) continue; const x = Math.sin(a) * 0.7, z = Math.cos(a) * 0.7 - 0.2, h = 1.1 + (i % 3) * 0.06, st = new T.Mesh(new T.CylinderGeometry(0.075, 0.08, h, 10), i % 2 ? BM : BM2); st.position.set(x, h / 2, z); st.castShadow = true; g.add(st); for (let k = 1; k < 4; k++) { const n = new T.Mesh(new T.TorusGeometry(0.08, 0.012, 4, 12), NM); n.rotation.x = Math.PI / 2; n.position.set(x, k * h / 4, z); g.add(n); } }
      [[1.15, 0.5, 1.2], [0.95, 0.42, 1.5], [0.7, 0.4, 1.78]].forEach(([r, h, y], i) => { const rf = new T.Mesh(new T.ConeGeometry(r, h, 20, 1, true), new T.MeshStandardMaterial({ color: [0x3f8f2f, 0x4a9a37, 0x3a8429][i], roughness: 0.9, side: T.DoubleSide, flatShading: true })); rf.position.set(0, y, -0.2); rf.castShadow = true; g.add(rf); for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2, f = cyl(0.008, 0.004, 0.12, 0x2f7a22, [Math.sin(a) * r * 0.98, y - h / 2 - 0.04, Math.cos(a) * r * 0.98 - 0.2], 3); g.add(f); } });
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.3, lf = new T.Group(); lf.position.set(Math.sin(a) * 0.5, 2.05, Math.cos(a) * 0.5 - 0.2); [-0.5, 0.5, 0].forEach(r => { const l = sph(0.035, 0x5fae3e, [0.6, 0.15, 3], [0, 0, 0.09], 6); l.rotation.y = r; lf.add(l); }); lf.rotation.y = a; g.add(lf); tops.push(lf); }
      const pot = new T.Group(); pot.position.set(0.7, 0, 0.6); pot.add(cyl(0.14, 0.11, 0.16, 0xc4673d, [0, 0.08, 0], 14)); [-0.04, 0.05].forEach((x, i) => { const sh = new T.Mesh(new T.ConeGeometry(0.04, 0.22 + i * 0.05, 8), M(0xd9c27a)); sh.position.set(x, 0.24 + i * 0.02, 0); pot.add(sh); }); g.add(pot);
      const LM = new T.MeshStandardMaterial({ color: 0xff5a4a, emissive: 0xff3a20, emissiveIntensity: 0.05 }); const lan = new T.Group(); lan.position.set(-0.42, 1.0, 0.52); lan.add(cyl(0.004, 0.004, 0.14, 0x2b2b33, [0, 0.13, 0], 4), sph(0.09, 0xff5a4a, [1, 0.85, 1], [0, 0, 0], 12), cyl(0.05, 0.05, 0.02, 0xffc21a, [0, 0.075, 0], 10), cyl(0.05, 0.05, 0.02, 0xffc21a, [0, -0.075, 0], 10)); lan.children[1].material = LM; const lg = glowS('rgba(255,120,80,0.9)', 'rgba(255,80,40,0)', 0.7); lan.add(lg); g.add(lan);
      const base = lanternOn(g, [[LM, 1.4], [lg, 0.8]]); g.userData.anim = t => { base(t); tops.forEach((l, i) => l.rotation.z = Math.sin(t * 1.4 + i) * (g.userData.poke > 0 ? 0.3 : 0.08)); lan.rotation.z = Math.sin(t * 1.2) * 0.08; }; return g; },
    fox() { /* 樹洞：有樹皮紋路和年輪的大樹幹、上面長青苔、旁邊紅白點點的香菇；晚上有螢火蟲飛來飛去 */ const g = new T.Group(); const log = new T.Mesh(new T.CylinderGeometry(0.62, 0.66, 1.7, 28), new T.MeshStandardMaterial({ map: barkTex(), roughness: 1 })); log.rotation.x = Math.PI / 2; log.position.set(0, 0.62, -0.1); log.castShadow = true; g.add(log);
      const rings = ctex(64, 64, (x, w, h) => { x.fillStyle = '#e2c49a'; x.fillRect(0, 0, w, h); for (let r = 30; r > 0; r -= 5) { x.strokeStyle = r % 10 ? '#c9a676' : '#b8925f'; x.lineWidth = 1.5; x.beginPath(); x.arc(32, 32, r, 0, 7); x.stroke(); } }); const back = new T.Mesh(new T.CircleGeometry(0.64, 28), new T.MeshStandardMaterial({ map: rings })); back.position.set(0, 0.62, -0.951); back.rotation.y = Math.PI; g.add(back);
      const hole = cyl(0.42, 0.42, 0.04, 0x2d1d12, [0, 0.58, 0.77], 24); hole.rotation.x = Math.PI / 2; g.add(hole); const ring = new T.Mesh(new T.TorusGeometry(0.52, 0.07, 10, 28), new T.MeshStandardMaterial({ map: rings })); ring.position.set(0, 0.62, 0.76); g.add(ring);
      for (let i = 0; i < 14; i++) { const a = -0.9 + i * 0.13, m = sph(0.09 + (i % 3) * 0.03, i % 2 ? 0x5f9a3a : 0x6fae45, [1.4, 0.5, 1], [Math.sin(a) * 0.62, 0.62 + Math.cos(a) * 0.62, -0.6 + (i * 0.37) % 1.2], 8); g.add(m); }
      [[0.75, 0.35, 1], [-0.78, 0.5, 0.8], [0.62, 0.62, 0.6]].forEach(([x, z, s]) => { g.add(cyl(0.05 * s, 0.06 * s, 0.18 * s, 0xf4ecd8, [x, 0.09 * s, z], 10)); const cap = new T.Mesh(new T.SphereGeometry(0.13 * s, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), M(0xd8323a)); cap.position.set(x, 0.17 * s, z); g.add(cap); for (let k = 0; k < 5; k++) { const a = k * 1.3; g.add(sph(0.018 * s, 0xffffff, [1, 0.5, 1], [x + Math.cos(a) * 0.07 * s, 0.17 * s + 0.08 * s, z + Math.sin(a) * 0.07 * s], 5)); } });
      const flies = []; for (let i = 0; i < 6; i++) { const s = glowS('rgba(220,255,140,1)', 'rgba(180,255,90,0)', 0.14); g.add(s); flies.push({ s, ph: i * 1.7 }); }
      let lt = 0; g.userData.anim = t => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const u = g.userData; if (u.poke > 0) u.poke -= dt; const on = u.night || u.poke > 0; flies.forEach(f => { const a = t * 0.5 + f.ph; f.s.position.set(Math.sin(a) * 1.0, 0.6 + Math.sin(a * 2.3) * 0.4 + 0.4, Math.cos(a * 0.8) * 0.9 + 0.2); f.s.material.opacity = on ? Math.max(0, Math.sin(t * 3 + f.ph)) * 0.9 : 0; }); }; return g; },
    penguin() { /* 冰屋：一塊塊冰磚的半球、門口隧道、旁邊雪堆和一條小魚；晚上門裡透出藍光，雪花慢慢飄 */ const g = new T.Group(); const ice = ctex(128, 64, (x, w, h) => { x.fillStyle = '#f4fbff'; x.fillRect(0, 0, w, h); x.strokeStyle = '#bcd8ea'; x.lineWidth = 2; for (let r = 0; r < 4; r++) { x.beginPath(); x.moveTo(0, r * 16); x.lineTo(w, r * 16); x.stroke(); for (let c = 0; c < 8; c++) { const xx = c * 16 + (r % 2) * 8; x.beginPath(); x.moveTo(xx, r * 16); x.lineTo(xx, r * 16 + 16); x.stroke(); } } }, 3, 1);
      const dome = new T.Mesh(new T.SphereGeometry(0.95, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2), new T.MeshStandardMaterial({ map: ice, roughness: 0.4 })); dome.castShadow = true; g.add(dome);
      const tun = new T.Mesh(new T.CylinderGeometry(0.4, 0.4, 0.6, 24, 1, true), new T.MeshStandardMaterial({ map: ice, roughness: 0.4, side: T.DoubleSide })); tun.rotation.x = Math.PI / 2; tun.position.set(0, 0, 0.85); g.add(tun); const arch = new T.Mesh(new T.TorusGeometry(0.4, 0.04, 8, 24, Math.PI), M(0xe2f1fb)); arch.position.set(0, 0, 1.15); g.add(arch);
      const DM = new T.MeshStandardMaterial({ color: 0x2a4a63, emissive: 0x4fa8ff, emissiveIntensity: 0.05 }); const d = new T.Mesh(new T.CircleGeometry(0.3, 24, 0, Math.PI), DM); d.position.set(0, 0.0, 1.16); g.add(d); const gw = glowS('rgba(120,200,255,0.9)', 'rgba(80,160,255,0)', 1.2); gw.position.set(0, 0.2, 1.2); g.add(gw);
      [[0.95, 0.6, 0.28], [-1.0, 0.4, 0.22], [0.6, -0.8, 0.2]].forEach(([x, z, r]) => g.add(sph(r, 0xffffff, [1.3, 0.5, 1], [x, 0.03, z], 12))); const fish = new T.Group(); fish.position.set(-0.75, 0.06, 0.75); fish.add(sph(0.08, 0x8fb3d9, [1.6, 0.7, 0.5], [0, 0, 0], 10)); const ft = new T.Mesh(new T.ConeGeometry(0.06, 0.1, 3), M(0x8fb3d9)); ft.rotation.z = Math.PI / 2; ft.scale.z = 0.3; ft.position.x = -0.16; fish.add(ft); fish.rotation.y = 0.6; g.add(fish);
      const flakes = []; for (let i = 0; i < 14; i++) { const m = new T.Mesh(new T.SphereGeometry(0.022, 6, 4), new T.MeshBasicMaterial({ color: 0xffffff })); g.add(m); flakes.push({ m, x: (Math.random() - 0.5) * 2.4, z: (Math.random() - 0.5) * 2.0, ph: Math.random() }); }
      const base = lanternOn(g, [[DM, 1.2], [gw, 0.7]]); g.userData.anim = t => { base(t); flakes.forEach(f => { const k = (t * 0.12 + f.ph) % 1; f.m.position.set(f.x + Math.sin(t + f.ph * 9) * 0.06, 2.2 - k * 2.2, f.z); }); }; return g; },
    bear() { /* 熊洞：凹凸的石頭山洞、洞口黑黑的、旁邊蜂蜜罐（蜂蜜滴下來）、幾隻小蜜蜂繞著飛 */ const g = new T.Group(); const geo = new T.IcosahedronGeometry(1, 3), ps = geo.attributes.position; for (let i = 0; i < ps.count; i++) { const v = new T.Vector3().fromBufferAttribute(ps, i), n = 1 + Math.sin(v.x * 7) * 0.05 + Math.cos(v.z * 6 + v.y * 4) * 0.05; v.multiplyScalar(n); if (v.y < 0) v.y = 0; ps.setXYZ(i, v.x * 0.95, v.y * 0.95, v.z * 0.85); } geo.computeVertexNormals();
      const rock = new T.Mesh(geo, new T.MeshStandardMaterial({ color: 0x9a9488, roughness: 0.95, flatShading: true })); rock.castShadow = true; g.add(rock); [[0.75, 0.2, 0.55, 0.28], [-0.85, 0.15, 0.45, 0.22], [0.2, 0.9, -0.3, 0.3]].forEach(([x, y, z, r]) => { const m = new T.Mesh(new T.DodecahedronGeometry(r), new T.MeshStandardMaterial({ color: 0x8a8478, flatShading: true })); m.position.set(x, y, z); g.add(m); });
      const mouth = sph(0.42, 0x2b2620, [1, 1.2, 0.4], [0, 0.42, 0.72], 18); g.add(mouth); for (let i = 0; i < 8; i++) g.add(sph(0.05, 0x6fae45, [1.4, 0.6, 1], [Math.sin(i) * 0.9, 0.82 + (i % 3) * 0.06, Math.cos(i * 1.3) * 0.5], 6));
      const hp = new T.Group(); hp.position.set(0.95, 0, 0.9); hp.add(sph(0.16, 0xe0a63a, [1, 1.05, 1], [0, 0.16, 0], 16), cyl(0.11, 0.11, 0.05, 0xc98a1f, [0, 0.32, 0], 14), cyl(0.12, 0.12, 0.03, 0xffffff, [0, 0.36, 0], 14)); const hm = new T.MeshStandardMaterial({ color: 0xffb81a, roughness: 0.15, emissive: 0x6a3a00, emissiveIntensity: 0.3 }); const drip = new T.Mesh(new T.SphereGeometry(0.03, 8, 6), hm); drip.scale.y = 1.6; drip.position.set(0.1, 0.3, 0.08); hp.add(drip); const run = new T.Mesh(new T.CylinderGeometry(0.02, 0.025, 0.12, 6), hm); run.position.set(0.1, 0.28, 0.09); hp.add(run); g.add(hp);
      const bees = []; for (let i = 0; i < 3; i++) { const b = new T.Group(); b.add(sph(0.04, 0xffc21a, [1.4, 1, 1], [0, 0, 0], 8), sph(0.035, 0x2b2620, [0.4, 1.02, 1.02], [0, 0, 0], 8)); const wings = []; [-1, 1].forEach(sd => { const w = new T.Mesh(new T.CircleGeometry(0.035, 8), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, side: T.DoubleSide })); w.position.set(0, 0.035, sd * 0.03); w.rotation.x = Math.PI / 2; b.add(w); wings.push(w); }); b.userData.w = wings; g.add(b); bees.push(b); }
      let lt = 0; g.userData.anim = t => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const u = g.userData; if (u.poke > 0) u.poke -= dt; const sp = u.poke > 0 ? 3 : 1; bees.forEach((b, i) => { const a = t * 1.6 * sp + i * 2.1; b.position.set(0.95 + Math.cos(a) * (0.35 + i * 0.08), 0.55 + Math.sin(a * 2) * 0.12, 0.9 + Math.sin(a) * (0.3 + i * 0.06)); b.rotation.y = -a; b.userData.w.forEach((w, k) => w.rotation.y = Math.sin(t * 60) * 0.6 * (k ? 1 : -1)); }); const k = (t * 0.4) % 1; drip.position.y = 0.3 - k * 0.28; drip.visible = k < 0.9; }; return g; },
    koala() { /* 尤加利樹：有樹皮紋的樹幹、往外伸的樹枝、一串串細長的葉子（會擺），樹下掛著小吊床 */ const g = new T.Group(); const BT = new T.MeshStandardMaterial({ map: (() => { const t = barkTex(); return t; })(), color: 0xcbb7a0, roughness: 1 }); const trunk = new T.Mesh(new T.CylinderGeometry(0.2, 0.32, 1.8, 14), BT); trunk.position.y = 0.9; trunk.castShadow = true; g.add(trunk);
      [[0.42, 1.35, 0, -0.9, 0.9], [-0.4, 1.5, 0.1, 0.8, 0.7], [0.1, 1.6, -0.35, 0, 0.6]].forEach(([x, y, z, rz, l]) => { const b = new T.Mesh(new T.CylinderGeometry(0.06, 0.1, l, 8), BT); b.position.set(x, y, z); b.rotation.set(z ? -0.8 : 0, 0, rz); g.add(b); });
      const clusters = []; [[0, 2.0, 0, 0.62], [0.65, 1.7, 0.1, 0.42], [-0.6, 1.85, 0.1, 0.45], [0.1, 1.9, 0.45, 0.4], [0.1, 1.85, -0.5, 0.38]].forEach(([x, y, z, r]) => { const c = new T.Group(); c.position.set(x, y, z); c.add(sph(r * 0.8, 0x6fa57a, [1, 0.75, 1], [0, 0, 0], 14)); for (let i = 0; i < 26; i++) { const a = i * 2.4, e = (i / 26) * 2 - 1, lf = sph(0.035, i % 3 ? 0x7fb58a : 0x9cc9a4, [0.5, 0.25, 2.4], [Math.cos(a) * r * Math.sqrt(1 - e * e), e * r * 0.75, Math.sin(a) * r * Math.sqrt(1 - e * e)], 5); lf.lookAt(lf.position.clone().multiplyScalar(3)); lf.rotateX(1.1); c.add(lf); } g.add(c); clusters.push(c); });
      const ham = new T.Mesh(new T.SphereGeometry(0.4, 20, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new T.MeshStandardMaterial({ color: 0xf2c14e, side: T.DoubleSide })); ham.scale.set(1, 0.3, 0.55); ham.position.set(0, 0.42, 0.6); g.add(ham); [-0.38, 0.38].forEach(x => { const r = cyl(0.008, 0.008, 0.6, 0x8a6a4c, [x * 0.9, 0.68, 0.5], 4); r.rotation.x = -0.4; g.add(r); });
      let lt = 0; g.userData.anim = t => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const u = g.userData; if (u.poke > 0) u.poke -= dt; const a = u.poke > 0 ? 0.12 * u.poke : 0.025; clusters.forEach((c, i) => { c.rotation.z = Math.sin(t * (u.poke > 0 ? 18 : 1.3) + i) * a; c.rotation.x = Math.cos(t * 1.1 + i) * a * 0.6; }); ham.rotation.x = Math.sin(t * 1.2) * 0.08; }; return g; }
  };
  const HOME_NAME = { dog: '狗屋', cat: '貓跳台', rabbit: '兔子窩', panda: '竹子屋', fox: '樹洞', penguin: '冰屋', bear: '熊熊洞穴', koala: '尤加利樹' };
  const glowTx = {};
  function glowTex(a, b) { const k = a + b; if (glowTx[k]) return glowTx[k]; const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, a); gr.addColorStop(1, b); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); return glowTx[k] = new T.CanvasTexture(c); }
  function makeFurn(id, kind) {
    const NEW = FURN2[id]; if (NEW) { const g = NEW(); g.userData.kind = id; g.userData.slots = []; return g; }
    if (id === 'home') { const g = (HOME[kind] || HOME.dog)(); g.userData.kind = 'home'; g.userData.slots = []; return g; }
    const g = new T.Group(); g.userData.kind = id;
    if (id === 'shelf') { /* 展示櫃：圓角木頭、頂上有裝飾線條、背板有條紋、每層下面有小燈條（晚上亮、點一下閃），頂上放盆小植物和幾本書 */
      g.add(rbox(1.5, 1.72, 0.07, 0.02, WOOD2, [0, 0.86, -0.24]), rbox(0.08, 1.72, 0.52, 0.02, WOOD, [-0.71, 0.86, 0]), rbox(0.08, 1.72, 0.52, 0.02, WOOD, [0.71, 0.86, 0]));
      [0.04, 0.6, 1.16, 1.7].forEach(y => g.add(rbox(1.5, 0.07, 0.52, 0.02, WOOD, [0, y, 0]))); g.add(rbox(1.6, 0.06, 0.58, 0.02, WOOD2, [0, 1.77, 0.01]), rbox(1.46, 0.1, 0.03, 0.01, WOOD2, [0, 0.09, 0.255]));
      for (let i = 0; i < 7; i++) g.add(box(0.08, 1.55, 0.005, 0xf3d9a8, [-0.6 + i * 0.2, 0.88, -0.2]));
      const leds = []; [0.555, 1.115].forEach(y => { const m = new T.Mesh(new T.BoxGeometry(1.34, 0.012, 0.02), new T.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffd27a, emissiveIntensity: 0.1 })); m.position.set(0, y, 0.2); g.add(m); leds.push(m); });
      const pot = new T.Group(); pot.position.set(0.48, 1.74, 0.02); pot.add(cyl(0.08, 0.06, 0.12, 0xd9774a, [0, 0.06, 0], 14)); [0, 1, 2, 3].forEach(i => { const l = sph(0.06, 0x4fae5b, [0.7, 1.4, 0.4], [Math.sin(i * 1.6) * 0.05, 0.18, Math.cos(i * 1.6) * 0.05], 10); l.rotation.set(Math.cos(i * 1.6) * 0.4, 0, -Math.sin(i * 1.6) * 0.4); pot.add(l); }); g.add(pot);
      [[-0.55, 0xe0504a, 0.24], [-0.49, 0x3d8fe0, 0.28], [-0.43, 0xffc21a, 0.22], [-0.33, 0x5fd36a, 0.26]].forEach(([x, c, h], i) => { const bk = rbox(0.05, h, 0.18, 0.008, c, [x, 1.73 + h / 2, 0]); if (i === 3) bk.rotation.z = 0.3; g.add(bk); });
      g.userData.slots = [[-0.42, 0.64], [0.02, 0.64], [0.44, 0.64], [-0.42, 1.2], [0.02, 1.2], [0.44, 1.2]];
      let lt = 0; g.userData.anim = t => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const u = g.userData; if (u.poke > 0) u.poke -= dt; leds.forEach((m, i) => m.material.emissiveIntensity = u.poke > 0 ? (Math.sin(t * 12 + i * 2) > 0 ? 1.6 : 0.2) : u.night ? 1.1 : 0.1); };
    }
    if (id === 'box') { /* 玩具箱：圓角紅箱子、黃色包邊、兩側把手、前面貼星星和愛心；點一下蓋子啪啪開合、冒出小星星 */
      const c1 = 0xe0504a, c2 = 0xffc21a;
      g.add(rbox(1.0, 0.06, 0.66, 0.02, c1, [0, 0.03, 0]), rbox(1.0, 0.56, 0.06, 0.02, c1, [0, 0.28, 0.3]), rbox(1.0, 0.56, 0.06, 0.02, c1, [0, 0.28, -0.3]), rbox(0.06, 0.56, 0.66, 0.02, c1, [-0.47, 0.28, 0]), rbox(0.06, 0.56, 0.66, 0.02, c1, [0.47, 0.28, 0]));
      g.add(rbox(1.03, 0.08, 0.69, 0.03, c2, [0, 0.52, 0]), rbox(1.03, 0.08, 0.69, 0.03, c2, [0, 0.1, 0])); [-1, 1].forEach(sd => { const h = new T.Mesh(new T.TorusGeometry(0.07, 0.018, 6, 14, Math.PI), M(c2)); h.position.set(sd * 0.51, 0.36, 0); h.rotation.y = Math.PI / 2; g.add(h); });
      const st = new T.Shape(); for (let k = 0; k < 10; k++) { const a = Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 0.045 : 0.1; k ? st.lineTo(Math.cos(a) * r, Math.sin(a) * r) : st.moveTo(Math.cos(a) * r, Math.sin(a) * r); } const s1 = new T.Mesh(new T.ShapeGeometry(st), M(c2)); s1.position.set(-0.22, 0.3, 0.335); g.add(s1); const hs = new T.Shape(); hs.moveTo(0, -0.07); hs.bezierCurveTo(-0.11, 0.0, -0.06, 0.09, 0, 0.04); hs.bezierCurveTo(0.06, 0.09, 0.11, 0.0, 0, -0.07); const h1 = new T.Mesh(new T.ShapeGeometry(hs), M(0xfdfbf7)); h1.position.set(0.22, 0.3, 0.335); g.add(h1);
      const lp = new T.Group(); lp.position.set(0, 0.57, -0.33); lp.add(rbox(1.05, 0.07, 0.7, 0.03, 0x3d8fe0, [0, 0, 0.35]), rbox(0.3, 0.03, 0.08, 0.015, c2, [0, 0.04, 0.6])); lp.rotation.x = -1.95; g.add(lp);
      const sp = []; for (let i = 0; i < 6; i++) { const m = new T.Sprite(new T.SpriteMaterial({ map: glowTex('rgba(255,240,150,1)', 'rgba(255,220,120,0)'), transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0 })); m.scale.setScalar(0.18); g.add(m); sp.push({ m, life: 0 }); }
      g.userData.slots = [[-0.28, -0.04], [0.28, -0.04], [0, 0.16]];
      let lt = 0, was = false; g.userData.anim = t => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const u = g.userData; if (u.poke > 0) u.poke -= dt; const on = u.poke > 0; lp.rotation.x = -1.95 + (on ? Math.abs(Math.sin(t * 9)) * 1.2 * Math.min(1, u.poke) : 0);
        if (on && !was) sp.forEach((q, i) => { q.life = 1 + i * 0.1; q.m.position.set((Math.random() - 0.5) * 0.6, 0.55, (Math.random() - 0.5) * 0.3); }); was = on; sp.forEach(q => { if (q.life <= 0) { q.m.material.opacity = 0; return; } q.life -= dt; q.m.position.y += dt * 0.6; q.m.material.opacity = Math.min(1, q.life); }); };
    }
    if (id === 'bed') { /* 小床：蓬蓬的一圈枕邊、星星圖案床墊、小毯子、骨頭小枕頭，旁邊有月亮小夜燈（晚上或寵物睡覺時會亮） */
      g.add(cyl(0.8, 0.84, 0.12, 0x7a5ce0, [0, 0.06, 0], 40)); for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, b = sph(0.2, 0x9c80f5, [1.15, 1, 1], [Math.cos(a) * 0.66, 0.2, Math.sin(a) * 0.66], 16); b.rotation.y = -a; g.add(b); }
      const pip = new T.Mesh(new T.TorusGeometry(0.66, 0.025, 8, 48), M(0xfdfbf7)); pip.rotation.x = Math.PI / 2; pip.position.y = 0.36; g.add(pip);
      g.add(sph(0.6, 0xffd6e6, [1, 0.22, 1], [0, 0.16, 0], 30)); for (let i = 0; i < 7; i++) { const a = i * 2.4, r = 0.15 + (i % 3) * 0.13; const s = new T.Shape(); for (let k = 0; k < 10; k++) { const aa = Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? 0.018 : 0.042; k ? s.lineTo(Math.cos(aa) * rr, Math.sin(aa) * rr) : s.moveTo(Math.cos(aa) * rr, Math.sin(aa) * rr); } const st = new T.Mesh(new T.ShapeGeometry(s), M(0xffe07a)); st.rotation.x = -Math.PI / 2; st.position.set(Math.cos(a) * r, 0.295 - r * r * 0.12, Math.sin(a) * r); g.add(st); }
      const bt = new T.Group(); bt.position.set(-0.28, 0.33, -0.36); bt.rotation.y = 0.35; bt.add(cyl(0.05, 0.05, 0.3, 0xfdfbf7, [0, 0, 0], 12)); bt.children[0].rotation.z = Math.PI / 2; [-1, 1].forEach(sd => [-1, 1].forEach(sz => bt.add(sph(0.055, 0xfdfbf7, null, [sd * 0.16, 0, sz * 0.04], 10)))); g.add(bt);
      const bl = new T.Group(); bl.position.set(0.34, 0.3, 0.3); bl.rotation.y = -0.6; [0, 1, 2].forEach(i => bl.add(rbox(0.36, 0.03 - i * 0.002, 0.11, 0.012, i % 2 ? 0xfdfbf7 : 0x7fb6ff, [0, i * 0.026, -0.11 + i * 0.11]))); g.add(bl);
      const nl = new T.Group(); nl.position.set(0.95, 0, -0.45); nl.add(cyl(0.1, 0.12, 0.05, 0xd9b07a, [0, 0.025, 0], 16)); const ms = new T.Shape(); ms.absarc(0, 0, 0.13, Math.PI * 0.3, Math.PI * 1.7, false); ms.absarc(0.06, 0, 0.1, Math.PI * 1.55, Math.PI * 0.45, true); const moonM = new T.MeshStandardMaterial({ color: 0xffe9a8, emissive: 0xffd27a, emissiveIntensity: 0.15 }); const moon = new T.Mesh(new T.ExtrudeGeometry(ms, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.01, bevelSegments: 2 }), moonM); moon.position.set(0, 0.2, 0); moon.rotation.z = -0.3; nl.add(moon);
      const halo = new T.Sprite(new T.SpriteMaterial({ map: glowTex('rgba(255,225,140,0.9)', 'rgba(255,210,120,0)'), transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0 })); halo.scale.setScalar(0.7); halo.position.y = 0.2; nl.add(halo); g.add(nl);
      g.userData.anim = t => { const u = g.userData, on = u.sleep || u.night; moonM.emissiveIntensity += ((on ? 1.1 : 0.15) - moonM.emissiveIntensity) * 0.05; halo.material.opacity = Math.max(0, (moonM.emissiveIntensity - 0.15) * 0.8) * (0.9 + Math.sin(t * 1.5) * 0.1); moon.rotation.z = -0.3 + (u.sleep ? Math.sin(t * 0.8) * 0.06 : 0); };
    }
    if (id === 'rug') { /* 地毯：手編的圓形編織地毯，一圈一圈不同顏色，外圈有流蘇 */
      const RC = [0xe8875f, 0xf6d3a8, 0xc96a4a, 0xf9e2c2, 0x8fb8a0, 0xe8875f, 0xf6d3a8, 0xc96a4a];
      g.add(cyl(1.55, 1.55, 0.015, 0xf8d8b8, [0, 0.008, 0], 48)); for (let i = 0; i < 9; i++) { const r = 0.16 + i * 0.17, m = new T.Mesh(new T.TorusGeometry(r, 0.075, 6, 56), M(RC[i % RC.length])); m.rotation.x = Math.PI / 2; m.scale.z = 0.35; m.position.y = 0.022; m.receiveShadow = true; g.add(m); } g.add(cyl(0.16, 0.16, 0.03, 0xe89a7a, [0, 0.016, 0], 20));
      for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2, f = box(0.025, 0.01, 0.14, 0xfbe6cf, [Math.cos(a) * 1.68, 0.008, Math.sin(a) * 1.68]); f.rotation.y = -a + Math.PI / 2; g.add(f); }
      g.children.forEach(m => { m.castShadow = false; m.receiveShadow = true; });
    }
    if (id === 'plant') { /* 盆栽：赤陶花盆加盆緣和小盤子、泥土，龜背芋形狀的葉子（有缺口和葉脈）長在莖上；點一下葉子會晃 */
      g.add(cyl(0.24, 0.17, 0.38, 0xd9774a, [0, 0.21, 0], 28), cyl(0.27, 0.26, 0.07, 0xc4673d, [0, 0.4, 0], 28), cyl(0.27, 0.27, 0.03, 0xc4673d, [0, 0.015, 0], 28), cyl(0.22, 0.22, 0.02, 0x5b3d24, [0, 0.42, 0], 24));
      for (let i = 0; i < 3; i++) { const b = new T.Mesh(new T.TorusGeometry(0.176 + 0.07 * ((0.12 + i * 0.09) - 0.02) / 0.38, 0.006, 4, 32), M(0xb85a32)); b.rotation.x = Math.PI / 2; b.position.y = 0.12 + i * 0.09; g.add(b); }
      const lv = new T.Group(); g.add(lv); const leaf = (() => { const s = new T.Shape(); s.moveTo(0, 0); s.bezierCurveTo(-0.2, 0.04, -0.24, 0.26, 0, 0.36); s.bezierCurveTo(0.24, 0.26, 0.2, 0.04, 0, 0); const holes = []; [[-0.09, 0.16], [0.09, 0.16], [-0.08, 0.25], [0.08, 0.25]].forEach(([x, y]) => { const h = new T.Path(); h.absellipse(x, y, 0.022, 0.012, 0, Math.PI * 2, false, x < 0 ? 0.6 : -0.6); holes.push(h); }); s.holes = holes; return new T.ShapeGeometry(s, 10); })();
      const LM = new T.MeshStandardMaterial({ color: 0x3f9a4f, roughness: 0.6, side: T.DoubleSide }), VM = M(0x2e7a3c);
      [[0, 0.95, 0.2, 0], [1.3, 0.85, 0.5, 0.1], [2.6, 0.75, 0.6, -0.1], [3.9, 0.9, 0.45, 0.05], [5.1, 0.7, 0.7, 0], [0.7, 1.1, 0.2, 0], [3.2, 1.05, 0.25, 0]].forEach(([a, h, tilt, tw], i) => { const st = new T.Group(); st.rotation.y = a; lv.add(st); const pts = [[0, 0.42, 0], [0, 0.42 + h * 0.32, 0.05 + tilt * 0.12], [0, 0.42 + h * 0.55, 0.14 + tilt * 0.28]]; st.add(tube(pts, 0.012, 0x3a8a45)); const lg = new T.Group(); lg.position.set(0, pts[2][1], pts[2][2]); lg.rotation.x = 0.75 + tilt * 0.5; lg.rotation.z = tw; const lm = new T.Mesh(leaf, LM); lm.scale.setScalar(1.15 + (i % 3) * 0.15); lm.castShadow = true; lg.add(lm); const vein = box(0.006, 0.32, 0.004, 0x2e7a3c, [0, 0.17, 0.003]); vein.material = VM; lg.add(vein); st.add(lg); });
      let lt = 0; g.userData.anim = t => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const u = g.userData; if (u.poke > 0) { u.ex = Math.max(u.ex || 0, u.poke); u.poke -= dt; } if (u.ex > 0) { u.ex -= dt; lv.rotation.z = Math.sin(t * 25) * 0.08 * Math.min(1, u.ex); lv.rotation.x = Math.cos(t * 21) * 0.05 * Math.min(1, u.ex); } else { lv.rotation.z = Math.sin(t * 0.9) * 0.015; lv.rotation.x = 0; } };
    }
    if (id === 'lamp') { /* 檯燈（立燈）：黃銅圓底座、分段燈柱、有褶子和流蘇的燈罩、拉鍊小珠子；晚上自己亮，點一下開關時拉鍊會往下拉一下 */
      const bulb = new T.Mesh(new T.SphereGeometry(0.12, 16, 12), new T.MeshStandardMaterial({ color: 0xfff3b0, emissive: 0xffd66b, emissiveIntensity: 0.9 })); bulb.position.y = 1.62;
      const shade = new T.Mesh(new T.CylinderGeometry(0.2, 0.36, 0.34, 28, 1, true), new T.MeshStandardMaterial({ color: 0xffe9a8, roughness: 0.8, side: T.DoubleSide, emissive: 0xffd66b, emissiveIntensity: 0.25 })); shade.position.y = 1.66; shade.castShadow = true;
      const light = new T.PointLight(0xffc46b, 0, 9, 1.6); light.position.y = 1.55;
      const gm = (a, b) => new T.SpriteMaterial({ map: glowTex(a, b), transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0 });
      const halo = new T.Sprite(gm('rgba(255,214,120,0.9)', 'rgba(255,190,90,0)')); halo.scale.setScalar(1.6); halo.position.y = 1.62;
      const pool = new T.Mesh(new T.CircleGeometry(1.5, 40), new T.MeshBasicMaterial({ map: glowTex('rgba(255,210,120,0.75)', 'rgba(255,200,110,0)'), transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0 })); pool.rotation.x = -Math.PI / 2; pool.position.y = 0.02;
      const BR = new T.MeshStandardMaterial({ color: 0xc9a050, metalness: 0.7, roughness: 0.3 }); const bm = (geo, y) => { const m = new T.Mesh(geo, BR); m.position.y = y; m.castShadow = true; g.add(m); return m; };
      bm(new T.CylinderGeometry(0.24, 0.3, 0.06, 32), 0.03); bm(new T.SphereGeometry(0.16, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0.06).scale.y = 0.6; bm(new T.CylinderGeometry(0.03, 0.03, 1.48, 12), 0.84); [0.45, 0.95, 1.4].forEach(y => bm(new T.SphereGeometry(0.05, 12, 10), y)); bm(new T.CylinderGeometry(0.05, 0.035, 0.08, 12), 1.52);
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, rr = 0.282, rib = box(0.012, 0.35, 0.012, 0xf2d58a, [Math.cos(a) * rr, 1.66, Math.sin(a) * rr]); rib.rotation.set(0, -a, 0); rib.rotation.z = 0; rib.lookAt(Math.cos(a) * 2, 1.66 + 2 * 0.47, Math.sin(a) * 2); g.add(rib); }
      const trim = new T.Mesh(new T.TorusGeometry(0.36, 0.014, 6, 40), M(0xe0a85a)); trim.rotation.x = Math.PI / 2; trim.position.y = 1.49; g.add(trim); for (let i = 0; i < 36; i++) { const a = i / 36 * Math.PI * 2; g.add(cyl(0.007, 0.004, 0.06, 0xe0a85a, [Math.cos(a) * 0.36, 1.45, Math.sin(a) * 0.36], 4)); }
      const chain = new T.Group(); chain.position.set(0.1, 1.5, 0.1); for (let i = 0; i < 8; i++) chain.add(sph(0.008, 0xc9a050, null, [0, -i * 0.025, 0], 5)); chain.add(sph(0.025, 0xc9a050, [1, 1.3, 1], [0, -0.22, 0], 8)); g.add(chain);
      g.add(bulb, shade, light, halo, pool); g.userData.lamp = { bulb, shade, light, halo, pool };
      let lt = 0; g.userData.anim = t => { const dt = Math.min(0.1, t - (lt || t)); lt = t; const u = g.userData; if (u.poke > 0) u.poke -= dt; chain.position.y = 1.5 - (u.poke > 0.8 ? 0.06 : 0); chain.rotation.z = u.poke > 0 ? Math.sin(t * 12) * 0.25 * u.poke : 0; };
    }
    return g;
  }
  function smallItem(emoji) {
    const it = (['🎀', '👑', '🎩', '🕶️', '🎓'].includes(emoji) || WEAR_MAKERS[emoji]) ? makeWearItem(emoji) : makeToy(emoji);
    if (it.userData.kite) { it.userData.kite.position.set(0, 0.5, 0); it.userData.kite = null; }
    return it;
  }

  /* ---------- 共用場景設定 ---------- */
  function lights(scene) {
    const hemi = new T.HemisphereLight(0xfff6e0, 0xd9cdb2, 0.8); scene.add(hemi);
    const sun = new T.DirectionalLight(0xffffff, 0.85); sun.position.set(3, 7, 5); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 6;
    Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 20 }); scene.add(sun);
    const rim = new T.DirectionalLight(0xbfe6ff, 0.35); rim.position.set(-4, 3, -4); scene.add(rim);
    const ground = new T.Mesh(new T.CircleGeometry(6, 40), new T.ShadowMaterial({ opacity: 0.2 })); ground.rotation.x = -Math.PI / 2; ground.position.y = 0.004; ground.receiveShadow = true; scene.add(ground);
    return { hemi, sun, rim };
  }
  let R = null;
  function renderer() {
    if (R) return R;
    R = new T.WebGLRenderer({ antialias: true, alpha: true });
    R.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.outputEncoding = T.sRGBEncoding;
    R.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none';
    const me = R; R.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); if (R === me) R = null; }); // 被系統收回時，下次開小屋重新建一個，不會一直空白
    return R;
  }

  /* ---------- 會動的舞台 ---------- */
  const LABEL = { carry: '叼著玩具到處走', wave: '在跟你揮手', bow: '在跟你鞠躬', flip: '翻了一個跟斗！', heart: '在跟你比愛心', sniff: '在東聞聞西聞聞', yawn: '打了一個大哈欠', dirty: '覺得這裡有點髒髒的', ride: '在盪鞦韆', sand: '在沙坑挖沙', stretch: '伸了個懶腰', scratch: '在抓癢', chase: '在追自己的尾巴', roll: '在打滾', zoom: '在跑來跑去', fetch: '去撿球！', fetchok: '把球撿回來了！', dance: '在跳舞', shake: '在跟你握手', home: '在家裡', box: '在玩具箱裡翻東西', shelf: '在看展示櫃', bed: '要去睡覺了', idle: '在發呆', look: '東張西望', walk: '在散步', sit: '坐下來休息', sleep: '睡著了', ball: '在玩球', toy: '在玩玩具', spin: '追自己的尾巴', eat: '在吃東西', sofa: '坐在沙發上，好舒服', slide: '在溜滑梯！', slidego: '咻——溜下來了！', aquarium: '在看魚游來游去', table: '坐在小椅子上等點心', xtree: '看聖誕樹亮晶晶', plant: '在聞盆栽…', sneeze: '哈啾！', tent: '躲在帳篷裡', homepeek: '在家門口探頭', rug: '在地毯上打滾', lamp: '在看檯燈', usego: '跑過去囉', xlights: '看燈串一閃一閃', xsnow: '在跟雪人玩', xsanta: '跟聖誕老公公打招呼', xsnowhi: '雪人來找你玩了！', xsantahi: '聖誕老公公來打招呼', xdeerhi: '小麋鹿跑過來蹭蹭', xgifts: '在拆禮物！', xdeer: '跟小麋鹿玩', xmusic: '聽音樂盒跳舞' };
  const reduce = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();
  const angTo = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
  function Stage(el, o) {
    const S = this; S.el = el; S.o = o || {}; S.alive = true;
    const r = renderer(); el.appendChild(r.domElement);
    const scene = S.scene = new T.Scene(); S.L = lights(scene);
    const cam = S.cam = new T.PerspectiveCamera(36, 1, 0.1, 100);
    const world = S.world = new T.Group(); scene.add(world);
    S.pet = build(KIND[S.o.pet] || 'dog'); S.pet.x = 0; S.pet.z = 0; S.pet.hd = 0; world.add(S.pet.root); { const hb = new T.Mesh(new T.SphereGeometry(1.5, 10, 8), new T.MeshBasicMaterial({ visible: false })); hb.position.y = 1.3; S.pet.root.add(hb); } // 小小隻的時候也好摸、好點 setWear(S.pet, S.o.wear);
    S.bowl = new T.Group(); S.bowl.add(cyl(0.32, 0.24, 0.16, 0x3d9be0, [0, 0.08, 0]), sph(0.24, 0xe8955a, [1, 0.35, 1], [0, 0.17, 0], 16)); S.bowl.visible = false; world.add(S.bowl);
    S.setToy(S.o.toy); S.setRoom(S.o.home); S.setGround(S.o.room); S.setTime(); S.setLove(S.o.love || 0);
    S.rotY = -0.3; S.B = { name: 'idle', t: 0, dur: 1.5 }; S.blinkT = 2; S.act = null; S.actT = 0; S.radius = S.o.radius || 1.25;
    if (S.o.mood === 'sleep') S.go('sleep', 9999);
    S.resize = () => { const w = el.clientWidth || 300, h = el.clientHeight || 220; r.setSize(w, h, false); cam.aspect = w / h; const a = w / h; cam.fov = 34; const th = Math.tan(cam.fov * Math.PI / 360); const fr = S.F && Object.keys(S.F).length ? 1.3 : 1; const d = Math.max(2.75 * fr / th, 2.5 * fr / (th * a));
      /* 有家具的時候鏡頭拉近一點、跟著寵物左右移（iPad mini 上寵物和玩具才夠大）；擺家具時看整個房間 */
      S.camFull = d; S.camD = fr > 1 ? Math.min(d, Math.max(2.75, 4.5 / a) / th) : d; S.camL = fr > 1 ? Math.max(0, 6.3 - S.camD * th * a) : 0; S.camY = S.camY || 1.3; S.camX = S.camX || 0; S.camNow = S.camNow || S.camD; S.placeCam(); cam.updateProjectionMatrix(); };
    S.placeCam = () => { const d = S.camNow, y = S.camY || 1.3; cam.position.set(S.camX, d * 0.4 + y - 1.3, d); cam.lookAt(S.camX, y, 0); };
    S.ro = new ResizeObserver(S.resize); S.ro.observe(el); S.resize();
    /* ---- 手指直接互動 ----
       按在寵物身上來回摸 → 舒服、冒愛心；在空地往上一揮 → 丟球；左右慢慢滑 → 轉寵物；
       拿著食物拖到寵物嘴邊 → 吃；擺家具模式拖家具；打掃模式點髒東西 */
    const rc = new T.Raycaster(), nv = new T.Vector2();
    const hit = (e, objs) => { const b = el.getBoundingClientRect(); nv.set((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1); rc.setFromCamera(nv, cam); return rc.intersectObjects(objs.filter(Boolean), true)[0]; };
    const onGround = e => { const b = el.getBoundingClientRect(); nv.set((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1); rc.setFromCamera(nv, cam); const r0 = rc.ray, t0 = -r0.origin.y / r0.direction.y; if (!(t0 > 0)) return null; const v = r0.origin.clone().add(r0.direction.clone().multiplyScalar(t0)); return S.world.worldToLocal(v); };
    const atPet = e => { const b = el.getBoundingClientRect(); nv.set((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1); rc.setFromCamera(nv, cam); const n = cam.getWorldDirection(new T.Vector3()); const pl = new T.Plane().setFromNormalAndCoplanarPoint(n, S.pet.head.getWorldPosition(new T.Vector3())); const v = new T.Vector3(); return rc.ray.intersectPlane(pl, v) ? v : null; };
    let down = null;
    S.pd = e => { S.poke(); const t0 = performance.now(); down = { x: e.clientX, y: e.clientY, t: t0, r: S.pet.hd, mode: 'rot', moved: 0, path: 0, lx: e.clientX, ly: e.clientY };
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      if (S.food && hit(e, [S.food])) { down.mode = 'food'; return; }
      if (S.cleaning && S.dirt && S.dirt.length) { const h = hit(e, S.dirt); if (h) { let o = h.object; while (o && !S.dirt.includes(o)) o = o.parent; if (o) S.sweep(o); down = null; return; } }
      if (S.edit) { const h = hit(e, Object.values(S.F)); if (h) { let o = h.object; while (o && !Object.values(S.F).includes(o)) o = o.parent; const id = Object.keys(S.F).find(k => S.F[k] === o); if (id && id !== 'rug') { down.mode = 'furn'; down.id = id; o.position.y = 0.25; return; } } }
      if (!S.edit && !S.cleaning) { const cand = [...(S.pick || []), S.toy].filter(o => o && o !== S.carry); const h = hit(e, cand); if (h) { let o = h.object; while (o && !cand.includes(o)) o = o.parent; if (o) { const wp = o.getWorldPosition(new T.Vector3()); if (o.parent !== S.world) { S.world.attach(o); } o.userData.held = true; down.mode = 'item'; down.it = o; down.y0 = wp.y; o.userData.sc0 = o.userData.sc0 || o.scale.x; if (o.userData.from !== 'main' && o.userData.from !== 'floor') o.scale.setScalar(Math.max(o.scale.x, 0.9)); S.face('surprise', 0.6); return; } } }
      if (hit(e, [S.pet.root])) { down.mode = 'pet'; return; }
      if (!S.edit && !S.cleaning) { const fs = Object.values(S.F || {}); const h = hit(e, fs); if (h) { let o = h.object; while (o && !fs.includes(o)) o = o.parent; const id = Object.keys(S.F).find(k => S.F[k] === o); if (id) { down.mode = 'ftap'; down.id = id; } } } };
    S.pm = e => { if (!down) return; const dx = e.clientX - down.x, dy = e.clientY - down.y; down.moved = Math.max(down.moved, Math.hypot(dx, dy)); down.path += Math.hypot(e.clientX - down.lx, e.clientY - down.ly); { const nt = performance.now(), sdt = nt - (down.lt || down.t); if (sdt > 0) down.vy = (e.clientY - down.ly) / sdt; down.lt = nt; } down.lx = e.clientX; down.ly = e.clientY;
      if (down.mode === 'food') { if (!S.food) return; const v = atPet(e); if (v) { S.world.worldToLocal(v); S.food.position.set(v.x, Math.max(0.3, v.y), v.z); S.food.userData.held = true; const hp = S.world.worldToLocal(S.pet.head.getWorldPosition(new T.Vector3())); if (S.food.position.distanceTo(hp) < 0.95) S.eatFood(); } return; }
      if (down.mode === 'item') { const g = onGround(e); if (g) { const it = down.it; it.position.set(Math.max(-5, Math.min(5, g.x)), 0.55, Math.max(-6, Math.min(3, g.z))); } return; }
      if (down.mode === 'furn') { const g = onGround(e); if (g) { const f = S.F[down.id]; f.position.x = Math.max(-5, Math.min(5, g.x)); f.position.z = Math.max(-6.2, Math.min(2.6, g.z)); } return; }
      if (down.mode === 'pet') { if (down.path > 70) { down.path = 0; S.rub(); } return; }
      if (down.moved >= 6 && Math.abs(dx) > Math.abs(dy)) { S.manHd = down.r + dx * 0.014; S.manT = performance.now() + 2500; } };
    S.pu = e => { const d = down; down = null; if (!d) return;
      if (d.mode === 'food') { if (S.food) S.food.userData.held = false; return; }
      if (d.mode === 'item') { if (d.moved < 6 && d.it.userData.lantern) { const L = d.it; L.userData.man = !L.userData.lit(); L.userData.manAt = !!L.userData.night; S.face('surprise', 0.7); S.o.onLantern && S.o.onLantern(L.userData.man); } else if (d.moved < 6 && d.it.userData.tap) { d.it.userData.tap(); S.face('happy', 1); } S.dropItem(d.it); return; }
      if (d.mode === 'furn') { const f = S.F[d.id]; f.position.y = 0; SPOT[d.id][0] = f.position.x; SPOT[d.id][1] = f.position.z; S.block = Object.keys(S.F).filter(k => k !== 'rug' && k !== 'bed').map(k => [SPOT[k][0], SPOT[k][1]]); S.o.onFurnMove && S.o.onFurnMove(d.id, +f.position.x.toFixed(2), +f.position.z.toFixed(2)); return; }
      const dy = e.clientY - d.y, dx = e.clientX - d.x, dt = performance.now() - d.t;
      // 丟球改成下面的「丟球」按鈕，畫面上滑動不會丟球
      if (d.moved < 6) { if (d.mode === 'ftap' && d.id === 'lamp') { S.toggleLamp(); return; } if (S.B.name === 'sleep' && S.o.mood !== 'sleep') { S.sleepTaps = (S.sleepTaps || 0) + 1; if (S.sleepTaps <= 3) { S.B.stir = 0.6; S.o.onSleepTap && S.o.onSleepTap(S.sleepTaps); return; } S.onBed = false; S.wokeAt = performance.now(); S.o.onWake && S.o.onWake(); S.go('stretch', 2.4); return; }
        if (d.mode === 'ftap') { if (S.food || S.cleaning) return; S.useF(d.id); S.o.onFurnTap && S.o.onFurnTap(d.id); return; }
        if (d.mode === 'pet') { S.doAct('jump'); S.face('surprise', 0.8); S.hearts(3); S.o.onTap && S.o.onTap(); } } };
    el.addEventListener('pointerdown', S.pd); el.addEventListener('pointermove', S.pm); el.addEventListener('pointerup', S.pu); S.pc = () => { const d = down; down = null; if (d && d.mode === 'item') S.dropItem(d.it); if (d && d.mode === 'food' && S.food) S.food.userData.held = false; }; el.addEventListener('pointercancel', S.pc); // 被系統打斷（例如捲動頁面）時不算任何手勢
    S.last = performance.now(); S.touch = S.last; S.fr = 0;
    /* 省電：寵物在睡覺、發呆、坐著而且沒人碰的時候，少畫幾格（睡覺 1/3、安靜時 1/2）；切到背景時瀏覽器本來就會停 */
    S.loop = now => { if (!S.alive) return; S.raf = requestAnimationFrame(S.loop); if (S.hold) return; S.fr++; const idle = now - S.touch > 15000 && !S.act && !S.food && !S.edit && !S.cleaning;
      const skip = !idle ? 1 : S.B.name === 'sleep' ? 3 : ['idle', 'sit', 'look'].includes(S.B.name) ? 2 : 1; if (S.fr % skip) return; S.tick(now); if (S.fr % 1800 === 0) S.setTime(); }; S.raf = requestAnimationFrame(S.loop);
  }
  Stage.prototype.setToy = function (emoji) {
    if (this.toy) this.world.remove(this.toy); this.toy = null; if (!emoji) return;
    this.toy = makeToy(emoji); this.toy.scale.setScalar(1.5); this.toy.position.set(1.35, 0, 0.55); this.toy.userData.e = emoji; this.toy.userData.from = 'main'; this.world.add(this.toy); if (this.applyLamp) this.applyLamp();
  };
  // 商店裡選了還沒買的玩具：放在旁邊的小展示台上、放大、慢慢自轉；寵物先坐到另一邊，不會跟商品疊在一起
  Stage.prototype.showcase = function (e) {
    const S = this; if (S.sc) { S.world.remove(S.sc); S.sc = null; }
    if (!e) { if (S.showing) { S.showing = false; S.go('idle', 1); } return; }
    const g = new T.Group(); g.add(cyl(0.5, 0.56, 0.14, 0xfff6e6, [0, 0.07, 0], 40)); g.add(cyl(0.53, 0.53, 0.03, 0xf2c94c, [0, 0.15, 0], 40));
    const it = makeToy(e); it.scale.setScalar(2.3); it.position.y = 0.16; g.add(it); g.userData.item = it;
    const th = S.rotY || 0, loc = (x, z) => [x * Math.cos(th) - z * Math.sin(th), x * Math.sin(th) + z * Math.cos(th)]; // 世界會轉向鏡頭：換算成畫面上的左右
    const [gx, gz] = loc(1.5, 0.35); g.position.set(gx, 0, gz); S.world.add(g); S.sc = g; S.showing = true;
    const p = S.pet, [px, pz] = loc(-1.35, -0.1); p.x = px; p.z = pz; S.go('sit', 3600);
  };
  Stage.prototype.setRoom = function (h) {
    const S = this; h = h || {}; if (S.home) S.world.remove(S.home); (S.items || []).forEach(it => { if (it.parent) it.parent.remove(it); }); if (S.carry && S.carry.userData.floor) S.carry = null; S.home = new T.Group(); S.F = {}; S.world.add(S.home); S.h = h; S.pick = []; S.items = [];
    for (const k in SPOT0) { SPOT[k] = SPOT0[k].slice(); const f = (h.fpos || {})[k]; if (f) { SPOT[k][0] = f[0]; SPOT[k][1] = f[1]; } } // 孩子自己擺過的家具位置
    (h.furn || []).forEach(id => { if (!SPOT[id]) return; const f = makeFurn(id, S.pet.kind); const sp = SPOT[id]; f.position.set(sp[0], 0, sp[1]); f.rotation.y = sp[2]; f.scale.setScalar(FSC[id] || 1); S.home.add(f); S.F[id] = f; f.traverse(m => { if (m.isMesh && m.material && m.material.blending !== T.AdditiveBlending) { m.material = m.material.clone(); m.userData.op0 = m.material.opacity; m.userData.tr0 = m.material.transparent; } }); f.userData.fa = 1; });
    S.block = Object.keys(S.F).filter(k => !['rug', 'bed'].includes(k)).map(k => [SPOT[k][0], SPOT[k][1]]);
    const put = (id, list, sc, y) => { const f = S.F[id]; if (!f) return; (list || []).slice(0, f.userData.slots.length).forEach((e, i) => { const it = smallItem(e); it.userData.e = e; it.userData.from = id; it.userData.wear = ['🎀', '👑', '🎩', '🕶️', '🎓'].includes(e) || !!WEAR_MAKERS[e]; S.pick.push(it); const sl = f.userData.slots[i]; it.scale.setScalar(sc); if (id === 'shelf') it.position.set(sl[0], sl[1], 0.02); else { it.position.set(sl[0], y, sl[1]); it.rotation.set(0.25 * (i - 1), i * 1.3, 0.2 * (1 - i)); } it.rotation.y += id === 'shelf' ? 0 : 0; f.add(it); }); };
    put('shelf', h.shelf, 0.42, 0); put('box', h.box, 0.4, 0.26);
    /* 地上的玩具：沒放進玩具箱、展示櫃的玩具都擺在地上，各有各的位置，不會疊在一起；位置可以被孩子或寵物移動 */
    const TSP = [[-1.5, 0.8], [1.9, -0.7], [-2.1, -0.5], [0.7, 1.5], [-0.8, 1.6], [2.3, 0.9], [-2.6, 1.2], [1.4, 1.9]]; let ti = 0;
    (h.floor || []).slice(0, 8).forEach(e => { const it = makeToy(e); it.scale.setScalar(1.35); it.userData.e = e; it.userData.from = 'floor'; it.userData.floor = true;
      let q = (h.tpos || {})[e]; while (!q && ti < TSP.length) { const c = TSP[ti++]; if (!(S.block || []).some(b => Math.hypot(b[0] - c[0], b[1] - c[1]) < 1.3) && !S.items.some(o => Math.hypot(o.position.x - c[0], o.position.z - c[1]) < 0.8)) q = c; }
      q = q || [(Math.random() - 0.5) * 4, 1]; it.position.set(q[0], 0, q[1]); it.rotation.y = (e.length * 1.7) % 6; S.world.add(it); S.items.push(it); S.pick.push(it); });
    S.boxFull = !!(S.F.box && (h.box || []).length); S.shelfFull = !!(S.F.shelf && (h.shelf || []).length);
    if (S.resize) S.resize(); S.block = ['shelf', 'box', 'plant', 'lamp', 'home', 'sofa', 'tent', 'aquarium', 'table', 'slide', 'swing', 'xtree'].filter(k => S.F[k]).map(k => [SPOT[k][0], SPOT[k][1]]);
    S.applyLamp();
    if (S.B && S.B.name === 'sleep' && !(S.sleepAt && S.F[S.sleepAt])) { S.onBed = false; S.inTent = false; }
  };
  Stage.prototype.hearts = function (n) {
    const S = this; if (reduce) return; if (!S.heartTex) { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#ff5a7a'; x.font = '52px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('♥', 32, 36); S.heartTex = new T.CanvasTexture(c); }
    S.fx = S.fx || []; for (let i = 0; i < n; i++) { const m = new T.Sprite(new T.SpriteMaterial({ map: S.heartTex, transparent: true, depthWrite: false })); m.scale.setScalar(0.35 + Math.random() * 0.15); m.position.set(S.pet.x + (Math.random() - 0.5) * 0.8, 1.9 + Math.random() * 0.3, S.pet.z + 0.3); m.userData = { t: 0, d: 1.2 + Math.random() * 0.6, vx: (Math.random() - 0.5) * 0.3, delay: i * 0.12 }; S.world.add(m); S.fx.push(m); } };
  // 家具上的一點（家具自己的座標）→ 寵物用的座標
  Stage.prototype.fpt = function (id, x, y, z) { const f = this.F[id]; f.updateMatrixWorld(true); const v = f.localToWorld(new T.Vector3(x, y, z)); this.world.updateMatrixWorld(true); return this.world.worldToLocal(v); };
  /* 去用某一件家具：小朋友點家具、或寵物自己想玩的時候 */
  const USE = ['sofa', 'slide', 'aquarium', 'table', 'xtree', 'plant', 'tent', 'home', 'rug', 'xlights', 'xsnow', 'xsanta', 'xgifts', 'xdeer', 'xmusic'];
  Stage.prototype.useF = function (id) { const S = this; if (!S.F || !S.F[id]) return;
    if (S.F[id]) S.F[id].userData.poke = 1.2; /* 家具被點到時自己先動一下（抱枕彈、鞦韆晃、魚缸灑飼料、沙坑噴沙） */
    if (id === 'lamp') return S.toggleLamp(); if (id === 'bed') { S.forceBed = 'bed'; return S.go('sleep', 25 + Math.random() * 15); }
    if (id === 'swing') return S.go('ride', 8); if (id === 'sandbox') return S.go('sand', 5); if (id === 'box') return S.go('box', 3.5); if (id === 'shelf') return S.go('shelf', 3);
    if (!USE.includes(id)) return; if (CRIT[id] && S.F[id]) S.F[id].userData.ex = 3;
    if (id === 'xmusic') { const sec = (S.o.onMusic && S.o.onMusic()) || 12; S.musicEnd = performance.now() + sec * 1000; S.F.xmusic.userData.ex = sec; } // 音樂盒一點就先唱，寵物再跑過去跳舞
    S.go('use', 60); Object.assign(S.B, { f: id, ph: 0, k: 0, a: null, n: 0, sn: 0, cx: undefined, cz: undefined }); S.status('usego'); };

  /* ===== 會走動的聖誕朋友：雪人、聖誕老公公、小麋鹿 =====
     平常在自己的位置附近慢慢逛、停下來東張西望；偶爾跑去找寵物打招呼（雪人帽子跳、聖誕老公公揮手、小麋鹿蹭蹭），寵物也會開心回應。
     擺家具或打掃時回到原位站好；寵物來找它玩的時候停下來看著寵物。 */
  const CRIT = { xsnow: { sp: 0.6, r: 2.2, hop: 0.16 }, xsanta: { sp: 0.95, r: 2.6, hop: 0.05 }, xdeer: { sp: 1.3, r: 3.0, hop: 0.1 } };
  Stage.prototype.critters = function (dt, t) { const S = this; if (!S.F) return;
    for (const id in CRIT) { const f = S.F[id]; if (!f) continue; const c = CRIT[id], u = f.userData, sp = SPOT[id], k = KR(id);
      if (!u.cr) u.cr = { m: 'rest', t: 1 + Math.random() * 3, tx: sp[0], tz: sp[1], ph: Math.random() * 6 };
      const cr = u.cr, b = f.children; let moving = false;
      if (S.edit || S.cleaning) { f.position.x += (sp[0] - f.position.x) * Math.min(1, dt * 6); f.position.z += (sp[1] - f.position.z) * Math.min(1, dt * 6); f.rotation.y = sp[2]; f.position.y = 0; cr.m = 'rest'; cr.t = 2; continue; }
      const busy = S.B.name === 'use' && S.B.f === id;
      if (busy) { const a = Math.atan2(S.pet.x - f.position.x, S.pet.z - f.position.z); f.rotation.y += angTo(f.rotation.y, a) * Math.min(1, dt * 5); f.position.y = 0; continue; }
      cr.t -= dt;
      if (cr.m === 'rest' && cr.t <= 0) { // 決定下一步：大多在附近逛逛，偶爾去找寵物
        const free = !['sleep', 'use', 'ride', 'sand', 'carry', 'eat'].includes(S.B.name) && !S.food;
        if (free && Math.random() < 0.3) { cr.m = 'visit'; cr.t = 20; }
        else { const a = Math.random() * Math.PI * 2, r = Math.random() * c.r * k * 0.6; cr.tx = Math.max(-5, Math.min(5, sp[0] + Math.sin(a) * r)); cr.tz = Math.max(-6, Math.min(2.5, sp[1] + Math.cos(a) * r)); cr.m = 'walk'; cr.t = 10; } }
      if (cr.m === 'visit') { const a = Math.atan2(f.position.x - S.pet.x, f.position.z - S.pet.z), rr = 1.5 * Math.max(1, k * 0.8); cr.tx = S.pet.x + Math.sin(a) * rr; cr.tz = S.pet.z + Math.cos(a) * rr; }
      if (cr.m === 'walk' || cr.m === 'visit') { const dx = cr.tx - f.position.x, dz = cr.tz - f.position.z, d = Math.hypot(dx, dz);
        if (d > 0.12 && cr.t > 0) { const st = Math.min(d, c.sp * dt); f.position.x += dx / d * st; f.position.z += dz / d * st; f.rotation.y += angTo(f.rotation.y, Math.atan2(dx, dz)) * Math.min(1, dt * 5); moving = true; }
        else if (cr.m === 'visit' && cr.t > 0) { // 到了寵物旁邊：打招呼
          const a = Math.atan2(S.pet.x - f.position.x, S.pet.z - f.position.z); f.rotation.y = a; u.ex = 3;
          if (!['sleep', 'use'].includes(S.B.name)) { S.manHd = Math.atan2(f.position.x - S.pet.x, f.position.z - S.pet.z); S.manT = performance.now() + 2500; S.face('happy', 2.5); S.hearts(2); S.status(id + 'hi'); }
          cr.m = 'rest'; cr.t = 5 + Math.random() * 5; }
        else { cr.m = 'rest'; cr.t = 3 + Math.random() * 6; } }
      // 走路的樣子：雪人一蹦一蹦、聖誕老公公左右搖、小麋鹿小跑步
      cr.ph += dt * (moving ? 9 : 1.2);
      f.position.y = moving ? Math.abs(Math.sin(cr.ph)) * c.hop * (FSC[id] || 1) : 0;
      const rock = moving ? Math.sin(cr.ph) * (id === 'xsanta' ? 0.12 : 0.06) : Math.sin(cr.ph) * 0.02;
      if (b[0]) f.rotation.z = rock; if (u.legs) u.legs.forEach((L, i) => { L.rotation.x = moving ? Math.sin(cr.ph * 0.8 + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.5 : 0; }); } };
  const BEDS = ['bed', 'home', 'tent'];
  Stage.prototype.hasBed = function () { return !!(this.F && BEDS.some(k => this.F[k])); };
  // 這次去哪裡睡：有的地方隨機挑一個（小床、寵物的家、帳篷）
  Stage.prototype.pickBed = function () { if (this.forceBed && this.F[this.forceBed]) { this.sleepAt = this.forceBed; this.forceBed = null; return; } const own = BEDS.filter(k => this.F && this.F[k]); this.sleepAt = own.length ? own[Math.floor(Math.random() * own.length)] : null; };
  Stage.prototype.tentDoor = function () { return this.front('tent', 1.35 * KR('tent')); };
  Stage.prototype.sleepSpot = function () { if (!(this.sleepAt && this.F[this.sleepAt])) this.pickBed(); const k = this.sleepAt && this.F[this.sleepAt] ? this.sleepAt : BEDS.find(b => this.F[b]); if (k === 'tent') return this.front('tent', -0.15 * KR('tent')); if (k === 'home') return this.front('home', 0.75 * KR('home')); return SPOT.bed; };
  Stage.prototype.front = function (id, d) { const sp = SPOT[id]; return [sp[0] + Math.sin(sp[2]) * d, sp[1] + Math.cos(sp[2]) * d]; };
  Stage.prototype.status = function (name) { this.o.onStatus && this.o.onStatus(`${this.o.name || ''}${LABEL[name] || ''}`); };
  Stage.prototype.go = function (name, dur) {
    const S = this, B = S.B, p = S.pet; Object.assign(B, { name, t: 0, dur: dur || 2, lab: 0, rz: 0, stir: 0, ry: 0, rxo: 0, it: null });
    const spot = (min) => { let a, r, n = 0; do { a = Math.random() * Math.PI * 2; r = 0.3 + Math.random() * S.radius; n++; } while ((Math.hypot(Math.cos(a) * r - p.x, Math.sin(a) * r - p.z) < min || (S.block || []).some(b => Math.hypot(Math.cos(a) * r - b[0], Math.sin(a) * r - b[1]) < 1.2) || (S.items || []).some(o => o.parent === S.world && Math.hypot(Math.cos(a) * r - o.position.x, Math.sin(a) * r - o.position.z) < 0.75)) && n < 30); return [Math.cos(a) * r, Math.sin(a) * r]; };
    if (name === 'walk' || name === 'sniff') [B.tx, B.tz] = spot(0.6);
    if (name === 'carry' && !B.it) { const fl = (S.items || []).filter(o => o.parent === S.world); B.it = fl[Math.floor(Math.random() * fl.length)]; B.ph = 0; }
    if (name === 'ball' || name === 'toy') { B.kicks = 0; B.roll = 1; }
    if (name !== 'fetch' && S.fball) { S.world.remove(S.fball); S.fball = null; }
    S.ride = false;
    if (name === 'sleep') { S.onBed = false; S.sleepTaps = 0; S.pickBed(); B.door = 0; }
    if (name === 'zoom') B.pts = [0, 1, 2].map(() => spot(1.2));
    if (name === 'eat') { if (S.bowlFood) { S.bowl.remove(S.bowlFood); S.bowlFood = null; } if (S.feedId && GLB[S.feedId]) { S.bowlFood = addGLB(new T.Group(), S.feedId, 0.42); S.bowlFood.position.y = 0.14; S.bowl.add(S.bowlFood); S.bowl.children[1].visible = false; } else S.bowl.children[1].visible = true; S.bowl.visible = true; S.bowl.position.set(p.x + Math.sin(p.hd) * 0.95, 0, p.z + Math.cos(p.hd) * 0.95); }
    B.spot = spot; S.status(name);
  };
  Stage.prototype.next = function () {
    const S = this; const toy = S.toy && S.toy.userData;
    const nap = S.o.mood !== 'sleep' && performance.now() - (S.wokeAt || -1e9) > 8 * 60e3;
    const night = (S.hour || 12) >= 20 || (S.hour || 12) < 6;
    const w = [['look', 2], ['walk', 3], ['sit', 1.5], ['spin', 0.4], ['stretch', 0.7], ['scratch', 0.6], ['chase', 0.5], ['roll', 0.4], ['zoom', 0.5], ['sniff', 0.8], ['yawn', night ? 1.5 : 0.25]];
    if (S.dirt && S.dirt.length && !S.cleaning) w.push(['dirty', 0.5]);
    const fl = (S.items || []).filter(o => o.parent === S.world); if (fl.length) w.push(['carry', 0.9]);
    if (nap || night) w.push(['sleep', night ? 1.2 : 0.3]);
    if (toy) w.push([toy.ball ? 'ball' : 'toy', 2.2]);
    if (S.F && S.F.swing) w.push(['ride', 0.6]); if (S.F && S.F.sandbox) w.push(['sand', 0.6]);
    if (S.boxFull) w.push(['box', 0.9]); if (S.shelfFull) w.push(['shelf', 0.7]); if (nap && S.hasBed()) w.push(['sleep', 0.3]);
    if (S.F) USE.forEach(k => { if (S.F[k] && (k !== 'tent' || !night)) w.push(['u:' + k, k === 'slide' ? 0.6 : 0.4]); });
    let r = Math.random() * w.reduce((a, b) => a + b[1], 0);
    for (const [n, x] of w) if ((r -= x) < 0) return n.startsWith('u:') ? S.useF(n.slice(2)) : S.go(n, { carry: 9, sniff: 3, yawn: 2.2, dirty: 2.5, look: 3, sit: 4 + Math.random() * 3, sleep: 120 + Math.random() * 60, spin: 1.8, toy: 5, box: 3.5, shelf: 3, ride: 8, sand: 5, stretch: 2.4, scratch: 2.6, chase: 2.8, roll: 3.2, zoom: 4 }[n] || 3);
  };
  Stage.prototype.doAct = function (a, x, to) {
    this.poke();
    if (a === 'feed') { this.feedId = x; return this.go('eat', 3.2); }
    if (a === 'beg') { this.go('sit', 4); return; }
    if (a === 'cheer') { this.go('spin', 1.8); this.act = 'jump'; this.actT = 0; return; }
    if (this.B.name === 'sleep' && this.o.mood !== 'sleep' && a !== 'wake') return 'sleeping';
    if (a === 'pat') { this.act = 'pet'; this.actT = 0; this.hearts(5); this.go('sit', 3); return; }
    if (a === 'spin') { this.go('spin', 1.8); this.hearts(2); return; }
    if (a === 'dance') { this.go('dance', 3.2); this.hearts(3); return; }
    if (a === 'roll') { this.go('roll', 3.2); this.hearts(2); return; }
    if (a === 'shake') { this.go('shake', 2.6); this.hearts(2); return; }
    if (a === 'wave') { this.go('wave', 2.6); this.face('happy', 2.4); return; }
    if (a === 'bow') { this.go('bow', 2.4); this.hearts(2); return; }
    if (a === 'flip') { this.go('flip', 1.6); this.face('happy', 2); this.hearts(3); return; }
    if (a === 'heart') { this.go('heart', 3); this.face('happy', 3); this.hearts(9); return; }
    if (a === 'clean') { this.go('dance', 3.2); this.face('happy', 3); this.hearts(6); return; }
    if (a === 'fetch') { const S = this; if (S.fball) S.world.remove(S.fball); const bl = sph(0.17, 0xff5a5f, null, [0, 0.2, 0], 16); S.world.add(bl); S.fball = bl; const sp = to || (S.B.spot ? S.B.spot(1.4) : [1.2, -0.6]); S.go('fetch', 30); Object.assign(S.B, { ph: 0, k: 0, from: [0, 2.4], to: sp }); return; }
    if (this.B.name === 'sleep' && this.o.mood !== 'sleep') this.go('idle', 1.2);
    this.act = a; this.actT = 0;
  };
  Stage.prototype.tick = function (now) {
    const S = this, p = S.pet, B = S.B, world = S.world;
    const dt = Math.min(0.05, (now - S.last) / 1000); S.last = now; const t = now / 1000;
    world.rotation.y += (S.rotY - world.rotation.y) * 0.2; B.t += dt; if (S.sc) S.sc.userData.item.rotation.y += dt * 0.9;
    let bodyY = 0, lean = 0, headX = 0, headYaw = 0, eyesOpen = true, breath = 2.2, amp = 1, legPhase = null, tailSpeed = p.kind === 'dog' ? 9 : 2.5, hop = 0, headDY = 0;
    const faceCam = -world.rotation.y;
    const walkTo = (x, z, stop, speed) => { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), want = Math.atan2(dx, dz); p.hd += angTo(p.hd, want) * 0.13; if (d > stop && Math.abs(angTo(p.hd, want)) < 0.7) { const sp = Math.min(d - stop, speed * dt); p.x += dx / d * sp; p.z += dz / d * sp; legPhase = t * (speed > 1.2 ? 13 : 9); } return d; };
    if (S.inTent && B.name !== 'sleep' && !(B.name === 'use' && B.f === 'tent')) { const dr = S.tentDoor(); if (walkTo(dr[0], dr[1], 0.05, 0.8) < 0.12) S.inTent = false; else B.t = Math.min(B.t, 0.05); } // 睡醒先從帳篷門口走出來
    else if (!reduce) switch (B.name) {
      case 'idle': p.hd += angTo(p.hd, faceCam) * 0.06; headYaw = Math.sin(t * 0.8) * 0.15; if (B.t > B.dur) S.next(); break;
      case 'look': p.hd += angTo(p.hd, faceCam) * 0.05; headYaw = Math.sin(B.t * 2.2) * 0.6; headX = -0.08; if (B.t > B.dur) S.next(); break;
      case 'walk': if (walkTo(B.tx, B.tz, 0.04, 0.9) < 0.05) S.go(Math.random() < 0.5 ? 'idle' : 'look', 2); break;
      case 'sit': p.hd += angTo(p.hd, faceCam) * 0.05; bodyY = -0.1; lean = -0.12; tailSpeed *= 1.6; headX = -0.06; if (B.t > B.dur) S.next(); break;
      case 'box': { const f = S.front('box', 1.15 * KR('box')); const d = walkTo(f[0], f[1], 0.04, 1.0); if (d < 0.08) { const sp = SPOT.box; p.hd += angTo(p.hd, Math.atan2(sp[0] - p.x, sp[1] - p.z)) * 0.2; headX = 0.35 + Math.max(0, Math.sin(B.t * 9)) * 0.25; headDY = -0.12; tailSpeed *= 2.2; hop = Math.abs(Math.sin(B.t * 4.5)) * 0.05; } else B.t = Math.min(B.t, 0.1); if (B.t > B.dur) S.go('spin', 1.6); break; }
      case 'shelf': { const f = S.front('shelf', 1.25 * KR('shelf')); const d = walkTo(f[0], f[1], 0.04, 1.0); if (d < 0.08) { const sp = SPOT.shelf; p.hd += angTo(p.hd, Math.atan2(sp[0] - p.x, sp[1] - p.z)) * 0.2; headX = -0.32; headYaw = Math.sin(B.t * 1.4) * 0.35; tailSpeed *= 1.4; } else B.t = Math.min(B.t, 0.1); if (B.t > B.dur) S.go('look', 2); break; }
      case 'sleep': if (S.hasBed() && S.o.mood !== 'sleep' && !S.onBed) { const tent = S.sleepAt === 'tent';
          if (tent && !B.door) { const dr = S.tentDoor(); B.t = 0; if (walkTo(dr[0], dr[1], 0.05, 0.9) < 0.1) B.door = 1; else { if (B.lab !== 1) { B.lab = 1; S.status('bed'); } break; } } // 帳篷要從門口走進去
          const sp = S.sleepSpot(); const d = walkTo(sp[0], sp[1], 0.03, tent ? 0.6 : 0.9); B.t = 0; if (d < 0.06) { S.onBed = true; S.inTent = tent; S.status('sleep'); } else { if (B.lab !== 1) { B.lab = 1; S.status('bed'); } break; } }
        if (S.o.mood === 'sleep' && S.hasBed() && !S.onBed) { const sp = S.sleepSpot(); p.x = sp[0]; p.z = sp[1]; S.onBed = true; S.inTent = S.sleepAt === 'tent'; }
        if (S.onBed && S.sleepAt === 'tent') p.hd += angTo(p.hd, SPOT.tent[2]) * 0.1; // 頭朝門口睡
        else if (S.onBed && S.sleepAt === 'home') p.hd += angTo(p.hd, Math.PI) * 0.1;
        bodyY = -0.28; headDY = -0.35; headX = 0.32; eyesOpen = false; breath = 1.1; amp = 1.8; tailSpeed = 0; if (B.stir > 0) { B.stir -= dt; headYaw = Math.sin(B.stir * 18) * 0.12; } if (B.t > B.dur) { S.onBed = false; S.wokeAt = performance.now(); S.go('stretch', 2.4); } break;
      case 'use': { const f = B.f, F = S.F && S.F[f]; if (!F) { S.go('look', 2); break; }
        const P = (x, y, z) => S.fpt(f, x, y, z), fd = SPOT[f][2], ease = x => x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
        const go = (a, ph) => { if (walkTo(a.x, a.z, 0.04, 1.15) < 0.08) { B.ph = ph; B.t = 0; return true; } B.t = 0; return false; };
        const hopFT = (a, b, h, dur, ph) => { const k = Math.min(1, B.t / dur), e = ease(k); p.x = a.x + (b.x - a.x) * e; p.z = a.z + (b.z - a.z) * e; B.ry = a.y + (b.y - a.y) * e + Math.sin(Math.PI * k) * h; legPhase = t * 11; if (k >= 1) { B.ph = ph; B.t = 0; } };
        const face = (x, z, k) => { p.hd += angTo(p.hd, Math.atan2(x - p.x, z - p.z)) * (k || 0.15); };
        const done = n => { B.ry = 0; S.go(n || (Math.random() < 0.5 ? 'spin' : 'look'), n === 'roll' ? 3.2 : 1.8); };
        if (f === 'sofa') { const fr = P(0, 0, 1.25), seat = P(0, 0.6, 0.08); seat.y = Math.max(0.3, seat.y);
          if (B.ph === 0) go(fr, 1); else if (B.ph === 1) { B.a = B.a || new T.Vector3(p.x, 0, p.z); hopFT(B.a, seat, 0.5, 0.6, 2); p.hd += angTo(p.hd, fd) * 0.2; }
          else if (B.ph === 2) { if (B.t < 0.1) { S.status('sofa'); S.face('happy', 6); S.hearts(2); } p.hd += angTo(p.hd, fd) * 0.15; B.ry = seat.y; bodyY = -0.12; lean = -0.15; tailSpeed *= 1.5; eyesOpen = B.t < 2.5 || B.t > 5; headYaw = Math.sin(B.t * 0.8) * 0.2; breath = 1.4; if (B.t > 7) { B.ph = 3; B.t = 0; B.a = null; } }
          else { B.a = B.a || new T.Vector3(p.x, B.ry, p.z); hopFT(B.a, fr, 0.4, 0.5, 9); if (B.ph === 9) done(); } }
        else if (f === 'slide') { const b1 = P(0.95, 0, -0.75), b2 = P(-0.95, 0, -0.75), bot = Math.hypot(b1.x, b1.z) < Math.hypot(b2.x, b2.z) ? b1 : b2, top = P(0, 1.3, -0.45), lip = P(0, 1.27, -0.1), end = P(0, 0.1, 1.3), out = P(0, 0, 1.9);
          if (B.ph === 0) { if (go(bot, 1)) S.status('slide'); }
          else if (B.ph === 1) { const k = Math.min(1, B.t / 1.6); p.x = bot.x + (top.x - bot.x) * k; p.z = bot.z + (top.z - bot.z) * k; B.ry = top.y * k; p.hd += angTo(p.hd, fd) * 0.2; legPhase = t * 14; lean = -0.25; if (k >= 1) { B.ph = 2; B.t = 0; } }
          else if (B.ph === 2) { p.x = top.x; p.z = top.z; B.ry = top.y; p.hd += angTo(p.hd, fd) * 0.2; tailSpeed *= 2.5; headYaw = Math.sin(B.t * 6) * 0.3; if (B.t < 0.1) S.face('surprise', 0.8); if (B.t > 0.9) { B.ph = 3; B.t = 0; S.status('slidego'); S.face('happy', 3); } }
          else if (B.ph === 3) { const k = Math.min(1, B.t / 0.95), e = k * k; const a = B.t < 0.15 ? top : lip; p.x = a.x + (end.x - a.x) * e; p.z = a.z + (end.z - a.z) * e; B.ry = a.y + (end.y - a.y) * e; lean = 0.35; p.hd = fd; tailSpeed = 0; eyesOpen = false; if (k >= 1) { B.ph = 4; B.t = 0; S.hearts(3); } }
          else if (B.ph === 4) { B.ry = 0; const k = Math.min(1, B.t / 0.4); p.x += (out.x - p.x) * k * 0.3; p.z += (out.z - p.z) * k * 0.3; hop = Math.abs(Math.sin(B.t * 9)) * 0.25; if (B.t > 0.8) { B.n = (B.n || 0) + 1; if (B.n < 2 && Math.random() < 0.6) { B.ph = 0; B.t = 0; } else done('spin'); } } }
        else if (f === 'aquarium') { const fr = P(0, 0, 1.05);
          if (B.ph === 0) { if (go(fr, 1)) { S.status('aquarium'); F.userData.ex = 6; } }
          else { const sp = SPOT.aquarium; face(sp[0], sp[1], 0.2); headYaw = Math.sin(t * 1.9) * 0.45; headX = -0.15; tailSpeed *= 2; if (Math.sin(B.t * 2.2) > 0.85 && p.legs[0]) { p.legs[0].position.y = p.legs[0].userData.y + 0.35; p.legs[0].position.z = p.legs[0].userData.z + 0.18; S.face('surprise', 0.4); } else if (p.legs[0]) p.legs[0].position.z = p.legs[0].userData.z; if (B.t > 6) { if (p.legs[0]) p.legs[0].position.z = p.legs[0].userData.z; S.hearts(2); done(); } } }
        else if (f === 'table') { const sl = P(0.95, 0, 0.55), stool = P(0.95, 0.44, 0), mid = SPOT.table;
          if (B.ph === 0) go(sl, 1); else if (B.ph === 1) { B.a = B.a || new T.Vector3(p.x, 0, p.z); hopFT(B.a, stool, 0.45, 0.55, 2); face(mid[0], mid[1], 0.2); }
          else if (B.ph === 2) { if (B.t < 0.1) { S.status('table'); S.face('happy', 5); } face(mid[0], mid[1], 0.2); B.ry = stool.y; bodyY = -0.1; headX = Math.sin(B.t * 1.3) > 0.4 ? 0.3 : -0.1; tailSpeed *= 1.8; if (B.t > 5) { B.ph = 3; B.t = 0; B.a = null; } }
          else { B.a = B.a || new T.Vector3(p.x, B.ry, p.z); hopFT(B.a, sl, 0.35, 0.45, 9); if (B.ph === 9) done(); } }
        else if (f === 'xtree') { const fr = P(0, 0, 1.4);
          if (B.ph === 0) { if (go(fr, 1)) { S.status('xtree'); F.userData.ex = 5; S.face('surprise', 1); } }
          else { const sp = SPOT.xtree; face(sp[0], sp[1], 0.2); headX = -0.4; tailSpeed *= 2.5; hop = B.t > 1.2 ? Math.abs(Math.sin(B.t * 6)) * 0.2 : 0; if (B.t > 1.2 && B.t < 1.3) S.face('happy', 4); if (B.t > 4.5) { S.hearts(3); done('spin'); } } }
        else if (f === 'plant') { const fr = P(0, 0, 0.95);
          if (B.ph === 0) { if (go(fr, 1)) S.status('plant'); }
          else { const sp = SPOT.plant; face(sp[0], sp[1], 0.2); if (B.t < 2.2) { headX = 0.15 + Math.max(0, Math.sin(B.t * 14)) * 0.08; eyesOpen = B.t < 1.4; } else if (B.t < 2.6) { if (!B.sn) { B.sn = 1; S.status('sneeze'); S.face('surprise', 1.2); F.userData.ex = 1.2; S.o.onSneeze && S.o.onSneeze(); } headX = -0.35; hop = 0.25; lean = -0.2; } else { headX = 0; S.face('happy', 1.5); if (B.t > 3.6) done(); } } }
        else if (f === 'tent') { const dr = S.tentDoor(), ins = S.fpt('tent', 0, 0, -0.1);
          if (B.ph === 0) { if (go(new T.Vector3(dr[0], 0, dr[1]), 1)) S.status('tent'); }
          else if (B.ph === 1) { if (walkTo(ins.x, ins.z, 0.04, 0.7) < 0.08) { B.ph = 2; B.t = 0; S.inTent = true; } else B.t = 0; }
          else { p.hd += angTo(p.hd, fd) * 0.12; bodyY = -0.15; headYaw = Math.sin(B.t * 1.5) * 0.5; headX = Math.sin(B.t * 3) > 0.7 ? -0.2 : 0; tailSpeed *= 2; if (B.t > 1 && B.t < 1.1) S.face('happy', 4); if (B.t > 6) done('look'); } }
        else if (f === 'home') { const fr = S.front('home', 0.95 * KR('home'));
          if (B.ph === 0) { if (go(new T.Vector3(fr[0], 0, fr[1]), 1)) S.status('homepeek'); }
          else { if (B.t < 2.5) { p.hd += angTo(p.hd, fd + Math.PI) * 0.15; headX = 0.3; lean = 0.15; tailSpeed *= 2.5; } else { p.hd += angTo(p.hd, faceCam) * 0.12; if (B.t < 2.6) S.face('happy', 2); hop = Math.abs(Math.sin(B.t * 6)) * 0.12; } if (B.t > 4.2) done(); } }
        else if (['xlights', 'xsnow', 'xsanta', 'xgifts', 'xdeer'].includes(f)) { const fr = P(0, 0, f === 'xgifts' ? 1.0 : 1.2), sp = CRIT[f] ? [F.position.x, F.position.z] : SPOT[f];
          if (B.ph === 0) { if (go(fr, 1)) { S.status(f); F.userData.ex = 4.5; S.face(f === 'xgifts' || f === 'xsanta' ? 'surprise' : 'happy', 1); } }
          else { const dur = 4.5; face(sp[0], sp[1], 0.2);
            if (f === 'xlights') { headX = -0.35; headYaw = Math.sin(B.t * 2) * 0.35; tailSpeed *= 2.5; }
            else if (f === 'xsnow') { headX = B.t < 1.5 ? 0.1 + Math.max(0, Math.sin(B.t * 14)) * 0.06 : -0.15; hop = B.t > 1.6 ? Math.abs(Math.sin(B.t * 6)) * 0.2 : 0; if (B.t > 1.5 && B.t < 1.6) S.face('happy', 3); }
            else if (f === 'xsanta') { if (p.legs[0]) { p.legs[0].position.y = p.legs[0].userData.y + 0.4 + Math.sin(B.t * 10) * 0.08; p.legs[0].position.z = p.legs[0].userData.z + 0.15; } headX = -0.2; tailSpeed *= 3; if (B.t > 1 && B.t < 1.1) S.hearts(3); }
            else if (f === 'xgifts') { headX = 0.2; hop = Math.abs(Math.sin(B.t * 5)) * 0.15; tailSpeed *= 3; if (B.t > 1.2 && B.t < 1.3) { S.face('happy', 3); S.hearts(4); } }
            else { const a = B.t * 1.6, r = 1.15 * KR(f), cx = B.cx !== undefined ? B.cx : (B.cx = sp[0] * 0.85), cz = B.cz !== undefined ? B.cz : (B.cz = sp[1] * 0.85); p.x = Math.max(-5, Math.min(5, cx + Math.sin(a) * r)); p.z = cz + Math.cos(a) * r; p.hd = a + Math.PI / 2; legPhase = t * 12; hop = Math.abs(Math.sin(B.t * 8)) * 0.12; }
            if (B.t > dur) { if (p.legs[0]) { p.legs[0].position.y = p.legs[0].userData.y; p.legs[0].position.z = p.legs[0].userData.z; } done(f === 'xsanta' ? 'look' : 'spin'); } } }
        else if (f === 'xmusic') { const fr = P(0, 0, 1.1);
          if (B.ph === 0) { if (go(fr, 1)) { const sec = Math.max(0, ((S.musicEnd || 0) - performance.now()) / 1000); if (sec < 1) { done(); } else { S.go('dance', sec); S.status('xmusic'); S.face('happy', sec); S.hearts(3); } } } }
        else if (f === 'rug') { const c = SPOT.rug; if (walkTo(c[0], c[1] + 0.2, 0.05, 1.1) < 0.1) { S.status('rug'); done('roll'); } else B.t = 0; }
        break; }
      case 'ride': { const sp = SPOT.swing; if (!S.ride) { const f = S.front('swing', 1.0 * KR('swing')); if (walkTo(f[0], f[1], 0.05, 1.1) < 0.08) { S.ride = true; p.x = sp[0]; p.z = sp[1]; } B.t = Math.min(B.t, 0.1); } else { p.hd = sp[2]; bodyY = -0.1; lean = -0.1; tailSpeed *= 2; eyesOpen = Math.sin(t * 1.6) > -0.6; } if (B.t > B.dur) { S.ride = false; const f = S.front('swing', 1.0 * KR('swing')); p.x = f[0]; p.z = f[1]; S.go('spin', 1.4); } break; }
      case 'sand': { const sp = SPOT.sandbox; const d = walkTo(sp[0], sp[1] - 0.1, 0.4, 1.0); if (d < 0.45) { headX = 0.35 + Math.max(0, Math.sin(B.t * 10)) * 0.25; headDY = -0.15; tailSpeed *= 2; if (p.legs[0]) p.legs[0].position.y = p.legs[0].userData.y + Math.abs(Math.sin(B.t * 12)) * 0.15; } else B.t = Math.min(B.t, 0.1); if (B.t > B.dur) S.go('look', 2); break; }
      case 'stretch': p.hd += angTo(p.hd, faceCam) * 0.05; { const k = Math.sin(Math.min(1, B.t / B.dur) * Math.PI); lean = 0.38 * k; bodyY = -0.06 * k; headX = -0.25 * k; eyesOpen = k < 0.6; tailSpeed *= 0.5; } if (B.t > B.dur) S.go('look', 2); break;
      case 'scratch': p.hd += angTo(p.hd, faceCam) * 0.05; bodyY = -0.1; lean = -0.12; headYaw = 0.35; headX = 0.1; if (p.legs[3]) { p.legs[3].position.y = p.legs[3].userData.y + 0.25 + Math.abs(Math.sin(B.t * 22)) * 0.12; } eyesOpen = Math.sin(B.t * 3) > -0.3; if (B.t > B.dur) S.go('idle', 1.2); break;
      case 'chase': p.hd -= dt * 5.5; headYaw = -0.6; hop = Math.abs(Math.sin(B.t * 11)) * 0.08; tailSpeed *= 3; legPhase = t * 12; if (B.t > B.dur) S.go('sit', 2.5); break;
      case 'roll': { // 打滾：先趴低 → 以身體中心為軸側滾一整圈（翻到肚子朝上時腳踢一踢）→ 站起來甩一甩
        const k = Math.min(1, B.t / B.dur), H = 0.95, e = x => x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
        const rk = Math.max(0, Math.min(1, (k - 0.18) / 0.64)); const th = e(rk) * Math.PI * 2;
        p.hd += angTo(p.hd, faceCam + Math.PI / 2) * 0.2; // 側身對著小朋友，看得到肚子翻上來
        if (k < 0.18) { bodyY = -0.18 * (k / 0.18); lean = 0.15 * (k / 0.18); }
        else if (k < 0.82) { bodyY = -0.18; legPhase = Math.abs(Math.sin(th / 2)) > 0.8 ? t * 18 : null; }
        else { const q = (k - 0.82) / 0.18; bodyY = -0.18 * (1 - q); headYaw = Math.sin(q * Math.PI * 6) * 0.35 * (1 - q); }
        const hc = H - 0.25 * Math.pow(Math.sin(th / 2), 2); B.rz = th; B.ry = hc - H * Math.cos(th); B.rxo = H * Math.sin(th); tailSpeed *= 2.5;
        if (B.t > B.dur) { B.rz = 0; B.ry = 0; B.rxo = 0; S.go('idle', 1.2); } break; }
      case 'zoom': { const tp = B.pts[0]; if (!tp) { S.go('sit', 2.5); break; } if (walkTo(tp[0], tp[1], 0.05, 2.6) < 0.08) B.pts.shift(); hop = Math.abs(Math.sin(t * 15)) * 0.14; tailSpeed *= 2.5; break; }
      case 'fetch': { const bl = S.fball; if (!bl) { S.go('idle', 1); break; } if (B.ph === 0) { B.k = Math.min(1, B.k + dt * 1.1); const e = B.k; bl.position.set(B.from[0] + (B.to[0] - B.from[0]) * e, Math.sin(e * Math.PI) * 1.6 + 0.2, B.from[1] + (B.to[1] - B.from[1]) * e); if (e >= 1) B.ph = 1; } if (B.ph <= 1) { const d = walkTo(bl.position.x, bl.position.z, 0.55, 2.4); hop = Math.abs(Math.sin(t * 14)) * 0.12; tailSpeed *= 2.5; if (B.ph === 1 && d < 0.6) B.ph = 2; } if (B.ph === 2) { const d = walkTo(0, 1.2, 0.05, 1.6); bl.position.set(p.x + Math.sin(p.hd) * 0.75, 0.85, p.z + Math.cos(p.hd) * 0.75); if (d < 0.1) { B.ph = 3; B.t = 0; S.status('fetchok'); } } if (B.ph === 3) { p.hd += angTo(p.hd, faceCam) * 0.12; bl.position.set(p.x + Math.sin(p.hd) * 0.85, 0.15, p.z + Math.cos(p.hd) * 0.85); hop = Math.abs(Math.sin(t * 9)) * 0.1; tailSpeed *= 3; if (B.t > 2) { S.world.remove(bl); S.fball = null; S.go('sit', 2.5); } } break; }
      case 'dance': p.hd += angTo(p.hd, faceCam) * 0.1; hop = Math.abs(Math.sin(B.t * 7)) * 0.22; B.rz = Math.sin(B.t * 7) * 0.22; headYaw = Math.sin(B.t * 3.5) * 0.4; tailSpeed *= 3; if (B.t > B.dur) { B.rz = 0; S.go('idle', 1.5); } break;
      case 'shake': p.hd += angTo(p.hd, faceCam) * 0.12; bodyY = -0.1; lean = -0.15; headX = -0.08; tailSpeed *= 2.5; if (p.legs[0]) { const k = Math.min(1, B.t * 3) * (B.t < B.dur - 0.4 ? 1 : Math.max(0, (B.dur - B.t) / 0.4)); p.legs[0].position.y = p.legs[0].userData.y + 0.55 * k; p.legs[0].position.z = 0.42 + 0.22 * k + Math.sin(B.t * 10) * 0.04 * k; } if (B.t > B.dur) { if (p.legs[0]) p.legs[0].position.z = 0.42; S.go('sit', 2); } break;
      case 'wave': p.hd += angTo(p.hd, faceCam) * 0.12; bodyY = -0.08; lean = -0.2; tailSpeed *= 2; if (p.legs[0]) { const k = Math.min(1, B.t * 3) * (B.t < B.dur - 0.4 ? 1 : Math.max(0, (B.dur - B.t) / 0.4)); p.legs[0].position.y = p.legs[0].userData.y + 0.9 * k; p.legs[0].position.x = -0.48 - 0.25 * k + Math.sin(B.t * 12) * 0.12 * k; } headYaw = Math.sin(B.t * 6) * 0.12; if (B.t > B.dur) { if (p.legs[0]) p.legs[0].position.x = -0.48; S.go('idle', 1.2); } break;
      case 'bow': p.hd += angTo(p.hd, faceCam) * 0.12; { const k = Math.sin(Math.min(1, B.t / B.dur) * Math.PI); lean = 0.45 * k; headX = 0.35 * k; eyesOpen = k < 0.7; } if (B.t > B.dur) S.go('idle', 1.2); break;
      case 'flip': p.hd += angTo(p.hd, faceCam) * 0.12; { const k = Math.min(1, B.t / B.dur), e2 = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; B.ry = Math.sin(k * Math.PI) * 1.4; B.flipX = -e2 * Math.PI * 2; } if (B.t > B.dur) { B.ry = 0; B.flipX = 0; S.go('sit', 2); } break;
      case 'heart': p.hd += angTo(p.hd, faceCam) * 0.12; bodyY = -0.1; lean = -0.12; tailSpeed *= 2.5; [0, 1].forEach(i => { const l = p.legs[i]; if (l) l.position.y = l.userData.y + 0.6 * Math.min(1, B.t * 3); }); headYaw = Math.sin(B.t * 2) * 0.1; if (B.t > B.dur) S.go('idle', 1.2); break;
      case 'sniff': { if (walkTo(B.tx, B.tz, 0.05, 0.7) < 0.08) { headX = 0.4; headDY = -0.15; headYaw = Math.sin(B.t * 5) * 0.25; tailSpeed *= 1.5; } else B.t = Math.min(B.t, 0.1); if (B.t > B.dur) S.go('look', 2); break; }
      case 'yawn': p.hd += angTo(p.hd, faceCam) * 0.05; { const k = Math.sin(Math.min(1, B.t / B.dur) * Math.PI); headX = -0.4 * k; eyesOpen = k < 0.5; lean = -0.08 * k; } if (B.t > B.dur) S.go('sit', 3); break;
      case 'dirty': { const dd = S.dirt && S.dirt[0]; if (!dd) { S.go('idle', 1); break; } const d = walkTo(dd.position.x, dd.position.z, 0.9, 0.8); if (d < 1) { headX = 0.35; headYaw = Math.sin(B.t * 3) * 0.3; S.face('sad', 0.3); } else B.t = Math.min(B.t, 0.1); if (B.t > B.dur) S.go('look', 2); break; }
      case 'carry': { const it = B.it; if (!it || (!it.parent)) { S.go('idle', 1); break; }
        if (B.ph === 0) { const d = walkTo(it.position.x, it.position.z, 0.75, 1.2); if (d < 0.8) { headX = 0.4; headDY = -0.2; if (B.t > 0.6) { B.ph = 1; B.sc = it.scale.x; it.userData.held = true; p.head.attach(it); it.position.set(0, -0.45, 0.95); it.rotation.set(0, 0, 0); it.scale.setScalar(Math.min(0.75, B.sc) / 0.85); /* 跟著寵物大小：小時候叼小小的，長大叼大的 */ S.carry = it; [B.tx, B.tz] = B.spot(1.5); B.t = 0; S.face('happy', 2); S.status('carry'); } } else B.t = 0; }
        else if (B.ph === 1) { tailSpeed *= 2.5; hop = Math.abs(Math.sin(t * 10)) * 0.08; if (walkTo(B.tx, B.tz, 0.05, 1.0) < 0.08 || B.t > 6) { B.ph = 2; B.t = 0; } }
        else { headX = 0.35; if (B.t > 0.5) { S.world.attach(it); it.position.y = 0; it.rotation.x = it.rotation.z = 0; it.scale.setScalar(B.sc); it.userData.held = false; S.carry = null; const u = it.userData; if (u.from === 'main') { u.from = 'main'; } S.o.onItemDrop && S.o.onItemDrop(u.e, u.from === 'main' ? 'main' : 'floor', +it.position.x.toFixed(2), +it.position.z.toFixed(2), true); S.go('sit', 2.5); } }
        break; }
      case 'spin': p.hd += dt * 7.5; hop = Math.abs(Math.sin(B.t * 7.5)) * 0.18; tailSpeed *= 2; if (B.t > B.dur) S.go('idle', 1.5); break;
      case 'eat': { const d = walkTo(S.bowl.position.x, S.bowl.position.z, 0.75, 0.9); if (d <= 0.8) { headX = 0.3 + Math.max(0, Math.sin(B.t * 10)) * 0.2; headDY = -0.2; tailSpeed *= 1.5; } if (B.t > B.dur) { S.bowl.visible = false; S.go('sit', 2.5); } break; }
      case 'ball': case 'toy': {
        const toy = S.toy; if (!toy) { S.go('idle', 1); break; }
        if (B.roll < 1) { B.roll = Math.min(1, B.roll + dt * 0.9); const k = 1 - (1 - B.roll) ** 3; toy.position.x = B.bx + (B.tx - B.bx) * k; toy.position.z = B.bz + (B.tz - B.bz) * k; if (B.name === 'ball') { if (toy.userData.car) toy.rotation.y = Math.atan2(B.tx - B.bx, B.tz - B.bz); else { toy.rotation.x += dt * 8 * (1 - k); toy.position.y = Math.abs(Math.sin(B.roll * Math.PI * 2)) * 0.25 * (1 - B.roll); } } }
        const d = walkTo(toy.position.x, toy.position.z, 0.95, 1.6); if (d > 0.97) { hop = Math.abs(Math.sin(t * 13)) * 0.12; tailSpeed *= 2; }
        else if (B.roll >= 1) { if (B.name === 'toy') { hop = Math.abs(Math.sin(t * 9)) * 0.2; p.hd += angTo(p.hd, Math.atan2(toy.position.x - p.x, toy.position.z - p.z)) * 0.2; tailSpeed *= 2; if (B.t > B.dur) S.go('sit', 3); }
          else { B.kicks++; if (B.kicks >= 5) { toy.position.y = 0; S.go('sit', 3); } else { const sp = B.spot(0.9); B.bx = toy.position.x; B.bz = toy.position.z; B.tx = sp[0]; B.tz = sp[1]; B.roll = 0; } } }
        break; }
    } else p.hd += angTo(p.hd, faceCam) * 0.1;
    if (p.wear) p.wear.children.forEach(w => w.userData.anim && w.userData.anim(t, S));
    if (S.F) { const B = S.B || {}, F = S.F; if (F.swing) F.swing.userData.ride = !!S.ride; if (F.sofa) F.sofa.userData.sit = B.name === 'use' && B.f === 'sofa' && B.ph === 2; if (F.table) F.table.userData.sit = B.name === 'use' && B.f === 'table' && B.ph === 2; if (F.bed) F.bed.userData.sleep = B.name === 'sleep' && S.onBed && S.sleepAt === 'bed';
      if (F.sandbox) { const sp = SPOT.sandbox, dg = B.name === 'sand' && Math.hypot(p.x - sp[0], p.z - sp[1]) < 0.6; F.sandbox.userData.dig = dg; if (dg) { const v = new T.Vector3(p.x + Math.sin(p.hd) * 0.35, 0, p.z + Math.cos(p.hd) * 0.35); F.sandbox.worldToLocal(v); F.sandbox.userData.digAt = v; } } }
    if (S.F) for (const k in S.F) { const a = S.F[k].userData.anim; if (a) a(t); }
    [S.toy, ...(S.pick || [])].forEach(o => { if (o && o.userData.anim) o.userData.anim(t); });
    S.critters(dt, t); S.followCam(dt);
    if (S.o.onHorizon && S.cam) { const v = new T.Vector3(S.camX || 0, 0, -9).project(S.cam), f = (1 - v.y) / 2; if (S.hzF === undefined || Math.abs(f - S.hzF) > 0.002) { S.hzF = f; S.o.onHorizon(f); } } /* 告訴外面 3D 地平線在畫面哪裡，讓背景插畫對齊 */
    /* 家具擋到寵物的時候，那件家具變半透明，小朋友永遠看得到寵物 */
    if (S.F && S.cam && (S.fr % 6 === 0)) { const fs = Object.values(S.F), hide = new Set(); const c = S.cam.position, sc = p.root.scale.x;
      [1.0, 2.2].forEach(hy => { const tg = p.root.getWorldPosition(new T.Vector3()); tg.y += hy * sc; const dir = tg.clone().sub(c), dist = dir.length(); S.rcF = S.rcF || new T.Raycaster(); S.rcF.camera = S.cam; S.rcF.set(c, dir.normalize()); S.rcF.far = dist - 0.4 * sc;
        S.rcF.intersectObjects(fs, true).forEach(h => { let o = h.object; while (o && !fs.includes(o)) o = o.parent; if (o && o !== S.F.rug) hide.add(o); }); });
      fs.forEach(f => { f.userData.fw = hide.has(f) ? 0.28 : 1; }); }
    if (S.F) for (const k in S.F) { const f = S.F[k], w = f.userData.fw === undefined ? 1 : f.userData.fw; if (Math.abs((f.userData.fa || 1) - w) > 0.01) { f.userData.fa = (f.userData.fa || 1) + (w - (f.userData.fa || 1)) * Math.min(1, dt * 6); const a = f.userData.fa;
      f.traverse(m => { if (m.isMesh && m.userData.op0 !== undefined) { m.material.opacity = m.userData.op0 * a; m.material.transparent = m.userData.tr0 || a < 0.99; m.material.depthWrite = a > 0.99; } }); } }
    if (S.toy && S.toy.userData.kite) { const k = S.toy.userData.kite; k.position.y = 2.6 + Math.sin(t * 1.3) * 0.15; k.rotation.z = Math.sin(t * 1.7) * 0.2; }
    // 套用姿勢
    if (S.manT && now < S.manT) p.hd = S.manHd;
    { const sw = S.ride && S.F && S.F.swing ? Math.sin(t * 1.6) * 0.35 : 0; const ro = B.rxo || 0; p.root.position.set(p.x + Math.cos(p.hd) * ro + Math.sin(SPOT.swing[2]) * Math.sin(sw) * 1.4 * KR('swing'), (B.ry || 0) + (S.ride ? (0.32 + (1 - Math.cos(sw)) * 1.2) * KR('swing') : S.onBed && S.sleepAt === 'bed' ? 0.26 * KR('bed') : 0), p.z - Math.sin(p.hd) * ro + Math.cos(SPOT.swing[2]) * Math.sin(sw) * 1.4 * KR('swing')); } p.root.rotation.order = 'YXZ'; p.root.rotation.y = p.hd; p.root.rotation.x = B.flipX || 0; if (B.flipX) { const th = B.flipX; p.root.position.x -= Math.sin(th) * Math.sin(p.hd); p.root.position.y += 1 - Math.cos(th); p.root.position.z -= Math.sin(th) * Math.cos(p.hd); } p.root.rotation.z = (B.rz || 0) + (p.kind === 'penguin' && legPhase !== null ? Math.sin(legPhase) * 0.08 : 0);
    const br = reduce ? 0 : Math.sin(t * breath);
    p.body.scale.set(1 + br * 0.012 * amp, (1 - br * 0.018 * amp) * (B.name === 'sleep' ? 0.86 : 1), 1 + br * 0.012 * amp);
    p.body.position.y = bodyY + hop; p.body.rotation.x = lean + (B.name === 'sleep' ? 0.12 : 0);
    const hy = p.head.userData.y + headDY; p.head.position.y += (hy - p.head.position.y) * 0.12;
    p.head.rotation.x += (headX - p.head.rotation.x) * 0.15; p.head.rotation.y += (headYaw - p.head.rotation.y) * 0.12; p.head.rotation.z = reduce ? 0 : Math.sin(t * 0.9) * 0.05;
    p.ears.forEach((e, i) => { e.rotation.x = B.name === 'sleep' ? 0.35 : (reduce ? 0 : Math.max(0, Math.sin(t * 1.7 + i)) * 0.12); });
    p.flaps.forEach((f, i) => { f.rotation.x = legPhase !== null ? Math.sin(legPhase + i * Math.PI) * 0.3 : 0; });
    if (p.tail && !reduce) { if (p.kind === 'dog' || p.kind === 'cat') p.tail.rotation.z = tailSpeed ? Math.sin(t * tailSpeed) * (p.kind === 'dog' ? 0.35 : 0.2) : 0; else if (p.kind === 'fox') p.tail.rotation.y = Math.sin(t * (tailSpeed ? 3 : 0)) * 0.35; }
    p.legs.forEach((l, i) => { l.position.y = l.userData.y + (legPhase === null ? 0 : Math.max(0, Math.sin(legPhase + (i === 0 || i === 3 ? 0 : Math.PI))) * 0.14); });
    S.blinkT -= dt; const bl = (!eyesOpen || (S.blinkT < 0 && S.blinkT > -0.14)) ? 0.12 : 1; if (S.blinkT < -0.14) S.blinkT = 2 + Math.random() * 3; p.eyes.forEach(e => { e.scale.y += (bl - e.scale.y) * 0.5; });
    if (S.fx && S.fx.length) S.fx = S.fx.filter(m => { const u = m.userData; if (u.delay > 0) { u.delay -= dt; m.visible = false; return true; } m.visible = true; u.t += dt; m.position.y += dt * 0.7; m.position.x += u.vx * dt; m.material.opacity = 1 - u.t / u.d; if (u.t >= u.d) { S.world.remove(m); m.material.dispose(); return false; } return true; });
    if (S.act) { S.actT += dt;
      if (S.act === 'jump') { const d = 0.75, k = Math.min(1, S.actT / d), h = Math.sin(k * Math.PI); p.root.position.y = h * 1.1; p.body.scale.y *= 1 + h * 0.08; if (S.actT > d) S.act = null; }
      if (S.act === 'pet') { p.head.rotation.z = Math.sin(S.actT * 14) * 0.22 * (1 - S.actT / 1.2); p.eyes.forEach(e => e.scale.y = 0.25); if (S.actT > 1.2) S.act = null; } }
    if (S.tScale) { const sc = p.root.scale.x; if (Math.abs(sc - S.tScale) > 0.002) p.root.scale.setScalar(sc + (S.tScale - sc) * Math.min(1, dt * 1.5)); }
    if (S.food && !S.food.userData.held) { S.food.position.y = 0.6 + Math.sin(t * 3) * 0.08; S.food.rotation.y += dt; } if (S.food && S.food.userData.ring) S.food.userData.ring.material.opacity = 0.5 + Math.sin(t * 5) * 0.35;
    if (S.dirt) S.dirt.forEach((d, i) => { if (S.cleaning) d.scale.setScalar(1 + Math.sin(t * 6 + i) * 0.08); if (d.userData.ring) d.userData.ring.material.opacity = S.cleaning ? 0.55 + Math.sin(t * 6 + i) * 0.35 : 0; (d.userData.flies || []).forEach((f, j) => { const a = t * (3 + j) + j * 2.1; f.position.set(Math.cos(a) * 0.35, 0.45 + Math.sin(t * 7 + j) * 0.12, Math.sin(a * 1.3) * 0.3); }); });
    /* 表情：開心瞇眼＋臉紅、驚訝眼睛變大、有點難過眼睛半閉 */
    { const ex = S.ex && S.ex.t > 0 ? S.ex.k : ''; if (S.ex) S.ex.t -= dt; const ck = ex === 'happy' || S.act === 'pet' ? 1.55 : 1;
      p.cheeks.forEach(c => { const v = c.scale.x / 1.2; const nv = v + (ck - v) * 0.15; c.scale.set(1.2 * nv, 0.7 * nv, 0.4); c.material.opacity = 0.55 + 0.45 * Math.min(1, (nv - 1) * 2 + 0.6); });
      if (ex === 'happy' && eyesOpen) p.eyes.forEach(e => { e.scale.y = Math.min(e.scale.y, 0.32); e.scale.x = 1.15; });
      else if (ex === 'surprise') p.eyes.forEach(e => { e.scale.x = 1.3; e.scale.y = Math.max(e.scale.y, 1.3); });
      else if (ex === 'sad') p.eyes.forEach(e => { e.scale.y = Math.min(e.scale.y, 0.6); e.scale.x = 1; });
      else p.eyes.forEach(e => { e.scale.x += (1 - e.scale.x) * 0.3; }); }
    renderer().render(S.scene, S.cam);
  };

  /* ---------- 小屋：表情、手指互動、食物、家具擺設、地面、時間、成長、打掃、拍照 ---------- */
  Stage.prototype.poke = function () { this.touch = performance.now(); };
  /* 放下孩子拿起來的東西：放到寵物身上 → 衣服就穿上、玩具就叼起來；放到玩具箱、展示櫃旁邊 → 收進去；其他地方 → 擺在地上 */
  Stage.prototype.dropItem = function (it) { const S = this, u = it.userData; u.held = false; it.position.y = 0; const x = it.position.x, z = it.position.z, e = u.e;
    const near = id => S.F[id] && Math.hypot(SPOT[id][0] - x, SPOT[id][1] - z) < 1.3 * KR(id);
    const onPet = Math.hypot(S.pet.x - x, S.pet.z - z) < 0.95;
    let where = onPet ? 'pet' : near('box') ? 'box' : near('shelf') ? 'shelf' : 'floor';
    if (where === 'pet' && u.from !== 'main' && !u.wear) { S.world.attach(it); it.position.set(x, 0, z); S.carryIt(it); }
    if (u.from === 'main' && where === 'floor') { S.o.onItemDrop && S.o.onItemDrop(e, 'main', x, z); return; }
    S.o.onItemDrop && S.o.onItemDrop(e, where, +x.toFixed(2), +z.toFixed(2)); };
  // 寵物叼起東西：走過去、咬在嘴巴、到處走一走再放下
  Stage.prototype.carryIt = function (it) { const S = this; if (!it || S.B.name === 'sleep') return; S.go('carry', 9); S.B.it = it; S.B.ph = 0; };
  Stage.prototype.face = function (k, d) { this.ex = { k, t: d || 1.5 }; };
  Stage.prototype.rub = function () { const S = this; if (S.B.name === 'sleep' && S.o.mood !== 'sleep') return; S.act = 'pet'; S.actT = 0; S.face('happy', 1.6); S.hearts(2); if (S.B.name !== 'sit') S.go('sit', 3); S.o.onRub && S.o.onRub(); };
  // 食物：先出現在寵物旁邊（會上下浮動），孩子用手指拖到嘴邊才會吃
  Stage.prototype.offerFood = function (id, done) {
    const S = this; S.poke(); if (S.food) S.world.remove(S.food); const g = new T.Group(); addGLB(g, id, 0.5);
    const ring = new T.Mesh(new T.TorusGeometry(0.42, 0.04, 8, 32), new T.MeshBasicMaterial({ color: 0xffd54f, transparent: true, opacity: 0.85 })); ring.rotation.x = Math.PI / 2; ring.position.y = -0.05; g.add(ring); g.userData.ring = ring;
    const hit = new T.Mesh(new T.SphereGeometry(0.55, 10, 8), new T.MeshBasicMaterial({ visible: false })); hit.position.y = 0.2; g.add(hit);
    const a = -S.world.rotation.y; g.position.set(S.pet.x + Math.cos(a) * 1.7, 0.6, S.pet.z - Math.sin(a) * 1.7 + 0.6); S.world.add(g); S.food = g; S.foodId = id; S.foodDone = done; S.go('sit', 30);
  };
  Stage.prototype.eatFood = function () { const S = this; if (!S.food) return; S.world.remove(S.food); S.food = null; S.feedId = S.foodId; S.go('eat', 3.2); S.face('happy', 3); S.hearts(4); const d = S.foodDone; S.foodDone = null; d && d(); };
  Stage.prototype.setEdit = function (on) { this.edit = !!on; this.poke(); };
  Stage.prototype.followCam = function (dt) { const S = this; if (!S.placeCam || S.camD === undefined) return; const full = S.edit || S.cleaning; const td = full ? S.camFull : S.camD;
    let tx = 0; if (!full && S.camL > 0) { const v = S.pet.root.getWorldPosition(new T.Vector3()); tx = Math.max(-5.2, Math.min(5.2, v.x)); } // 鏡頭直接對準寵物（不再被房間邊界卡住），寵物跑到最左最右也看得到
    const ty = full ? 1.3 : 1.3 + Math.max(0, (S.B.ry || 0) - 0.3) * 0.75; S.camY += (ty - S.camY) * Math.min(1, dt * 2);
    const k = Math.min(1, dt * 2.4); const nx = S.camX + (tx - S.camX) * k, nd = S.camNow + (td - S.camNow) * k; if (Math.abs(nx - S.camX) + Math.abs(nd - S.camNow) + Math.abs(ty - S.camY) > 0.0005) { S.camX = nx; S.camNow = nd; S.placeCam(); } };
  // 3D 地面：顏色跟背景圖的地面一樣，越遠越淡，接到背景的地平線；有草、沙、雪、木紋等紋路，寵物走遠會有透視感
  const GROUND = { grass: ['#8ccf6a', '#6db552', 'grass'], alishan: ['#6a9a5a', '#4f7f42', 'grass'], autumn: ['#d9a45a', '#c48a42', 'leaf'], beach: ['#f5e0ae', '#ecca86', 'sand'], candy: ['#f8a9c8', '#f08ab5', 'dot'], castle: ['#a5e0a0', '#86c96a', 'grass'], canal: ['#c97a5e', '#b2654a', 'brick'], forest: ['#6aa84f', '#4f8f3a', 'grass'], garden: ['#86c96a', '#68b052', 'grass'], nightmarket: ['#6b4a3a', '#4e342e', 'tile'], ocean: ['#e8d49a', '#d8bd7a', 'sand'], snow: ['#f4f8ff', '#dfe9f7', 'snow'], space: ['#cfd3dc', '#9aa1b0', 'crater'], sunmoon: ['#86c96a', '#6aa84f', 'grass'], taipei101: ['#3b4466', '#262c44', 'tile'], wood: ['#c98c52', '#b07440', 'plank'] };
  function groundTex(c0, c1, kind) {
    const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N; const x = cv.getContext('2d');

    let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    x.globalAlpha = 0.32;
    if (kind === 'grass') { for (let i = 0; i < 26; i++) { x.fillStyle = ['#ffd54f', '#ffffff', '#ff9dbf', '#b39ddb'][i % 4]; const a = rnd() * N, b = rnd() * N; for (let k = 0; k < 5; k++) { x.beginPath(); x.arc(a + Math.cos(k * 1.26) * 4, b + Math.sin(k * 1.26) * 4, 3.2, 0, 7); x.fill(); } } }
    if (kind === 'grass') for (let i = 0; i < 260; i++) { const a = rnd() * N, b = rnd() * N; x.strokeStyle = rnd() < 0.5 ? '#4f9d4a' : '#a6dc84'; x.lineWidth = 2; x.beginPath(); x.moveTo(a, b); x.lineTo(a + (rnd() - 0.5) * 6, b - 7 - rnd() * 6); x.stroke(); }
    if (kind === 'sand' || kind === 'snow' || kind === 'dot') for (let i = 0; i < 1400; i++) { x.fillStyle = kind === 'snow' ? '#ffffff' : kind === 'dot' ? '#ffffff' : '#c9a463'; x.beginPath(); x.arc(rnd() * N, rnd() * N, kind === 'dot' ? 3 + rnd() * 3 : 1 + rnd() * 1.6, 0, 7); x.fill(); }
    if (kind === 'leaf') for (let i = 0; i < 220; i++) { x.fillStyle = ['#d9502f', '#ef7a46', '#f7c15c'][i % 3]; x.save(); x.translate(rnd() * N, rnd() * N); x.rotate(rnd() * 6); x.beginPath(); x.ellipse(0, 0, 7, 3.5, 0, 0, 7); x.fill(); x.restore(); }
    if (kind === 'plank') { x.globalAlpha = 0.5; x.strokeStyle = '#8a5a30'; x.lineWidth = 3; for (let y = 0; y <= N; y += 64) { x.beginPath(); x.moveTo(0, y); x.lineTo(N, y); x.stroke(); for (let k = 0; k < 3; k++) { const a = ((y / 64) % 2 ? 90 : 0) + k * 180 + rnd() * 30; x.beginPath(); x.moveTo(a, y); x.lineTo(a, y + 64); x.stroke(); } } }
    if (kind === 'brick') { x.globalAlpha = 0.45; x.strokeStyle = '#f3d3b8'; x.lineWidth = 3; for (let y = 0; y <= N; y += 32) { x.beginPath(); x.moveTo(0, y); x.lineTo(N, y); x.stroke(); for (let k = 0; k <= N; k += 64) { const xx = k + ((y / 32) % 2 ? 32 : 0); x.beginPath(); x.moveTo(xx, y); x.lineTo(xx, y + 32); x.stroke(); } } x.globalAlpha = 0.12; for (let i = 0; i < 60; i++) { x.fillStyle = rnd() < 0.5 ? '#8a3f2c' : '#e9a184'; x.fillRect(rnd() * N, rnd() * N, 30, 14); } }
    if (kind === 'tile') { x.globalAlpha = 0.35; x.strokeStyle = '#000'; x.lineWidth = 3; for (let y = 0; y <= N; y += 64) { x.beginPath(); x.moveTo(0, y); x.lineTo(N, y); x.stroke(); x.beginPath(); x.moveTo(y, 0); x.lineTo(y, N); x.stroke(); } }
    if (kind === 'crater') for (let i = 0; i < 40; i++) { const a = rnd() * N, b = rnd() * N, r = 6 + rnd() * 18; x.strokeStyle = '#7d8494'; x.lineWidth = 3; x.beginPath(); x.ellipse(a, b, r, r * 0.6, 0, 0, 7); x.stroke(); }
    /* 一整張大圖：紋路重複 6×6，再把「越遠越透明、左右兩邊也淡掉」直接做進透明度（不用 alphaMap，r128 的 alphaMap 會跟著紋路一起重複） */
    const B = 1024, bc = document.createElement('canvas'); bc.width = bc.height = B; const y = bc.getContext('2d');
    const gr = y.createLinearGradient(0, 0, 0, B); gr.addColorStop(0, c0); gr.addColorStop(1, c1); y.fillStyle = gr; y.fillRect(0, 0, B, B);
    const RP = 7.7; const pt = y.createPattern(cv, 'repeat'); y.save(); y.scale(B / RP / N, B / RP / N); y.fillStyle = pt; y.globalAlpha = 0.9; y.fillRect(0, 0, N * RP, N * RP); y.restore(); // 地面 40×40，紋路密度跟原本一樣
    y.globalCompositeOperation = 'destination-in'; // 前後：房間後面（z 約 -7）以前都是草地、再慢慢淡進背景的山丘；前面也慢慢淡掉
    const v = y.createLinearGradient(0, 0, 0, B); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(0.24, 'rgba(0,0,0,0)'); v.addColorStop(0.335, 'rgba(0,0,0,1)'); v.addColorStop(0.57, 'rgba(0,0,0,1)'); v.addColorStop(0.64, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0)'); y.fillStyle = v; y.fillRect(0, 0, B, B);
    const h = y.createLinearGradient(0, 0, B, 0); h.addColorStop(0, 'rgba(0,0,0,0)'); h.addColorStop(0.04, 'rgba(0,0,0,0)'); h.addColorStop(0.2, 'rgba(0,0,0,1)'); h.addColorStop(0.8, 'rgba(0,0,0,1)'); h.addColorStop(0.96, 'rgba(0,0,0,0)'); h.addColorStop(1, 'rgba(0,0,0,0)'); // 左右：在畫面外就淡掉，看不到地板的邊 y.fillStyle = h; y.fillRect(0, 0, B, B);
    const t = new T.CanvasTexture(bc); t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t;
  }
  let FADE = null;
  function fadeTex() { if (FADE) return FADE; const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N; const x = cv.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, N); g.addColorStop(0, '#000'); g.addColorStop(0.2, '#000'); g.addColorStop(0.33, '#fff'); g.addColorStop(1, '#fff'); /* 草地只在地平線附近一小段變透明，不再整片霧霧地蓋住背景的城堡、房子 */ x.fillStyle = g; x.fillRect(0, 0, N, N);
    const h = x.createLinearGradient(0, 0, N, 0); h.addColorStop(0, '#000'); h.addColorStop(0.12, 'rgba(0,0,0,0)'); h.addColorStop(0.88, 'rgba(0,0,0,0)'); h.addColorStop(1, '#000'); x.fillStyle = h; x.fillRect(0, 0, N, N); return (FADE = new T.CanvasTexture(cv)); }
  Stage.prototype.setGround = function (room) {
    const S = this, G = GROUND[room] || GROUND.grass; if (S.gnd) { S.scene.remove(S.gnd); S.gnd.material.map.dispose(); }
    const m = new T.MeshStandardMaterial({ map: groundTex(G[0], G[1], G[2]), color: 0xd8d8d8, transparent: true, roughness: 1, depthWrite: false });
    const g = new T.Mesh(new T.PlaneGeometry(40, 40), m); g.rotation.x = -Math.PI / 2; g.position.set(0, -0.002, 0); g.receiveShadow = false; g.renderOrder = -1; S.scene.add(g); S.gnd = g; S.room = room;
  };
  // 跟著真實時間：白天亮、傍晚偏橘、晚上變暗（燈、魚缸會比較顯眼），晚上寵物比較常打哈欠、想睡覺
  Stage.prototype.setTime = function (h) {
    const S = this; if (h === undefined) { const d = new Date(); h = d.getHours() + d.getMinutes() / 60; } S.hour = h; const L = S.L; if (!L) return;
    const P = h >= 6.5 && h < 16.5 ? [0xfff6e0, 0.8, 0xffffff, 0.85] : h >= 16.5 && h < 18.5 ? [0xffd9b0, 0.7, 0xffc58a, 0.75] : h >= 5.5 && h < 6.5 ? [0xffe2c4, 0.65, 0xffd0a0, 0.6] : [0x9fb3e6, 0.5, 0xbcd0ff, 0.35];
    L.hemi.color.setHex(P[0]); L.hemi.intensity = P[1]; L.sun.color.setHex(P[2]); L.sun.intensity = P[3];
    S.o.onTime && S.o.onTime(h); S.applyLamp();
  };
  /* 檯燈：傍晚到早上自動亮（17:30–6:00），小朋友點一下可以開關；手動開關只算到下一次天亮或天黑，之後又自動 */
  const lampAuto = h => h >= 17.5 || h < 6;
  Stage.prototype.lampOn = function () { const a = lampAuto(this.hour || 12); return this.lampMan && this.lampMan.auto === a ? this.lampMan.on : a; };
  Stage.prototype.applyLamp = function () { const nt = lampAuto(this.hour || 12); if (this.F && this.F.xlights) this.F.xlights.userData.night = nt; if (this.F && this.F.xtree) this.F.xtree.userData.night = nt; ['aquarium', 'bed', 'shelf', 'home'].forEach(k => { if (this.F && this.F[k]) this.F[k].userData.night = nt; }); [this.toy, ...(this.pick || [])].forEach(o => { if (o) o.userData.night = nt; if (o && o.userData.lantern) { if (o.userData.man !== undefined && o.userData.manAt !== nt) delete o.userData.man; o.userData.night = nt; } }); const f = this.F && this.F.lamp, u = f && f.userData.lamp; if (!u) return; const on = this.lampOn(), night = lampAuto(this.hour || 12);
    u.bulb.material.emissiveIntensity = on ? 2.4 : 0.02; u.bulb.material.color.setHex(on ? 0xfff3b0 : 0xd8d2c0); u.shade.material.emissiveIntensity = on ? (night ? 0.9 : 0.5) : 0; u.light.intensity = on ? (night ? 1.7 : 0.8) : 0; if (this.F.xlights) this.F.xlights.userData.night = night; u.halo.material.opacity = on ? (night ? 0.9 : 0.35) : 0; u.pool.material.opacity = on ? (night ? 0.8 : 0.2) : 0; };
  Stage.prototype.toggleLamp = function () { const S = this, on = !S.lampOn(); S.lampMan = { on, auto: lampAuto(S.hour || 12) }; S.applyLamp(); S.face('surprise', 0.7); if (S.B.name !== 'sleep') { const sp = SPOT.lamp; S.manHd = Math.atan2(sp[0] - S.pet.x, sp[1] - S.pet.z); S.manT = performance.now() + 1500; } S.o.onLamp && S.o.onLamp(on); if (!on && lampAuto(S.hour || 12) && S.B.name !== 'sleep' && S.hasBed()) setTimeout(() => { if (S.alive && S.B.name !== 'sleep' && !S.lampOn()) S.go('sleep', 150); }, 1200); }; // 晚上關燈：寵物去睡覺
  // 成長：陪伴值越高，身體大一點點（最多大 15%）
  // 成長：剛養的時候小小隻（50%），陪伴值越高慢慢長大，陪伴 100 長到最大（115%）；變大時是慢慢長的，不是一下子跳
  Stage.prototype.setLove = function (love) { const k = Math.min(1, (love || 0) / 100); this.tScale = 0.5 + 0.65 * k; if (!this.grown) { this.pet.root.scale.setScalar(this.tScale); this.grown = true; } this.lv = Math.floor((love || 0) / 10); };
  // 打掃：髒髒的地方（落葉、泥巴、灰塵球）散在地上，打掃模式時點一下就掃乾淨
  Stage.prototype.setDirt = function (n) {
    /* 髒髒的地方要「一眼看得出來」：放在畫面前半部（離鏡頭近）、深色泥巴＋飛來飛去的小蒼蠅、亂丟的果皮紙屑、大灰塵球；位置分散、避開家具和玩具 */
    const S = this; (S.dirt || []).forEach(d => S.world.remove(d)); S.dirt = [];
    const SP = [[1.7, 1.1], [-1.8, 1.2], [2.5, -0.2], [-2.6, 0.1], [0.5, 2.0], [-0.6, 2.1], [3.0, 1.4], [-3.1, 1.5]];
    const free = (x, z) => !(S.block || []).some(b => Math.hypot(b[0] - x, b[1] - z) < 1.3) && !(S.items || []).some(o => Math.hypot(o.position.x - x, o.position.z - z) < 0.8) && Math.hypot(x, z) > 1.0 && !S.dirt.some(d => Math.hypot(d.position.x - x, d.position.z - z) < 1);
    const spots = SP.filter(([x, z]) => free(x, z));
    for (let i = 0; i < n; i++) { const g = new T.Group(), k = i % 3;
      if (k === 0) { const m = new T.Mesh(new T.CircleGeometry(0.55, 22), new T.MeshStandardMaterial({ color: 0x4a2e16, roughness: 1 })); m.rotation.x = -Math.PI / 2; m.scale.set(1.15, 0.8, 1); m.position.y = 0.012; g.add(m);
        [[0.25, 0.1], [-0.2, -0.15], [0.05, 0.2]].forEach(([x, z]) => g.add(sph(0.1, 0x3a2410, [1, 0.45, 1], [x, 0.03, z], 8)));
        g.userData.flies = [0, 1, 2].map(f => { const fl = sph(0.045, 0x222222, null, [0, 0.6, 0], 6); g.add(fl); return fl; }); }
      if (k === 1) { [[0x8bc34a, 0.1, 0], [0xffc107, -0.22, 0.12], [0xd9502f, 0.2, -0.15]].forEach(([c, x, z], j) => { const l = sph(0.16, c, [1.7, 0.22, 0.8], [x, 0.04, z], 8); l.rotation.y = j * 1.3; g.add(l); });
        const pap = new T.Mesh(new T.IcosahedronGeometry(0.17, 0), new T.MeshStandardMaterial({ color: 0xf5f5f5, roughness: 0.9, flatShading: true })); pap.position.set(-0.05, 0.14, -0.05); g.add(pap); }
      if (k === 2) [[0, 0.2, 0, 0.24], [0.26, 0.14, 0.08, 0.16], [-0.22, 0.12, 0.1, 0.14]].forEach(([x, y, z, r]) => g.add(sph(r, 0x8e8b86, null, [x, y, z], 10)));
      const q = spots[i] || [(i % 2 ? 1 : -1) * (1.4 + i * 0.3), 1.3]; g.position.set(q[0], 0, q[1]);
      const ring = new T.Mesh(new T.RingGeometry(0.62, 0.74, 32), new T.MeshBasicMaterial({ color: 0xffd54f, transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; g.add(ring); g.userData.ring = ring;
      const hit = new T.Mesh(new T.SphereGeometry(0.6, 8, 6), new T.MeshBasicMaterial({ visible: false })); g.add(hit); S.world.add(g); S.dirt.push(g); }
  };
  Stage.prototype.setCleaning = function (on, done) { this.cleaning = !!on; this.cleanDone = done; this.poke(); (this.dirt || []).forEach(d => { d.userData.glow = on; }); };
  Stage.prototype.sweep = function (g) { const S = this; S.world.remove(g); S.dirt = S.dirt.filter(d => d !== g); S.sparkle(g.position); S.o.onSweep && S.o.onSweep(S.dirt.length); if (!S.dirt.length) { S.cleaning = false; S.doAct('clean'); const d = S.cleanDone; S.cleanDone = null; d && d(); } };
  Stage.prototype.sparkle = function (pos) { const S = this; if (!S.starTex) { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#ffd54f'; x.font = '52px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('✦', 32, 36); S.starTex = new T.CanvasTexture(c); }
    S.fx = S.fx || []; for (let i = 0; i < 7; i++) { const m = new T.Sprite(new T.SpriteMaterial({ map: S.starTex, transparent: true, depthWrite: false })); m.scale.setScalar(0.3 + Math.random() * 0.2); m.position.set(pos.x + (Math.random() - 0.5) * 0.7, 0.3 + Math.random() * 0.3, pos.z + (Math.random() - 0.5) * 0.5); m.userData = { t: 0, d: 0.9 + Math.random() * 0.4, vx: (Math.random() - 0.5) * 0.6, delay: i * 0.04 }; S.world.add(m); S.fx.push(m); } };
  // 拍照：背景圖＋3D 畫面合成一張（含時間色調），回傳 jpeg dataURL
  Stage.prototype.photo = function (bgUrl, tint) {
    const S = this; S.tick(performance.now()); const src = renderer().domElement, W = src.width, H = src.height;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
    const draw = img => { if (img) { const s = Math.max(W / img.width, H / img.height), w = img.width * s, h = img.height * s; x.drawImage(img, (W - w) / 2, (H - h) * 0.58, w, h); } else { x.fillStyle = '#cfe8f0'; x.fillRect(0, 0, W, H); }
      if (tint) { x.fillStyle = tint; x.fillRect(0, 0, W, H); } S.tick(performance.now()); x.drawImage(renderer().domElement, 0, 0); x.fillStyle = 'rgba(255,255,255,.85)'; x.font = `${Math.round(H * 0.045)}px sans-serif`; x.textAlign = 'right'; const d = new Date(); x.fillText(`${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`, W - H * 0.03, H - H * 0.03); return cv.toDataURL('image/jpeg', 0.82); };
    return new Promise(res => { if (!bgUrl) return res(draw(null)); const im = new Image(); im.onload = () => res(draw(im)); im.onerror = () => res(draw(null)); im.src = bgUrl; });
  };
  Stage.prototype.destroy = function () {
    this.alive = false; cancelAnimationFrame(this.raf); this.ro.disconnect();
    const el = this.el; el.removeEventListener('pointerdown', this.pd); el.removeEventListener('pointermove', this.pm); el.removeEventListener('pointerup', this.pu); if (this.pc) el.removeEventListener('pointercancel', this.pc);
    const c = renderer().domElement; if (c.parentNode === el) el.removeChild(c);
    this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  };

  let active = null;
  function mount(el, o) { unmount(); try { active = new Stage(el, o); el.classList.add('on3d'); return active; } catch (e) { active = null; return null; } }
  function unmount() { if (active) { active.destroy(); active = null; } }
  function act(a, x) { return active ? active.doAct(a, x) : null; }
  function sleeping() { return !!(active && active.B && active.B.name === 'sleep'); }

  /* ---------- 頭像截圖（入口卡片、選寵物、頭像） ---------- */
  const cache = {}; let SR = null;
  function snapshot(petEmoji, wear, mode, size) {
    mode = mode || 'face'; size = size || 256; const key = [petEmoji, wear || '', mode, size].join('|'); if (cache[key]) return cache[key];
    try {
      if (!SR) { SR = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); SR.outputEncoding = T.sRGBEncoding; SR.shadowMap.enabled = true; }
      SR.setPixelRatio(1); SR.setSize(size, size, false);
      const scene = new T.Scene(); lights(scene); const pet = build(KIND[petEmoji] || 'dog'); setWear(pet, wear); pet.root.rotation.y = -0.25; scene.add(pet.root);
      if (mode === 'sleep') { (pet.eyes || []).forEach(e => e.scale.y = 0.12); if (pet.head) pet.head.rotation.x = 0.25; mode = 'face'; } /* 時間到的卡片：閉眼睡覺的頭像 */
      const cam = new T.PerspectiveCamera(30, 1, 0.1, 100);
      if (mode === 'face') { cam.position.set(0, 2.35, 5.2); cam.lookAt(0, 2.0, 0); } else { cam.position.set(0, 3.0, 8.4); cam.lookAt(0, 1.45, 0); }
      cam.updateProjectionMatrix(); SR.render(scene, cam);
      const url = SR.domElement.toDataURL('image/png'); scene.traverse(o => { if (o.geometry) o.geometry.dispose(); });
      return cache[key] = url;
    } catch (e) { return null; }
  }
  function snapItem(emoji, size, kind) {
    size = size || 160; const key = 'item|' + emoji + '|' + size + '|' + (kind || ''); if (cache[key]) return cache[key];
    try {
      if (!SR) { SR = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); SR.outputEncoding = T.sRGBEncoding; SR.shadowMap.enabled = true; }
      SR.setPixelRatio(1); SR.setSize(size, size, false);
      const scene = new T.Scene(); lights(scene); const fu = !!SPOT[emoji]; const toy = fu ? makeFurn(emoji, KIND[kind] || kind) : makeToy(emoji); if (toy.userData.kite) toy.userData.kite.position.set(0, 0.5, 0); toy.rotation.y = -0.4; scene.add(toy);
      const cam = new T.PerspectiveCamera(30, 1, 0.1, 100); const fz = { home: [2.6, 6.2, 0.9], shelf: [2.2, 5.2, 0.85], box: [1.4, 2.9, 0.3], bed: [1.8, 3.6, 0.15], rug: [3.2, 5.0, 0], plant: [1.3, 3.0, 0.55], lamp: [1.8, 5.0, 0.9] }[emoji] || (fu ? [2.4, 5.0, 0.7] : null); if (fz) { cam.position.set(0, fz[0], fz[1]); cam.lookAt(0, fz[2], 0); } else { cam.position.set(0, 1.3, 2.6); cam.lookAt(0, 0.42, 0); } cam.updateProjectionMatrix(); SR.render(scene, cam);
      const url = SR.domElement.toDataURL('image/png'); scene.traverse(o => { if (o.geometry) o.geometry.dispose(); });
      return cache[key] = url;
    } catch (e) { return null; }
  }

  /* ---------- 商品 3D 預覽：可以轉、會動 ---------- */
  /* 商店「3D 看看」：共用同一個畫布（WebGL）。iPad 的 Safari 能同時開的 3D 畫布很少，以前每開一次就新建一個、關掉也沒真的釋放，
     開幾次之後就變成一片空白（家長回報）。現在只建一次、重複使用，開著的時候小屋先暫停畫 */
  let VREN = null;
  function viewer(el, o) {
    if (VREN && VREN.getContext().isContextLost()) VREN = null; const r = VREN || (VREN = new T.WebGLRenderer({ antialias: true, alpha: true })); r.setPixelRatio(Math.min(2, devicePixelRatio || 1)); r.outputEncoding = T.sRGBEncoding; r.shadowMap.enabled = !o.noGround; r.setClearColor(0x000000, 0); el.appendChild(r.domElement);
    if (active) active.hold = true;
    const scene = new T.Scene(); lights(scene); const gr = new T.Mesh(new T.CircleGeometry(3, 40), new T.ShadowMaterial({ opacity: 0.16 })); gr.rotation.x = -Math.PI / 2; gr.receiveShadow = true; if (!o.noGround) scene.add(gr);  // 拍商店縮圖時不要地面陰影（軟體算繪的陰影很髒）
    const holder = new T.Group(); scene.add(holder); let obj, pet = null, anim = null, look = [0, 0.5, 0], dist = 3.2;
    if (o.k === 'wear') { pet = build(KIND[o.pet] || 'dog'); setWear(pet, o.id); holder.add(pet.root); look = [0, 1.5, 0]; dist = 6.6; anim = t => { pet.head.rotation.z = Math.sin(t * 1.2) * 0.12; pet.head.rotation.x = Math.sin(t * 0.8) * 0.08; pet.root.position.y = Math.abs(Math.sin(t * 2.4)) * 0.08; }; }
    else if (o.k === 'furn') { obj = makeFurn(o.id, KIND[o.pet] || o.pet); holder.add(obj); look = [0, 0.8, 0]; dist = o.id === 'rug' ? 6 : 5.2; anim = t => obj.userData.anim && obj.userData.anim(t); }
    else { obj = makeToy(o.id); if (obj.userData.kite) obj.userData.kite.position.set(0, 0.9, 0); holder.add(obj); look = [0, 0.4, 0]; dist = 2.6;
      if (o.id === '⚽') anim = t => { obj.position.y = Math.abs(Math.sin(t * 3)) * 0.5; obj.rotation.x = t * 3; };
      else if (o.id === '🪀') anim = t => { obj.children[0].position.y = 0.24 + (1 + Math.sin(t * 4)) * 0.35; obj.children[0].rotation.z = t * 10; };
      else if (o.id === '🪁') anim = t => { obj.userData.kite.position.y = 0.9 + Math.sin(t * 1.3) * 0.15; obj.userData.kite.rotation.z = Math.sin(t * 1.7) * 0.25; };
      else if (o.id === '🚀') anim = t => { obj.position.y = Math.max(0, Math.sin(t * 1.5)) * 0.6; };
      else if (CARS.includes(o.id)) anim = t => { obj.position.y = Math.abs(Math.sin(t * 3)) * 0.03; };
      else if (o.id === 'dreidel') anim = t => { obj.rotation.y = t * 9; obj.rotation.z = Math.sin(t * 2) * 0.08; };
      else if (o.k === 'food') anim = t => { obj.position.y = 0.1 + Math.sin(t * 2) * 0.06; };
      else anim = t => { obj.position.y = Math.abs(Math.sin(t * 2.2)) * 0.12; }; }
    const cam = new T.PerspectiveCamera(32, 1, 0.1, 100);
    let pitch = 0.4; // 鏡頭高度：0 = 平視，1.45 ≈ 正上方往下看（不鑽到地板下面）
    const place = () => { cam.position.set(0, look[1] + Math.sin(pitch) * dist, Math.cos(pitch) * dist); cam.lookAt(...look); };
    const size = () => { const w = el.clientWidth || 300, h = el.clientHeight || 300; r.setSize(w, h, false); cam.aspect = w / h; place(); cam.updateProjectionMatrix(); };
    const ro = new ResizeObserver(size); ro.observe(el); size();
    let rot = -0.5, drag = null, idle = 0, alive = true; const c = r.domElement; c.style.touchAction = 'none';
    c.onpointerdown = e => { drag = { x: e.clientX, y: e.clientY, r: rot, p: pitch }; try { c.setPointerCapture(e.pointerId); } catch (_) {} };
    c.onpointermove = e => { if (drag) { rot = drag.r + (e.clientX - drag.x) * 0.012; pitch = Math.max(0, Math.min(1.45, drag.p + (e.clientY - drag.y) * 0.01)); place(); idle = performance.now(); } };
    c.onpointerup = c.onpointercancel = () => { drag = null; };
    const loop = now => { if (!alive) return; const t = now / 1000; if (!drag && now - idle > 2000) rot += 0.008; holder.rotation.y = rot; anim && anim(t); r.render(scene, cam); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
    return { destroy() { alive = false; ro.disconnect(); c.remove(); r.renderLists.dispose(); if (active) active.hold = false; } };
  }

  /* ---------- 代表角色：台灣藍鵲「小藍」 ---------- */
  function buildMagpie() {
    // 台灣藍鵲「小藍」：黑色大頭、黃色眼圈、紅嘴紅腳、藍色圓身體、白色肚子、黃圍巾、兩根長尾羽（黑帶白尖）
    const g = new T.Group(), BL = 0x2f7fe4, BL2 = 0x2263c8, BL3 = 0x1a4aa6, BK = 0x2b2c36, RD = 0xe5473a, WH = 0xf4f5f8, YL = 0xf5c542;
    const Mx = (c, r) => new T.MeshStandardMaterial({ color: c, roughness: r === undefined ? 0.62 : r, metalness: 0 });
    const S = (r, mat, sc, p, seg) => { const m = new T.Mesh(new T.SphereGeometry(r, seg || 32, Math.round((seg || 32) * 0.75)), mat); if (sc) m.scale.set(...sc); m.position.set(...p); m.castShadow = true; return m; };
    const mBL = Mx(BL), mBL2 = Mx(BL2), mBL3 = Mx(BL3), mBK = Mx(BK, 0.55), mRD = Mx(RD, 0.5), mWH = Mx(WH, 0.7), mYL = Mx(YL, 0.6);
    const body = new T.Group(); g.add(body);
    body.add(S(0.78, mBL, [1, 0.96, 1.02], [0, 1.0, 0], 40));
    // 白肚子：幾顆扁圓疊成雲朵狀
    [[0, 0.72, 0.62, 0.3], [-0.2, 0.78, 0.56, 0.22], [0.2, 0.78, 0.56, 0.22], [0, 0.92, 0.66, 0.2]].forEach(([x, y, z, r]) => body.add(S(r, mWH, [1.25, 0.8, 0.55], [x, y, z], 20)));
    // 頭
    const head = new T.Group(); head.position.set(0, 1.92, 0.12); body.add(head);
    head.add(S(0.62, mBK, [1, 0.96, 0.98], [0, 0, 0], 40));
    head.add(S(0.2, Mx(0x4a4c58, 0.5), [1.4, 0.6, 1], [-0.12, 0.42, 0.1], 18)); // 頭頂反光
    [[0.02, 0.6, -0.12, 0.13], [0.14, 0.56, -0.24, 0.1]].forEach(([x, y, z, r]) => { const t = S(r, mBK, [0.7, 1.2, 1.4], [x, y, z], 14); t.rotation.x = -0.6; head.add(t); }); // 小冠羽
    const beak = new T.Group(); beak.position.set(0, -0.1, 0.7); head.add(beak);
    const bu = new T.Mesh(new T.ConeGeometry(0.16, 0.44, 20), mRD); bu.rotation.x = Math.PI / 2; bu.scale.set(1.25, 1, 0.75); bu.castShadow = true; beak.add(bu); beak.rotation.x = 0.15;
    const eyes = [-1, 1].map(sd => { const e = new T.Group(); e.add(S(0.14, Mx(0xffe27a, 0.5), [1, 1, 0.5], [0, 0, 0], 20)); e.add(S(0.07, Mx(0x1a1412, 0.4), null, [0, 0, 0.07], 14)); e.position.set(sd * 0.27, 0.08, 0.52); e.rotation.y = sd * 0.3; head.add(e); return e; });
    // 黃圍巾＋小結
    const scarf = new T.Mesh(new T.TorusGeometry(0.52, 0.1, 14, 36), mYL); scarf.rotation.x = Math.PI / 2 - 0.12; scarf.position.set(0, 1.42, 0.08); scarf.scale.set(1, 1, 0.8); body.add(scarf);
    const knot = S(0.1, mYL, [1.2, 1, 0.8], [0.22, 1.36, 0.56], 14); body.add(knot); const tie = S(0.09, mYL, [0.7, 1.6, 0.5], [0.3, 1.2, 0.58], 12); tie.rotation.z = 0.4; body.add(tie);
    // 翅膀：三片羽毛疊起來，最外面一片有白色尖端
    const wings = [-1, 1].map(sd => { const w = new T.Group(); w.position.set(sd * 0.72, 1.18, -0.02);
      [[0, 0, 0, mBL2, 0.5], [0, -0.16, -0.1, mBL3, 0.44], [0, -0.3, -0.18, mBL2, 0.36]].forEach(([x, y, z, m, r], k) => { const f = S(r, m, [0.24, 0.8, 1.05], [sd * (0.02 + k * 0.02), y - r * 0.4, z], 22); f.rotation.x = 0.25; w.add(f); });
      w.add(S(0.14, mWH, [0.22, 0.55, 0.8], [sd * 0.08, -0.72, -0.3], 12)); body.add(w); return w; });
    // 長尾巴：兩根長尾羽，末端黑色帶＋白色尖端
    const tail = new T.Group(); tail.position.set(0, 0.86, -0.62); tail.rotation.x = -0.28; body.add(tail);
    [-1, 1].forEach(sd => { const f = new T.Group(); f.rotation.y = sd * 0.1; f.rotation.z = sd * 0.04;
      const seg = (len, z, m, w) => { const b = new T.Mesh(new T.CylinderGeometry(w, w * 0.92, len, 16), m); b.rotation.x = Math.PI / 2; b.scale.z = 0.62; b.position.set(sd * 0.1, 0, z); b.castShadow = true; f.add(b); };
      seg(1.7, -0.85, mBL2, 0.15); seg(0.24, -1.82, mBK, 0.14); seg(0.26, -2.07, mWH, 0.135); f.add(S(0.135, mWH, [1, 0.35, 1], [sd * 0.1, 0, -2.2], 14)); tail.add(f); });
    tail.add(S(0.22, mBL3, [1.3, 0.5, 1.2], [0, 0.02, -0.05], 18));
    // 紅腳＋三根腳趾
    [-1, 1].forEach(sd => { const lg = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 0.42, 10), mRD); lg.position.set(sd * 0.24, 0.3, 0.12); lg.castShadow = true; body.add(lg);
      [-0.35, 0, 0.35].forEach(a => { const t = new T.Mesh(new T.CylinderGeometry(0.04, 0.035, 0.2, 8), mRD); t.rotation.x = Math.PI / 2; t.rotation.y = a; t.position.set(sd * 0.24 + Math.sin(a) * 0.08, 0.07, 0.2 + Math.cos(a) * 0.06); t.castShadow = true; body.add(t); }); });
    return { g, body, head, wings, tail, eyes, beak };
  }
  function mascot(el, o) {
    o = o || {}; if (!el) return null;
    const r = new T.WebGLRenderer({ antialias: true, alpha: true }); r.setPixelRatio(Math.min(2, devicePixelRatio || 1)); r.outputEncoding = T.sRGBEncoding; r.shadowMap.enabled = true; el.appendChild(r.domElement);
    const scene = new T.Scene(); lights(scene); const gr = new T.Mesh(new T.CircleGeometry(2, 40), new T.ShadowMaterial({ opacity: 0.16 })); gr.rotation.x = -Math.PI / 2; gr.receiveShadow = true; scene.add(gr);
    const m = buildMagpie(); m.g.rotation.y = 0.35; scene.add(m.g); const cam = new T.PerspectiveCamera(30, 1, 0.1, 100);
    const size = () => { const w = el.clientWidth || 160, h = el.clientHeight || 160; r.setSize(w, h, false); cam.aspect = w / h; const f = o.frame || {}; cam.fov = f.fov || 30; cam.position.set(...(f.pos || [0, 2.2, 6.1])); cam.lookAt(...(f.look || [0, 1.3, 0])); cam.updateProjectionMatrix(); };
    const ro = new ResizeObserver(size); ro.observe(el); size();
    let excite = 0, blink = 2, alive = true, last = performance.now(), mood = '', moodT = 0, talk = 0, spin = 0, fr = 0;
    /* 心情：happy 開心跳＋轉圈、cheer 更大的歡呼、sad 低頭垂尾巴、think 歪頭想、sleepy 打瞌睡（等下一個動作才醒） */
    const react = (k, dur) => { mood = k; moodT = dur || { happy: 1.6, cheer: 2.6, sad: 2.2, think: 2.4, sleepy: 9999 }[k] || 2; if (k === 'happy' || k === 'cheer') { excite = k === 'cheer' ? 2.6 : 1.4; spin = k === 'cheer' ? 2 : 1; } };
    const c = r.domElement; c.style.cursor = 'pointer'; c.addEventListener('click', () => { excite = 1.6; if (mood === 'sleepy') mood = ''; o.onTap && o.onTap(); });
    const loop = now => { if (!alive) return; if (!document.body.contains(el)) { stop(); return; } if (o.still) now = o.still * 1000; const t = now / 1000, dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (o.lowfps && (fr++ & 1) && excite <= 0 && !mood) { requestAnimationFrame(loop); return; } // 角落的小藍：平常隔一格畫一次，省電
      if (moodT > 0) { moodT -= dt; if (moodT <= 0) mood = ''; }
      const sad = mood === 'sad', think = mood === 'think', sleepy = mood === 'sleepy', calm = sad || think || sleepy;
      const hopT = excite > 0 ? t * 7 : t * 3.2; const hp = reduce || calm ? 0 : Math.max(0, Math.sin(hopT)) * (excite > 0 ? (mood === 'cheer' ? 0.8 : 0.55) : (o.lowfps ? 0 : (Math.sin(t * 0.7) > 0.2 ? 0.22 : 0)));
      m.body.position.y = hp - (sad ? 0.08 : 0); m.wings.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * ((excite > 0 || hp > 0.15) && !reduce ? Math.sin(t * 22) * 0.55 + 0.45 : sad ? -0.05 : think ? (i ? 0.08 : 0.5 + Math.sin(t * 3) * 0.1) : 0.08); });
      m.head.rotation.x = sad ? 0.42 : sleepy ? 0.3 + Math.max(0, Math.sin(t * 1.2)) * 0.25 : think ? -0.18 : 0;
      m.head.rotation.z = reduce ? 0 : think ? 0.38 * Math.sign(Math.sin(t * 0.9)) : sad ? 0.1 : (Math.sin(t * 0.8) > 0.55 ? 0.3 : 0); m.head.rotation.y = calm ? Math.sin(t * 0.6) * 0.12 : Math.sin(t * 0.5) * 0.25;
      m.tail.rotation.x = sad ? 0.75 : 0.3 + Math.sin(hopT) * 0.08;
      if (spin > 0) { const sp = Math.min(spin, dt * 2.2); spin -= sp; } m.g.rotation.y = 0.35 + Math.sin(t * 0.4) * 0.25 + (spin > 0 ? (1 - (spin % 1)) * Math.PI * 2 : 0);
      if (talk > 0) { talk -= dt; m.beak.rotation.x = 0.15 + Math.max(0, Math.sin(t * 18)) * 0.25; m.head.rotation.x += Math.sin(t * 9) * 0.05; } else m.beak.rotation.x = 0.15;
      blink -= dt; const bl = sleepy ? 0.12 : sad ? 0.55 : blink < 0 && blink > -0.14 ? 0.15 : 1; if (blink < -0.14) blink = 2 + Math.random() * 3; m.eyes.forEach(e => e.scale.y = bl);
      if (excite > 0) excite -= dt; r.render(scene, cam); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    function stop() { alive = false; ro.disconnect(); r.dispose(); try { r.forceContextLoss(); } catch (_) {} c.remove(); } // 真的釋放 3D 畫布（iPad 能同時開的數量很少）
    return { stop, hop() { excite = 1.6; }, react, talk(sec) { talk = sec || 2; if (mood === 'sleepy') mood = ''; }, mood: () => mood };
  }
  function previewWear(e) { if (active) setWear(active.pet, e); }
  function previewToy(e) { if (active) active.setToy(e); }
  function showcase(e) { if (active) active.showcase(e); }
  function setRoom(h) { if (active) active.setRoom(h); }
  const call = (k, ...a) => active && active[k] ? active[k](...a) : null;
  const offerFood = (id, done) => call('offerFood', id, done), setEdit = on => call('setEdit', on), setGround = r => call('setGround', r), setTime = h => call('setTime', h), setLove = n => call('setLove', n), setDirt = n => call('setDirt', n), setCleaning = (on, d) => call('setCleaning', on, d), photo = (u, t) => active ? active.photo(u, t) : Promise.resolve(null), hasFood = () => !!(active && active.food);
  const use = id => call('useF', id);
  return { _a: () => active, use, viewer, mascot, GLB, mount, unmount, act, sleeping, snapshot, snapItem, previewWear, previewToy, showcase, setRoom, offerFood, setEdit, setGround, setTime, setLove, setDirt, setCleaning, photo, hasFood, KIND, HOME_NAME, ok: true };
})();
