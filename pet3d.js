/* 台灣小孩冒險家：3D 寵物（霧面黏土公仔）
 * 需要先載入 vendor/three.min.js（r128）。
 * 用法：
 *   PET3D.mount(el, {pet:'🐶', wear:'👑', toy:'⚽', name:'麻糬', mood:'sleep', onStatus:txt=>{}})
 *   PET3D.act('jump' | 'pet' | 'feed')
 *   PET3D.unmount()
 *   PET3D.snapshot('🐶', '👑', 'face' | 'full', 256) -> dataURL（頭像用）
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
    const legs = legPos.map(p => { const l = sph(peng ? 0.22 : 0.27, legC, peng ? [1.3, 0.45, 1.5] : [1, 0.8, 1.1], p, 20); l.userData.y = p[1]; body.add(l); return l; });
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
    [-1, 1].forEach(s => head.add(sph(0.15, CHEEK, [1.2, 0.7, 0.4], [s * 0.55, -0.22, 0.68], 14)));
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
    return { root, body, head, eyes, ears, tail, legs, flaps, wear, kind };
  }

  /* ---------- 衣服配件（戴在頭上） ---------- */

  // 15 種新裝扮（掛在頭上：頭頂 y≈0.86、臉前 z≈0.86、脖子 y≈-0.6）
  const brimHat = (c1, c2, r, h, brim) => { const g = new T.Group(); g.add(cyl(brim, brim, 0.05, c1, [0, 0, 0], 32), cyl(r * 0.92, r, h, c1, [0, h / 2, 0], 30), cyl(r * 1.01, r * 1.01, 0.09, c2, [0, 0.07, 0], 30)); return g; };
  const WEAR_MAKERS = {
    cap() { const g = new T.Group(); const d = new T.Mesh(new T.SphereGeometry(0.5, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), M(0x2f7de1)); d.castShadow = true; g.add(d); const v = cyl(0.36, 0.36, 0.04, 0x2f7de1, [0, 0.02, 0.42], 24); v.scale.set(1, 1, 0.7); g.add(v, sph(0.07, 0xffffff, null, [0, 0.5, 0], 10)); g.position.set(0, 0.74, 0.02); g.rotation.x = -0.12; return g; },
    beanie() { const g = new T.Group(); const d = new T.Mesh(new T.SphereGeometry(0.52, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), M(0xe05a5a)); g.add(d, cyl(0.53, 0.53, 0.16, 0xf3e7d3, [0, 0.03, 0], 28), sph(0.15, 0xf3e7d3, null, [0, 0.56, 0], 14)); g.position.set(0, 0.72, 0); return g; },
    party() { const g = new T.Group(); const c = new T.Mesh(new T.ConeGeometry(0.3, 0.75, 24), M(0x9b6cf0)); c.position.y = 0.37; c.castShadow = true; g.add(c); [0.15, 0.35, 0.55].forEach((y, i) => { const r = new T.Mesh(new T.TorusGeometry(0.3 - y * 0.38, 0.03, 8, 24), M([0xffc21a, 0x4fc3f7, 0xff6b9a][i])); r.rotation.x = Math.PI / 2; r.position.y = y; g.add(r); }); g.add(sph(0.09, 0xffc21a, null, [0, 0.78, 0], 10)); g.position.set(0.18, 0.82, 0); g.rotation.z = -0.22; return g; },
    chef() { const g = new T.Group(); g.add(cyl(0.4, 0.4, 0.3, 0xffffff, [0, 0.15, 0], 28)); [[0, 0.42, 0, 0.36], [-0.22, 0.38, 0, 0.26], [0.22, 0.38, 0, 0.26], [0, 0.38, 0.2, 0.24], [0, 0.38, -0.2, 0.24]].forEach(([x, y, z, r]) => g.add(sph(r, 0xffffff, null, [x, y, z], 18))); g.position.set(0, 0.8, 0); return g; },
    pirate() { const g = new T.Group(); const b = box(1.1, 0.34, 0.5, 0x1f1f2a, [0, 0.17, 0]); g.add(b); [-1, 1].forEach(sd => { const w = box(0.5, 0.36, 0.5, 0x1f1f2a, [sd * 0.42, 0.24, 0]); w.rotation.z = sd * -0.5; g.add(w); }); g.add(sph(0.1, 0xffffff, [1, 1, 0.4], [0, 0.22, 0.26], 12)); g.position.set(0, 0.8, 0); return g; },
    wizard() { const g = new T.Group(); g.add(cyl(0.62, 0.62, 0.05, 0x3b3a9e, [0, 0, 0], 32)); const c = new T.Mesh(new T.ConeGeometry(0.4, 1.0, 26), M(0x3b3a9e)); c.position.set(0, 0.5, 0); c.rotation.z = 0.15; c.castShadow = true; g.add(c); [[0.18, 0.4, 0.3], [-0.12, 0.7, 0.2], [0.05, 0.2, 0.38]].forEach(p => g.add(sph(0.05, 0xffd54f, null, p, 8))); g.position.set(0, 0.84, 0); return g; },
    cowboy() { const g = brimHat(0xb8834f, 0x5b3d24, 0.38, 0.4, 0.78); g.children[0].scale.set(1, 1, 0.8); g.position.set(0, 0.86, 0); g.rotation.z = 0.08; return g; },
    santa() { const g = new T.Group(); const c = new T.Mesh(new T.ConeGeometry(0.46, 0.85, 26), M(0xe0393e)); c.position.set(0.05, 0.42, 0); c.rotation.z = -0.35; c.castShadow = true; g.add(c, cyl(0.5, 0.5, 0.16, 0xffffff, [0, 0.04, 0], 28), sph(0.12, 0xffffff, null, [0.36, 0.76, 0], 12)); g.position.set(0, 0.78, 0); return g; },
    straw() { const g = brimHat(0xf0d58c, 0xe0504a, 0.36, 0.3, 0.8); g.position.set(0, 0.86, 0); g.rotation.z = -0.1; return g; },
    flower() { const g = new T.Group(); for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; g.add(sph(0.12, [0xff8fb1, 0xffd54f, 0xffffff][i % 3], [1, 0.7, 1], [Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5], 12)); if (i % 3 === 0) g.add(sph(0.08, 0x6fbf4a, [1.4, 0.5, 0.8], [Math.sin(a + 0.35) * 0.52, -0.03, Math.cos(a + 0.35) * 0.52], 8)); } g.position.set(0, 0.74, 0); g.rotation.x = -0.15; return g; },
    helmet() { const g = new T.Group(); const d = new T.Mesh(new T.SphereGeometry(0.56, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), M(0xffc21a)); d.castShadow = true; g.add(d, box(0.12, 0.08, 1.0, 0xffc21a, [0, 0.55, 0]), cyl(0.6, 0.6, 0.05, 0xffc21a, [0, 0, 0.05], 28)); g.position.set(0, 0.68, 0); return g; },
    scarf() { const g = new T.Group(); const r = new T.Mesh(new T.TorusGeometry(0.56, 0.13, 12, 32), M(0x3fa66b)); r.rotation.x = Math.PI / 2; g.add(r); const t = box(0.22, 0.45, 0.1, 0x3fa66b, [0.3, -0.25, 0.5]); t.rotation.z = 0.2; g.add(t, box(0.23, 0.06, 0.11, 0xffffff, [0.33, -0.36, 0.5])); g.position.set(0, -0.62, 0.05); return g; },
    bowtie() { const g = new T.Group(); g.add(sph(0.16, 0xe0393e, [1.4, 1, 0.5], [-0.2, 0, 0], 14), sph(0.16, 0xe0393e, [1.4, 1, 0.5], [0.2, 0, 0], 14), sph(0.08, 0xb02a2e, null, [0, 0, 0.05], 10)); g.position.set(0, -0.62, 0.62); return g; },
    bell() { const g = new T.Group(); const r = new T.Mesh(new T.TorusGeometry(0.55, 0.06, 10, 32), M(0xe0393e)); r.rotation.x = Math.PI / 2; g.add(r, sph(0.13, 0xffc21a, null, [0, -0.12, 0.58], 16), cyl(0.03, 0.03, 0.04, 0x9a7a10, [0, -0.22, 0.65], 8)); g.position.set(0, -0.6, 0.02); return g; },
    cape() { const g = new T.Group(); const c = new T.Mesh(new T.CylinderGeometry(0.55, 1.05, 1.3, 26, 1, true, Math.PI * 0.6, Math.PI * 0.8), new T.MeshStandardMaterial({ color: 0xe0393e, roughness: 0.85, side: T.DoubleSide })); c.position.set(0, -1.1, -0.05); c.castShadow = true; g.add(c); const r = new T.Mesh(new T.TorusGeometry(0.52, 0.06, 8, 28), M(0xffc21a)); r.rotation.x = Math.PI / 2; r.position.y = -0.52; g.add(r); g.position.set(0, 0, 0); return g; }
  };
  function setWear(pet, emoji) {
    const g = pet.wear; while (g.children.length) g.remove(g.children[0]);
    if (!emoji) return;
    if (emoji === '🎀') { const b = new T.Group(); b.add(sph(0.18, 0xff5c8a, [1.4, 1, 0.6], [-0.22, 0, 0], 18), sph(0.18, 0xff5c8a, [1.4, 1, 0.6], [0.22, 0, 0], 18), sph(0.1, 0xff2d6a, null, [0, 0, 0.04], 12)); b.position.set(0.5, 0.62, 0.35); b.rotation.z = -0.3; g.add(b); }
    if (emoji === '👑') { const c = new T.Group(); c.add(cyl(0.42, 0.42, 0.22, 0xffc21a, [0, 0, 0], 28)); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; c.add(cone(0.1, 0.24, 0xffc21a, [Math.sin(a) * 0.36, 0.2, Math.cos(a) * 0.36], [0, 0, 0])); c.add(sph(0.05, i % 2 ? 0xe0504a : 0x3d8fe0, null, [Math.sin(a) * 0.43, 0.02, Math.cos(a) * 0.43], 8)); } c.position.set(0, 0.86, 0); c.rotation.z = -0.12; g.add(c); }
    if (emoji === '🎩') { const h = new T.Group(); h.add(cyl(0.56, 0.56, 0.05, 0x2a2346, [0, 0, 0], 30), cyl(0.36, 0.36, 0.55, 0x2a2346, [0, 0.3, 0], 30), cyl(0.37, 0.37, 0.1, 0xe0504a, [0, 0.08, 0], 30)); h.position.set(0, 0.86, -0.02); h.rotation.z = 0.15; g.add(h); }
    if (emoji === '🕶️') { const s = new T.Group(); [-1, 1].forEach(x => { const l = cyl(0.19, 0.19, 0.06, 0x1c1c26, [x * 0.32, 0, 0], 24); l.rotation.x = Math.PI / 2; s.add(l); }); s.add(box(0.3, 0.05, 0.05, 0x1c1c26, [0, 0.04, 0])); s.position.set(0, 0.1, 0.86); g.add(s); }
    const W = WEAR_MAKERS[emoji]; if (W) { const w = W(); g.add(w); return; }
    if (emoji === '🎓') { const h = new T.Group(); h.add(cyl(0.4, 0.42, 0.2, 0x2a2346, [0, 0, 0], 28), box(1.0, 0.06, 1.0, 0x2a2346, [0, 0.13, 0])); const t = tube([[0.0, 0.17, 0], [0.4, 0.17, 0.3], [0.48, -0.15, 0.36]], 0.025, 0xffc21a); h.add(t, sph(0.06, 0xffc21a, null, [0.48, -0.2, 0.36], 10)); h.position.set(0, 0.88, 0); h.rotation.set(-0.1, 0.5, 0.1); g.add(h); }
  }

  /* ---------- 玩具（放在地上） ---------- */

  /* ---------- Kenney CC0 模型（GLB）：背景載入，好了再放進場景 ---------- */
  const GLB = { apple: 'food-kit/apple', banana: 'food-kit/banana', strawberry: 'food-kit/strawberry', watermelon: 'food-kit/watermelon', grapes: 'food-kit/grapes', cherries: 'food-kit/cherries', orange: 'food-kit/orange', carrot: 'food-kit/carrot', corn: 'food-kit/corn', 'rice-ball': 'food-kit/rice-ball', 'dim-sum': 'food-kit/dim-sum', fish: 'food-kit/fish', 'meat-cooked': 'food-kit/meat-cooked', 'egg-cooked': 'food-kit/egg-cooked', cookie: 'food-kit/cookie', 'donut-sprinkles': 'food-kit/donut-sprinkles', cupcake: 'food-kit/cupcake', pancakes: 'food-kit/pancakes', 'ice-cream': 'food-kit/ice-cream', 'cake-birthday': 'food-kit/cake-birthday',
    racer: 'toy-car-kit/vehicle-racer', monster: 'toy-car-kit/vehicle-monster-truck', vintage: 'toy-car-kit/vehicle-vintage-racer', suv: 'toy-car-kit/vehicle-suv', truck: 'toy-car-kit/vehicle-truck', train: 'holiday-kit/train-locomotive', snowman: 'holiday-kit/snowman', sled: 'holiday-kit/sled', reindeer: 'holiday-kit/reindeer', dreidel: 'holiday-kit/hanukkah-dreidel', nutcracker: 'holiday-kit/nutcracker', gingerbread: 'holiday-kit/gingerbread-man', present: 'holiday-kit/present-a-cube', lantern: 'holiday-kit/lantern', candycane: 'holiday-kit/candy-cane-red' };
  const CARS = ['racer', 'monster', 'vintage', 'suv', 'truck', 'train'];
  const glbCache = {}; let glbLoader = null; let glbBase = 'models/kenney/';
  function loadGLB(id) {
    if (!GLB[id]) return Promise.reject('no'); if (glbCache[id]) return glbCache[id];
    if (!glbLoader && T.GLTFLoader) glbLoader = new T.GLTFLoader(); if (!glbLoader) return Promise.reject('no loader');
    return glbCache[id] = new Promise((ok, no) => glbLoader.load(glbBase + GLB[id] + '.glb', g => { const o = g.scene; o.traverse(m => { if (m.isMesh) { m.castShadow = true; if (m.material) { m.material.roughness = Math.max(0.75, m.material.roughness || 0); m.material.metalness = 0; } } });
      const bb = new T.Box3().setFromObject(o), sz = bb.getSize(new T.Vector3()), c = bb.getCenter(new T.Vector3()); o.position.set(-c.x, -bb.min.y, -c.z); const w = new T.Group(); w.add(o); w.userData.size = Math.max(sz.x, sz.y, sz.z); ok(w); }, undefined, no));
  }
  // 放一個 GLB 進 group：size 是最長邊要多長
  function addGLB(g, id, size) { loadGLB(id).then(m => { const c = m.clone(true); c.scale.setScalar(size / (m.userData.size || 1)); g.add(c); g.userData.ready = true; }).catch(() => { g.add(sph(0.22, 0xdddddd, null, [0, 0.22, 0], 12)); }); return g; }
  function makeToy(emoji) {
    const g = new T.Group(); g.userData.kind = emoji;
    if (GLB[emoji]) { addGLB(g, emoji, CARS.includes(emoji) ? 0.85 : ['snowman', 'reindeer', 'nutcracker', 'lantern', 'candycane'].includes(emoji) ? 0.8 : 0.6); if (CARS.includes(emoji)) { g.userData.ball = true; g.userData.car = true; } return g; }
    if (emoji === '⚽') { g.add(sph(0.26, 0xfdfbf7, null, [0, 0.26, 0], 24)); [[0, 1, 0], [0.9, 0.3, 0.3], [-0.6, 0.2, 0.75], [0.2, -0.1, -0.97], [-0.7, 0.5, -0.5]].forEach(d => { const v = new T.Vector3(d[0], d[1], d[2]).normalize().multiplyScalar(0.24); const p = sph(0.07, 0x2a2346, [1, 1, 0.4], [v.x, v.y + 0.26, v.z], 10); p.lookAt(0, 0.26, 0); g.add(p); }); g.userData.ball = true; }
    if (emoji === '🧸') { const b = new T.Group(); b.add(sph(0.26, 0xb07a4f, [1, 1.1, 0.9], [0, 0.28, 0], 18), sph(0.2, 0xb07a4f, null, [0, 0.62, 0.02], 18), sph(0.08, 0xb07a4f, null, [-0.15, 0.78, 0], 10), sph(0.08, 0xb07a4f, null, [0.15, 0.78, 0], 10), sph(0.08, 0xe8c9a4, [1.2, 0.9, 0.8], [0, 0.57, 0.17], 10), sph(0.1, 0xe0504a, [1.6, 0.7, 0.6], [0, 0.46, 0.15], 10)); g.add(b); }
    if (emoji === '🪀') { const y = new T.Group(); [-0.07, 0.07].forEach(z => { const d = cyl(0.22, 0.22, 0.08, 0x3d8fe0, [0, 0, z], 24); d.rotation.x = Math.PI / 2; y.add(d); }); y.position.y = 0.24; g.add(y); }
    if (emoji === '🚀') { const r = new T.Group(); r.add(cyl(0.16, 0.16, 0.55, 0xfdfbf7, [0, 0.4, 0], 20), cone(0.16, 0.3, 0xe0504a, [0, 0.82, 0], [0, 0, 0]), sph(0.08, 0x3d8fe0, [1, 1, 0.5], [0, 0.48, 0.14], 10)); [0, 1, 2].forEach(i => { const f = box(0.04, 0.22, 0.2, 0xe0504a, [0, 0.2, 0]); const a = i / 3 * Math.PI * 2; f.position.set(Math.sin(a) * 0.17, 0.2, Math.cos(a) * 0.17); f.rotation.y = a; r.add(f); }); g.add(r); }
    if (emoji === '🪁') { const k = new T.Group(); const s = new T.Shape(); s.moveTo(0, 0.4); s.lineTo(0.28, 0); s.lineTo(0, -0.45); s.lineTo(-0.28, 0); s.closePath(); const m = new T.Mesh(new T.ShapeGeometry(s), new T.MeshStandardMaterial({ color: 0xef5da8, roughness: 0.85, side: T.DoubleSide })); m.castShadow = true; k.add(m, tube([[0, -0.45, 0], [0.15, -0.8, 0], [-0.1, -1.1, 0]], 0.015, 0x3b3222)); k.position.set(0, 2.6, -0.4); k.userData.fly = true; g.add(k); g.userData.kite = k; }
    return g;
  }


  /* ---------- 家具與收納 ---------- */
  const WOOD = 0xd39a63, WOOD2 = 0xb07a48;
  // 家具擺放位置：[x, z, 轉向]
  const SPOT = { sofa: [-1.4, -4.4, 0.1], tent: [4.0, -3.5, -0.6], aquarium: [4.3, -1.6, -1.1], table: [4.3, 0.6, -1.3], slide: [-4.4, 0.9, 1.3], swing: [-4.0, -3.9, 0.7], sandbox: [-3.0, 2.7, 0.5], xtree: [-0.1, -5.6, 0], home: [1.5, -3.6, -0.25], rug: [0, 0.15, 0], bed: [-2.5, 0.7, 0.5], shelf: [-2.6, -2.4, 0.35], box: [2.5, -1.9, -0.35], plant: [3.9, -5.0, -0.3], lamp: [-4.3, -1.3, 0.5] };
  // 家具相對寵物的大小（原本偏小）
  // 以寵物身高（約 3.4）為基準，照真實比例放大：狗屋、帳篷要比寵物大（進得去），沙發、床、鞦韆、溜滑梯是寵物尺寸，燈和聖誕樹比寵物高
const FSC0 = { sofa: 1.1, tent: 1.2, aquarium: 1.1, table: 1.1, slide: 1.2, swing: 1.2, sandbox: 1.1, xtree: 1.3, home: 1.45, rug: 1.1, bed: 1.3, shelf: 1.35, box: 1.4, plant: 1.55, lamp: 1.35 };
const FSC = { sofa: 1.7, tent: 1.9, aquarium: 1.7, table: 1.6, slide: 1.9, swing: 2.0, sandbox: 1.5, xtree: 1.8, home: 2.4, rug: 1.5, bed: 1.6, shelf: 1.75, box: 1.6, plant: 2.0, lamp: 1.9 };
const KR = id => (FSC[id] || 1) / (FSC0[id] || 1);;
  function makeWearItem(emoji) {
    const holder = { wear: new T.Group() }; setWear(holder, emoji); const g = new T.Group(); const c = holder.wear.children[0]; if (!c) return g;
    c.position.set(0, emoji === '🕶️' ? 0.2 : emoji === '🎀' || emoji === 'bowtie' ? 0.18 : ['scarf', 'bell'].includes(emoji) ? 0.12 : emoji === 'cape' ? 1.2 : 0.1, 0); c.rotation.set(0, 0, 0); g.add(c); return g;
  }

  // 8 種新家具
  const FURN2 = {
    sofa() { const g = new T.Group(), c = 0x5aa2d8, d = 0x3f85bd; g.add(box(1.7, 0.4, 0.8, c, [0, 0.3, 0]), box(1.7, 0.7, 0.22, d, [0, 0.65, -0.32]), box(0.22, 0.55, 0.8, d, [-0.84, 0.48, 0]), box(0.22, 0.55, 0.8, d, [0.84, 0.48, 0])); [-0.38, 0.38].forEach(x => g.add(sph(0.36, 0x7cc0ea, [1.05, 0.38, 0.95], [x, 0.56, 0.02], 18))); g.add(sph(0.18, 0xffc21a, [1, 1, 0.5], [0.55, 0.78, -0.1], 12)); [-0.75, 0.75].forEach(x => [-0.3, 0.3].forEach(z => g.add(cyl(0.05, 0.05, 0.12, 0x5b4a3a, [x, 0.06, z], 8)))); return g; },
    table() { const g = new T.Group(); g.add(cyl(0.62, 0.62, 0.08, 0xd39a63, [0, 0.62, 0], 30), cyl(0.07, 0.1, 0.6, 0xb07a48, [0, 0.31, 0], 12), cyl(0.3, 0.3, 0.04, 0xb07a48, [0, 0.02, 0], 20)); [[-0.95, 0], [0.95, 0]].forEach(([x, z]) => { g.add(cyl(0.28, 0.28, 0.06, 0xf08a5d, [x, 0.4, z], 20), cyl(0.04, 0.05, 0.38, 0xb07a48, [x, 0.2, z], 8)); }); g.add(cyl(0.1, 0.08, 0.16, 0xffffff, [0.2, 0.74, 0.1], 14), sph(0.12, 0xff6b6b, null, [-0.2, 0.75, -0.05], 12)); return g; },
    swing() { const g = new T.Group(), c = 0xe0504a; [-1, 1].forEach(sd => [-1, 1].forEach(fz => { const l = cyl(0.05, 0.05, 1.9, c, [sd * 0.95, 0.9, fz * 0.32], 10); l.rotation.x = fz * 0.35; g.add(l); })); g.add(cyl(0.06, 0.06, 2.0, 0xffc21a, [0, 1.8, 0], 10)); g.children[g.children.length - 1].rotation.z = Math.PI / 2;
      const seat = new T.Group(); seat.position.y = 1.8; [-0.28, 0.28].forEach(x => seat.add(cyl(0.015, 0.015, 1.3, 0x666666, [x, -0.65, 0], 6))); seat.add(box(0.75, 0.06, 0.3, 0x3d8fe0, [0, -1.3, 0])); g.add(seat); g.userData.anim = t => { seat.rotation.x = Math.sin(t * 1.6) * 0.35; }; return g; },
    slide() { const g = new T.Group(); [-0.35, 0.35].forEach(x => { g.add(cyl(0.04, 0.04, 1.5, 0x3d8fe0, [x, 0.75, -0.6], 8)); g.add(cyl(0.04, 0.04, 1.2, 0x3d8fe0, [x, 0.6, -0.2], 8)); }); for (let i = 1; i < 5; i++) g.add(box(0.7, 0.04, 0.1, 0xffc21a, [0, i * 0.27, -0.6]));
      g.add(box(0.8, 0.08, 0.5, 0xffc21a, [0, 1.22, -0.4])); const r = box(0.7, 0.06, 1.8, 0xe0504a, [0, 0.66, 0.55]); r.rotation.x = 0.68; g.add(r); [-0.37, 0.37].forEach(x => { const w = box(0.04, 0.16, 1.8, 0xc0392b, [x, 0.74, 0.55]); w.rotation.x = 0.68; g.add(w); }); return g; },
    sandbox() { const g = new T.Group(), c = 0x8bc34a; g.add(box(1.6, 0.22, 0.12, c, [0, 0.11, 0.74]), box(1.6, 0.22, 0.12, c, [0, 0.11, -0.74]), box(0.12, 0.22, 1.6, c, [0.74, 0.11, 0]), box(0.12, 0.22, 1.6, c, [-0.74, 0.11, 0])); const sand = box(1.4, 0.12, 1.4, 0xf2dc9b, [0, 0.08, 0]); sand.castShadow = false; sand.receiveShadow = true; g.add(sand);
      g.add(sph(0.28, 0xf2dc9b, [1, 0.5, 1], [0.25, 0.14, -0.2], 16), cyl(0.12, 0.09, 0.2, 0xe0504a, [-0.35, 0.24, 0.2], 14), cyl(0.13, 0.13, 0.02, 0xe0504a, [-0.35, 0.34, 0.2], 14)); const sh = box(0.08, 0.02, 0.4, 0x3d8fe0, [0.4, 0.17, 0.35]); sh.rotation.y = 0.6; g.add(sh); return g; },
    aquarium() { const g = new T.Group(); g.add(box(1.2, 0.5, 0.6, 0x6b4a2e, [0, 0.25, 0])); const glass = new T.Mesh(new T.BoxGeometry(1.15, 0.75, 0.55), new T.MeshStandardMaterial({ color: 0x9fdcf5, transparent: true, opacity: 0.45, roughness: 0.1 })); glass.position.y = 0.88; g.add(glass);
      g.add(box(1.1, 0.06, 0.5, 0xf2dc9b, [0, 0.53, 0])); [[-0.3, 0.2], [0.35, 0.25]].forEach(([x, h]) => g.add(cyl(0.03, 0.03, h, 0x3fa66b, [x, 0.56 + h / 2, -0.12], 6))); const fish = [0xff8a3d, 0xffd54f].map((c, i) => { const f = new T.Group(); f.add(sph(0.08, c, [1.5, 1, 0.6], [0, 0, 0], 10)); const tl = new T.Mesh(new T.ConeGeometry(0.06, 0.1, 8), M(c)); tl.rotation.z = Math.PI / 2; tl.position.x = -0.14; f.add(tl); f.position.y = 0.8 + i * 0.18; g.add(f); return f; });
      g.userData.anim = t => fish.forEach((f, i) => { const a = t * (0.6 + i * 0.25) + i * 2; f.position.x = Math.sin(a) * 0.4; f.position.z = Math.cos(a * 1.3) * 0.12; f.rotation.y = Math.cos(a) > 0 ? 0 : Math.PI; }); return g; },
    tent() { const g = new T.Group(); const c = new T.Mesh(new T.ConeGeometry(1.0, 1.4, 4), M(0xf08a24)); c.position.y = 0.7; c.rotation.y = Math.PI / 4; c.castShadow = true; g.add(c); const d = new T.Mesh(new T.CircleGeometry(0.42, 3), M(0x5b3d24)); d.position.set(0, 0.4, 0.71); d.rotation.set(-0.45, 0, Math.PI / 2); g.add(d); g.add(cyl(0.02, 0.02, 0.5, 0x5b4a3a, [0, 1.55, 0], 6), box(0.3, 0.18, 0.02, 0xffc21a, [0.16, 1.7, 0])); return g; },
    xtree() { const g = new T.Group(); g.add(cyl(0.14, 0.16, 0.4, 0x8a5a36, [0, 0.2, 0], 10)); [[0.9, 0.9, 0.7], [0.72, 0.8, 1.25], [0.52, 0.7, 1.75]].forEach(([r, h, y]) => { const c = new T.Mesh(new T.ConeGeometry(r, h, 20), M(0x3f8f4a)); c.position.y = y; c.castShadow = true; g.add(c); });
      for (let i = 0; i < 12; i++) { const a = i * 2.4, y = 0.6 + (i % 4) * 0.35, r = 0.75 - (i % 4) * 0.15; g.add(sph(0.07, [0xe0393e, 0xffc21a, 0x4fc3f7][i % 3], null, [Math.sin(a) * r, y, Math.cos(a) * r], 8)); } const st = new T.Mesh(new T.OctahedronGeometry(0.16), new T.MeshStandardMaterial({ color: 0xffd54f, emissive: 0xffc21a, emissiveIntensity: 0.5 })); st.position.y = 2.2; g.add(st); return g; }
  };
  // 每種寵物自己的家（面向 +z，門口在前面）
  const HOME = {
    dog() { const g = new T.Group(); g.add(box(1.3, 0.95, 1.2, 0xc0533a, [0, 0.48, 0])); [-1, 1].forEach(s => { const r = box(0.82, 0.09, 1.34, 0x6b4a2e, [s * 0.34, 1.15, 0]); r.rotation.z = -s * 0.62; g.add(r); });
      const door = cyl(0.3, 0.3, 0.06, 0x3a2418, [0, 0.42, 0.61], 24); door.rotation.x = Math.PI / 2; g.add(door, box(0.6, 0.42, 0.06, 0x3a2418, [0, 0.21, 0.61]), box(0.5, 0.16, 0.04, 0xfff1c4, [0, 0.82, 0.62])); return g; },
    cat() { const g = new T.Group(); g.add(cyl(0.7, 0.75, 0.12, 0xb8a58c, [0, 0.06, 0], 28), cyl(0.12, 0.12, 1.7, 0xd9c7a3, [0, 0.9, 0], 16), cyl(0.12, 0.12, 1.0, 0xd9c7a3, [0.45, 0.55, 0.1], 16));
      g.add(cyl(0.48, 0.48, 0.1, 0x9a6fd6, [0.45, 1.08, 0.1], 24), cyl(0.58, 0.58, 0.1, 0x9a6fd6, [0, 1.78, 0], 28)); const rim = new T.Mesh(new T.TorusGeometry(0.5, 0.11, 12, 28), M(0xb48ae8)); rim.rotation.x = Math.PI / 2; rim.position.y = 1.86; g.add(rim);
      g.add(cyl(0.01, 0.01, 0.5, 0x666666, [-0.4, 1.5, 0.2], 6), sph(0.1, 0xff6b6b, null, [-0.4, 1.22, 0.2], 12)); return g; },
    rabbit() { const g = new T.Group(); g.add(box(1.3, 0.85, 1.0, 0xf3e1c0, [0, 0.43, 0]), box(1.45, 0.12, 1.15, 0x7fb069, [0, 0.92, 0])); const d = cyl(0.26, 0.26, 0.05, 0x5b3d2a, [0, 0.36, 0.51], 24); d.rotation.x = Math.PI / 2; g.add(d);
      const c = new T.Mesh(new T.ConeGeometry(0.08, 0.32, 12), M(0xf08a24)); c.position.set(0.45, 0.65, 0.52); c.rotation.z = 2.6; g.add(c); g.add(sph(0.06, 0x4caf50, null, [0.36, 0.8, 0.52], 8)); return g; },
    panda() { const g = new T.Group(); for (let i = 0; i < 9; i++) { const a = -0.9 + i * 0.225; if (Math.abs(a) < 0.25) continue; g.add(cyl(0.09, 0.09, 1.1, 0x6fbf4a, [Math.sin(a) * 0.7, 0.55, Math.cos(a) * 0.7 - 0.2], 10)); }
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.add(cyl(0.09, 0.09, 1.1, 0x5aa83a, [Math.sin(a) * 0.7, 0.55, Math.cos(a) * 0.7 - 0.2], 10)); g.children[g.children.length - 1].visible = Math.cos(a) < 0.6; }
      const roof = new T.Mesh(new T.ConeGeometry(1.05, 0.8, 16), M(0x3f8f2f)); roof.position.set(0, 1.45, -0.2); roof.castShadow = true; g.add(roof); return g; },
    fox() { const g = new T.Group(); const log = cyl(0.62, 0.66, 1.7, 0x8a5a36, [0, 0.62, -0.1], 24); log.rotation.x = Math.PI / 2; g.add(log); const hole = cyl(0.42, 0.42, 0.04, 0x2d1d12, [0, 0.58, 0.77], 24); hole.rotation.x = Math.PI / 2; g.add(hole);
      const ring = new T.Mesh(new T.TorusGeometry(0.52, 0.07, 10, 28), M(0xc49a6c)); ring.position.set(0, 0.62, 0.76); g.add(ring); [[0.7, 0.35], [-0.75, 0.5]].forEach(([x, z]) => g.add(cyl(0.05, 0.06, 0.18, 0xf4ecd8, [x, 0.09, z], 8), sph(0.14, 0xe0483b, [1, 0.6, 1], [x, 0.2, z], 14))); return g; },
    penguin() { const g = new T.Group(); const dome = new T.Mesh(new T.SphereGeometry(0.95, 30, 18, 0, Math.PI * 2, 0, Math.PI / 2), M(0xf4fbff)); dome.castShadow = true; g.add(dome);
      for (let r = 1; r < 3; r++) { const ring = new T.Mesh(new T.TorusGeometry(0.95 * Math.cos(r * 0.42), 0.015, 6, 40), M(0xbcd8ea)); ring.rotation.x = Math.PI / 2; ring.position.y = 0.95 * Math.sin(r * 0.42); g.add(ring); }
      const tun = cyl(0.4, 0.4, 0.6, 0xe8f4fb, [0, 0.3, 0.85], 20); tun.rotation.x = Math.PI / 2; tun.scale.set(1, 1, 0.8); g.add(tun); const d = cyl(0.3, 0.3, 0.04, 0x2a4a63, [0, 0.3, 1.16], 20); d.rotation.x = Math.PI / 2; g.add(d); return g; },
    bear() { const g = new T.Group(); [[-0.6, 0.45, 0, 0.62], [0.6, 0.45, 0, 0.6], [0, 0.85, -0.1, 0.72], [-0.35, 1.05, 0, 0.45], [0.35, 1.0, 0.05, 0.45]].forEach(([x, y, z, r]) => g.add(sph(r, 0x9a9488, [1, 0.85, 1], [x, y, z], 18)));
      g.add(sph(0.42, 0x2b2620, [1, 1.2, 0.4], [0, 0.42, 0.52], 18)); g.add(cyl(0.16, 0.13, 0.24, 0xe0a63a, [0.75, 0.12, 0.6], 14), cyl(0.17, 0.17, 0.04, 0xc98a1f, [0.75, 0.25, 0.6], 14)); return g; },
    koala() { const g = new T.Group(); g.add(cyl(0.22, 0.32, 1.8, 0x8b6a4c, [0, 0.9, 0], 14)); const br = cyl(0.08, 0.1, 0.9, 0x8b6a4c, [0.42, 1.35, 0], 10); br.rotation.z = -0.9; g.add(br);
      [[0, 2.0, 0, 0.62], [0.55, 1.75, 0.1, 0.42], [-0.45, 1.8, 0.05, 0.45], [0.1, 1.85, 0.4, 0.4]].forEach(([x, y, z, r]) => g.add(sph(r, 0x7fb58a, [1, 0.8, 1], [x, y, z], 18)));
      const ham = cyl(0.42, 0.42, 0.08, 0xf2c14e, [0, 0.35, 0.55], 20); ham.scale.set(1, 1, 0.6); g.add(ham); return g; }
  };
  const HOME_NAME = { dog: '狗屋', cat: '貓跳台', rabbit: '兔子窩', panda: '竹子屋', fox: '樹洞', penguin: '冰屋', bear: '熊熊洞穴', koala: '尤加利樹' };
  function makeFurn(id, kind) {
    const NEW = FURN2[id]; if (NEW) { const g = NEW(); g.userData.kind = id; g.userData.slots = []; return g; }
    if (id === 'home') { const g = (HOME[kind] || HOME.dog)(); g.userData.kind = 'home'; g.userData.slots = []; return g; }
    const g = new T.Group(); g.userData.kind = id;
    if (id === 'shelf') {
      g.add(box(1.5, 1.72, 0.07, WOOD2, [0, 0.86, -0.24]), box(0.08, 1.72, 0.52, WOOD, [-0.71, 0.86, 0]), box(0.08, 1.72, 0.52, WOOD, [0.71, 0.86, 0]));
      [0.04, 0.6, 1.16, 1.7].forEach(y => g.add(box(1.5, 0.07, 0.52, WOOD, [0, y, 0])));
      g.userData.slots = [[-0.42, 0.64], [0.02, 0.64], [0.44, 0.64], [-0.42, 1.2], [0.02, 1.2], [0.44, 1.2]];
    }
    if (id === 'box') {
      const c1 = 0xe0504a, c2 = 0xffc21a;
      g.add(box(1.0, 0.06, 0.66, c1, [0, 0.03, 0]), box(1.0, 0.56, 0.06, c1, [0, 0.28, 0.3]), box(1.0, 0.56, 0.06, c1, [0, 0.28, -0.3]), box(0.06, 0.56, 0.66, c1, [-0.47, 0.28, 0]), box(0.06, 0.56, 0.66, c1, [0.47, 0.28, 0]));
      g.add(box(1.03, 0.09, 0.69, c2, [0, 0.5, 0]).translateY(0), box(1.03, 0.09, 0.69, c2, [0, 0.12, 0]));
      g.children.slice(-2).forEach(m => { m.scale.set(1, 1, 1); });
      const lp = new T.Group(); lp.position.set(0, 0.57, -0.33); const lid = box(1.05, 0.07, 0.7, 0x3d8fe0, [0, 0, 0.35]); lp.add(lid); lp.rotation.x = -1.95; g.add(lp);
      g.userData.slots = [[-0.28, -0.04], [0.28, -0.04], [0, 0.16]];
    }
    if (id === 'bed') {
      const rim = new T.Mesh(new T.TorusGeometry(0.66, 0.17, 14, 36), M(0x8b6cf0)); rim.rotation.x = Math.PI / 2; rim.position.y = 0.2; rim.castShadow = true;
      g.add(cyl(0.8, 0.82, 0.12, 0x8b6cf0, [0, 0.06, 0], 36), rim, sph(0.6, 0xffd6e6, [1, 0.22, 1], [0, 0.16, 0], 30));
    }
    if (id === 'rug') {
      const a = cyl(1.55, 1.55, 0.02, 0xf2b98f, [0, 0.01, 0], 48), b = cyl(1.2, 1.2, 0.025, 0xf8d8b8, [0, 0.012, 0], 48), c = cyl(0.8, 0.8, 0.03, 0xf2b98f, [0, 0.014, 0], 48);
      [a, b, c].forEach(m => { m.castShadow = false; m.receiveShadow = true; }); g.add(a, b, c);
    }
    if (id === 'plant') {
      g.add(cyl(0.24, 0.18, 0.4, 0xd9774a, [0, 0.2, 0], 24), cyl(0.26, 0.26, 0.06, 0xc4673d, [0, 0.4, 0], 24));
      [[0, 0.75, 0, 0.3], [-0.2, 0.62, 0.08, 0.22], [0.2, 0.64, -0.05, 0.22], [0.05, 0.98, 0.05, 0.2], [-0.1, 0.88, -0.12, 0.18]].forEach(l => g.add(sph(l[3], 0x4fae5b, [1, 1.1, 1], [l[0], l[1], l[2]], 18)));
    }
    if (id === 'lamp') {
      const bulb = new T.Mesh(new T.SphereGeometry(0.12, 16, 12), new T.MeshStandardMaterial({ color: 0xfff3b0, emissive: 0xffd66b, emissiveIntensity: 0.9 })); bulb.position.y = 1.62;
      const shade = new T.Mesh(new T.CylinderGeometry(0.2, 0.36, 0.34, 28, 1, true), new T.MeshStandardMaterial({ color: 0xffe9a8, roughness: 0.8, side: T.DoubleSide, emissive: 0xffd66b, emissiveIntensity: 0.25 })); shade.position.y = 1.66; shade.castShadow = true;
      g.add(cyl(0.26, 0.28, 0.06, 0x5b4a3a, [0, 0.03, 0]), cyl(0.035, 0.035, 1.6, 0x5b4a3a, [0, 0.82, 0], 12), bulb, shade);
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
    scene.add(new T.HemisphereLight(0xfff6e0, 0xd9cdb2, 0.8));
    const sun = new T.DirectionalLight(0xffffff, 0.85); sun.position.set(3, 7, 5); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 6;
    Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 20 }); scene.add(sun);
    const rim = new T.DirectionalLight(0xbfe6ff, 0.35); rim.position.set(-4, 3, -4); scene.add(rim);
    const ground = new T.Mesh(new T.CircleGeometry(6, 40), new T.ShadowMaterial({ opacity: 0.2 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  }
  let R = null;
  function renderer() {
    if (R) return R;
    R = new T.WebGLRenderer({ antialias: true, alpha: true });
    R.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.outputEncoding = T.sRGBEncoding;
    R.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none';
    return R;
  }

  /* ---------- 會動的舞台 ---------- */
  const LABEL = { ride: '在盪鞦韆', sand: '在沙坑挖沙', stretch: '伸了個懶腰', scratch: '在抓癢', chase: '在追自己的尾巴', roll: '在打滾', zoom: '在跑來跑去', fetch: '去撿球！', fetchok: '把球撿回來了！', dance: '在跳舞', shake: '在跟你握手', home: '在家裡', box: '在玩具箱裡翻東西', shelf: '在看展示櫃', bed: '要去睡覺了', idle: '在發呆', look: '東張西望', walk: '在散步', sit: '坐下來休息', sleep: '睡著了', ball: '在玩球', toy: '在玩玩具', spin: '追自己的尾巴', eat: '在吃東西' };
  const reduce = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();
  const angTo = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
  function Stage(el, o) {
    const S = this; S.el = el; S.o = o || {}; S.alive = true;
    const r = renderer(); el.appendChild(r.domElement);
    const scene = S.scene = new T.Scene(); lights(scene);
    const cam = S.cam = new T.PerspectiveCamera(36, 1, 0.1, 100);
    const world = S.world = new T.Group(); scene.add(world);
    S.pet = build(KIND[S.o.pet] || 'dog'); S.pet.x = 0; S.pet.z = 0; S.pet.hd = 0; world.add(S.pet.root); setWear(S.pet, S.o.wear);
    S.bowl = new T.Group(); S.bowl.add(cyl(0.32, 0.24, 0.16, 0x3d9be0, [0, 0.08, 0]), sph(0.24, 0xe8955a, [1, 0.35, 1], [0, 0.17, 0], 16)); S.bowl.visible = false; world.add(S.bowl);
    S.setToy(S.o.toy); S.setRoom(S.o.home);
    S.rotY = -0.3; S.B = { name: 'idle', t: 0, dur: 1.5 }; S.blinkT = 2; S.act = null; S.actT = 0; S.radius = S.o.radius || 1.25;
    if (S.o.mood === 'sleep') S.go('sleep', 9999);
    S.resize = () => { const w = el.clientWidth || 300, h = el.clientHeight || 220; r.setSize(w, h, false); cam.aspect = w / h; const a = w / h; cam.fov = 34; const th = Math.tan(cam.fov * Math.PI / 360); const fr = S.F && Object.keys(S.F).length ? 1.3 : 1; const d = Math.max(2.75 * fr / th, 2.5 * fr / (th * a)); cam.position.set(0, d * 0.4, d); cam.lookAt(0, 1.3, 0); cam.updateProjectionMatrix(); };
    S.ro = new ResizeObserver(S.resize); S.ro.observe(el); S.resize();
    let down = null, moved = 0;
    S.pd = e => { down = { x: e.clientX, r: S.pet.hd }; moved = 0; try { el.setPointerCapture(e.pointerId); } catch (_) {} };
    /* 手指左右滑：只轉寵物本身，房間和家具不動（背景是平面的圖，整個房間一起轉看起來很怪）；放開後寵物會維持那個方向一下子 */
    S.pm = e => { if (!down) return; const dx = e.clientX - down.x; moved = Math.max(moved, Math.abs(dx)); if (moved >= 6) { S.manHd = down.r + dx * 0.014; S.manT = performance.now() + 2500; } };
    S.pu = e => { if (down && moved < 6) { if (S.B.name === 'sleep' && S.o.mood !== 'sleep') { S.sleepTaps = (S.sleepTaps || 0) + 1; if (S.sleepTaps <= 3) { S.B.stir = 0.6; S.o.onSleepTap && S.o.onSleepTap(S.sleepTaps); down = null; return; } S.onBed = false; S.wokeAt = performance.now(); S.o.onWake && S.o.onWake(); S.go('stretch', 2.4); down = null; return; } S.doAct('jump'); S.hearts(3); S.o.onTap && S.o.onTap(); } down = null; };
    el.addEventListener('pointerdown', S.pd); el.addEventListener('pointermove', S.pm); el.addEventListener('pointerup', S.pu);
    S.last = performance.now(); S.loop = now => { if (!S.alive) return; S.tick(now); S.raf = requestAnimationFrame(S.loop); }; S.raf = requestAnimationFrame(S.loop);
  }
  Stage.prototype.setToy = function (emoji) {
    if (this.toy) this.world.remove(this.toy); this.toy = null; if (!emoji) return;
    this.toy = makeToy(emoji); this.toy.scale.setScalar(1.3); this.toy.position.set(1.35, 0, 0.55); this.world.add(this.toy);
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
    const S = this; h = h || {}; if (S.home) S.world.remove(S.home); S.home = new T.Group(); S.F = {}; S.world.add(S.home);
    (h.furn || []).forEach(id => { if (!SPOT[id]) return; const f = makeFurn(id, S.pet.kind); const sp = SPOT[id]; f.position.set(sp[0], 0, sp[1]); f.rotation.y = sp[2]; f.scale.setScalar(FSC[id] || 1); S.home.add(f); S.F[id] = f; });
    const put = (id, list, sc, y) => { const f = S.F[id]; if (!f) return; (list || []).slice(0, f.userData.slots.length).forEach((e, i) => { const it = smallItem(e); const sl = f.userData.slots[i]; it.scale.setScalar(sc); if (id === 'shelf') it.position.set(sl[0], sl[1], 0.02); else { it.position.set(sl[0], y, sl[1]); it.rotation.set(0.25 * (i - 1), i * 1.3, 0.2 * (1 - i)); } it.rotation.y += id === 'shelf' ? 0 : 0; f.add(it); }); };
    put('shelf', h.shelf, 0.42, 0); put('box', h.box, 0.4, 0.26);
    S.boxFull = !!(S.F.box && (h.box || []).length); S.shelfFull = !!(S.F.shelf && (h.shelf || []).length);
    if (S.resize) S.resize(); S.block = ['shelf', 'box', 'plant', 'lamp', 'home', 'sofa', 'tent', 'aquarium', 'table', 'slide', 'swing', 'xtree'].filter(k => S.F[k]).map(k => [SPOT[k][0], SPOT[k][1]]);
    if (S.B && S.B.name === 'sleep' && !S.F.bed) S.onBed = false;
  };
  Stage.prototype.hearts = function (n) {
    const S = this; if (reduce) return; if (!S.heartTex) { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#ff5a7a'; x.font = '52px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('♥', 32, 36); S.heartTex = new T.CanvasTexture(c); }
    S.fx = S.fx || []; for (let i = 0; i < n; i++) { const m = new T.Sprite(new T.SpriteMaterial({ map: S.heartTex, transparent: true, depthWrite: false })); m.scale.setScalar(0.35 + Math.random() * 0.15); m.position.set(S.pet.x + (Math.random() - 0.5) * 0.8, 1.9 + Math.random() * 0.3, S.pet.z + 0.3); m.userData = { t: 0, d: 1.2 + Math.random() * 0.6, vx: (Math.random() - 0.5) * 0.3, delay: i * 0.12 }; S.world.add(m); S.fx.push(m); } };
  Stage.prototype.sleepSpot = function () { return this.F.home ? this.front('home', 0.75 * KR('home')) : SPOT.bed; };
  Stage.prototype.front = function (id, d) { const sp = SPOT[id]; return [sp[0] + Math.sin(sp[2]) * d, sp[1] + Math.cos(sp[2]) * d]; };
  Stage.prototype.status = function (name) { this.o.onStatus && this.o.onStatus(`${this.o.name || ''}${LABEL[name] || ''}`); };
  Stage.prototype.go = function (name, dur) {
    const S = this, B = S.B, p = S.pet; Object.assign(B, { name, t: 0, dur: dur || 2, lab: 0, rz: 0, stir: 0, ry: 0, rxo: 0 });
    const spot = (min) => { let a, r, n = 0; do { a = Math.random() * Math.PI * 2; r = 0.3 + Math.random() * S.radius; n++; } while ((Math.hypot(Math.cos(a) * r - p.x, Math.sin(a) * r - p.z) < min || (S.block || []).some(b => Math.hypot(Math.cos(a) * r - b[0], Math.sin(a) * r - b[1]) < 1.2)) && n < 30); return [Math.cos(a) * r, Math.sin(a) * r]; };
    if (name === 'walk') [B.tx, B.tz] = spot(0.6);
    if (name === 'ball' || name === 'toy') { B.kicks = 0; B.roll = 1; }
    if (name !== 'fetch' && S.fball) { S.world.remove(S.fball); S.fball = null; }
    S.ride = false;
    if (name === 'sleep') { S.onBed = false; S.sleepTaps = 0; }
    if (name === 'zoom') B.pts = [0, 1, 2].map(() => spot(1.2));
    if (name === 'eat') { if (S.bowlFood) { S.bowl.remove(S.bowlFood); S.bowlFood = null; } if (S.feedId && GLB[S.feedId]) { S.bowlFood = addGLB(new T.Group(), S.feedId, 0.42); S.bowlFood.position.y = 0.14; S.bowl.add(S.bowlFood); S.bowl.children[1].visible = false; } else S.bowl.children[1].visible = true; S.bowl.visible = true; S.bowl.position.set(p.x + Math.sin(p.hd) * 0.95, 0, p.z + Math.cos(p.hd) * 0.95); }
    B.spot = spot; S.status(name);
  };
  Stage.prototype.next = function () {
    const S = this; const toy = S.toy && S.toy.userData;
    const nap = S.o.mood !== 'sleep' && performance.now() - (S.wokeAt || -1e9) > 8 * 60e3;
    const w = [['look', 2], ['walk', 3], ['sit', 1.5], ['spin', 0.4], ['stretch', 0.7], ['scratch', 0.6], ['chase', 0.5], ['roll', 0.4], ['zoom', 0.5]];
    if (nap) w.push(['sleep', 0.3]);
    if (toy) w.push([toy.ball ? 'ball' : 'toy', 2.2]);
    if (S.F && S.F.swing) w.push(['ride', 0.6]); if (S.F && S.F.sandbox) w.push(['sand', 0.6]);
    if (S.boxFull) w.push(['box', 0.9]); if (S.shelfFull) w.push(['shelf', 0.7]); if (nap && S.F && (S.F.bed || S.F.home)) w.push(['sleep', 0.3]);
    let r = Math.random() * w.reduce((a, b) => a + b[1], 0);
    for (const [n, x] of w) if ((r -= x) < 0) return S.go(n, { look: 3, sit: 4 + Math.random() * 3, sleep: 120 + Math.random() * 60, spin: 1.8, toy: 5, box: 3.5, shelf: 3, ride: 8, sand: 5, stretch: 2.4, scratch: 2.6, chase: 2.8, roll: 3.2, zoom: 4 }[n] || 3);
  };
  Stage.prototype.doAct = function (a, x) {
    if (a === 'feed') { this.feedId = x; return this.go('eat', 3.2); }
    if (a === 'beg') { this.go('sit', 4); return; }
    if (a === 'cheer') { this.go('spin', 1.8); this.act = 'jump'; this.actT = 0; return; }
    if (this.B.name === 'sleep' && this.o.mood !== 'sleep' && a !== 'wake') return 'sleeping';
    if (a === 'pat') { this.act = 'pet'; this.actT = 0; this.hearts(5); this.go('sit', 3); return; }
    if (a === 'spin') { this.go('spin', 1.8); this.hearts(2); return; }
    if (a === 'dance') { this.go('dance', 3.2); this.hearts(3); return; }
    if (a === 'roll') { this.go('roll', 3.2); this.hearts(2); return; }
    if (a === 'shake') { this.go('shake', 2.6); this.hearts(2); return; }
    if (a === 'fetch') { const S = this; if (S.fball) S.world.remove(S.fball); const bl = sph(0.17, 0xff5a5f, null, [0, 0.2, 0], 16); S.world.add(bl); S.fball = bl; const sp = S.B.spot ? S.B.spot(1.4) : [1.2, -0.6]; S.go('fetch', 30); Object.assign(S.B, { ph: 0, k: 0, from: [0, 2.4], to: sp }); return; }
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
    if (!reduce) switch (B.name) {
      case 'idle': p.hd += angTo(p.hd, faceCam) * 0.06; headYaw = Math.sin(t * 0.8) * 0.15; if (B.t > B.dur) S.next(); break;
      case 'look': p.hd += angTo(p.hd, faceCam) * 0.05; headYaw = Math.sin(B.t * 2.2) * 0.6; headX = -0.08; if (B.t > B.dur) S.next(); break;
      case 'walk': if (walkTo(B.tx, B.tz, 0.04, 0.9) < 0.05) S.go(Math.random() < 0.5 ? 'idle' : 'look', 2); break;
      case 'sit': p.hd += angTo(p.hd, faceCam) * 0.05; bodyY = -0.1; lean = -0.12; tailSpeed *= 1.6; headX = -0.06; if (B.t > B.dur) S.next(); break;
      case 'box': { const f = S.front('box', 1.15 * KR('box')); const d = walkTo(f[0], f[1], 0.04, 1.0); if (d < 0.08) { const sp = SPOT.box; p.hd += angTo(p.hd, Math.atan2(sp[0] - p.x, sp[1] - p.z)) * 0.2; headX = 0.35 + Math.max(0, Math.sin(B.t * 9)) * 0.25; headDY = -0.12; tailSpeed *= 2.2; hop = Math.abs(Math.sin(B.t * 4.5)) * 0.05; } else B.t = Math.min(B.t, 0.1); if (B.t > B.dur) S.go('spin', 1.6); break; }
      case 'shelf': { const f = S.front('shelf', 1.25 * KR('shelf')); const d = walkTo(f[0], f[1], 0.04, 1.0); if (d < 0.08) { const sp = SPOT.shelf; p.hd += angTo(p.hd, Math.atan2(sp[0] - p.x, sp[1] - p.z)) * 0.2; headX = -0.32; headYaw = Math.sin(B.t * 1.4) * 0.35; tailSpeed *= 1.4; } else B.t = Math.min(B.t, 0.1); if (B.t > B.dur) S.go('look', 2); break; }
      case 'sleep': if (S.F && (S.F.home || S.F.bed) && S.o.mood !== 'sleep' && !S.onBed) { const sp = S.sleepSpot(); const d = walkTo(sp[0], sp[1], 0.03, 0.9); B.t = 0; if (d < 0.06) { S.onBed = true; S.status('sleep'); } else { if (B.lab !== 1) { B.lab = 1; S.status('bed'); } break; } }
        if (S.o.mood === 'sleep' && S.F && (S.F.home || S.F.bed) && !S.onBed) { const sp = S.sleepSpot(); p.x = sp[0]; p.z = sp[1]; S.onBed = true; }
        if (S.onBed && S.F.home && !S.F.bed) p.hd += angTo(p.hd, Math.PI) * 0.1;
        bodyY = -0.28; headDY = -0.35; headX = 0.32; eyesOpen = false; breath = 1.1; amp = 1.8; tailSpeed = 0; if (B.stir > 0) { B.stir -= dt; headYaw = Math.sin(B.stir * 18) * 0.12; } if (B.t > B.dur) { S.onBed = false; S.wokeAt = performance.now(); S.go('stretch', 2.4); } break;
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
      case 'spin': p.hd += dt * 7.5; hop = Math.abs(Math.sin(B.t * 7.5)) * 0.18; tailSpeed *= 2; if (B.t > B.dur) S.go('idle', 1.5); break;
      case 'eat': { const d = walkTo(S.bowl.position.x, S.bowl.position.z, 0.75, 0.9); if (d <= 0.8) { headX = 0.3 + Math.max(0, Math.sin(B.t * 10)) * 0.2; headDY = -0.2; tailSpeed *= 1.5; } if (B.t > B.dur) { S.bowl.visible = false; S.go('sit', 2.5); } break; }
      case 'ball': case 'toy': {
        const toy = S.toy; if (!toy) { S.go('idle', 1); break; }
        if (B.roll < 1) { B.roll = Math.min(1, B.roll + dt * 0.9); const k = 1 - (1 - B.roll) ** 3; toy.position.x = B.bx + (B.tx - B.bx) * k; toy.position.z = B.bz + (B.tz - B.bz) * k; if (B.name === 'ball') { if (toy.userData.car) toy.rotation.y = Math.atan2(B.tx - B.bx, B.tz - B.bz); else { toy.rotation.x += dt * 8 * (1 - k); toy.position.y = Math.abs(Math.sin(B.roll * Math.PI * 2)) * 0.25 * (1 - B.roll); } } }
        const d = walkTo(toy.position.x, toy.position.z, 0.7, 1.6); if (d > 0.72) { hop = Math.abs(Math.sin(t * 13)) * 0.12; tailSpeed *= 2; }
        else if (B.roll >= 1) { if (B.name === 'toy') { hop = Math.abs(Math.sin(t * 9)) * 0.2; p.hd += angTo(p.hd, Math.atan2(toy.position.x - p.x, toy.position.z - p.z)) * 0.2; tailSpeed *= 2; if (B.t > B.dur) S.go('sit', 3); }
          else { B.kicks++; if (B.kicks >= 5) { toy.position.y = 0; S.go('sit', 3); } else { const sp = B.spot(0.9); B.bx = toy.position.x; B.bz = toy.position.z; B.tx = sp[0]; B.tz = sp[1]; B.roll = 0; } } }
        break; }
    } else p.hd += angTo(p.hd, faceCam) * 0.1;
    if (S.F) for (const k in S.F) { const a = S.F[k].userData.anim; if (a) a(t); }
    if (S.toy && S.toy.userData.kite) { const k = S.toy.userData.kite; k.position.y = 2.6 + Math.sin(t * 1.3) * 0.15; k.rotation.z = Math.sin(t * 1.7) * 0.2; }
    // 套用姿勢
    if (S.manT && now < S.manT) p.hd = S.manHd;
    { const sw = S.ride && S.F && S.F.swing ? Math.sin(t * 1.6) * 0.35 : 0; const ro = B.rxo || 0; p.root.position.set(p.x + Math.cos(p.hd) * ro + Math.sin(SPOT.swing[2]) * Math.sin(sw) * 1.4 * KR('swing'), (B.ry || 0) + (S.ride ? (0.32 + (1 - Math.cos(sw)) * 1.2) * KR('swing') : S.onBed ? 0.26 * KR('bed') : 0), p.z - Math.sin(p.hd) * ro + Math.cos(SPOT.swing[2]) * Math.sin(sw) * 1.4 * KR('swing')); } p.root.rotation.y = p.hd; p.root.rotation.z = (B.rz || 0) + (p.kind === 'penguin' && legPhase !== null ? Math.sin(legPhase) * 0.08 : 0);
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
    renderer().render(S.scene, S.cam);
  };
  Stage.prototype.destroy = function () {
    this.alive = false; cancelAnimationFrame(this.raf); this.ro.disconnect();
    const el = this.el; el.removeEventListener('pointerdown', this.pd); el.removeEventListener('pointermove', this.pm); el.removeEventListener('pointerup', this.pu);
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
  function viewer(el, o) {
    const r = new T.WebGLRenderer({ antialias: true, alpha: true }); r.setPixelRatio(Math.min(2, devicePixelRatio || 1)); r.outputEncoding = T.sRGBEncoding; r.shadowMap.enabled = true; el.appendChild(r.domElement);
    const scene = new T.Scene(); lights(scene); const gr = new T.Mesh(new T.CircleGeometry(3, 40), new T.ShadowMaterial({ opacity: 0.16 })); gr.rotation.x = -Math.PI / 2; gr.receiveShadow = true; scene.add(gr);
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
    const size = () => { const w = el.clientWidth || 300, h = el.clientHeight || 300; r.setSize(w, h, false); cam.aspect = w / h; cam.position.set(0, look[1] + dist * 0.42, dist); cam.lookAt(...look); cam.updateProjectionMatrix(); };
    const ro = new ResizeObserver(size); ro.observe(el); size();
    let rot = -0.5, drag = null, idle = 0, alive = true; const c = r.domElement; c.style.touchAction = 'none';
    c.addEventListener('pointerdown', e => { drag = { x: e.clientX, r: rot }; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', e => { if (drag) { rot = drag.r + (e.clientX - drag.x) * 0.012; idle = performance.now(); } });
    c.addEventListener('pointerup', () => { drag = null; });
    const loop = now => { if (!alive) return; const t = now / 1000; if (!drag && now - idle > 2000) rot += 0.008; holder.rotation.y = rot; anim && anim(t); r.render(scene, cam); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
    return { destroy() { alive = false; ro.disconnect(); r.dispose(); c.remove(); } };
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
    return { g, body, head, wings, tail, eyes };
  }
  function mascot(el, o) {
    o = o || {}; if (!el) return null;
    const r = new T.WebGLRenderer({ antialias: true, alpha: true }); r.setPixelRatio(Math.min(2, devicePixelRatio || 1)); r.outputEncoding = T.sRGBEncoding; r.shadowMap.enabled = true; el.appendChild(r.domElement);
    const scene = new T.Scene(); lights(scene); const gr = new T.Mesh(new T.CircleGeometry(2, 40), new T.ShadowMaterial({ opacity: 0.16 })); gr.rotation.x = -Math.PI / 2; gr.receiveShadow = true; scene.add(gr);
    const m = buildMagpie(); m.g.rotation.y = 0.35; scene.add(m.g); const cam = new T.PerspectiveCamera(30, 1, 0.1, 100);
    const size = () => { const w = el.clientWidth || 160, h = el.clientHeight || 160; r.setSize(w, h, false); cam.aspect = w / h; const f = o.frame || {}; cam.fov = f.fov || 30; cam.position.set(...(f.pos || [0, 2.2, 6.1])); cam.lookAt(...(f.look || [0, 1.3, 0])); cam.updateProjectionMatrix(); };
    const ro = new ResizeObserver(size); ro.observe(el); size();
    let excite = 0, blink = 2, alive = true, last = performance.now();
    const c = r.domElement; c.style.cursor = 'pointer'; c.addEventListener('click', () => { excite = 1.6; o.onTap && o.onTap(); });
    const loop = now => { if (!alive) return; if (!document.body.contains(el)) { stop(); return; } if (o.still) now = o.still * 1000; const t = now / 1000, dt = Math.min(0.05, (now - last) / 1000); last = now;
      const hopT = excite > 0 ? t * 7 : t * 3.2; const hp = reduce ? 0 : Math.max(0, Math.sin(hopT)) * (excite > 0 ? 0.55 : (Math.sin(t * 0.7) > 0.2 ? 0.22 : 0));
      m.body.position.y = hp; m.wings.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * ((excite > 0 || hp > 0.15) && !reduce ? Math.sin(t * 22) * 0.55 + 0.45 : 0.08); });
      m.head.rotation.z = reduce ? 0 : (Math.sin(t * 0.8) > 0.55 ? 0.3 : 0); m.head.rotation.y = Math.sin(t * 0.5) * 0.25; m.tail.rotation.x = 0.3 + Math.sin(hopT) * 0.08; m.g.rotation.y = 0.35 + Math.sin(t * 0.4) * 0.25;
      blink -= dt; const bl = blink < 0 && blink > -0.14 ? 0.15 : 1; if (blink < -0.14) blink = 2 + Math.random() * 3; m.eyes.forEach(e => e.scale.y = bl);
      if (excite > 0) excite -= dt; r.render(scene, cam); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    function stop() { alive = false; ro.disconnect(); r.dispose(); c.remove(); }
    return { stop, hop() { excite = 1.6; } };
  }
  function previewWear(e) { if (active) setWear(active.pet, e); }
  function previewToy(e) { if (active) active.setToy(e); }
  function showcase(e) { if (active) active.showcase(e); }
  function setRoom(h) { if (active) active.setRoom(h); }
  return { _a: () => active, viewer, mascot, GLB, mount, unmount, act, sleeping, snapshot, snapItem, previewWear, previewToy, showcase, setRoom, KIND, HOME_NAME, ok: true };
})();
