/* global fetch */
import * as THREE from 'three';

/* ============================================================
   깃발 내기 · 스케이트장 안전 체험판 (추격 시점)
   ============================================================ */
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const MANUAL = /[?&]manual/.test(location.search);
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

/* ---------- 월드 상수 ---------- */
const HX = 56, HZ = 32, RR = 14;          // 스케이트장 (둥근 직사각형)
const RA = 40, RB = 22;                   // 시계 반대 방향 흐름 타원
const VMAX = 17;
const sdRR = (x, z) => {
  const qx = Math.abs(x) - (HX - RR), qz = Math.abs(z) - (HZ - RR);
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - RR;
};
const wallNormal = (x, z) => {
  const e = 0.05, gx = sdRR(x + e, z) - sdRR(x - e, z), gz = sdRR(x, z + e) - sdRR(x, z - e);
  const l = Math.hypot(gx, gz) || 1; return [gx / l, gz / l];
};
const FLAGS = [
  { x: 0, z: 0 }, { x: -51, z: -12 }, { x: 38, z: -16 }, { x: 50, z: 21 }, { x: -12, z: 23 }
];
const START = { x: -34, z: 24 };
FLAGS.push({ x: 20, z: -20 }, { x: -30, z: -18 });   // 2회차는 7개까지
const RINK_FIN = { x: -34, z: 24, th: 0 };   // 도착선 가운데 (마지막 깃발 조금 앞, 판마다 옮겨요)
const WP = [...FLAGS, RINK_FIN];
const PTS = [START, ...FLAGS, RINK_FIN]; const CUM = [0];
function recalcCUM() { CUM.length = 1; for (let k = 1; k < PTS.length; k++) CUM.push(CUM[k - 1] + Math.hypot(PTS[k].x - PTS[k - 1].x, PTS[k].z - PTS[k - 1].z)); }
recalcCUM();
const BEGIN = { x: 37, z: -15, r: 7 };
const ROUGH = { x: -12, z: 23, r: 6 };
const KIOSK = [{ x: 49, z: 12, r: 2.1 }, { x: 51.5, z: 12, r: 2.1 }];
const inRough = (x, z) => Math.hypot(x - ROUGH.x, z - ROUGH.z) < ROUGH.r;
const FLAG_COLORS = [0xff4d4d, 0xff9f1c, 0xffd60a, 0x40c057, 0x339af0, 0x3b5bdb, 0x9c36b5, 0xf783ac, 0x63e6be];   // 빨주노초파남보 + 2

/* ---------- 렌더러 / 장면 ---------- */
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
const scene = new THREE.Scene();
{
  const c = document.createElement('canvas'); c.width = 2; c.height = 256;
  const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#8fcdfb'); gr.addColorStop(0.55, '#d6eeff'); gr.addColorStop(1, '#f4faff');
  g.fillStyle = gr; g.fillRect(0, 0, 2, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; scene.background = t;
}
scene.fog = new THREE.Fog(0xe4f3ff, 80, 300);
const skyDay = scene.background, skyWarm = (() => {
  const c = document.createElement('canvas'); c.width = 2; c.height = 256; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#f2a66b'); gr.addColorStop(0.5, '#ffd3a0'); gr.addColorStop(1, '#fff0dc'); g.fillStyle = gr; g.fillRect(0, 0, 2, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 600);
scene.add(new THREE.HemisphereLight(0xffffff, 0xcfe3f5, 2.5));
const sun = new THREE.DirectionalLight(0xfff3e0, 1.6); sun.position.set(-30, 60, 20); scene.add(sun);

const mat = (c, o = {}) => new THREE.MeshLambertMaterial(Object.assign({ color: c }, o));
const add = (m, x, y, z) => { m.position.set(x, y, z); scene.add(m); return m; };

/* ---------- 스케이트장 바닥 / 펜스 ---------- */
const contour = [];
{
  const N = 240;
  for (let i = 0; i < N; i++) {
    const t = i / N * Math.PI * 2, dx = Math.cos(t), dz = Math.sin(t);
    let lo = 0, hi = 90;
    for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (sdRR(dx * m, dz * m) < 0) lo = m; else hi = m; }
    contour.push([dx * lo, dz * lo]);
  }
}
{ // 눈 바닥
  const snow = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), mat(0xf3faff));
  snow.rotation.x = -Math.PI / 2; snow.position.y = -0.05; scene.add(snow);
  // 얼음
  const sh = new THREE.Shape(); contour.forEach((p, i) => i ? sh.lineTo(p[0], -p[1]) : sh.moveTo(p[0], -p[1]));
  const ice = new THREE.Mesh(new THREE.ShapeGeometry(sh), mat(0xcde7fa, { side: THREE.DoubleSide }));
  ice.rotation.x = -Math.PI / 2; scene.add(ice);
  // 펜스
  const pos = [], col = [], idx = [];
  const pink = new THREE.Color(0xffb8cf), white = new THREE.Color(0xfbfdff);
  contour.forEach((p, i) => {
    const c = (Math.floor(i / 3) % 2) ? pink : white;
    pos.push(p[0], 0, p[1], p[0], 1.3, p[1]); col.push(c.r, c.g, c.b, c.r, c.g, c.b);
    const j = (i + 1) % contour.length; const a = i * 2, b = j * 2;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  });
  const wg = new THREE.BufferGeometry();
  wg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  wg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  wg.setIndex(idx); wg.computeVertexNormals();
  scene.add(new THREE.Mesh(wg, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
  // 난간 윗면
  const rp = [], ri = [];
  contour.forEach((p, i) => {
    const n = wallNormal(p[0], p[1]);
    rp.push(p[0] + n[0] * 0.22, 1.32, p[1] + n[1] * 0.22, p[0] - n[0] * 0.22, 1.32, p[1] - n[1] * 0.22);
    const j = (i + 1) % contour.length; const a = i * 2, b = j * 2;
    ri.push(a, b, a + 1, a + 1, b, b + 1);
  });
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.setIndex(ri); rg.computeVertexNormals();
  scene.add(new THREE.Mesh(rg, new THREE.MeshLambertMaterial({ color: 0x8cc9f2, side: THREE.DoubleSide })));
}
// 얼음 위 표시: 흐름 타원, 가운데 원, 초보자 구역, 거친 얼음
{
  const rp = [], ri = [], N = 120;
  for (let i = 0; i <= N; i++) {
    const t = i / N * Math.PI * 2, x = RA * Math.cos(t), z = -RB * Math.sin(t);
    const nx = Math.cos(t) / RA, nz = -Math.sin(t) / RB, l = Math.hypot(nx, nz);
    rp.push(x + nx / l * 0.14, 0.03, z + nz / l * 0.14, x - nx / l * 0.14, 0.03, z - nz / l * 0.14);
    if (i < N) { const a = i * 2, b = (i + 1) * 2; ri.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); g.setIndex(ri); g.computeVertexNormals();
  scene.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xbcdcf5, side: THREE.DoubleSide })));
  const flat = (geo, c, x, z, y) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); scene.add(m); return m; };
  flat(new THREE.RingGeometry(5.6, 5.9, 48), 0xbcdcf5, 0, 0, 0.03);
  flat(new THREE.CircleGeometry(BEGIN.r, 40), 0xfff1c2, BEGIN.x, BEGIN.z, 0.02);
  flat(new THREE.CircleGeometry(ROUGH.r, 36), 0xcfeeff, ROUGH.x, ROUGH.z, 0.025);
  for (let i = 0; i < 26; i++) { const a = rnd() * 6.28, r = Math.sqrt(rnd()) * ROUGH.r * 0.9; flat(new THREE.CircleGeometry(0.4 + rnd() * 0.7, 8), 0xf2fbff, ROUGH.x + Math.cos(a) * r, ROUGH.z + Math.sin(a) * r, 0.03); }
  // 출발선
  flat(new THREE.PlaneGeometry(0.5, 9), 0xffffff, START.x + 2, START.z, 0.04);
  // 초보자 구역 고깔
  const cm = mat(0xff9f43);
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * 6.283; const c = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.8, 8), cm);
    c.position.set(BEGIN.x + Math.cos(a) * (BEGIN.r + 0.3), 0.4, BEGIN.z + Math.sin(a) * (BEGIN.r + 0.3)); scene.add(c);
  }
}
// 매점(모서리 사각지대)
{
  const k = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(7, 3.4, 4.4), mat(0xffd9e4)); body.position.y = 1.7; k.add(body);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.6, 5.2), mat(0xff8fb1)); roof.position.y = 3.6; k.add(roof);
  const win = new THREE.Mesh(new THREE.BoxGeometry(4, 1.4, 0.1), mat(0xb7e3ff)); win.position.set(0, 2, 2.25); k.add(win);
  k.position.set(50.2, 0, 12); scene.add(k);
}
// 주변 풍경
{
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.4, 0.5, 2, 6), mat(0x9c7a5b), 90);
  const leaf1 = new THREE.InstancedMesh(new THREE.ConeGeometry(2.6, 5, 8), mat(0xbfe6d0), 90);
  const leaf2 = new THREE.InstancedMesh(new THREE.ConeGeometry(2, 4, 8), mat(0xa9dcc0), 90);
  const m = new THREE.Matrix4(); let n = 0;
  while (n < 90) {
    const a = rnd() * 6.283, r = 40 + rnd() * 110, x = Math.cos(a) * r * 1.4, z = Math.sin(a) * r;
    if (sdRR(x, z) < 5) continue;
    const s = 0.8 + rnd() * 0.9;
    m.compose(new THREE.Vector3(x, 1 * s, z), new THREE.Quaternion(), new THREE.Vector3(s, s, s)); trunk.setMatrixAt(n, m);
    m.compose(new THREE.Vector3(x, 4 * s, z), new THREE.Quaternion(), new THREE.Vector3(s, s, s)); leaf1.setMatrixAt(n, m);
    m.compose(new THREE.Vector3(x, 6.4 * s, z), new THREE.Quaternion(), new THREE.Vector3(s, s, s)); leaf2.setMatrixAt(n, m);
    n++;
  }
  scene.add(trunk, leaf1, leaf2);
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * 6.283 + 0.2, r = 300, s = 28 + rnd() * 30;
    const mt = new THREE.Mesh(new THREE.ConeGeometry(s, s * 1.3, 7), mat(i % 2 ? 0xd4e5f7 : 0xe2ecf8));
    mt.position.set(Math.cos(a) * r * 1.3, s * 0.6, Math.sin(a) * r); scene.add(mt);
  }
  // 산장(장비실)
  const lodge = new THREE.Group();
  const b = new THREE.Mesh(new THREE.BoxGeometry(16, 7, 9), mat(0xffe3c2)); b.position.y = 3.5; lodge.add(b);
  const r = new THREE.Mesh(new THREE.ConeGeometry(12.5, 5, 4), mat(0xff9fb5)); r.position.y = 9.4; r.rotation.y = Math.PI / 4; r.scale.set(1, 1, 0.68); lodge.add(r);
  lodge.position.set(-30, 0, 47); scene.add(lodge);
  // 벤치(귀가 엔딩)
  const bench = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.BoxGeometry(4, 0.3, 1.2), mat(0xc79a6b)); seat.position.y = 0.7; bench.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(4, 1, 0.2), mat(0xb98a5b)); back.position.set(0, 1.3, 0.55); bench.add(back);
  bench.position.set(-34, 0, 35.6); scene.add(bench);
  [-22, -11].forEach(x => { const b2 = bench.clone(); b2.position.x = x; scene.add(b2); });
}

/* ---------- 캐릭터 (3D 도형 + 툰 음영) ---------- */
const gradTex = new THREE.DataTexture(new Uint8Array([120, 200, 255]), 3, 1, THREE.RedFormat);
gradTex.minFilter = gradTex.magFilter = THREE.NearestFilter; gradTex.needsUpdate = true;
const tmats = {};
const T3 = c => tmats[c] || (tmats[c] = new THREE.MeshToonMaterial({ color: c, gradientMap: gradTex }));
const OUTLINE = new THREE.MeshBasicMaterial({ color: 0x8a6a68, side: THREE.BackSide });
const GEO = {
  torso: new THREE.CapsuleGeometry(0.42, 0.45, 6, 14), band: new THREE.CylinderGeometry(0.445, 0.445, 0.12, 14),
  scarf: new THREE.TorusGeometry(0.4, 0.13, 8, 18), tail: new THREE.BoxGeometry(0.17, 0.55, 0.08),
  head: new THREE.SphereGeometry(0.66, 22, 16), hairCap: new THREE.SphereGeometry(0.685, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), dome: new THREE.SphereGeometry(0.72, 22, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
  ear: new THREE.SphereGeometry(0.17, 10, 8), eye: new THREE.SphereGeometry(0.1, 10, 8), hl: new THREE.SphereGeometry(0.035, 6, 6),
  cheek: new THREE.SphereGeometry(0.1, 8, 8), mouth: new THREE.TorusGeometry(0.08, 0.022, 6, 12, Math.PI), hair: new THREE.SphereGeometry(0.2, 10, 8),
  limb: new THREE.CylinderGeometry(0.11, 0.11, 0.6, 8), hand: new THREE.SphereGeometry(0.14, 10, 8), leg: new THREE.CylinderGeometry(0.15, 0.15, 0.62, 8),
  boot: new THREE.BoxGeometry(0.3, 0.22, 0.62), blade: new THREE.BoxGeometry(0.05, 0.07, 0.7), vent: new THREE.BoxGeometry(0.12, 0.04, 0.9),
  strap: new THREE.CylinderGeometry(0.02, 0.02, 0.5, 5), blob: new THREE.CircleGeometry(0.85, 16), ski: new THREE.BoxGeometry(0.14, 0.05, 1.7)
};
const ACCENTS = [0xffffff, 0xfff1a8, 0xffd0de, 0xd6efff], HAIRS = [0x4a3328, 0x2b2b3a, 0x8a5a3c, 0xd9a066, 0x5b3a29];
const BLOBMAT = new THREE.MeshBasicMaterial({ color: 0x20405a, transparent: true, opacity: 0.2, depthWrite: false });
function makeSkater(bodyC, helC, sc = 0.8) {
  const g = new THREE.Group(), pivot = new THREE.Group(); g.add(pivot);
  const acc = ACCENTS[Math.floor(rnd() * ACCENTS.length)], hairC = HAIRS[Math.floor(rnd() * HAIRS.length)];
  const mk = (geo, mt, x, y, z, p = pivot) => { const o = new THREE.Mesh(geo, mt); o.position.set(x, y, z); p.add(o); return o; };
  const dark = T3(0x4a4f66);
  mk(GEO.torso, T3(bodyC), 0, 1.12, 0); mk(GEO.band, T3(acc), 0, 0.98, 0);
  const ot = mk(GEO.torso, OUTLINE, 0, 1.12, 0); ot.scale.setScalar(1.06);
  const sc2 = mk(GEO.scarf, T3(acc), 0, 1.55, 0); sc2.rotation.x = Math.PI / 2;
  const tail = mk(GEO.tail, T3(acc), 0.2, 1.25, -0.4); tail.rotation.x = 0.15;
  const skin = T3(0xffe3d1);
  const head = mk(GEO.head, skin, 0, 2.0, 0); const oh = mk(GEO.head, OUTLINE, 0, 2.0, 0); oh.scale.setScalar(1.045);
  mk(GEO.hair, T3(hairC), -0.58, 1.82, -0.05).scale.set(1, 1.3, 1); mk(GEO.hair, T3(hairC), 0.58, 1.82, -0.05).scale.set(1, 1.3, 1);
  mk(GEO.hair, T3(hairC), 0, 1.9, -0.5).scale.set(2.2, 1.7, 1.2);
  { const cap = mk(GEO.hairCap, T3(hairC), 0, 2.0, -0.02); cap.rotation.x = -0.38; }
  [-1, 1].forEach(s => {
    const e = mk(GEO.eye, dark, 0.24 * s, 1.84, 0.61); e.scale.set(0.9, 1.3, 0.6);
    mk(GEO.hl, T3(0xffffff), 0.27 * s, 1.9, 0.67);
    mk(GEO.cheek, T3(0xffb3c0), 0.4 * s, 1.68, 0.43).scale.set(1.1, 0.8, 0.5);
  });
  const mo = mk(GEO.mouth, dark, 0, 1.64, 0.56); mo.rotation.z = Math.PI;
  const hel = new THREE.Group(); hel.position.set(0, 2.04, 0); pivot.add(hel);
  const dome = new THREE.Mesh(GEO.dome, T3(helC)); hel.add(dome);
  mk(GEO.vent, T3(acc), 0, 0.71, 0, hel);
  [-1, 1].forEach(s => { mk(GEO.ear, T3(helC), 0.67 * s, -0.12, 0, hel); const st = mk(GEO.strap, dark, 0.6 * s, -0.42, 0.12, hel); st.rotation.z = -0.28 * s; });
  const mkLimb = (x, geo, y, mt) => mk(geo, mt, x, y, 0);
  const lL = mkLimb(-0.22, GEO.leg, 0.55, dark), lR = mkLimb(0.22, GEO.leg, 0.55, dark);
  [lL, lR].forEach(l => { mk(GEO.boot, T3(0xffffff), 0, -0.3, 0.08, l); mk(GEO.blade, T3(0xaab4c4), 0, -0.4, 0.08, l); });
  const aL = mkLimb(-0.58, GEO.limb, 1.15, T3(bodyC)), aR = mkLimb(0.58, GEO.limb, 1.15, T3(bodyC));
  const handMat = new THREE.MeshToonMaterial({ color: acc, gradientMap: gradTex }), hands = [aL, aR].map(a2 => mk(GEO.hand, handMat, 0, -0.32, 0, a2)); const handC0 = handMat.color.clone();
  const skis = new THREE.Group(); [-1, 1].forEach(s => { const m = new THREE.Mesh(GEO.ski, T3(0x3a86d8)); m.position.set(0.22 * s, 0.04, 0.25); skis.add(m); }); skis.visible = false; pivot.add(skis);
  const sh = new THREE.Mesh(GEO.blob, BLOBMAT); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.04; g.add(sh);
  pivot.scale.setScalar(sc); sh.scale.setScalar(sc);
  scene.add(g);
  return { g, pivot, hel, dome, head, aL, aR, lL, lR, tail, skis, sh, sc, ph: rnd() * 6, handMat, handC0, hands };
}
function animSkater(s, speed, t, lean = 0) {
  const w = Math.sin(t * 7 + s.ph) * clamp(speed / 10, 0, 1);
  s.aL.rotation.x = w * 0.7; s.aR.rotation.x = -w * 0.7;
  s.lL.rotation.x = -w * 0.35; s.lR.rotation.x = w * 0.35;
  s.pivot.position.y = Math.abs(w) * 0.04 * s.sc;
  s.pivot.rotation.z = lean;
  if (s.tail) s.tail.rotation.x = 0.15 + clamp(speed / 12, 0, 1) * (0.5 + Math.sin(t * 9 + s.ph) * 0.15);
}
const setFace = (s, h) => { s.g.rotation.y = Math.PI / 2 - h; };

/* ---------- 깃발 ---------- */
const rinkFlagPool = FLAGS.concat([START]).map((f, i) => {
  const g = new THREE.Group(); g.position.set(f.x, 0, f.z);
  const isStart = i === 7; const c = isStart ? 0xffffff : FLAG_COLORS[i];
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 4.2, 8), mat(0xf4f4f8)); pole.position.set(0, 2.1, 0); g.add(pole);
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(2, 1.3), new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide }));
  cloth.position.set(1.05, 3.5, 0); g.add(cloth);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.08, 20), mat(c)); base.position.y = 0.05; g.add(base);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 46, 18, 1, true), new THREE.MeshBasicMaterial({ color: isStart ? 0xff8fb1 : c, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.y = 23; g.add(beam);
  scene.add(g);
  return { g, cloth, beam, base, color: c };
});
const flagObjs = [...rinkFlagPool.slice(0, 5), rinkFlagPool[7]];
function setRinkCount(n) {
  FLAGS.length = 7; FLAGS.length = n;
  WP.length = 0; WP.push(...FLAGS, RINK_FIN); PTS.length = 0; PTS.push(START, ...FLAGS, RINK_FIN);
  flagObjs.length = 0; flagObjs.push(...rinkFlagPool.slice(0, n), rinkFlagPool[7]);
}
const FLAG_ALL = FLAGS.slice();
// 스케이트장 도착선 (체크무늬)
const rinkFinLine = new THREE.Group(); scene.add(rinkFinLine);
{
  const L = 26, n = 13, wm = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }), bm = new THREE.MeshBasicMaterial({ color: 0x3c3347, side: THREE.DoubleSide });
  for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(L / n, 1), (i + j) % 2 ? bm : wm); m.rotation.x = -Math.PI / 2;
    m.position.set(-L / 2 + (i + 0.5) * L / n, 0.05, (j - 0.5)); rinkFinLine.add(m);
  }
}

// 빛의 장막: 길 전체를 가로지르는 도착선. 어디로든 통과하면 도착이에요
function makeCurtain() {
  const cv = document.createElement('canvas'); cv.width = 4; cv.height = 64; const c = cv.getContext('2d');
  const gr = c.createLinearGradient(0, 64, 0, 0); gr.addColorStop(0, 'rgba(255,240,150,1)'); gr.addColorStop(0.35, 'rgba(255,214,90,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = gr; c.fillRect(0, 0, 4, 64);
  const tex = new THREE.CanvasTexture(cv), g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  m.position.y = 0.5; g.add(m); g.sheet = m;
  const base = new THREE.Mesh(new THREE.BoxGeometry(1, 0.12, 0.5), new THREE.MeshBasicMaterial({ color: 0xfff3a0 })); base.position.y = 0.06; g.add(base); g.base = base;
  g.sparks = []; for (let i = 0; i < 14; i++) { const p = new THREE.Mesh(new THREE.OctahedronGeometry(0.18), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false })); g.add(p); g.sparks.push({ m: p, u: Math.random(), k: Math.random() }); }
  g.setSize = (w, h) => { m.scale.set(w, h, 1); m.position.y = h / 2; base.scale.x = w; g.W = w; g.H = h; };
  g.setSize(10, 5); g.visible = false; scene.add(g); return g;
}
const rinkCurtain = makeCurtain(), skiCurtain = makeCurtain();
function curtainTick(real) {
  const T = (S.t || 0), c = LV === 'ski' ? skiCurtain : rinkCurtain, open = S.mode === 'race' && S.next >= NF();
  rinkCurtain.visible = LV !== 'ski' && rinkFinLine.visible !== false && (S.mode === 'race' || S.mode === 'count' || S.mode === 'end'); skiCurtain.visible = LV === 'ski' && ['race', 'count', 'end', 'crash'].includes(S.mode);
  if (!c.visible) return;
  c.flash = Math.max(0, (c.flash || 0) - real * 1.6);
  c.sheet.material.opacity = (open ? 0.8 + 0.2 * Math.sin(T * 6) : 0.38) + c.flash;
  c.sparks.forEach(p => { p.u = (p.u + real * (0.25 + p.k * 0.3)) % 1; p.m.position.set((p.k - 0.5) * c.W, p.u * c.H, 0); p.m.material.opacity = (open ? 0.9 : 0.4) * (1 - p.u); p.m.rotation.y += real * 3; });
}
function finBurst() {   // 장막을 지날 때 빛이 번쩍, 반짝이가 터져요
  const c = LV === 'ski' ? skiCurtain : rinkCurtain; c.flash = 1;
  const f = $('finFlash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on');
  for (let i = 0; i < 14; i++) { const e = document.createElement('div'); e.className = 'gsnow spark'; e.textContent = i % 2 ? '✦' : '✨'; const a = i / 14 * 6.283, r = 120 + (i % 3) * 50; e.style.left = innerWidth / 2 + 'px'; e.style.top = innerHeight * 0.45 + 'px'; e.style.setProperty('--dx', (Math.cos(a) * r).toFixed(0) + 'px'); e.style.setProperty('--dy', (Math.sin(a) * r * 0.7).toFixed(0) + 'px'); document.body.appendChild(e); setTimeout(() => e.remove(), 800); }
  blip(880, 1760, 0.35, 'triangle', 0.18); blip(1320, 2640, 0.3, 'sine', 0.12, 0.1);
}
let FL = FLAGS, WPc = WP, STc = START, VMAXc = VMAX, curFO = flagObjs;

/* ---------- 선수들 ---------- */
const player = makeSkater(0xff8fb1, 0x4aa8e8);
// 다친 표시: 머리 붕대와 팔 깁스 (엔딩 장면에서만 보여요)
{
  const white = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: gradTex }), red = new THREE.MeshBasicMaterial({ color: 0xe85a5a });
  const grp = new THREE.Group(); grp.visible = false; player.pivot.add(grp);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.1, 8, 28), white); band.position.set(0, 2.22, 0); band.rotation.x = Math.PI / 2 - 0.15; grp.add(band);
  const patch = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.08), white); patch.position.set(0.32, 2.12, 0.64); patch.rotation.z = 0.3; grp.add(patch);
  const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.02), red), c2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.2, 0.02), red);
  [c1, c2].forEach(c => { c.position.set(0.32, 2.12, 0.69); c.rotation.z = 0.3; grp.add(c); });
  const cast = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.45, 10), white); cast.position.set(0, -0.12, 0); cast.visible = false; player.aR.add(cast);
  player.bandage = { grp, cast };
}

const friends = [
  { name: '태오', sk: makeSkater(0xff5b5b, 0xe03a3a), v: 12.5, rk: 0.7, slow: 0.88, th: [4.5, 8], color: '#ff5b5b', ox: -34, oz: 17.6 },
  { name: '하은', sk: makeSkater(0x59c47a, 0x2f9e57), v: 9.6, rk: 0.15, slow: 0.5, th: [5, 8], color: '#59c47a', ox: -34, oz: 20.4 },
  { name: '시우', sk: makeSkater(0xffc233, 0xf2a900), v: 11, rk: 0.55, slow: 0.7, th: [4, 7], color: '#ffc233', ox: -34, oz: 28.4 }
];
const BSPOT = [-23, -21, -11];
const NCOL = [0x9ad0f5, 0xc5b3f2, 0xf7b7a3, 0xa8e0c0, 0xf5d28a, 0xf2a6c8, 0x8fd3d0, 0xb7c4f5];
const HCOL = [0xffffff, 0xffe066, 0x74c0fc, 0xffa8a8, 0xb2f2bb];
const rndCol = a => a[Math.floor(rnd() * a.length)];
const ringNPCs = [], beginners = [], gateNPCs = [];
for (let i = 0; i < 7; i++) {
  const sk = makeSkater(rndCol(NCOL), rndCol(HCOL));
  const base = [2.2, 2.8, 3.4, 4, 4.6, 2.6, 3.6][i];
  ringNPCs.push({ sk, th: i / 7 * Math.PI * 2 + 0.4, v: base, base, x: 0, z: 0, vx: 0, vz: 0, kind: 'ring' });
}
for (let i = 0; i < 10; i++) {
  const sk = makeSkater(rndCol(NCOL), rndCol(HCOL), 0.74);
  const a = rnd() * 6.283, r = rnd() * 5;
  beginners.push({ sk, x: BEGIN.x + Math.cos(a) * r, z: BEGIN.z + Math.sin(a) * r, tx: 0, tz: 0, wait: rnd() * 2, vx: 0, vz: 0, kind: 'begin' });
}
for (let i = 0; i < 2; i++) {
  const sk = makeSkater(rndCol(NCOL), rndCol(HCOL));
  gateNPCs.push({ sk, x: 52, z: 17 + i * 3.4, dir: -1, pause: 1 + i * 2, vx: 0, vz: 0, kind: 'gate', zz: 17 + i * 3.4 });
}
// 2회차(혼잡 시간대)에만 나오는 사람들: 더 많은 사람 + 거꾸로 도는 사람
[[0.9, 3.0], [2.3, 3.9], [3.5, 2.5], [5.1, 3.3], [1.6, -3.0], [4.4, -2.6], [0.3, 3.4], [2.9, 2.8], [4.0, 3.6], [5.7, 2.7], [3.0, -3.2], [0.6, -2.8], [1.2, 3.2], [4.8, 3.0], [1.9, 2.6], [2.03, 2.6], [3.9, 3.1], [4.03, 3.1], [5.4, 2.8], [5.53, 2.8], [0.1, 2.5], [0.22, 2.5], [3.3, 3.3], [4.5, 2.4]].forEach(([th, base]) => {
  const sk = makeSkater(rndCol(NCOL), rndCol(HCOL)); sk.g.visible = false;
  ringNPCs.push({ sk, th, v: base, base, x: 9999, z: 9999, vx: 0, vz: 0, kind: 'ring', extra: true, wrong: base < 0 });
});
for (let i = 0; i < 6; i++) {
  const sk = makeSkater(rndCol(NCOL), rndCol(HCOL), 0.74); sk.g.visible = false;
  beginners.push({ sk, x: 9999, z: 9999, tx: 0, tz: 0, wait: rnd() * 2, vx: 0, vz: 0, kind: 'begin', extra: true });
}
const allNPCs = [...ringNPCs, ...beginners, ...gateNPCs];

/* ---------- 상태 ---------- */
let LV = 'rink';
const rinkObjs = scene.children.filter(o => !o.isLight);
const S = {};
/* ============================================================
   2장 · 스키장
   ============================================================ */
const SKI_L0 = 455, SKI_XMAX = 960;
const SKI = { G: 0.17, W: 19, L: SKI_L0 };
const SKI_TH = Math.atan(SKI.G);
const skiY = x => -SKI.G * x;
const ZP = [[-60, 0], [50, 0], [120, -12], [190, 4], [250, 20], [320, 12], [370, -10], [430, -6], [520, -6], [545, 7], [570, -10], [630, -6], [720, -6], [745, 9], [770, -10], [830, -6], [SKI_XMAX, -6]];
const skiZc = x => {
  if (x <= ZP[0][0]) return ZP[0][1];
  for (let i = 1; i < ZP.length; i++) if (x <= ZP[i][0]) { const a = ZP[i - 1], b = ZP[i], t = (x - a[0]) / (b[0] - a[0]), s = t * t * (3 - 2 * t); return a[1] + (b[1] - a[1]) * s; }
  return ZP[ZP.length - 1][1];
};
const skiDz = x => skiZc(x + 0.5) - skiZc(x - 0.5);
const SKI_START = { x: 6, z: skiZc(6) };
const SKI_GATES = [[80, -8], [160, 10], [245, -13], [330, 9], [405, -7]].map(([x, u]) => ({ x, z: skiZc(x) + u }));
const NF = () => WPc.length - 1;
const SKI_FIN = { x: SKI.L, z: skiZc(SKI.L) };
const SKI_WP = [...SKI_GATES, SKI_FIN];
const KIDS = { x0: 138, x1: 218 };
const CLOSED = { x0: 222, x1: 292 };
const HUT = { x: 300, z: skiZc(300) + SKI.W - 5, r: 6.5 };
const CROWD = { x0: 418 }, CROWD_X0 = 418;
let FIN_D = 0;   // 코스 길이에 따른 도착 지점 이동 거리

const skiGroup = new THREE.Group(); skiGroup.visible = false; scene.add(skiGroup);
const slopeGeo = g => { g.rotateX(-Math.PI / 2); g.rotateZ(-SKI_TH); return g; };
const slopeFlat = (geo, color, x, z, yo = 0.04, op = 1) => {
  const m = new THREE.Mesh(slopeGeo(geo), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: op < 1, opacity: op, depthWrite: op >= 1 }));
  m.position.set(x, skiY(x) + yo, z); skiGroup.add(m); return m;
};
function ribbonGeo(o0, o1, y0, y1, x0 = -60, x1 = SKI_XMAX, step = 3, vertical = false) {
  const p = [], idx = []; let n = 0;
  for (let x = x0; x <= x1; x += step) {
    const zc = skiZc(x), yy = skiY(x);
    if (vertical) p.push(x, yy + y0, zc + o0, x, yy + y1, zc + o0); else p.push(x, yy + y0, zc + o0, x, yy + y0, zc + o1);
    if (n > 0) { const a = (n - 1) * 2, b = n * 2; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    n++;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function makeSign(text, pw, ph, bg, fg, w, h) {
  const c = document.createElement('canvas'); c.width = pw; c.height = ph; const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, pw, ph); g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(10, 10, pw - 20, ph - 20);
  const lines = text.split('\n'), fs = Math.floor(ph * (lines.length > 1 ? 0.3 : 0.44));
  g.fillStyle = fg; g.font = '800 ' + fs + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((l, i) => g.fillText(l, pw / 2, ph / 2 + (i - (lines.length - 1) / 2) * fs * 1.2));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }));
}
const skiTrees = [];
{ // 지형 · 슬로프 · 로프
  skiGroup.add(new THREE.Mesh(slopeGeo(new THREE.PlaneGeometry(1800, 800).translate(450, 0, 0)), mat(0xc3d8ec)));
  skiGroup.add(new THREE.Mesh(ribbonGeo(-SKI.W, SKI.W, 0.04, 0.04), new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide })));
  [-1, 1].forEach(s => skiGroup.add(new THREE.Mesh(ribbonGeo(s * (SKI.W - 1.4), s * (SKI.W - 0.6), 0.06, 0.06), new THREE.MeshBasicMaterial({ color: 0x9cc9f2, side: THREE.DoubleSide }))));
  [-1, 1].forEach(s => skiGroup.add(new THREE.Mesh(ribbonGeo(s * SKI.W, 0, 1.0, 1.18, -60, SKI_XMAX, 3, true), new THREE.MeshBasicMaterial({ color: s < 0 ? 0xff8a3d : 0x4aa8e8, side: THREE.DoubleSide }))));
  const post = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.07, 1.4, 6), mat(0x8a6a68), 240), m4 = new THREE.Matrix4(); let pc = 0;
  for (let x = -54; x < SKI_XMAX - 4 && pc < 240; x += 9) [-1, 1].forEach(s => { m4.makeTranslation(x, skiY(x) + 0.7, skiZc(x) + s * SKI.W); post.setMatrixAt(pc++, m4); });
  post.count = pc; skiGroup.add(post);
}
{ // 나무
  const NT = 420, trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.4, 0.5, 2, 6), mat(0x9c7a5b), NT);
  const l1 = new THREE.InstancedMesh(new THREE.ConeGeometry(2.6, 5, 8), mat(0x9fd3b4), NT), l2 = new THREE.InstancedMesh(new THREE.ConeGeometry(2, 4, 8), mat(0x86c49f), NT);
  const m = new THREE.Matrix4(); let n = 0;
  const put = (x, u, s) => {
    const z = skiZc(x) + u, y = skiY(x);
    m.compose(new THREE.Vector3(x, y + s, z), new THREE.Quaternion(), new THREE.Vector3(s, s, s)); trunk.setMatrixAt(n, m);
    m.compose(new THREE.Vector3(x, y + 4 * s, z), new THREE.Quaternion(), new THREE.Vector3(s, s, s)); l1.setMatrixAt(n, m);
    m.compose(new THREE.Vector3(x, y + 6.4 * s, z), new THREE.Quaternion(), new THREE.Vector3(s, s, s)); l2.setMatrixAt(n, m);
    if (Math.abs(u) < SKI.W + 40) skiTrees.push({ x, z, r: 0.5 + 0.55 * s }); n++;
  };
  const sd = rnd;
  for (let i = 0; i < 20; i++) put(CLOSED.x0 + 4 + sd() * (CLOSED.x1 - CLOSED.x0 - 8), -(SKI.W + 3 + sd() * 24), 0.9 + sd() * 0.7);   // 출입 금지 구역(빽빽)
  for (let i = 0; i < 9; i++) put(352 + sd() * 26, -(SKI.W + 1.6 + sd() * 6), 1 + sd() * 0.6);                                         // 급커브 안쪽 나무 덤불
  while (n < NT) {
    const x = -50 + sd() * (SKI_XMAX - 30), side = sd() < 0.5 ? -1 : 1, u = side * (SKI.W + 4 + Math.pow(sd(), 1.5) * 75), z = skiZc(x) + u;
    if (Math.hypot(x - HUT.x, z - (HUT.z + 6)) < 12) continue;
    if ([0, 200, 400].some(d => x > SKI_L0 + d - 20 && x < SKI_L0 + d + 60) && Math.abs(u) < 40) continue;
    put(x, u, 0.8 + sd() * 0.9);
  }
  skiGroup.add(trunk, l1, l2);
}
const skiFlagPool = [...Array(9).keys()].map(i => i < 5 ? SKI_GATES[i] : SKI_GATES[4]).concat([SKI_FIN]).map((f, i) => {
  const g = new THREE.Group(); g.position.set(f.x, skiY(f.x), f.z);
  const isEnd = i === 9, c = isEnd ? 0xffffff : FLAG_COLORS[i];
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 4.2, 8), mat(0xf4f4f8)); pole.position.set(0, 2.1, 0); g.add(pole);
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(2, 1.3), new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide })); cloth.position.set(1.05, 3.5, 0); g.add(cloth);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.08, 20), mat(c)); base.position.y = 0.05; g.add(base);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 46, 18, 1, true), new THREE.MeshBasicMaterial({ color: isEnd ? 0xff8fb1 : c, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide })); beam.position.y = 23; g.add(beam);
  skiGroup.add(g); return { g, cloth, beam, base, color: c };
});
const skiFlagObjs = [...skiFlagPool.slice(0, 5), skiFlagPool[9]];
const finG = new THREE.Group(); skiGroup.add(finG);   // 도착 지점(코스 길이에 따라 함께 옮김)
{ // 건물 · 표지판 · 고깔
  const bx = (w, h, d, c, x, z, yo = 0, par = skiGroup) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c)); m.position.set(x, skiY(x) + h / 2 + yo, z); par.add(m); return m; };
  // 정상 승강장
  bx(9, 4.4, 6, 0xff8fb1, -18, skiZc(-18) + SKI.W + 6); bx(10, 0.7, 7, 0xd96a8d, -18, skiZc(-18) + SKI.W + 6, 4.4);
  // 도착 쉼터
  const lz = skiZc(SKI_L0 + 34); bx(14, 9, 54, 0xffe3c2, SKI_L0 + 34, lz, 0, finG); bx(16, 1.2, 56, 0xff9fb5, SKI_L0 + 34, lz, 9, finG);
  // 따뜻한 쉼터
  { const hs = makeSign('따뜻한 쉼터', 512, 128, '#fff4e0', '#d9622b', 9, 2.3); hs.position.set(SKI_L0 + 26.6, skiY(SKI_L0 + 26.6) + 10.8, skiZc(SKI_L0 + 34)); hs.rotation.y = -Math.PI / 2; finG.add(hs); }
  // 아치형 안내판
  const arch = (x, text, bg, fg, par = skiGroup) => {
    [-1, 1].forEach(s => { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 7, 8), mat(0x8a6a68)); p.position.set(x, skiY(x) + 3.5, skiZc(x) + s * (SKI.W - 0.6)); par.add(p); });
    const sg = makeSign(text, 1024, 192, bg, fg, 24, 4.5); sg.position.set(x, skiY(x) + 6.8, skiZc(x)); sg.rotation.y = -Math.PI / 2; par.add(sg);
  };
  arch(KIDS.x0 - 6, '어린이 강습 구역 · 천천히', '#fff1c2', '#d9622b');
  arch(CROWD_X0 - 6, '도착 지점 · 속도 줄이기', '#ffe0e0', '#d63d3d', finG);
  arch(SKI_L0, '도착 🏁', '#e4f7ec', '#2b8a55', finG);
  { // 슬로프를 가로지르는 도착선(체크무늬)
    const c = document.createElement('canvas'); c.width = 16; c.height = 256; const g = c.getContext('2d');
    for (let i = 0; i < 32; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#ffffff' : '#e03a3a'; g.fillRect(j * 8, i * 8, 8, 8); }
    const tx = new THREE.CanvasTexture(c); tx.magFilter = THREE.NearestFilter;
    const m = new THREE.Mesh(slopeGeo(new THREE.PlaneGeometry(1.6, SKI.W * 2 - 1)), new THREE.MeshBasicMaterial({ map: tx, side: THREE.DoubleSide }));
    m.position.set(SKI_L0, skiY(SKI_L0) + 0.08, skiZc(SKI_L0)); finG.add(m);
  }
  // 출입 금지 표지판
  [CLOSED.x0 + 6, (CLOSED.x0 + CLOSED.x1) / 2, CLOSED.x1 - 6].forEach(x => {
    const z = skiZc(x) - SKI.W - 0.9, sg = makeSign('출입 금지', 512, 160, '#d63d3d', '#ffffff', 6, 1.9); sg.position.set(x, skiY(x) + 2.2, z); skiGroup.add(sg);
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.6, 6), mat(0x8a6a68)); p.position.set(x, skiY(x) + 1.3, z); skiGroup.add(p);
  });
  // 고깔 라인
  [[KIDS.x0 - 2, skiGroup], [CROWD_X0 - 2, finG]].forEach(([x, par]) => {
    const cones = new THREE.InstancedMesh(new THREE.ConeGeometry(0.4, 0.9, 8), mat(0xff9f43), 12), mm = new THREE.Matrix4(); let ci = 0;
    for (let u = -SKI.W + 2; u <= SKI.W - 2 && ci < 12; u += 4.2) { mm.makeTranslation(x, skiY(x) + 0.45, skiZc(x) + u); cones.setMatrixAt(ci++, mm); }
    cones.count = ci; par.add(cones);
  });
}
// 사람들 (충돌 대상)
const skiNPCs = [];
const mkNPC = (kind, sc = 0.8, body, hel) => {
  const sk = makeSkater(body || rndCol(NCOL), hel || rndCol(HCOL), sc); sk.skis.visible = true; sk.g.visible = false;
  const n = { sk, kind, x: 0, z: 0, vx: 0, vz: 0, ph: 0, on: true }; skiNPCs.push(n); return n;
};
const skiBeg = [48, 100, 262, 345, 398, 70].map((x0, i) => Object.assign(mkNPC('beg', 0.78), { x0, v: 3.2 + (i % 3) * 0.6, amp: 7 + (i % 4) * 1.6, w: 0.25 }));
const skiKids = [0, 1, 2, 3, 4, 5, 6].map(j => Object.assign(mkNPC('kid', j === 0 ? 0.8 : 0.62, j === 0 ? 0xff9f43 : undefined), { xj: KIDS.x0 + 14 + j * 10.5, j }));
const skiSit = [[115, 3], [207, -5], [284, -3], [379, -10], [262, 10]].map(([x, u], i) => { const n = mkNPC('sit', 0.78); n.sx = x; n.su = u; n.ax = x + [9, -10, 11, -8, 7][i]; n.au = [-4, 6, 5, -4, -6][i]; n.x = x; n.z = skiZc(x) + u; n.sk.pivot.scale.set(0.78, 0.5, 0.78); return n; });
const skiCrowd = [[441, -13], [446, -8], [444, 8], [449, 12], [440, 15]].map(([x, u], i) => Object.assign(mkNPC('crowd', 0.78), { x0: x, u0: u, ph: i * 1.7 }));
const dasher = Object.assign(mkNPC('dasher', 0.8, 0xe03a3a, 0x2f2f3a), { on: false });
const skiHutNPC = [];
const CRSD = {
  easy: { label: '초급', nf: 5, D: 0, bases: [80, 160, 245, 330, 405], crossX: 0, g: 2.2, steep: [], chips: ['🌤 넓은 길', '👥 사람 보통', '🚩 깃발 5개'], ice: [], corr: [], cross: 0, begV: 1, fv: 1, sitAlt: false },
  mid: { label: '중급', nf: 7, D: 200, bases: [80, 160, 245, 330, 410, 495, 580], crossX: 2, g: 3.0, steep: [[340, 362]], chips: ['❄ 미끄러운 얼음', '↔ 좁은 길', '⬇ 급경사', '👥 사람 많음', '🚩 깃발 7개 · 길어요'], ice: [[105, 4, 8], [300, -3, 9], [465, -2, 7]], corr: [[228, 258], [515, 540]], cross: 3, begV: 1.18, fv: 1.08, sitAlt: true },
  hard: { label: '고급', nf: 9, D: 400, bases: [80, 160, 245, 330, 405, 470, 555, 640, 725], crossX: 4, g: 4.0, steep: [[40, 70], [394, 414], [560, 585], [740, 762]], chips: ['❄ 얼음 많음', '↔ 좁은 길', '⬇ 급경사', '👥 가로질러 오는 사람', '🚩 깃발 9개 · 가장 길어요'], ice: [[105, 4, 8], [190, -4, 8], [300, -3, 9], [372, 2, 8], [520, 2, 8], [690, -3, 9]], corr: [[228, 258], [326, 352], [480, 505], [650, 675]], cross: 6, begV: 1.32, fv: 1.16, sitAlt: true }
};
const skiCross = [60, 125, 205, 270, 335, 395, 500, 600, 700, 780].map((x0, i) => Object.assign(mkNPC('cross', 0.8), { x0, v: 3.0 + (i % 3) * 0.5, amp: 13 + (i % 2) * 2, w: 0.5 + (i % 3) * 0.08, ph0: i * 1.9, on: false }));
const iceList = {}, coneList = {}, featGroups = {};
['mid', 'hard'].forEach(c => {
  const d = CRSD[c], g = new THREE.Group(); g.visible = false; skiGroup.add(g); featGroups[c] = g;
  iceList[c] = d.ice.map(([x, u, r]) => ({ x, z: skiZc(x) + u, r }));
  iceList[c].forEach(ic => {
    const m = new THREE.Mesh(slopeGeo(new THREE.CircleGeometry(ic.r, 32)), new THREE.MeshBasicMaterial({ color: 0xcfeeff, transparent: true, opacity: 0.95 })); m.position.set(ic.x, skiY(ic.x) + 0.07, ic.z); g.add(m);
    for (let i = 0; i < 10; i++) { const a = rnd() * 6.28, r = Math.sqrt(rnd()) * ic.r * 0.85, sp = new THREE.Mesh(slopeGeo(new THREE.CircleGeometry(0.4 + rnd() * 0.7, 8)), new THREE.MeshBasicMaterial({ color: 0xffffff })); sp.position.set(ic.x + Math.cos(a) * r, skiY(ic.x) + 0.09, ic.z + Math.sin(a) * r); g.add(sp); }
    const sg = makeSign('미끄러운 얼음', 512, 160, '#d6f0ff', '#2b6a9a', 6, 1.9); sg.position.set(ic.x - ic.r - 6, skiY(ic.x - ic.r - 6) + 2.2, ic.z); sg.rotation.y = -Math.PI / 2; g.add(sg);
  });
  const cl = []; const sides = { '-1': [], '1': [] };
  d.corr.forEach(([a, b]) => { for (let x = a; x <= b; x += 4.5) { const t = (x - a) / (b - a), hw = SKI.W - 1 - 11.5 * Math.sin(Math.PI * t); [-1, 1].forEach(sg => { cl.push({ x, z: skiZc(x) + sg * hw, r: 0.5 }); sides[sg].push([x, skiZc(x) + sg * hw]); }); } sides['-1'].push(null); sides['1'].push(null); });
  coneList[c] = cl;
  const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.1, 1.5, 6), mat(0x8a6a68), Math.max(1, cl.length)), mm = new THREE.Matrix4();
  cl.forEach((q, i) => { mm.makeTranslation(q.x, skiY(q.x) + 0.75, q.z); im.setMatrixAt(i, mm); }); im.count = cl.length; g.add(im);
  [-1, 1].forEach(sg => { const arr = sides[sg]; for (let i = 0; i < arr.length - 1; i++) { const A = arr[i], B = arr[i + 1]; if (!A || !B) continue;
    const L = Math.hypot(B[0] - A[0], B[1] - A[1]), ya = skiY(A[0]) + 1.15, yb = skiY(B[0]) + 1.15, tp = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, L + 0.1), new THREE.MeshBasicMaterial({ color: 0xff8a3d }));
    tp.position.set((A[0] + B[0]) / 2, (ya + yb) / 2, (A[1] + B[1]) / 2); tp.lookAt(B[0], yb, B[1]); g.add(tp); } });
  d.corr.forEach(([a]) => { const sg = makeSign('좁은 길 · 천천히', 768, 160, '#fff1c2', '#d9622b', 14, 2.9); sg.position.set(a - 8, skiY(a - 8) + 5.5, skiZc(a - 8)); sg.rotation.y = -Math.PI / 2; g.add(sg); });
  d.steep.forEach(([a]) => { const sg = makeSign('급경사 · 속도 줄이기', 768, 160, '#ffe0e0', '#d63d3d', 14, 2.9); sg.position.set(a - 8, skiY(a - 8) + 5.5, skiZc(a - 8)); sg.rotation.y = -Math.PI / 2; g.add(sg); });
});
let ACT = { ice: [], cones: [] };
const CRSFUN = {
  easy: { pt: '포인트: 넓은 길을 상쾌하게 달려요', praise: '상쾌한 완주!', start: [[0, '길이 넓어서 시원하다~'], [2, '천천히 가도 깃발은 다 먹을 수 있어!']], end: [1, '초급은 이제 문제없지?'] },
  mid: { pt: '포인트: 줄일지 갈지 잘 판단해요', praise: '침착한 판단!', start: [[1, '얼음이랑 좁은 길 나오면 미리 줄이자!'], [0, '중급은 판단 싸움이야~']], end: [2, '얼음에서 침착했어!'] },
  hard: { pt: '포인트: 속도를 능숙하게 다뤄요', praise: '고급 완주!', start: [[0, '여기 진짜 가파르다!'], [1, '표지판 보이면 무조건 속도 줄이기!']], end: [0, '고급을 끝까지 내려오다니!'] }
};
function setCourse(c) {
  S.course = c; const d = CRSD[c];
  ACT = { ice: iceList[c] || [], cones: coneList[c] || [] };
  Object.keys(featGroups).forEach(k => { featGroups[k].visible = k === c; });
  skiCross.forEach((n, i) => { n.on = i < 6 ? i < d.cross : i - 6 < d.crossX; n.sk.g.visible = false; });
  // 코스 길이와 깃발 수
  FIN_D = d.D; SKI.L = SKI_L0 + d.D; CROWD.x0 = CROWD_X0 + d.D; SKI_FIN.x = SKI.L; SKI_FIN.z = skiZc(SKI.L);
  finG.position.set(d.D, -SKI.G * d.D, 0);
  while (SKI_GATES.length < d.nf) SKI_GATES.push({ x: 0, z: 0 }); SKI_GATES.length = d.nf;
  d.bases.forEach((bx, i) => { SKI_GATES[i].x = bx; SKI_GATES[i].z = skiZc(bx); });
  SKI_WP.length = 0; SKI_WP.push(...SKI_GATES, SKI_FIN);
  skiFlagPool.forEach(f => { f.g.visible = false; });
  skiFlagObjs.length = 0; skiFlagObjs.push(...skiFlagPool.slice(0, d.nf), skiFlagPool[9]);
  skiFlagPool[9].g.position.set(SKI_FIN.x, skiY(SKI_FIN.x), SKI_FIN.z);
  skiCurtain.position.set(SKI_FIN.x, skiY(SKI_FIN.x), SKI_FIN.z); skiCurtain.rotation.y = Math.PI / 2 - Math.atan2(skiDz(SKI_FIN.x), 1); skiCurtain.setSize(SKI.W * 2 + 2, 6.5);
}
const iceAt = (x, z) => ACT.ice.some(i => Math.hypot(x - i.x, z - i.z) < i.r);
function skiInit() {
  skiBeg.forEach(n => { n.ph = rnd() * 6.28; n.x = n.x0; n.v = n.v0 || (n.v0 = n.v); n.v = n.v0 * CRSD[S.course || 'easy'].begV; });
  skiSit.forEach(n => { const a = CRSD[S.course || 'easy'].sitAlt; n.x = a ? n.ax : n.sx; n.z = skiZc(n.x) + (a ? n.au : n.su); });
  skiKids.forEach(n => { n.ph = rnd() * 6.28; });
  skiCrowd.forEach(n => { n.ph = rnd() * 6.28; });
  dasher.on = false; dasher.sk.g.visible = false;
  if (S.mode === undefined) return;
}
Object.assign(friends[0], { sv: 14.4, lane: -3.2, cutP: 0.75 });
Object.assign(friends[1], { sv: 11.2, lane: 4, cutP: 0 });
Object.assign(friends[2], { sv: 12.8, lane: 0.5, cutP: 0.3 });
// 친구들도 나와 같은 규칙: 방향을 틀 때 느려지고, 크게 돌기도 하고, 부딪히면 넘어지고, 깃발을 놓치면 +10초
Object.assign(friends[0], { safeK: 1.08, turn: 1.7, tslow: 0.85, wob: 0.25, aim: 4.6, aimSki: 5.5, hitV: 7 });   // 태오: 빠르지만 덤벙대요
Object.assign(friends[1], { safeK: 0.76, turn: 2.9, tslow: 0.45, wob: 0.04, aim: 1.0, aimSki: 1.2, hitV: 7 });   // 하은: 느리지만 꼼꼼해요
Object.assign(friends[2], { safeK: 0.87, turn: 2.2, tslow: 0.65, wob: 0.35, aim: 2.6, aimSki: 3.4, hitV: 7 });   // 시우: 가끔 비틀거려요

function setLevel(lv) {
  if (typeof guardCleanup === 'function' && G.pool !== undefined) guardCleanup();
  LV = lv; const ski = lv === 'ski';
  rinkObjs.forEach(o => { o.visible = !ski; }); skiGroup.visible = ski;
  skiNPCs.forEach(n => { n.sk.g.visible = ski && n.on; }); skiHutNPC.forEach(s => { s.g.visible = ski; });
  [player.g, ...friends.map(f => f.sk.g)].forEach(g => { g.visible = true; });
  [player, ...friends.map(f => f.sk)].forEach(s => { s.skis.visible = ski; s.sh.visible = !ski; });
  skiNPCs.forEach(n => { n.sk.sh.visible = false; });
  curFO = ski ? skiFlagObjs : flagObjs; FL = ski ? SKI_GATES : FLAGS; WPc = ski ? SKI_WP : WP; STc = ski ? SKI_START : START; VMAXc = ski ? 22 : VMAX;
  const off = [-9, -5, 5.5];   // 출발선에서 서로 넉넉히 떨어지게
  friends.forEach((f, i) => { if (f.rox === undefined) { f.rox = f.ox; f.roz = f.oz; } f.ox = ski ? SKI_START.x : f.rox; f.oz = ski ? SKI_START.z + off[i] : f.roz; });
  $('btn-strap').innerHTML = ski ? '<div style="font-size:52px;line-height:1">🧤</div>' : STRAP_SVG;
  $('btn-strap').setAttribute('aria-label', ski ? '장갑·양말 챙기기' : '헬멧 끈 조이기');
  $('strapTxt').textContent = ski ? '꾹 눌러 장갑·양말 챙기기' : STRAP_TXT;
  INTRO = ski ? INTRO_SKI : INTRO_R;
  scene.fog.far = ski ? 340 : 300;
}

function skiBlocked(x, z) { return false; }
function updNPCsSki(dt) {
  const T = S.t || 0, RT = S.time || 0;
  for (const n of [...skiBeg, ...skiCross]) {
    if (n.kind === 'cross' && !n.on) continue;
    const x = Math.min(n.x0 + n.v * RT, 436), mv = x < 436 ? n.v : 0, a = n.w * RT + (n.kind === 'cross' ? n.ph0 : n.ph);
    const u = n.amp * Math.sin(a); n.x = x; n.z = skiZc(x) + u;
    n.vx = mv; n.vz = n.amp * n.w * Math.cos(a) * (mv ? 1 : 0) + skiDz(x) * mv;
    n.sk.g.position.set(n.x, skiY(n.x), n.z); setFace(n.sk, Math.atan2(n.vz, n.vx || 0.01)); animSkater(n.sk, 3, T, Math.cos(a) * 0.18);
  }
  for (const n of skiKids) {
    // 강사를 따라 줄지어 내려오는 어린이들: 항상 내리막 방향, 좌우 흔들림은 작게
    const Lz = KIDS.x1 - KIDS.x0, m = ((n.j * 11.5 + 2.4 * RT) % Lz + Lz) % Lz;
    const x = KIDS.x0 + m, b = 0.16 * RT + 0.9 * n.j + n.ph, A = SKI.W - 8;
    const u = A * Math.sin(b) * 0.9;
    n.x = x; n.z = skiZc(x) + u; n.vx = 2.4; n.vz = A * 0.9 * 0.16 * Math.cos(b) + skiDz(x) * 2.4;
    const fd = Math.min(m, Lz - m) / 5; n.fade = clamp(fd, 0, 1); n.on = n.fade > 0.55;
    n.sk.g.position.set(n.x, skiY(n.x), n.z); setFace(n.sk, Math.atan2(n.vz, n.vx)); animSkater(n.sk, 3, T, Math.cos(b) * 0.2);
    n.sk.pivot.scale.setScalar(n.sk.sc * (0.2 + 0.8 * n.fade));
    n.sk.g.visible = n.fade > 0.05;
  }
  for (const n of skiSit) { n.sk.g.position.set(n.x, skiY(n.x), n.z); setFace(n.sk, 0.4); n.sk.pivot.position.y = 0; }
  for (const n of skiCrowd) {
    const a = T * 0.35 + n.ph; n.x = n.x0 + FIN_D + Math.sin(a) * 1.4; n.z = skiZc(n.x) + n.u0 + Math.cos(a * 0.8) * 1.2; n.vx = Math.cos(a) * 0.5; n.vz = 0;
    n.sk.g.position.set(n.x, skiY(n.x), n.z); setFace(n.sk, a * 0.5); animSkater(n.sk, 0.5, T);
  }
  for (const n of skiNPCs) if (n !== dasher) n.sk.g.visible = Math.abs(n.x - P.x) < 105 && !(n.kind === 'kid' && n.fade < 0.05) && !(n.kind === 'cross' && !n.on);
  skiHutNPC.forEach(s => { s.g.visible = Math.abs(HUT.x - P.x) < 105; });
  skiHutNPC.forEach((s, i) => { animSkater(s, 0, T); s.pivot.position.y = Math.abs(Math.sin(T * 3 + i)) * 0.03; });
  if (dasher.on) {
    dasher.x += 21 * dt; dasher.vx = 21; dasher.vz = 0; dasher.sk.g.position.set(dasher.x, skiY(dasher.x), dasher.z); setFace(dasher.sk, 0); animSkater(dasher.sk, 21, T);
    if (dasher.x > P.x + 26) { dasher.on = false; dasher.sk.g.visible = false; S.stopCool = 3; S.stopT = 0; if (S.mode === 'race') toast('⚠ 가운데 멈추면 위험해요', 'warn', 2400); }
  }
}

function friendCrashSki(f, msg) {
  (f.log = f.log || []).push(msg || 'zone'); f.calm = 8;
  f.hearts--; f.stun = f.stunMax = 2.6; f.risk = 0; f.cutT = 0; f.cut = false; f.thr = f.th[0] + rnd() * (f.th[1] - f.th[0]);
  sfxBump(); say(f, msg || (f.hearts > 0 ? '아야…' : '더는 못 타겠어…'));
}
function updFriendsSki(dt, loop) {
  const T = S.t || 0;
  friends.forEach((f, idx) => {
    const y = () => skiY(f.x);
    if (f.state === 'bench') { f.sk.g.position.set(f.x, y(), skiZc(f.x) + f.u); setFace(f.sk, -0.4); f.sk.pivot.rotation.x = 0; f.sk.pivot.scale.set(f.sk.sc, f.sk.sc * 0.55, f.sk.sc); animSkater(f.sk, 0, T); f.sk.pivot.position.y = 0; return; }
    let v = 0;
    if (f.state === 'tobench') {
      const tu = SKI.W - 2 + idx * 0.8; f.u += clamp(tu - f.u, -3 * dt, 3 * dt); f.s *= Math.exp(-1.5 * dt); f.x += f.s * dt; v = f.s;
      if (Math.abs(f.u - tu) < 0.5 && f.s < 0.8) f.state = 'bench';
    } else if (f.stun > 0) {
      f.stun -= dt; const t = f.stunMax - f.stun; f.s *= Math.exp(-2 * dt); f.x += f.s * dt;
      f.sk.pivot.rotation.x = f.stun < 0.5 ? clamp(f.stun / 0.5, 0, 1) * 1.45 : Math.min(1.45, t * 7);
      f.sk.pivot.position.y = Math.max(0, Math.sin(Math.min(t * 6, Math.PI))) * 0.9;
      if (f.stun <= 0) { f.sk.pivot.rotation.x = 0; f.sk.pivot.position.y = 0; if (f.hearts <= 0) { f.state = 'tobench'; say(f, '나 가장자리에서 쉴게…');  } }
    } else if (!f.done) {
      const zone = f.x > KIDS.x0 - 10 && f.x < KIDS.x1 + 4 ? 1 : f.x > CROWD.x0 - 10 ? 0.7 : 0;
      v = Math.min(f.sv * CRSD[S.course || 'easy'].fv, 0.62 * zoneInfo(f.x, f.z)[0] * 22 * f.safeK);   // 나와 같은 안전 속도
      let ut = f.lane + 3 * Math.sin(T * 0.5 + idx * 2) + Math.sin(T * 1.7 + idx) * f.wob * 6;
      const ng = SKI_GATES.length, g = SKI_GATES[Math.min(f.i, ng - 1)];
      if (f.i < ng && f.gaim === null) f.gaim = (rnd() * 2 - 1) * f.aimSki;   // 깃발을 얼마나 정확히 노리는지 (덤벙대면 놓쳐요)
      if (f.i < ng && g.x - f.x < 70) ut = lerp(ut, g.z - skiZc(g.x) + (loop ? 0 : f.gaim), clamp(1 - (g.x - f.x) / 70, 0, 1));
      if (f.cut && f.x > CLOSED.x0 - 22 && f.x < CLOSED.x1) ut = -(SKI.W + 9);
      if (f.restT > 0) { f.restT -= dt; ut = SKI.W - 5; v = 0; }
      if (!loop) {   // 앞사람 피하기 (덤벙대는 친구는 늦게 알아채요)
        const look = f.name === '태오' ? 5 : 9;
        for (const n of skiNPCs) { if (!n.on || !n.sk.g.visible) continue; const ax = n.x - f.x, nu = n.z - skiZc(n.x); if (ax > 0 && ax < look && Math.abs(nu - f.u) < 2.8) { ut = nu + (f.u >= nu ? 3.4 : -3.4); v *= f.name === '하은' ? 0.6 : 0.85; } }
      }
      const du = clamp(ut - f.u, -5.5 * dt, 5.5 * dt); f.u += du;
      v *= lerp(1, f.tslow, Math.min(1, Math.abs(du / dt) / 5.5) * 0.6);   // 옆으로 크게 움직이면 느려져요
      if (!loop && iceAt(f.x, f.z) && f.s > 11 && rnd() < dt * (1 - f.tslow) * 1.5 && f.hitCd <= 0) { f.hitCd = 3; friendCrashSki(f, '으악, 얼음에서 미끄러졌어!'); }
      f.s += (v - f.s) * Math.min(1, 2.2 * dt);
      const ox = f.x, oz = f.z; f.x += f.s * dt; f.z = skiZc(f.x) + f.u;
      const dx = f.x - ox, dz = f.z - (oz || f.z); if (dx > 0.001) f.h = Math.atan2(dz, dx);
      if (zone && f.s > 9 && !loop) { f.risk += dt * f.rk * zone * Math.pow(f.s / 11, 2); if (f.risk > f.thr) friendCrashSki(f, '으악, 강습 구역에서 너무 빨리 달렸어!'); }
      if (f.cut && f.u < -(SKI.W + 0.6) && f.x > CLOSED.x0 && f.x < CLOSED.x1) { f.cutT += dt; if (f.cutT > 1.1 && !loop) friendCrashSki(f, '으악, 출입 금지 구역에 들어갔다가 부딪혔어!'); }
      f.hitCd = Math.max(0, (f.hitCd || 0) - dt);
      if (!loop && f.stun <= 0 && friendBumps(f, f.s, skiNPCs.filter(n => n.on || (n === dasher && dasher.on)), skiConeList())) { f.z = skiZc(f.x) + f.u; return; }
      if (f.i < SKI_GATES.length && f.x > SKI_GATES[f.i].x) {   // 깃발 지나가기: 3.3 안쪽이면 찍고, 아니면 놓쳐서 +10초
        const gu = SKI_GATES[f.i].z - skiZc(SKI_GATES[f.i].x);
        if (!loop && Math.abs(f.u - gu) >= 3.3) { f.missed = (f.missed || 0) + 1; say(f, '앗, 깃발을 놓쳤다! +10초'); }
        f.i++; f.gaim = null;
      }
      if (f.x >= SKI_FIN.x - 0.5) { if (loop) { f.x = SKI_START.x; f.i = 0; f.done = false; f.s = 0; f.cut = rnd() < f.cutP; f.rested = false; } else { f.done = true; f.fin = S.time; f.i = SKI_GATES.length + 1; } }
    } else { f.s *= Math.exp(-1.4 * dt); f.x += f.s * dt; v = f.s; f.u += clamp([-12, 0, 12][idx] - f.u, -4 * dt, 4 * dt); }   // 도착한 뒤엔 자기 자리로 흩어져서 멈춰요
    f.z = skiZc(f.x) + f.u;
    f.sk.g.position.set(f.x, y(), f.z); setFace(f.sk, f.h || 0); if (f.stun <= 0) { animSkater(f.sk, v * 0.8, T); f.sk.pivot.scale.setScalar(f.sk.sc); }
  });
}

function warmTick(dt) {
  const ski = LV === 'ski';
  if (ski && ((gloveHolding && S.gloveLock) || gloveEdge())) { S.zeroT = 0; return; }   // 가장자리에 멈춰서 장갑을 끼는 동안은 더 얼지 않아요
  const sf = clamp(Math.hypot(P.vx, P.vz) / VMAXc, 0, 1);
  let rate = (ski ? ((S.warmGear ? 0.9 * (0.85 + 0.3 * sf) : 3.0 * (0.6 + 1.4 * sf)) + (S.wet ? 0.7 : 0)) : (0.55 + (S.wet ? 0.5 : 0))) + (S.sockWet ? 0.5 : 0);
  if (S.perk && S.perk.warm) rate *= 0.65;
  if (S.items && S.items.hotpack) rate *= 0.6;
  S.warm = Math.max(0, S.warm - rate * dt);
  S.numb = clamp((45 - S.warm) / 45, 0, 1);
  if (S.wet && !S.wetToast) { S.wetToast = true; toast('🧤 장갑이 젖었어요', 'warn', 2800); }
  if (S.warm < 45 && !S.tNumb1) { S.tNumb1 = true; toast('🥶 손이 시려워요! 쉼터로 가요', 'warn', 2600); }
  if (ski) {
    if (S.warm < 22 && !S.tNumb2) { S.tNumb2 = true; toast('⚠ 동상 위험! 쉼터로!', 'warn', 2800); }
    if (S.warm <= 0) {
      S.zeroT = (S.zeroT || 0) + dt;
      if (S.zeroT > 1.2 && !S.zeroToast) { S.zeroToast = true; toast('⚠ 손이 얼고 있어요!', 'warn', 2600); }
      if (S.zeroT > 3 && !S.warmGear && S.time > 5 && S.time - (S.respT || -99) > 5) crash('frost');   // 출발·다시 일어난 뒤 5초는 얼어서 넘어지지 않아요
    } else S.zeroT = 0;
  }
}

const FROST_BLUE = new THREE.Color(0x3d7dff);
const tmpCol = new THREE.Color();
// 동상 단계 표시: 화면 가장자리 파란 막, 손 파랗게+떨림, 쉼터 화살표
function frostFX(real) {
  const ski = LV === 'ski';
  const on = (S.mode === 'race' || S.mode === 'crash');
  const n = on ? S.numb : 0;
  const fr = $('frost');
  const lv = n <= 0 ? 0 : (n < 0.5 || !ski) ? 1 : 2;
  if (S._fl !== lv) { S._fl = lv; fr.classList.toggle('s1', lv === 1); fr.classList.toggle('s2', lv === 2); }
  if (lv) {
    const k = ski ? 1 : 0.7;
    const inner = lv === 1 ? 62 - n * 50 * k : 36 - (n - 0.5) * 50;
    const a = (lv === 1 ? 0.35 + n * 1.0 : 0.85) * k;
    fr.style.setProperty('--fc', lv === 2 ? ((n - 0.5) * 0.5).toFixed(2) : '0');
    fr.style.setProperty('--fi', Math.max(4, inner).toFixed(0) + '%');
    fr.style.setProperty('--fa', Math.min(0.9, a).toFixed(2));
  }
  fr.style.opacity = on && n > 0 ? 1 : 0;
  const pl = player, nh = (on || S.mode === 'shelter') ? S.numb : 0;
  if (pl && pl.handMat) {
    tmpCol.copy(pl.handC0).lerp(FROST_BLUE, clamp(nh * 1.4 * (ski ? 1 : 0.7), 0, 1)); pl.handMat.color.copy(tmpCol);
    if ((ski ? lv === 2 : n > 0.5) && S.mode === 'race') {
      const sh = Math.sin(S.t * 55) * 0.05 * (0.5 + n);
      pl.aL.position.x = -0.58 + sh; pl.aR.position.x = 0.58 - sh;
    } else { pl.aL.position.x = -0.58; pl.aR.position.x = 0.58; }
  }
}

function hiSpeed(dt, sfr, gas) {
  if (sfr > 0.8 && gas) S.hiT = (S.hiT || 0) + dt; else S.hiT = Math.max(0, (S.hiT || 0) - 2 * dt);
  const w = S.hiT > 5 ? Math.min(1, (S.hiT - 5) / 2) : 0; S.wob = w;
  if (w > 0 && (S.hiCd || 0) <= 0) { S.hiCd = 9; toast('⚠ 너무 빨라요! 가속을 멈춰요', 'warn', 2200); }
  S.hiCd = Math.max(0, (S.hiCd || 0) - dt); return w;
}
function steepAt(x) { return (CRSD[S.course || 'easy'].steep || []).some(([a, b]) => x > a && x < b) ? 0.7 : 0; }
function physicsSki(dt) {
  const W = SKI.W, zc = skiZc(P.x), dz = P.z - zc;
  const brake = inp.brake || inp.kB, tuck = (inp.gas || inp.kG) && P.stun <= 0 && S.startHold <= 0;
  if (brake) P.lastBrake = S.time;
  const off = Math.abs(dz) > W + 0.5;
  let s = Math.hypot(P.vx, P.vz);
  const ice = iceAt(P.x, P.z), cr = CRSD[S.course || 'easy'], stp = steepAt(P.x), iceF = ice ? 0.12 : 1;
  const G = cr.g * (1 + stp);
  if (stp > 0 && !S.inSteep) { S.inSteep = true; toast('⚠ 급경사! 속도 줄이기', 'warn', 2200); if (S.course === 'hard' && !S.steepSaid) { S.steepSaid = true; say(friends[2], '으아, 경사 봐! 속도 줄이자!'); } } else if (stp === 0) S.inSteep = false;
  s = Math.max(0, s + (G * Math.cos(P.h) + (tuck ? 11 * (1 - s / VMAXc) : 0) - (0.22 * iceF + (brake ? 1.1 * iceF : 0) + (off ? 1.1 : 0)) * s) * dt);
  if (brake) s = Math.max(0, s - 7 * (ice ? 0.15 : 1) * dt);
  S.slipCd = Math.max(0, (S.slipCd || 0) - dt);
  if (ice && s > 4 && S.slipCd <= 0) { S.slipCd = 6; toast(tuck ? '⚠ 얼음! 가속을 멈춰요' : '⚠ 미끄러운 얼음!', 'warn', 2200); blip(520, 260, 0.35, 'sawtooth', 0.05); }
  if (ice && s > 6) S.tRough = S.time;
  if (ice && tuck) S.iceT = (S.iceT || 0) + dt * (S.items && S.items.grip ? 0.6 : 1); else S.iceT = Math.max(0, (S.iceT || 0) - dt * 1.5);
  if (S.iceT > 1.5 && P.invul <= 0) { S.iceT = 0; crash('rough'); return; }
  if (S.mode === 'race' && s < 0.5 && !tuck && !brake) { S.idleT = (S.idleT || 0) + dt; if (S.idleT > 2.2) { S.idleT = -5; toast('가속 버튼을 누르면 출발해요', 'chat', 2400); } } else if (S.idleT > 0) S.idleT = 0;
  if (!tuck && s < 0.6) s = 0;
  let target = clamp(inp.steer + (inp.kR ? 1 : 0) - (inp.kL ? 1 : 0), -1, 1);
  if (P.stun > 0) target = 0; target *= 1 - 0.5 * S.numb - (S.tired ? 0.12 : 0);
  P.steer = lerp(P.steer, target, 1 - Math.exp(-(10 - 5 * S.numb) * dt));
  const wob = hiSpeed(dt, s / VMAXc, tuck), auth = (1 + 1.2 * clamp((s / VMAXc - 0.6) / 0.3, 0, 1)) * (ice ? (S.items && S.items.grip ? 0.3 : 0.08) : 1) * (1 - 0.5 * S.numb - (S.tired ? 0.12 : 0));
  const dhIn = P.stun > 0 ? 0 : (inp.dh || 0); inp.dh = 0;
  P.h = clamp(P.h + (P.steer * (2.1 / (1 + 0.05 * s)) * dt + dhIn * 0.65) * Math.min(1, (s + 2) / 4) * auth + Math.sin(S.time * 11) * 0.35 * wob * dt + (ice && tuck ? Math.sin(S.time * 13) * 0.5 * Math.min(1, S.iceT / 1.5) * dt : 0), -1.31, 1.31);
  s *= 1 - 0.36 * Math.abs(P.steer) * (s / 22) * dt;
  P.vx = Math.cos(P.h) * s; P.vz = Math.sin(P.h) * s; P.x += P.vx * dt; P.z += P.vz * dt;
  P.stun = Math.max(0, P.stun - dt); P.invul = Math.max(0, P.invul - dt); S.startHold = 0;
  S.maxSp = Math.max(S.maxSp, s);
  const dz2 = P.z - skiZc(P.x);
  if (dz2 > W + 60) P.z = skiZc(P.x) + W + 60; if (dz2 < -(W + 60)) P.z = skiZc(P.x) - (W + 60);
  if (P.x < -30) { P.x = -30; P.vx = Math.max(0, P.vx); }
  // 로프 밖 / 출입 금지
  const isOff = Math.abs(dz2) > W + 0.6;
  if (isOff && !S.wasOff) toast('⚠ 로프 밖은 위험해요!', 'warn', 2000); S.wasOff = isOff;
  const inClosed = P.x > CLOSED.x0 && P.x < CLOSED.x1 && dz2 < -(W + 0.4);
  if (inClosed) { S.tClosed = S.time; S.closedT += dt; if (S.closedT > 1.7 && P.invul <= 0) { crash('closed'); return; } } else S.closedT = Math.max(0, S.closedT - dt * 2);
  // 구역 기록
  if (P.x > KIDS.x0 - 8 && P.x < KIDS.x1) { if (!S.zoneK) { S.zoneK = true; toast('🧒 어린이 강습 구역! 천천히', 'warn', 1800); } if (s > 9) S.tKids = S.time; }
  if (P.x > CROWD.x0) { if (!S.zoneC) { S.zoneC = true; toast('🏁 도착 지점! 속도를 줄여요', 'warn', 2000); } if (s > 10) S.tCrowd = S.time; }
  // 나무
  for (const t of skiTrees) {
    if (Math.abs(t.x - P.x) > 5) continue;
    const dx = P.x - t.x, dzz = P.z - t.z, d = Math.hypot(dx, dzz), md = t.r + 0.8;
    if (d < md) {
      const nx = dx / (d || 1), nz = dzz / (d || 1); P.x = t.x + nx * md; P.z = t.z + nz * md;
      const vn = -(P.vx * nx + P.vz * nz);
      if (vn > 0) { if (vn > 4.2 && P.invul <= 0) { crash('tree'); return; } P.vx += 1.2 * vn * nx; P.vz += 1.2 * vn * nz; sfxBump(); bumpToast('나무에 부딪혔어요'); }
    }
  }
  // 고깔
  for (const c of ACT.cones) {
    if (Math.abs(c.x - P.x) > 4) continue;
    const dx = P.x - c.x, dzz = P.z - c.z, d = Math.hypot(dx, dzz), md = c.r + 0.8;
    if (d < md) {
      const nx = dx / (d || 1), nz = dzz / (d || 1); P.x = c.x + nx * md; P.z = c.z + nz * md;
      const vn = -(P.vx * nx + P.vz * nz); S.tCone = S.time;
      if (vn > 0) { if (s > safeSpeed() && vn > 2.5 && P.invul <= 0) { crash('cone'); return; } P.vx += 1.2 * vn * nx; P.vz += 1.2 * vn * nz; sfxBump(); bumpToast('로프 기둥에 부딪혔어요'); }
    }
  }
  if (ACT.cones.length && ACT.cones.some(c => Math.abs(c.x - P.x) < 12) && s > 9) S.tCone = S.time;
  // 슬로프 한가운데 멈추기
  if (s < 1 && Math.abs(dz2) < W - 6 && P.x > 12 && P.stun <= 0 && S.time - (S.respT || -99) > 6) S.stopT += dt; else S.stopT = Math.max(0, S.stopT - dt * 2);
  S.stopCool = Math.max(0, S.stopCool - dt);
  if (s < 1 && Math.abs(dz2) >= W - 6 && Math.abs(dz2) <= W + 0.5 && !S.edgeDone && P.x > 12) { S.edgeDone = true; toast('가장자리에서 쉬는 건 안전해요', 'good', 2200); }
  if (S.stopT > 1.8 && !dasher.on && S.stopCool <= 0) {
    dasher.on = true; dasher.x = P.x - 46; dasher.z = P.z; dasher.sk.g.visible = true; sfxWhoosh(); toast('⚠ 뒤에서 사람이 와요! 비켜요!', 'warn', 2200);
  }
  if (hitCones() || hitFriends(dt)) return;
  // 사람
  if (S.mode === 'race') for (const n of skiNPCs) {
    if (!n.on && !(n === dasher && dasher.on)) continue; if (n === dasher && !dasher.on) continue;
    const dx = P.x - n.x, dzz = P.z - n.z, dist = Math.hypot(dx, dzz);
    if (dist < 1.75) {
      const nx = dx / (dist || 1), nz = dzz / (dist || 1), closing = -((P.vx - n.vx) * nx + (P.vz - n.vz) * nz);
      if ((closing > 6 || n === dasher) && P.invul <= 0) { crash('person', { kind: n.kind, who: [n.kind, +n.x.toFixed(1), +n.z.toFixed(1), +P.x.toFixed(1), +P.z.toFixed(1), +closing.toFixed(1)] }); return; }
      P.x = n.x + nx * 1.78; P.z = n.z + nz * 1.78;
      if (closing > 0) { P.vx += 1.1 * closing * nx; P.vz += 1.1 * closing * nz; P.vx *= 0.85; P.vz *= 0.85; sfxBump(); bumpToast('사람과 부딪혔어요'); }
    }
  }
}
// 친구와 부딪힘: 빠르면 둘 다 넘어지고, 느리면 서로 튕겨 나가요
const FR_HIT = { '태오': ['으악, 나한테 부딪히면 어떡해!', '앗, 깜짝이야!'], '하은': ['괜찮아? 우리 좀 천천히 가자.', '어머, 조심해~'], '시우': ['아야! 부딪혔잖아~', '앗, 깜짝이야!'] };
function hitFriends(dt) {
  if (S.mode !== 'race') return false;
  for (const f of friends) {
    const jump = f._px === undefined || Math.hypot(f.x - f._px, f.z - f._pz) > 1.5;
    const fvx = jump ? 0 : (f.x - f._px) / Math.max(dt, 1e-3), fvz = jump ? 0 : (f.z - f._pz) / Math.max(dt, 1e-3);
    f._px = f.x; f._pz = f.z; f.hitCd = Math.max(0, (f.hitCd || 0) - dt);
    if (f.state === 'bench' || f.state === 'tobench' || f.stun > 0 || f.done) continue;   // 도착한 친구와는 부딪히지 않아요
    const dx = P.x - f.x, dz = P.z - f.z, d = Math.hypot(dx, dz);
    if (d >= 1.7 || d < 1e-4) continue;
    const nx = dx / d, nz = dz / d, closing = -((P.vx - fvx) * nx + (P.vz - fvz) * nz);
    const L = FR_HIT[f.name] || ['아야!', '앗!'];
    if (closing > 6 && P.invul <= 0 && S.time > 3.5) {
      if (LV === 'ski') friendCrashSki(f, L[0]); else friendCrash(f, L[0]);
      crash('friend', { kind: 'friend', who: f.name }); return true;
    }
    P.x = f.x + nx * 1.72; P.z = f.z + nz * 1.72;
    if (closing > 0.6) {
      P.vx += 1.0 * closing * nx; P.vz += 1.0 * closing * nz; P.vx *= 0.88; P.vz *= 0.88;
      const push = Math.min(1.2, closing * 0.15); if (LV === 'ski') { f.u -= nz * push; f.s = (f.s || 0) * 0.8; } else { f.x -= nx * push; f.z -= nz * push; }
      if (f.hitCd <= 0) { f.hitCd = 4; sfxBump(); say(f, L[1]); bumpToast('친구와 부딪혔어요'); }
    }
  }
  return false;
}
// 고깔과 부딪힘 (스키장 강습 구역·도착 지점 고깔 줄, 스케이트장 초보자 구역 고깔)
const RINK_CONES = [...Array(14).keys()].map(i => { const a = i / 14 * 6.283; return { x: BEGIN.x + Math.cos(a) * (BEGIN.r + 0.3), z: BEGIN.z + Math.sin(a) * (BEGIN.r + 0.3) }; });
function skiConeList() {
  const o = []; [KIDS.x0 - 2, CROWD.x0 - 2].forEach(x => { let ci = 0; for (let u = -SKI.W + 2; u <= SKI.W - 2 && ci < 12; u += 4.2, ci++) o.push({ x, z: skiZc(x) + u }); }); return o;
}
// 속도 막대의 초록 칸(안전 속도)까지는 고깔·기둥에 닿아도 넘어지지 않아요
function safeSpeed() { return 0.62 * zoneInfo()[0] * VMAXc; }
function hitCones() {
  if (S.mode !== 'race') return false;
  const list = LV === 'ski' ? skiConeList() : RINK_CONES, sp0 = Math.hypot(P.vx, P.vz), safe = safeSpeed();
  for (const c of list) {
    const dx = P.x - c.x, dz = P.z - c.z, d = Math.hypot(dx, dz), md = 0.45 + 0.75;
    if (d >= md) continue;
    const nx = dx / (d || 1), nz = dz / (d || 1); P.x = c.x + nx * md; P.z = c.z + nz * md;
    const vn = -(P.vx * nx + P.vz * nz);
    if (vn > 0) {
      if (sp0 > safe && vn > 2.5 && P.invul <= 0) { crash('tcone'); return true; }
      P.vx += 1.2 * vn * nx; P.vz += 1.2 * vn * nz; sfxBump(); bumpToast('고깔에 부딪혔어요');
    }
  }
  return false;
}
function freeMoveSki(dt, drag) { P.vx *= Math.exp(-drag * dt); P.vz *= Math.exp(-drag * dt); P.x += P.vx * dt; P.z += P.vz * dt; }
function physics(dt) { if (LV === 'ski' && S.gloveLock && gloveHolding) { P.vx = P.vz = 0; return; } if (LV === 'ski') physicsSki(dt); else physicsRink(dt); }
function updNPCs(dt) { if (LV === 'ski') updNPCsSki(dt); else updNPCsRink(dt); }
function updFriends(dt, loop) { if (LV === 'ski') updFriendsSki(dt, loop); else updFriendsRink(dt, loop); }
function freeMove(dt, drag) { if (LV === 'ski') freeMoveSki(dt, drag); else freeMoveRink(dt, drag); }
const STRAP_SVG = $('btn-strap').innerHTML, STRAP_TXT = $('strapTxt').textContent;

const P = { x: START.x, z: START.z, h: 0, vx: 0, vz: 0, steer: 0, stun: 0, invul: 0, roughT: 0, tumble: 0, lastBrake: -99 };
const inp = { steer: 0, gas: false, brake: false, kL: false, kR: false, kG: false, kB: false };
let helColor = 0x4aa8e8;
let endingsSeen = new Set();
try { JSON.parse(localStorage.getItem('rink_endings') || '[]').forEach(e => endingsSeen.add(e)); } catch (e) { }

function resetFriends() {
  friends.forEach(f => { f.x = f.ox; f.z = f.oz; f.vs = 0; f.u = f.oz - (LV === 'ski' ? skiZc(f.ox) : 0); f.i = 0; f.done = false; f.fin = null; f.h = 0; f.hearts = 5; f.stun = 0; f.state = 'skate'; f.risk = 0; f.thr = f.th[0] + rnd() * (f.th[1] - f.th[0]); f.sk.pivot.rotation.x = 0; f.sk.pivot.position.y = 0; f.sk.pivot.scale.setScalar(f.sk.sc); f.s = 0; f.cut = rnd() < (f.cutP || 0); f.cutT = 0; f.rested = false; f.restT = 0; f.sk.hel.rotation.z = 0; f.missed = 0; f.tgt = null; f.retry = false; f.hitCd = 0; f.finRel = undefined; f.gaim = null; });
  S.sloppy = friends[Math.floor(Math.random() * friends.length)]; S.sloppyDone = false; S.holdSaid = false;
}
function resetRun() {
  seed = (Date.now() % 2147483646) + 1;
  Object.assign(S, {
    mode: S.mode || 'story', time: 0, hearts: 5, crashes: 0, next: 0, strap: false, helmetEvent: false, helmetOk: false,
    friendsGo: false, sock: false, frostT: 0, numb: 0, tDist: -99, tNumbToast: false, riskT: 0, black: 0, crashT: 0, startHold: 0, cd: 0, wrongT: 0, crossT: 0,
    tCross: -99, tWrong: -99, tBegin: -99, tCorner: -99, tRough: -99, maxSp: 0, run: 1, sockWet: false, tired: false, shelterOk: false, bumpCd: 0, chatCd: 6, finishTime: 0, rank: 0, last: null, endT: 0, ending: ''
  });
  P.x = STc.x; P.z = STc.z; P.h = 0; P.vx = P.vz = 0; P.steer = 0; P.stun = 0; P.invul = 0; P.roughT = 0; P.tumble = 0;
  resetFriends();
  S.causeSet = new Set(); S.rc = {}; S.warm = 100; S.numb = 0; S.rest = 0; S.stopT = 0; S.stopCool = 0; S.closedT = 0; S.tKids = -99; S.tClosed = -99; S.tCrowd = -99; S.zoneK = false; S.zoneC = false; S.wasOff = false; S.tNumb1 = false; S.tNumb2 = false; S.edgeDone = false; S.warmToast = false; S.wet = false; S.wetToast = true; S.zeroT = 0; S.zeroToast = false; S.gloveTried = false;
  S.miss = []; S.missed = 0; S.perk = {}; S.perkUse = {}; S.betLost = false; S.coins = 0; S.items = {}; S.shBuy = {}; S.roughT = 0; S.hiT = 0; S.iceT = 0; S.wob = 0; S.liftHurt = 0; S.dangerSeen = false; S.pick = 'easy'; setCourse('easy'); setAfternoon(false);
  if (typeof skiInit === 'function') skiInit();
  randomizeFlags(); setFlagStates();
  player.pivot.rotation.set(0, 0, 0); player.pivot.position.y = 0; player.pivot.scale.setScalar(player.sc);
  setHelmet('off'); if (player.bandage) { player.bandage.grp.visible = false; player.bandage.cast.visible = false; }
  $('dark').classList.remove('on');
}
S.mode = 'story';
resetRun();

function setHelmet(st) {
  const m = st === true ? 'ok' : st === false ? 'slip' : st, h = player.hel;
  h.visible = m !== 'off';
  if (m === 'ok') { h.rotation.set(0, 0, 0); h.position.y = 2.04; }
  else if (m === 'loose') { h.rotation.set(0.28, 0, 0.1); h.position.y = 1.98; }
  else { h.rotation.set(0.55, 0, 0); h.position.y = 1.9; }
}
function setHelColor(c) { helColor = c; if (!player.dome._own) { player.dome.material = player.dome.material.clone(); player.dome._own = true; } player.dome.material.color.setHex(c); $('dark').style.setProperty('--hel', '#' + c.toString(16).padStart(6, '0')); }

// 좁은 길(로프 울타리) 안쪽에 깃발이 오도록: 그 자리 울타리 반폭에서 여유 2.5를 뺀 값
function corrLim(cd, x) {
  let lim = 99;
  (cd.corr || []).forEach(([a, b]) => { if (x >= a - 3 && x <= b + 3) { const t = clamp((x - a) / (b - a), 0, 1), hw = SKI.W - 1 - 11.5 * Math.sin(Math.PI * t); lim = Math.min(lim, Math.max(1.5, hw - 2.5)); } });
  return lim;
}
function randomizeFlags() {
  // 스케이트장: 1회차 5개, 2회차 7개. 하나는 꼭 초보자 구역에(속도 줄이기 연습)
  const N = S.run >= 2 ? 7 : 5, gap = N > 5 ? 17 : 24;
  FLAGS.length = 0; FLAGS.push(...FLAG_ALL.slice(0, N)); setRinkCount(N);
  // 깃발은 모두 타는 방향(시계 반대)으로 앞쪽에만 놓아요. 안쪽·바깥쪽으로는 흩어 놓아서 줄 맞춰 있지 않게.
  const okRink = (x, z, prev) => sdRR(x, z) < -6 && Math.hypot(x - BEGIN.x, z - BEGIN.z) > BEGIN.r + 5 && Math.hypot(x - ROUGH.x, z - ROUGH.z) > ROUGH.r + 3
    && KIOSK.every(k => Math.hypot(x - k.x, z - k.z) > 8) && Math.hypot(x - START.x, z - START.z) > 16 && prev.every(q => Math.hypot(x - q.x, z - q.z) > gap)
    && !(x > 36 && x < 56 && z > 0 && z < 30);
  const D = Math.PI / 180, thS = rinkTh(START.x, START.z), thB = (rinkTh(BEGIN.x, BEGIN.z) - thS + 6.2832) % 6.2832;
  const a0 = rnd() * 6.283, r0 = BEGIN.r * (0.3 + rnd() * 0.45);
  const rinkSet = [{ x: BEGIN.x + Math.cos(a0) * r0, z: BEGIN.z + Math.sin(a0) * r0, rel: thB }];
  // 출발 뒤 40°~290° 사이를 깃발 칸으로 나누고, 초보자 구역 근처 칸은 비워요
  const slots = []; { const lo = 40 * D, hi = 290 * D, M = N - 1 + 1; for (let k = 0; k < M; k++) slots.push(lo + (hi - lo) * (k + 0.5) / M); }
  slots.sort((p, q) => Math.abs(p - thB) - Math.abs(q - thB)); slots.shift(); slots.sort((p, q) => p - q);
  let side = rnd() < 0.5 ? 0 : 1;
  slots.forEach(rel0 => {
    let got = null; side = rnd() < 0.7 ? 1 - side : side;   // 보통은 안쪽·바깥쪽을 번갈아
    for (let t = 0; t < 60 && !got; t++) {
      const rel = rel0 + (rnd() - 0.5) * 16 * D, sc = (t < 40 ? side : rnd() < 0.5 ? 0 : 1) ? 1.06 + rnd() * 0.24 : 0.6 + rnd() * 0.26;
      const th = thS + rel, x = RA * sc * Math.cos(th), z = -RB * sc * Math.sin(th);
      if (okRink(x, z, rinkSet)) got = { x, z, rel };
    }
    if (!got) { const th = thS + rel0; got = { x: RA * Math.cos(th), z: -RB * Math.sin(th), rel: rel0 }; }
    rinkSet.push(got);
  });
  rinkSet.sort((p, q) => p.rel - q.rel);
  rinkSet.forEach((q, i) => { FLAGS[i].x = q.x; FLAGS[i].z = q.z; rinkFlagPool[i].g.position.set(q.x, 0, q.z); });
  // 도착선: 마지막 깃발보다 조금 앞에, 흐름을 가로질러 그어요
  { const rel = Math.min(rinkSet[rinkSet.length - 1].rel + 30 * D, 340 * D), th = thS + rel;
    RINK_FIN.th = rel; RINK_FIN.x = RA * Math.cos(th); RINK_FIN.z = -RB * Math.sin(th);
    rinkFlagPool[7].g.position.set(RINK_FIN.x, 0, RINK_FIN.z); placeRinkFinLine(th); }
  recalcCUM();
  // 스키장: 앞뒤는 조금, 좌우는 크게. 나무 근처는 피함
  const cd = CRSD[S.course || 'easy'], bases = cd.bases; let prevU = null;
  bases.forEach((bx, i) => {
    let best = null;
    for (let t = 0; t < 80 && !best; t++) {
      const x = bx + (rnd() * 2 - 1) * 12, sg = rnd() < 0.5 ? -1 : 1; let u = sg * (4 + rnd() * 9);
      { const lim = corrLim(cd, x); if (Math.abs(u) > lim) u = sg * lim * (0.55 + 0.45 * rnd()); }
      const z = skiZc(x) + u;
      if (prevU !== null && Math.abs(u - prevU) > 20) continue;
      if (skiTrees.some(tr => Math.hypot(tr.x - x, tr.z - z) < tr.r + 3.5)) continue;
      if (ACT.cones.some(c => Math.hypot(c.x - x, c.z - z) < 4) || ACT.ice.some(i => Math.hypot(i.x - x, i.z - z) < i.r + 3)) continue;
      best = { x, u, z };
    }
    if (!best) { const x = bx; let u = [-8, 10, -13, 9, -7, 9, -10, 8, -8][i]; const lim = corrLim(cd, x); if (Math.abs(u) > lim) u = Math.sign(u) * lim; best = { x, u, z: skiZc(x) + u }; }
    prevU = best.u; SKI_GATES[i].x = best.x; SKI_GATES[i].z = best.z; skiFlagPool[i].g.position.set(best.x, skiY(best.x), best.z);
  });
}
// 타는 흐름(타원) 위에서 몇 도쯤인지: ringPos(th)와 같은 각도
function rinkTh(x, z) { return Math.atan2(-z / RB, x / RA); }
// 출발점에서부터 앞으로 얼마나 왔는지(0~360°)
function rinkRel(x, z) { return ((rinkTh(x, z) - rinkTh(START.x, START.z)) % 6.2832 + 6.2832) % 6.2832; }
function placeRinkFinLine(th) {
  // 타원 위 그 각도에서 바깥쪽(법선) 방향으로 선을 놓아요
  const x = RA * Math.cos(th), z = -RB * Math.sin(th), nx = Math.cos(th) / RA, nz = -Math.sin(th) / RB, a = Math.atan2(nz, nx), cx = Math.cos(a), cz = Math.sin(a);
  let t0 = 0, t1 = 0; while (t0 > -40 && Math.hypot((x + cx * t0) / RA, (z + cz * t0) / RB) > 0.42) t0 -= 0.25;   // 안쪽 끝
  while (t1 < 40 && sdRR(x + cx * t1, z + cz * t1) < -0.6) t1 += 0.25;   // 펜스까지
  const tm = (t0 + t1) / 2, W = t1 - t0;
  rinkFinLine.position.set(x + cx * tm, 0, z + cz * tm); rinkFinLine.rotation.y = -a; rinkFinLine.scale.x = W / 26;
  rinkCurtain.position.set(x + cx * tm, 0, z + cz * tm); rinkCurtain.rotation.y = -a; rinkCurtain.setSize(W, 5.5);
}
// 도착선 넘었는지: 깃발을 다 찍고, 도착선 각도를 지나 흐름 폭 안에 있으면
// 도착선은 바른 방향(앞으로)으로 지나갈 때만 인정해요. 거꾸로 들어오면 알려 줘요
function rinkCrossed() {
  const rel = rinkRel(P.x, P.z), e = Math.hypot(P.x / RA, P.z / RB), prev = S.finPrev === undefined ? rel : S.finPrev, f = RINK_FIN.th;
  S.finPrev = rel; const inLine = e > 0.4 && sdRR(P.x, P.z) < 0.5, near = Math.abs(rel - prev) < 0.6;
  if (inLine && near && prev >= f && rel < f && S.next >= NF() && S.time - (S.revT || -99) > 2) { S.revT = S.time; bigNote('🔄 거꾸로 들어왔어요!', '앞으로 돌아서 지나가요'); }
  return inLine && near && prev < f && rel >= f;
}
function bigNote(a, b) { const e = $('bigNote'); e.innerHTML = '<b>' + a + '</b>' + (b ? '<span>' + b + '</span>' : ''); e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); blip(300, 200, 0.3, 'square', 0.1); }
function setFlagStates() {
  curFO.forEach((f, i) => {
    const nf = curFO.length - 1, done = i < S.next, isNext = i === S.next || (S.next >= nf && i === nf), missed = !!(S.miss && S.miss[i]);
    f.beam.visible = isNext; f.cloth.material.color.setHex(missed ? 0xe39a9a : done ? 0xb8cfc2 : f.color);
    f.g.visible = i < nf;   // 마지막 도착 기둥은 없어요 (빛의 장막이 도착선)
    f.cloth.scale.setScalar(isNext ? 1.25 : 0.9);
  });
  rinkFlagPool.forEach(o => { if (LV === 'ski' || !curFO.includes(o)) o.g.visible = false; });
  const row = $('flagsRow'); row.innerHTML = '';
  const nf = curFO.length - 1; row.classList.toggle('many', nf > 5);
  for (let i = 0; i < nf; i++) {
    const e = document.createElement('i'); e.textContent = (S.miss && S.miss[i]) ? '✕' : i < S.next ? '✓' : (i + 1);
    if (S.miss && S.miss[i]) e.className = 'miss'; else if (i < S.next) e.className = 'on'; else if (i === S.next) e.className = 'next';
    row.appendChild(e);
  }
  const h = document.createElement('i'); h.textContent = '🏁'; if (S.next >= nf) h.className = 'next'; row.appendChild(h);
  const cn = document.createElement('b'); cn.className = 'coin'; cn.textContent = '🪙 ' + (S.coins || 0); row.appendChild(cn);
}

/* ---------- 소리 ---------- */
let AC = null, master = null, windG = null, mute = false, bgmG = null, sndMode = 0;
function initAudio() {
  if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    master = AC.createGain(); master.gain.value = mute ? 0 : 0.5; master.connect(AC.destination); bgmG = AC.createGain(); bgmG.gain.value = sndMode === 0 ? 1 : 0; bgmG.connect(master);
    const buf = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = AC.createBufferSource(); src.buffer = buf; src.loop = true;
    const bp = AC.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.5;
    windG = AC.createGain(); windG.gain.value = 0; src.connect(bp); bp.connect(windG); windG.connect(master); src.start();
    AC.noiseBuf = buf;
    { // 혼잡 시간 웅성거림: 낮은 띠 소리 + 느린 출렁임
      const cs = AC.createBufferSource(); cs.buffer = buf; cs.loop = true; cs.playbackRate.value = 0.7;
      const f1 = AC.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 420; f1.Q.value = 1.2;
      const am = AC.createGain(); am.gain.value = 0.6; const lfo = AC.createOscillator(); lfo.frequency.value = 2.3; const lg = AC.createGain(); lg.gain.value = 0.35; lfo.connect(lg); lg.connect(am.gain); lfo.start();
      AC.crowdG = AC.createGain(); AC.crowdG.gain.value = 0; cs.connect(f1); f1.connect(am); am.connect(AC.crowdG); AC.crowdG.connect(bgmG); cs.start();
    }
  } catch (e) { AC = null; }
}
function crowdTick() {
  if (!AC || !AC.crowdG) return;
  const on = LV !== 'ski' && S.run >= 2 && ['race', 'count', 'crash', 'report', 'tighten'].includes(S.mode);
  AC.crowdG.gain.setTargetAtTime(on ? 0.22 : 0, AC.currentTime, 0.4);
}
function blip(f1, f2, dur, type = 'sine', vol = 0.25, delay = 0) {
  if (!AC) return; const t = AC.currentTime + delay;
  const o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}
function thud(vol = 0.7) {
  if (!AC) return; const t = AC.currentTime;
  const s = AC.createBufferSource(); s.buffer = AC.noiseBuf; const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(80, t + 0.5);
  const g = AC.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.6); s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + 0.7);
  blip(120, 40, 0.4, 'sine', 0.5);
}
function tone(f, dur, type, vol, when) {
  if (!AC || !bgmG) return; const o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, when); g.gain.exponentialRampToValueAtTime(vol, when + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
  o.connect(g); g.connect(bgmG); o.start(when); o.stop(when + dur + 0.05);
}
const BG = {
  rink: { bpm: 112, mel: [0, 2, 4, 2, 3, 1, 2, -1, 0, 2, 4, 5, 4, 2, 3, -1], sc: [523.25, 587.33, 659.25, 783.99, 880, 1046.5], bass: [130.8, 130.8, 98, 110], type: 'triangle', vol: 0.07 },
  ski: { bpm: 126, mel: [4, 2, 3, 4, 5, 4, 2, -1, 3, 5, 4, 2, 3, 1, 2, -1], sc: [587.33, 659.25, 739.99, 880, 987.77, 1174.7], bass: [146.8, 110, 123.5, 98], type: 'triangle', vol: 0.07 },
  calm: { bpm: 70, mel: [0, -1, 2, -1, 4, -1, 2, -1, 1, -1, 3, -1, 2, -1, 0, -1], sc: [392, 440, 523.25, 587.33, 659.25], bass: [98, 87.3, 110, 98], type: 'sine', vol: 0.08 },
  sad: { bpm: 52, mel: [2, -1, -1, -1, 1, -1, -1, -1, 0, -1, -1, -1, -1, -1, -1, -1], sc: [440, 523.25, 587.33, 659.25], bass: [110, 110, 87.3, 98], type: 'sine', vol: 0.1 }
};
let bgmKey = null, bgmNext = 0, bgmStep = 0, duckT = 0;
function duck(t) { duckT = Math.max(duckT, t); }
function bgmScene() {
  const m = S.mode;
  if (['race', 'count', 'gear', 'crash', 'report', 'tighten', 'end'].includes(m)) return LV === 'ski' ? 'ski' : 'rink';
  if (m === 'guard') return LV === 'ski' ? 'ski' : 'rink';
  if (['shelter', 'lift', 'course', 'guardIntro', 'guardWait', 'guardEnd'].includes(m)) return 'calm';
  if (m === 'home') return 'sad';
  return null;
}
function bgmTick(real) {
  if (!AC || !bgmG) return;
  duckT = Math.max(0, duckT - real);
  const tgt = sndMode === 0 ? (duckT > 0 ? 0.45 : (S.mode === 'count' ? 0.8 : 1)) : 0; bgmG.gain.setTargetAtTime(tgt, AC.currentTime, 0.15);
  const key = bgmScene(); if (key !== bgmKey) { bgmKey = key; bgmStep = 0; bgmNext = AC.currentTime + 0.15; }
  if (!key) return;
  const B = BG[key], sd = 60 / B.bpm / 2; let guard = 0;
  while (bgmNext < AC.currentTime + 0.3 && guard++ < 8) {
    const i = bgmStep % 16, n = B.mel[i];
    if (n >= 0) tone(B.sc[n], sd * 1.7, B.type, B.vol, bgmNext);
    if (i % 4 === 0) tone(B.bass[(bgmStep >> 2) % 4], sd * 3.4, 'sine', B.vol * 1.3, bgmNext);
    bgmNext += sd; bgmStep++;
  }
  if (S.mode === 'race') {
    const z = S.spz;
    if (z === 'danger') { S.pulseC = (S.pulseC || 0) - real; if (S.pulseC <= 0) { S.pulseC = 0.2; blip(880, 880, 0.07, 'square', 0.07); } }
    else if (z === 'fast') { S.pulseC = (S.pulseC || 0) - real; if (S.pulseC <= 0) { S.pulseC = 0.6; blip(660, 660, 0.06, 'square', 0.04); } }
  }
}
const sfxFlag = () => { blip(660, 990, 0.12, 'triangle', 0.25); blip(990, 1320, 0.18, 'triangle', 0.22, 0.1); };
const sfxCount = go => blip(go ? 880 : 520, go ? 880 : 520, go ? 0.45 : 0.15, 'square', 0.12);
const sfxBump = () => blip(180, 90, 0.15, 'sine', 0.35);
const sfxWhoosh = () => { if (!AC) return; blip(900, 120, 0.9, 'sawtooth', 0.08); };

// 말소리: 대사가 시작될 때 짧은 두 음, 캐릭터마다 높이가 달라요 (작게)
const VOICE = { '태오': 250, '하은': 520, '시우': 400 };
function talk(name) {
  if (!AC) return; const b = VOICE[name] || 340;
  blip(b, b * 1.25, 0.07, 'triangle', 0.06); blip(b * 1.25, b * 1.05, 0.08, 'triangle', 0.05, 0.07);
}
/* ---------- UI 도우미 ---------- */
let bubT = 0, bubF = null;
function say(f, text) {
  if ((bubT > 0.6 || bubBlock()) && !['home'].includes(S.mode)) { if (!bubQ.some(q => q[1] === text) && !($('bub').textContent.endsWith(text))) { bubQ.push([f, text]); if (bubQ.length > 3) bubQ.shift(); } return; }
  showBub(f, text);
}
function showBub(f, text) {
  bubF = f; bubT = clamp(1.6 + text.length * 0.11, 3, 6); talk(f.name); const b = $('bub'); b.textContent = f.name + ': ' + text; b.style.setProperty('--bc', f.color); b.classList.add('on');
}
function updateBubble() {
  const b = $('bub');
  if (bubT <= 0 || !bubF || bubBlock() || !['race', 'gear', 'shelter', 'home'].includes(S.mode)) { b.classList.remove('on'); return; }
  const v = new THREE.Vector3(bubF.x, (S.mode === 'shelter' ? 0.9 : LV === 'ski' ? skiY(bubF.x) : 0) + 3.1, bubF.z).project(camera);
  if (v.z > 1) { b.classList.remove('on'); return; }
  const w = innerWidth, h = innerHeight;
  const x = clamp((v.x * 0.5 + 0.5) * w, 100, w - 100), y = clamp((-v.y * 0.5 + 0.5) * h - 8, 80, h * 0.55);
  b.style.transform = 'translate(' + x.toFixed(0) + 'px,' + y.toFixed(0) + 'px) translate(-50%,-100%)';
}
let toastTimer = 0, bigT = 0;
function bigBlock() { return bigT > 0 || $('sh-reward').classList.contains('on'); }
function bubBlock() { return bigBlock() || !!alCur || toastTimer > 0 || $('sh-fx').classList.contains('on'); }
const sents = t => String(t).split(/(?<=[.!?])\s+/).map(x => x.trim()).filter(Boolean);
function lineify(el) { const ls = sents(el.textContent); el.innerHTML = ''; ls.forEach(l => { const d = document.createElement('span'); d.className = 'ln'; d.textContent = l; el.appendChild(d); }); }
const ALQ = []; let alCur = null, alT = 0;
function nextAlert() {
  if (bigBlock() && ALQ.length) { alCur = null; $('alert').classList.remove('on'); return; }
  const a = ALQ.shift(), e = $('alert');
  if (!a) { alCur = null; e.classList.remove('on'); return; }
  alCur = a; alT = a.ms / 1000; e.textContent = a.msg; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on');
}
function toast(msg, kind = 'warn', ms = 2300) {
  if (kind === 'warn') duck(1.6);
  { const ps = sents(msg); if (ps.length > 1) { ps.forEach(q => toast(q, kind, ms)); return; } }
  if (kind === 'warn') { // 경고: 위쪽 가운데에 한 번에 하나, 대기열은 최대 2개
    if ((alCur && alCur.msg === msg) || ALQ.some(a => a.msg === msg)) return;
    const a = { msg, ms: Math.max(1600, Math.min(ms, 2600)) }, urgent = msg.startsWith('⚠');
    if (urgent) { ALQ.unshift(a); if (alCur && !alCur.msg.startsWith('⚠')) nextAlert(); } else ALQ.push(a);
    while (ALQ.length > 3) ALQ.pop();
    if (!alCur && !bigBlock()) nextAlert(); return;
  }
  if (alCur || bigBlock()) { toast(msg, 'warn', ms); return; }
  const t = $('toast'); t.textContent = msg; t.className = 'on ' + kind; toastTimer = ms / 1000;
}
const bubQ = [];
function clearQ() { ALQ.length = 0; bubQ.length = 0; bubT = 0; $('toast').className = ''; }
const show = id => $(id).classList.add('show');
const hide = id => $(id).classList.remove('show');
const fmtSp = v => Math.round(v * 3);
const HMAX = 5;
const heartsHTML = n => '♥'.repeat(clamp(n, 0, HMAX)) + '<span class="lost">' + '♥'.repeat(Math.max(0, HMAX - n)) + '</span>';
function showHUD(on) { $('hud').classList.toggle('hidden', !on); $('controls').classList.toggle('hidden', !on); }

/* ---------- 입력 ---------- */
let wheelVis = 0, wheelDown = false;
function bindHold(el, key) {
  const on = e => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (_) { } inp[key] = true; el.classList.add('on'); };
  const off = () => { inp[key] = false; el.classList.remove('on'); };
  el.addEventListener('pointerdown', on); el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('lostpointercapture', off);
  el.addEventListener('contextmenu', e => e.preventDefault());
}
bindHold($('gas'), 'gas'); bindHold($('brake'), 'brake');
{
  const z = $('steerzone'); let id = null, last = 0, cx = 0, cy = 0;
  z.addEventListener('pointerdown', e => {
    e.preventDefault(); id = e.pointerId; try { z.setPointerCapture(id); } catch (_) { }
    const r = $('wheel').getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; last = Math.atan2(e.clientY - cy, e.clientX - cx); wheelDown = true; inp.steer = 0;
  });
  z.addEventListener('pointermove', e => {
    if (e.pointerId !== id) return; if (Math.hypot(e.clientX - cx, e.clientY - cy) < 10) return;
    const a = Math.atan2(e.clientY - cy, e.clientX - cx); let d = a - last; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; last = a;
    if (Math.abs(d) < 0.004) return; inp.dh = (inp.dh || 0) + d; wheelVis += d * 57.3;
  });
  const up = e => { if (e.pointerId !== id) return; id = null; wheelDown = false; };
  z.addEventListener('pointerup', up); z.addEventListener('pointercancel', up);
  z.addEventListener('contextmenu', e => e.preventDefault());
}
addEventListener('keydown', e => {
  const k = e.key; let h = true;
  if (k === 'ArrowLeft' || k === 'a' || k === 'A') inp.kL = true; else if (k === 'ArrowRight' || k === 'd' || k === 'D') inp.kR = true;
  else if (k === 'ArrowUp' || k === 'w' || k === 'W' || k === ' ') inp.kG = true; else if (k === 'ArrowDown' || k === 's' || k === 'S' || k === 'Shift') inp.kB = true; else h = false;
  if (h) e.preventDefault();
});
addEventListener('keyup', e => {
  const k = e.key;
  if (k === 'ArrowLeft' || k === 'a' || k === 'A') inp.kL = false; else if (k === 'ArrowRight' || k === 'd' || k === 'D') inp.kR = false;
  else if (k === 'ArrowUp' || k === 'w' || k === 'W' || k === ' ') inp.kG = false; else if (k === 'ArrowDown' || k === 's' || k === 'S' || k === 'Shift') inp.kB = false;
});
$('muteBtn').addEventListener('click', () => { sndMode = (sndMode + 1) % 3; mute = sndMode === 2; $('muteBtn').textContent = ['🔊', '🔔', '🔇'][sndMode]; if (master) master.gain.value = mute ? 0 : 0.5; });

/* ---------- 흐름: 이야기 → 장비실 → 카운트다운 ---------- */
const INTRO_SKI = [
  ['태오', '#ff5b5b', '와, 스키장이다! 꼭대기에서 따뜻한 쉼터까지 먼저 내려가기!'],
  ['시우', '#ffc233', '깃발을 다 지나가야 해. 깃발마다 코인도 줘! 놓치거나 꼴찌면 핫초코 쏘기다~'],
  ['하은', '#59c47a', '난 벌써 손발이 시려… 도착하면 따뜻한 쉼터가 있대.'],
  ['태오', '#ff5b5b', '쉬긴 뭘 쉬어~ 난 먼저 간다!'],
  ['나', '#ff8fb1', '장갑이랑 양말부터 챙기고 갈게!']
];
const INTRO_R = [
  ['태오', '#ff5b5b', '우와, 스케이트장 사람 진짜 많다!'],
  ['시우', '#ffc233', '심심한데 내기할래? 깃발 5개 먼저 찍고 도착선 넘기!'],
  ['하은', '#59c47a', '난 천천히 탈래… 사람이 너무 많아.'],
  ['태오', '#ff5b5b', '깃발마다 코인 하나! 꼴찌는 코인으로 핫초코 쏘기다~'],
  ['나', '#ff8fb1', '좋아, 나도 할래!']
];
let INTRO = INTRO_R;
let dlgI = 0, dlgAt = 0;
const actorOf = n => n === '나' ? player : (friends.find(f => f.name === n) || {}).sk;
function showDlg() {
  const l = INTRO[dlgI]; $('dlgName').textContent = l[0]; $('dlgText').textContent = l[2]; lineify($('dlgText'));
  $('dlg').style.setProperty('--c', l[1]); S.speaker = actorOf(l[0]); dlgAt = performance.now();
  talk(l[0]);
}
// 12차: 이야기가 끝나면 규칙 표를 먼저 보여 줘요 (⛄ 안전하게 겨울 놀이를 즐겨요)
function toGear() {
  hide('scr-intro'); const sk = LV === 'ski';
  $('ru-title').textContent = sk ? '⛷ 2단계 · 스키장' : '⛸ 1단계 · 스케이트장';
  $('ru-tiles').innerHTML = '<div class="t"><b>🚩</b><span>깃발 놓치면</span><em>+10초</em></div><div class="h"><b>💥</b><span>넘어지면</span><em>❤ −1</em></div>'
    + (sk ? '<div class="g"><b>🧤</b><span>손이 시리면</span><em>가장자리에 멈춰서<br>🧤 꾹</em></div>' : '');
  S.mode = 'rule'; show('scr-rule');
}
$('ru-go').addEventListener('click', () => { if (S.mode !== 'rule') return; hide('scr-rule'); blip(660, 990, 0.12, 'triangle', 0.2); toGear2(); });
function toGear2() {
  show('scr-gear'); S.mode = 'gear'; S.gearT = 0; S.gk = -1; strapHold = 0; S.speaker = null; setHelmet(LV === 'ski' ? 'ok' : 'loose');
}
$('btn-story').addEventListener('click', () => { initAudio(); hide('scr-story'); show('scr-intro'); S.mode = 'intro'; dlgI = 0; showDlg(); });
$('scr-intro').addEventListener('click', e => {
  if (e.target.id === 'dlgSkip') { toGear(); return; }
  if (performance.now() - dlgAt < 350) return;
  dlgI++; if (dlgI >= INTRO.length) toGear(); else showDlg();
});
$('swatches').addEventListener('click', e => {
  const t = e.target.closest('.sw'); if (!t) return;
  document.querySelectorAll('.sw').forEach(s => s.classList.remove('sel')); t.classList.add('sel'); setHelColor(parseInt(t.dataset.c, 16));
});
let strapHold = 0, holding = false;
{
  const b = $('btn-strap');
  b.addEventListener('pointerdown', e => { e.preventDefault(); holding = true; try { b.setPointerCapture(e.pointerId); } catch (_) { } });
  const off = () => { holding = false; };
  b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off);
  b.addEventListener('contextmenu', e => e.preventDefault());
}
$('btn-skip').addEventListener('click', () => chooseGear(false));
function chooseGear(ok) {
  if (S.mode !== 'gear') return;
  const sk = LV === 'ski'; S.strap = sk ? true : ok; S.helmetOk = sk ? true : ok; S.warmGear = ok; hide('scr-gear'); setHelmet(sk ? 'ok' : ok ? 'ok' : 'loose');
  if (ok) { blip(900, 600, 0.08, 'square', 0.2); blip(500, 500, 0.05, 'square', 0.15, 0.09); }
  startCountdown(ok);
}
function startCountdown(ok) {
  S.mode = 'count'; S.startHold = 0; showHUD(true); setFlagStates(); showHUDhearts();
  const quick = ok || S.friendsGo; S.cd = quick ? 0.7 : 3.99;
  P.x = STc.x; P.z = STc.z; P.h = 0; P.vx = P.vz = 0;
  $('count').classList.remove('hidden'); lastCount = quick ? 1 : 4; if (quick) $('count').textContent = '준비!';
}
let lastCount = 4;

function setCount(n) {
  const c = $('count');
  if (n > 0) { c.textContent = n; sfxCount(false); } else { c.textContent = 'GO!'; sfxCount(true); }
}
function goRace() {
  S.mode = 'race'; setTimeout(() => $('count').classList.add('hidden'), 600);
  if (!S.lblDone) { S.lblDone = true; setTimeout(() => $('controls').classList.add('nolbl'), 7000); }
}

/* ---------- 사고 ---------- */
function crash(cause, info = {}) {
  if (S.mode !== 'race') return;
  if (S.black > 0) cause = 'helmet';
  const sp = Math.hypot(P.vx, P.vz);
  const prot = S.items && S.items.protector && !S.items.protUsed; if (prot) S.items.protUsed = true;
  S.mode = 'crash'; S.crashT = 0; if (!prot) S.hearts--; S.crashes++; P.tumble = 0;
  S.last = Object.assign({ cause, sp, prot, strap: S.strap, helmetEvent: S.helmetEvent, brakeAgo: S.time - P.lastBrake, t: S.time }, info);
  S.last.kids = S.time - S.tKids < 6; S.last.closed = S.time - S.tClosed < 4; S.last.crowd = S.time - S.tCrowd < 6; S.last.warmGear = S.warmGear; S.last.warm = S.warm;
  if (cause !== 'frost' && !S.wet) { S.wet = true; S.wetToast = false; }
  S.causeSet.add(cause === 'person' ? (info.kind === 'dasher' ? 'stopmid' : info.kind === 'crowd' ? 'crowd' : info.kind === 'cross' ? 'brake' : 'kids') : cause);
  S.last.cross = S.time - S.tCross < 5; S.last.wrong = S.time - S.tWrong < 5; S.last.begin = S.time - S.tBegin < 6; S.last.corner = S.time - S.tCorner < 6; S.last.rough = S.time - S.tRough < 4; S.last.cone = S.time - (S.tCone || -99) < 4;
  $('dark').classList.remove('on'); S.black = 0;
  inp.gas = false; $('gas').classList.remove('on');
  thud(); showHUDhearts(); if (prot) { const h = $('hearts'); h.querySelectorAll('.shield').forEach(e => e.remove()); const sh = document.createElement('span'); sh.className = 'shield crack'; sh.textContent = '🛡'; h.appendChild(sh); setTimeout(() => sh.remove(), 950); } else heartFx(-1);
}
function showReport() {
  const C = S.last; S.mode = 'report'; S.repT = 0;
  const causes = {
    helmet: '끈이 풀려서 헬멧이 흘러내렸어요',
    fence: '펜스에 세게 부딪혔어요',
    kiosk: '매점 모서리에 부딪혔어요',
    rough: '미끄러운 얼음에서 넘어졌어요',
    person: C.kind === 'begin' ? '초보자와 부딪혔어요' : C.kind === 'gate' ? '갑자기 나온 사람과 부딪혔어요' : '다른 사람과 부딪혔어요',
    friend: '친구와 부딪혔어요', tcone: '고깔에 걸려 넘어졌어요'
  };
  if (LV === 'ski') Object.assign(causes, {
    cone: '좁은 길에서 부딪혀 넘어졌어요', rough: '미끄러운 얼음에서 넘어졌어요', tree: '나무에 세게 부딪혔어요', closed: '출입 금지 구역에 들어가서 넘어졌어요', frost: '손발이 얼어서 힘이 빠져 넘어졌어요', crowd: '도착 지점의 사람들과 부딪혔어요',
    person: C.kind === 'dasher' ? '가운데 서 있다가 부딪혔어요' : C.kind === 'cross' ? '가로질러 오는 사람과 부딪혔어요' : C.kind === 'kid' ? '강습 중인 어린이와 부딪혔어요' : C.kind === 'sit' ? '앉아서 쉬는 사람과 부딪혔어요' : C.kind === 'crowd' ? '도착 지점의 사람들과 부딪혔어요' : '느리게 내려오던 사람과 부딪혔어요'
  });
  $('rep-title').textContent = S.hearts > 0 ? '쿵! 사고가 났어요' : '더 이상 탈 수 없어요…';
  S.rc = S.rc || {}; { const k = C.cause + (C.kind || ''); S.rc[k] = (S.rc[k] || 0) + 1; $('rep-cause').textContent = (S.rc[k] > 1 ? '또! ' : '') + (causes[C.cause] || '넘어졌어요'); }
  // 내가 한 선택: 가장 중요한 3개만
  const items = [];
  if (LV === 'ski') {
    if (C.cause === 'closed' || C.closed) items.push([false, '로프를 넘어 출입 금지 구역에 갔어요']);
    if (C.cause === 'frost') items.push([false, C.warmGear ? '손발이 시려운데 쉼터에서 안 쉬었어요' : '장갑·양말을 안 챙기고 쉼터도 안 갔어요']);
    else if (!C.warmGear) items.push([false, '장갑·양말을 안 챙겼어요']);
    if (C.cause === 'person' && C.kind === 'dasher') items.push([false, '슬로프 한가운데 멈춰 있었어요']);
    if (C.cause === 'cone' || (C.cone && C.cause !== 'rough')) items.push([false, '좁은 길에서 속도를 줄이지 않았어요']);
    if (C.cause === 'rough' || C.rough) items.push([false, '미끄러운 얼음에서 속도를 줄이지 않았어요']);
    if (C.cause === 'person' && C.kind === 'cross') items.push([false, '옆에서 오는 사람을 못 봤어요']);
    if (C.kids) items.push([false, '강습 구역에서 속도를 줄이지 않았어요']);
    if (C.cause === 'crowd' || C.crowd) items.push([false, '도착 지점 앞에서 속도를 줄이지 않았어요']);
    if (C.cause === 'person' && C.kind === 'dasher') items.push([false, '가장자리로 비키지 않았어요']);
    else if (C.cause !== 'frost' && C.cause !== 'closed') items.push([false, (C.sp > 8 ? '너무 빨랐어요 · 속도 ' : '충돌 속도 ') + fmtSp(C.sp)]);
    if (C.brakeAgo > 1.2 && C.cause !== 'frost' && C.cause !== 'closed' && !(C.cause === 'person' && C.kind === 'dasher')) items.push([false, '브레이크를 미리 안 밟았어요']);
    if (C.warmGear && items.length < 3) items.push([true, '장갑·양말은 잘 챙겼어요']);
  } else {
  if (!C.strap) items.push([false, '헬멧 끈을 안 조였어요']);
  if (C.wrong) items.push([false, '반대 방향으로 달렸어요']);
  else if (C.cross) items.push([false, '사람들 흐름을 가로질렀어요']);
  else if (C.begin) items.push([false, '초보자 구역에서 속도를 줄이지 않았어요']);
  else if (C.corner) items.push([false, '모서리에서 속도를 줄이지 않았어요']);
  else if (C.rough) items.push([false, '미끄러운 얼음에서 속도를 줄이지 않았어요']);
  items.push([false, (C.sp > 8 ? '너무 빨랐어요 · 속도 ' : '충돌 속도 ') + fmtSp(C.sp)]);
  if (C.brakeAgo > 1.2) items.push([false, '브레이크를 미리 안 밟았어요']);
  if (C.strap && items.length < 3) items.push([true, '헬멧 끈은 잘 조였어요']);
  }
  S.choiceLine = (items.find(it => !it[0]) || [0, ''])[1];
  const box = $('rep-list'); box.innerHTML = '';
  items.slice(0, 3).forEach((it, i) => {
    const d = document.createElement('div'); d.className = 'rchoice' + (it[0] ? ' ok' : '');
    d.style.animationDelay = (0.5 + i * 0.35) + 's';
    const m = document.createElement('i'); m.textContent = it[0] ? '✓' : '✕';
    const s = document.createElement('span'); s.textContent = it[1]; d.appendChild(m); d.appendChild(s); box.appendChild(d);
  });
  let rule;
  if (LV === 'ski') {
    if (C.cause === 'closed') rule = '로프 밖에는 들어가지 않아요.';
    else if (C.cause === 'frost') rule = '손발이 시리면 따뜻한 곳에서 쉬어요.';
    else if (C.cause === 'person' && C.kind === 'dasher') rule = '쉴 때는 가장자리로 가요. 가운데서는 멈추지 않아요.';
    else if (C.cause === 'crowd' || C.crowd) rule = '도착 지점 앞에서는 미리 속도를 줄여요.';
    else if (C.cause === 'tree') rule = '로프 안쪽에서만 타요. 나무 쪽으로 가지 않아요.';
    else if (C.cause === 'cone') rule = '좁은 길에서는 속도를 줄여요. 고깔 사이로 천천히 가요.';
    else if (C.cause === 'rough') rule = '미끄러운 얼음에서는 속도를 줄여요.';
    else if (C.cause === 'person' && C.kind === 'cross') rule = '옆도 잘 보고 가요. 속도를 줄이고 비켜 가요.';
    else rule = '아래쪽 사람이 먼저예요. 어린이 근처에서는 속도를 줄여요.';
  } else if (C.cause === 'helmet') rule = '헬멧 끈은 꼭 조여요. 헐렁하면 끈이 풀려서 헬멧이 흘러내려요.';
  else if (C.cause === 'rough') rule = '미끄러운 얼음에서는 속도를 줄여요.';
  else if (C.wrong || C.cross) rule = '모두 같은 방향으로 돌아요. 거꾸로 가지 않아요.';
  else if (C.begin) rule = '초보자 근처에서는 속도를 줄여요. 넓게 비켜 가요.';
  else if (C.corner || C.kind === 'gate') rule = '모서리와 출입구 앞에서는 미리 속도를 줄여요.';
  else if (C.cause === 'fence') rule = '펜스 가까이에서는 속도를 줄여요. 미리 방향을 틀어요.';
  else rule = '앞 사람과 거리를 둬요. 미리 브레이크를 밟아요.';
  const r = $('rep-rule'); r.textContent = rule; lineify(r); r.style.animation = 'none'; void r.offsetWidth; r.style.animation = '';
  $('rep-hearts').innerHTML = heartsHTML(S.hearts);
  $('rep-prot').innerHTML = C.prot ? '<b>🛡 보호 장비 덕분에 하트를 지켰어요</b><span>보호 장비는 이제 다 닳았어요.</span>' : ''; $('rep-prot').classList.toggle('hidden', !C.prot);
  const btn = $('btn-continue'); btn.disabled = true; btn.textContent = '다시 일어나기';
  show('scr-report');
}
$('btn-continue').addEventListener('click', () => {
  if ($('btn-continue').disabled || S.mode !== 'report') return;
  hide('scr-report');
  if (S.hearts > 0) respawn(); else goHome();
});
function frostStop() {
  S.betLost = true; S.missed = Math.max(S.missed, 1); S.mode = 'end'; S.endT = 0; S.finishTime = S.time; S.rank = 5;
  if (S.run >= (LV === 'ski' ? 3 : 2)) { S.ending = 'bumpy'; saveEnding(S.ending); } else S.ending = '';
  toast('🥶 손이 얼어서 더는 탈 수 없어요', 'warn', 2400); P.vx = P.vz = 0;
}
let gloveHolding = false; const gb = document.getElementById('gloveBtn');
function gloveEdge() { const sp = Math.hypot(P.vx, P.vz), u = Math.abs(P.z - skiZc(P.x)); return sp < 2.2 && u > SKI.W * 0.42; }
function gloveHint(t) { const e = $('gloveHint'); e.textContent = t; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); clearTimeout(gloveHint._t); gloveHint._t = setTimeout(() => e.classList.remove('on'), 1800); }
// 🧤 단추뿐 아니라 장갑 막대(게이지) 전체를 꾹 눌러도 장갑을 껴요
[gb, $('warmBox')].forEach(el => {
  el.addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation(); if (!gb.classList.contains('on')) return;
    gloveHolding = true; try { el.setPointerCapture(e.pointerId); } catch (_) { }
    S.gloveTried = true; S.gloveLock = gloveEdge(); if (S.gloveLock) { P.vx = P.vz = 0; } else gloveHint('가장자리로 가서 멈춰요');
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => el.addEventListener(ev, () => { gloveHolding = false; S.gloveLock = false; }));
  el.addEventListener('contextmenu', e => e.preventDefault());
});
// 장갑 끼는 곳: 슬로프 양쪽 가장자리를 밝게 칠해서 보여 줘요 (안내가 뜰 때만)
const edgeStrips = [-1, 1].map(s => { const m = new THREE.Mesh(ribbonGeo(s * (SKI.W - 6), s * (SKI.W - 0.8), 0.08, 0.08), new THREE.MeshBasicMaterial({ color: 0xffd54a, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false })); m.visible = false; skiGroup.add(m); return m; });
function gloveGuide(on) {
  const gd = $('gloveGuide'); gd.classList.toggle('hidden', !on); edgeStrips.forEach(m => { m.visible = on; m.material.opacity = 0.3 + 0.2 * Math.sin((S.t || 0) * 5); });
  if (!on) return;
  const sp = Math.hypot(P.vx, P.vz), u = Math.abs(P.z - skiZc(P.x)), held = gloveHolding && S.gloveLock;
  const ok = [u > SKI.W * 0.42 || held, sp < 2.2 || held, held], st = gd.querySelectorAll('.st'), key = ok.join();
  if (gd._k !== key) { gd._k = key; st.forEach((e, i) => e.classList.toggle('ok', ok[i])); }
}
function gloveTick(real) {
  const on = S.mode === 'race' && LV === 'ski' && !S.warmGear;
  gb.classList.toggle('on', on); $('hud').classList.toggle('glv', on);
  gloveGuide(on && (S.warm < 60 || !!S.gloveTried));
  if (!on) { S.gloveH = 0; gloveHolding = false; gb.style.setProperty('--p', 0); gb.classList.remove('blink'); return; }
  if (gloveHolding && !S.gloveLock && gloveEdge()) S.gloveLock = true;   // 누른 채로 가장자리에 멈추면 바로 시작해요
  if (gloveHolding && S.gloveLock) { P.vx = P.vz = 0; }   // 장갑 끼는 동안은 그 자리에 멈춰 있어요
  const edge = gloveHolding && S.gloveLock;
  gb.classList.toggle('blink', S.warm < 60 && !edge);
  if (edge) {
    S.gloveH = (S.gloveH || 0) + real; gb.style.setProperty('--p', (Math.min(1, S.gloveH / 2) * 100).toFixed(1)); $('warmBox').style.setProperty('--gp', (Math.min(1, S.gloveH / 2) * 100).toFixed(1) + '%');
    if (S.gloveH >= 2) { S.warmGear = true; S.warm = Math.min(100, S.warm + 10); S.zeroT = 0; gloveHolding = false; S.gloveLock = false; toast('🧤 장갑을 꼈어요!', 'good', 2200); gb.classList.remove('on', 'blink'); sfxFlag(); }
  } else { S.gloveH = 0; gb.style.setProperty('--p', 0); $('warmBox').style.setProperty('--gp', '0%'); }
}
function respawn() {
  S.finPrev = undefined;
  const from = S.next > 0 ? FL[S.next - 1] : STc;
  const to = WPc[Math.min(S.next, NF())];
  P.x = from.x; P.z = from.z; P.h = Math.atan2(to.z - from.z, to.x - from.x); P.vx = P.vz = 0; P.steer = 0;
  P.roughT = 0; P.tumble = 0; player.pivot.rotation.set(0, 0, 0);
  if (S.last && (S.last.cause === 'helmet' || S.last.helmetEvent)) {
    S.mode = 'tighten'; tHold = 0; tHolding = false; setHelmet('loose'); $('tightRing').style.setProperty('--p', 0); show('scr-tighten'); return;
  }
  afterRespawn();
}
function afterRespawn() {
  S.respT = S.time;
  const legs = S.perk && S.perk.legs;
  P.stun = legs ? 1.2 : 2.2; P.invul = 4;
  S.strap = true; S.helmetOk = true; S.riskT = 0; setHelmet(true);
  S.warm = Math.max(S.warm, S.last && S.last.cause === 'frost' ? 45 : 35); S.numb = clamp((45 - S.warm) / 45, 0, 1); S.zeroT = 0; S.zeroToast = false; if (LV === 'ski') { S.stopT = 0; S.closedT = 0; }
  S.mode = 'race';
  if (legs) { S.perkUse.legs = (S.perkUse.legs || 0) + 1; flashPerk('legs'); toast('💪 다리가 가벼워서 빨리 일어났어요!', 'good', 2400); }
  else toast(LV === 'ski' ? (S.last && S.last.cause === 'frost' ? '🧤 가장자리에 멈춰서 장갑을 껴요' : '장비를 정리했어요. 가속을 눌러 출발!') : '다시 출발! 가속을 눌러요', 'chat', 2600);
}
function softTighten() {
  // 천천히 타다 끈이 풀린 경우: 하트는 그대로, 끈 조이기만
  P.vx = P.vz = 0; inp.gas = false; $('gas').classList.remove('on'); S.tightSoft = true;
  S.mode = 'tighten'; tHold = 0; tHolding = false; setHelmet('loose'); $('tightRing').style.setProperty('--p', 0); show('scr-tighten');
}
let tHold = 0, tHolding = false;
{
  const b = $('btn-tight');
  b.addEventListener('pointerdown', e => { e.preventDefault(); tHolding = true; try { b.setPointerCapture(e.pointerId); } catch (_) { } });
  const off = () => { tHolding = false; };
  b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off);
  b.addEventListener('contextmenu', e => e.preventDefault());
}
function tightenTick(real) {
  if (tHolding) tHold += real; else tHold = Math.max(0, tHold - real * 1.5);
  $('tightRing').style.setProperty('--p', (clamp(tHold / 1.3, 0, 1) * 100).toFixed(1));
  player.hel.rotation.z = tHolding ? Math.sin(S.t * 35) * 0.07 * (1 - tHold / 1.3) + 0.05 : 0;
  if (tHold >= 1.3) { tHolding = false; hide('scr-tighten'); blip(900, 600, 0.08, 'square', 0.2); blip(500, 500, 0.05, 'square', 0.15, 0.09); toast('⛑ 끈을 꼭 조였어요!', 'good', 1800); if (S.tightSoft) { S.tightSoft = false; S.strap = true; S.helmetOk = true; S.riskT = 0; setHelmet(true); S.mode = 'race'; } else afterRespawn(); }
}
const PERKS = { legs: '💪', warm: '🔥', gear: '⛑️' };
function flashPerk(k) { const e = document.querySelector('#perkRow [data-k="' + k + '"]'); if (e) { e.classList.remove('flash'); void e.offsetWidth; e.classList.add('flash'); } }
function renderPerkRow() { $('perkRow').innerHTML = Object.keys(S.perk || {}).filter(k => S.perk[k]).map(k => '<i data-k="' + k + '">' + PERKS[k] + '</i>').join(''); }
function showHUDhearts() { $('hearts').innerHTML = heartsHTML(S.hearts); const lh = $('lf-hearts'); if (lh) lh.innerHTML = heartsHTML(S.hearts); }
function heartFx(d, msg) {
  const e = $('hfx'); e.className = ''; void e.offsetWidth; e.className = 'on ' + (d < 0 ? 'loss' : 'gain');
  e.innerHTML = '<b>' + (d < 0 ? '💔 하트 ' + d : d === 0 ? '🛡 보호 장비가 지켜 줬어요!' : '💗 하트 +' + d) + '</b>' + (msg ? '<span>' + msg + '</span>' : '');
  bigT = 1.7; if (alCur) { ALQ.unshift(alCur); alCur = null; $('alert').classList.remove('on'); }
  clearTimeout(heartFx._t); heartFx._t = setTimeout(() => e.className = '', 1500);
  ['hearts', 'lf-hearts'].forEach(id => { const h = $(id); h.classList.remove('hbreak', 'hgain'); void h.offsetWidth; h.classList.add(d < 0 ? 'hbreak' : 'hgain'); setTimeout(() => h.classList.remove('hbreak', 'hgain'), 1300); });
  if (d < 0) blip(180, 70, 0.4, 'sine', 0.3); else { blip(660, 990, 0.15, 'triangle', 0.2); blip(990, 1320, 0.2, 'triangle', 0.18, 0.12); }
}


/* ---------- 엔딩: 장면 → 한 문제 퀴즈 → 결과 카드 → (스키장) 오늘의 안전 약속 ---------- */
const QZ = {
  strap: ['출발 전에 헬멧 끈이 헐렁했어요. 어떻게 해야 했을까요?', '출발 전에 끈을 꼭 조인다', ['헬멧을 뒤로 젖혀서 쓴다', '더 빨리 달려서 끈이 풀리기 전에 끝낸다'], '끈이 헐렁하면 풀려서 헬멧이 벗겨져요.'],
  flow: ['사람들이 도는 방향과 다르게 달리고 있었어요. 어떻게 해야 했을까요?', '모두와 같은 방향으로 돌고 가로지르지 않는다', ['빈 곳이 보이면 가로질러 간다', '사람이 적은 반대 방향으로 간다'], '흐름을 거스르거나 가로지르면 마주 오는 사람과 부딪혀요.'],
  begin: ['초보자가 많은 구역을 지나가요. 어떻게 해야 할까요?', '속도를 줄이고 넓게 비켜 간다', ['속도를 유지하고 빠르게 지나간다', '초보자 바로 옆으로 바짝 붙어 간다'], '초보자는 갑자기 멈출 수 있어요. 속도를 줄이고 비켜 가요.'],
  corner: ['모서리와 출입구 앞이에요. 어떻게 해야 할까요?', '미리 속도를 줄이고 방향을 튼다', ['모서리에서 한 번에 확 꺾는다', '출입구 앞에서 가속해서 지나간다'], '모서리에는 사람이 갑자기 나와요. 미리 줄여요.'],
  rough: ['얼음이 반짝반짝 미끄러운 곳이에요. 어떻게 해야 할까요?', '속도를 줄여서 천천히 지나간다', ['더 빨리 달려서 빠르게 지나간다', '급하게 방향을 꺾는다'], '미끄러운 얼음에서는 방향을 바꾸거나 멈추기 어려워요.'],
  edge: ['펜스와 벽이 가까워지고 있어요. 어떻게 해야 할까요?', '미리 속도를 줄이고 방향을 튼다', ['펜스를 짚고 그대로 달린다', '벽 가까이에 붙어서 계속 달린다'], '벽이 가까우면 피할 시간이 없어요. 미리 방향을 틀어요.'],
  brake: ['앞 사람과 점점 가까워져요. 어떻게 해야 할까요?', '미리 브레이크를 밟고 거리를 둔다', ['부딪히기 직전에 방향을 튼다', '소리쳐서 앞 사람이 비키게 한다'], '브레이크는 부딪히기 전에 미리 밟아야 해요.'],
  safe_rink: ['사고 없이 탔어요! 스케이트장에서 사고가 가장 잘 나는 상황은 언제일까요?', '초보자 근처나 모서리에서 속도를 안 줄일 때', ['헬멧 끈을 꽉 조였을 때', '모두와 같은 방향으로 돌 때'], '속도를 안 줄이는 게 가장 큰 원인이에요.'],
  narrow: ['좁은 구간이 나왔어요. 어떻게 해야 할까요?', '속도를 줄이고 천천히 지나간다', ['빨리 달려서 한 번에 빠져나간다', '고깔을 밀고 지나간다'], '좁은 길에서는 부딪히기 쉬워요. 속도를 줄여요.'],
  tree: ['슬로프 밖 나무 쪽으로 가고 있었어요. 어떻게 해야 했을까요?', '로프 안쪽 슬로프에서만 탄다', ['나무 사이로 지름길을 찾아 간다', '나무 가까이에서 속도를 높인다'], '나무는 크게 다쳐요. 로프 안쪽에서만 타요.'],
  closed: ['출입 금지 구역이 보여요. 어떻게 해야 할까요?', '로프 밖에는 들어가지 않는다', ['친구가 가면 따라간다', '지름길이면 잠깐만 들어간다'], '출입 금지 구역은 위험해요. 들어가지 않아요.'],
  frost: ['손가락 감각이 없어지고 시려워요. 어떻게 해야 할까요?', '바로 따뜻한 쉼터에서 몸을 녹인다', ['더 빨리 타서 몸에 열을 낸다', '조금만 더 참고 끝까지 탄다'], '감각이 없는 건 동상의 신호예요. 바로 쉬어요.'],
  stopmid: ['타다가 쉬고 싶어졌어요. 어디서 쉬어야 할까요?', '슬로프 가장자리', ['슬로프 한가운데', '커브 바로 아래'], '가운데에서 쉬면 뒤에서 오는 사람과 부딪혀요.'],
  kids: ['어린이 강습 구역이에요. 어떻게 해야 할까요?', '속도를 줄이고 멀리 비켜 간다', ['아이들 사이로 빠르게 빠져나간다', '아이들 앞으로 바짝 붙어서 지나간다'], '아래쪽 사람이 먼저예요. 어린이는 예측하기 어려워요.'],
  crowd: ['도착 지점 앞에 사람이 많아요. 어떻게 해야 할까요?', '미리 속도를 줄인다', ['도착 직전에 가속한다', '사람 사이로 빠르게 빠져나간다'], '도착 지점에는 사람이 많아요. 미리 줄여요.'],
  safe_ski: ['사고 없이 탔어요! 스키장에서 손발이 시릴 때 가장 위험한 행동은 무엇일까요?', '감각이 없는데도 쉬지 않고 계속 탄다', ['쉼터에서 몸을 녹인다', '젖은 장갑을 갈아 낀다'], '시린 걸 참으면 동상이 될 수 있어요.']
};
function qKey() {
  const C = S.last; if (!C || S.ending === 'safe') return LV === 'ski' ? 'safe_ski' : 'safe_rink';
  if (LV === 'ski') {
    if (C.cause === 'closed' || C.closed) return 'closed';
    if (C.cause === 'frost') return 'frost';
    if (C.cause === 'tree') return 'tree';
    if (C.cause === 'cone') return 'narrow';
    if (C.cause === 'rough') return 'rough';
    if (C.cause === 'person' && C.kind === 'cross') return 'brake';
    if (C.cause === 'crowd' || C.crowd) return 'crowd';
    if (C.cause === 'person') return C.kind === 'dasher' ? 'stopmid' : 'kids';
    return 'kids';
  }
  if (C.cause === 'helmet' || !C.strap) return 'strap';
  if (C.wrong || C.cross) return 'flow';
  if (C.begin) return 'begin';
  if (C.corner || C.kind === 'gate') return 'corner';
  if (C.cause === 'rough' || C.rough) return 'rough';
  if (C.cause === 'fence' || C.cause === 'kiosk') return 'edge';
  return 'brake';
}
function startQuiz(then) {
  const d = QZ[qKey()], opts = [[d[1], true], ...d[2].map(t => [t, false])];
  for (let i = opts.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [opts[i], opts[j]] = [opts[j], opts[i]]; }
  $('qz-h').textContent = qKey().startsWith('safe') ? '안전 퀴즈 한 문제!' : '그때 어떻게 했어야 할까?'; $('qz-q').textContent = d[0]; lineify($('qz-q')); $('qz-fb').textContent = ''; $('qz-fb').className = '';
  const box = $('qz-opts'); box.innerHTML = ''; const nb = $('btn-qz-next'); nb.style.display = 'none';
  opts.forEach(([t, ok]) => {
    const b = document.createElement('button'); b.className = 'qopt'; b.textContent = t;
    b.addEventListener('click', () => {
      if (b.classList.contains('done') || b.classList.contains('no')) return;
      if (ok) {
        box.querySelectorAll('.qopt').forEach(x => x.classList.add('done')); b.classList.add('yes'); blip(660, 990, 0.12, 'triangle', 0.2);
        $('qz-fb').textContent = d[3]; lineify($('qz-fb')); $('qz-fb').className = 'ok'; nb.style.display = 'block';
      } else { b.classList.add('no'); sfxBump(); $('qz-fb').textContent = '다시 한 번 생각해 봐요'; $('qz-fb').className = 'no'; }
    });
    box.appendChild(b);
  });
  nb.onclick = () => { hide('scr-quiz'); then(); };
  show('scr-quiz');
}
function startScene(lines, then) {
  lines = lines.flatMap(sents);
  const el = $('scene-cap'); let i = 0;
  const next = () => {
    if (S.mode !== 'home') return;
    if (i >= lines.length) { el.classList.remove('on'); setTimeout(() => { if (S.mode === 'home') then(); }, 800); return; }
    el.textContent = lines[i++]; el.classList.add('on');
    setTimeout(() => { el.classList.remove('on'); setTimeout(next, 650); }, 3200);
  };
  setTimeout(next, 700);
}
const PROM = {
  strap: '헬멧 끈은 꼭 조여요.', flow: '모두 같은 방향으로 돌아요.', begin: '초보자 근처에서는 속도를 줄여요.', corner: '모서리와 출입구 앞에서는 속도를 줄여요.',
  narrow: '좁은 길에서는 속도를 줄여요.', rough: '미끄러운 얼음에서는 속도를 줄여요.', edge: '펜스 가까이에서는 미리 방향을 틀어요.', brake: '부딪히기 전에 미리 브레이크를 밟아요.',
  tree: '로프 안쪽 슬로프에서만 타요.', closed: '출입 금지 구역에는 들어가지 않아요.', frost: '손발이 시리면 바로 따뜻한 곳에서 쉬어요.',
  stopmid: '쉴 때는 슬로프 가장자리에서 쉬어요.', kids: '어린이와 초보자 근처에서는 속도를 줄여요.', crowd: '도착 지점 앞에서는 미리 속도를 줄여요.'
};
let seenCauses = []; try { seenCauses = JSON.parse(localStorage.getItem('safety_causes') || '[]'); } catch (e) { }
function recCause() {
  const k = (LV === 'ski' ? 's:' : 'r:') + qKey(); if (k.endsWith('safe_ski') || k.endsWith('safe_rink')) return;
  seenCauses = seenCauses.filter(x => x !== k); seenCauses.unshift(k); seenCauses = seenCauses.slice(0, 8);
  try { localStorage.setItem('safety_causes', JSON.stringify(seenCauses)); } catch (e) { }
}
function showFinal() {
  const keys = seenCauses.map(x => x.slice(2)); ['strap', 'frost', 'kids', 'brake'].forEach(k => { if (keys.length < 3 && !keys.includes(k)) keys.push(k); });
  $('fin-list').innerHTML = keys.slice(0, 3).map(k => '<div class="fin-row">' + PROM[k] + '</div>').join('');
  hide('scr-end'); show('scr-final');
}

/* ---------- 따뜻한 쉼터 (1회차를 마치면 들어가요) ---------- */
const SX = 900;
const shelterGroup = new THREE.Group(); shelterGroup.visible = false; scene.add(shelterGroup);
let shelterBuilt = false, shSeen = false;
function buildShelter() {
  if (shelterBuilt) return; shelterBuilt = true;
  const g = shelterGroup;
  const box = (w, h, d, c, x, y, z, glow) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), glow ? new THREE.MeshBasicMaterial({ color: c }) : mat(c)); m.position.set(SX + x, y, z); g.add(m); return m; };
  box(26, 0.5, 18, 0xe0b98a, 0, -0.25, 0);
  box(26, 10, 0.5, 0xf8e1c6, 0, 5, -7.5);
  box(0.5, 10, 18, 0xf0d2b0, -13, 5, 0); box(0.5, 10, 18, 0xf0d2b0, 13, 5, 0);
  box(26, 0.5, 18, 0xc99a6b, 0, 10, 0);
  [-9, -3, 3, 9].forEach(x => box(0.6, 0.6, 16, 0x8f6038, x, 9.5, 0));
  // 창문과 바깥 눈 풍경
  box(7, 4.2, 0.2, 0x8a5a3a, -6.5, 5.2, -7.2); box(6.4, 3.6, 0.15, 0xcfe9ff, -6.5, 5.2, -7.1, true);
  box(0.15, 3.6, 0.2, 0x8a5a3a, -6.5, 5.2, -7.0); box(6.4, 0.15, 0.2, 0x8a5a3a, -6.5, 5.2, -7.0);
  [[-8.3, 4.5, 0.55], [-5.2, 4.2, 0.8], [-6.7, 4.0, 0.45]].forEach(([x, y, r]) => { const c = new THREE.Mesh(new THREE.ConeGeometry(r, r * 2.4, 6), new THREE.MeshBasicMaterial({ color: 0x8fb9a8 })); c.position.set(SX + x, y, -7.0); g.add(c); });
  // 난로
  box(3.4, 3.4, 2.4, 0x4a4f66, 6.8, 1.7, -5.8); box(1.8, 1.3, 0.12, 0xffa03c, 6.8, 1.6, -4.55, true); box(1.2, 0.9, 0.1, 0xffe27a, 6.8, 1.55, -4.5, true);
  const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 6.5, 10), mat(0x30343f)); ch.position.set(SX + 6.8, 6.7, -6.2); g.add(ch);
  // 깔개, 의자
  const rug = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.2, 0.06, 36), mat(0xd96a6a)); rug.position.set(SX, 0.03, 1.2); g.add(rug);
  box(16, 0.5, 2.4, 0x9c7a5b, 0, 0.62, 1.0); box(16, 1.1, 0.35, 0x8a6a4b, 0, 1.4, -0.35);
  // 간판, 불빛 줄
  const sg = makeSign('따뜻한 쉼터', 512, 128, '#fff4e0', '#d9622b', 7, 1.8); sg.position.set(SX - 0.5, 7.8, -7.15); g.add(sg);
  for (let i = 0; i < 13; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffe27a : 0xffb07a })); b.position.set(SX - 12 + i * 2, 8.6 + Math.sin(i * 1.3) * 0.25, -6.6); g.add(b); }
  const l1 = new THREE.PointLight(0xff9a4d, 260, 46, 2); l1.position.set(SX + 5.2, 3.2, -2.6); g.add(l1);
  const l2 = new THREE.PointLight(0xffe2b8, 90, 50, 2); l2.position.set(SX, 6.5, 4); g.add(l2);
}
const SHPROB = { glove: ['🧤', '젖은 장갑'], cold: ['🥶', '시린 손'], sock: ['🧦', '젖은 양말'], helmet: ['⛑️', '헐렁한 끈'], tired: ['🦵', '뻐근한 다리'] };
const SHEFF = {
  glove: '다음 판에 손이 덜 시려요', sock: '다음 판에 발이 덜 시려요', stretch: '다음 판에 넘어져도\n빨리 일어나요',
  drink: '다음 판에 몸이 따뜻해요', gear: '다음 판에 헬멧이\n흘러내리지 않아요', gearSki: '다음 판에 장비가 튼튼해요', stove: '난로에 손을 바짝 대요'
};
const actName = a => a.id === 'gear' ? (LV === 'ski' ? '장비 확인' : '끈 확인') : a.t;
const SHACT = [
  { id: 'glove', ic: '🧤', t: '장갑 갈아 끼기', fix: 'glove' }, { id: 'sock', ic: '🧦', t: '양말 갈아 신기', fix: 'sock' },
  { id: 'stretch', ic: '🙆', t: '스트레칭', fix: 'tired' }, { id: 'drink', ic: '☕', t: '따뜻한 음료', fix: 'cold' },
  { id: 'gear', ic: '⛑️', t: '끈 확인', fix: 'helmet' }, { id: 'stove', ic: '🔥', t: '난로에 손 바짝', trap: true }
];
function shProblems() {
  const sk = LV === 'ski', pr = [];
  if (S.wet || (sk && !S.warmGear)) pr.push('glove');
  if (S.warm < (sk ? 30 : 45) || (sk && !S.warmGear)) pr.push('cold');
  if (S.sockWet || S.crashes >= 2) pr.push('sock');
  if (!S.strap || S.helmetEvent) pr.push('helmet');
  if (S.crashes >= 2 || S.tired) pr.push('tired');
  return pr.slice(0, 3);
}
const SEATS = [-5.6, -2.0, 1.7, 5.1];
const cupsGroup = new THREE.Group(); cupsGroup.visible = false; scene.add(cupsGroup);
const cups = SEATS.map((sx) => {
  const g = new THREE.Group(), cup = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.3, 12), mat(0xffffff)), top = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 12), mat(0x7a4a2b));
  cup.position.y = 0.15; top.position.y = 0.3; g.add(cup, top); g.position.set(SX + sx, 1.12, 2.5); cupsGroup.add(g); return g;
});
function enterShelter() {
  clearQ();
  buildShelter(); S.mode = 'shelter'; showHUD(false);
  rinkObjs.forEach(o => { o.visible = false; }); skiGroup.visible = false; skiNPCs.forEach(n => { n.sk.g.visible = false; });
  shelterGroup.visible = true; $('frost').style.opacity = 0;
  const who = [friends[0], null, friends[1], friends[2]];
  who.forEach((f, i) => {
    const sk = f ? f.sk : player; sk.g.visible = true; sk.skis.visible = false; sk.sh.visible = false;
    sk.g.position.set(SX + SEATS[i], 0.85, 1.1); setFace(sk, Math.PI / 2); sk.pivot.rotation.set(0, 0, 0); sk.pivot.position.y = 0; sk.pivot.scale.set(sk.sc, sk.sc * 0.64, sk.sc);
    if (f) { f.x = SX + SEATS[i]; f.z = 1.1; }
  });
  P.x = SX + SEATS[1]; P.z = 1.1; P.h = Math.PI / 2; P.vx = P.vz = 0; setHelmet(S.strap ? 'ok' : 'loose');
  S.items = {}; S.shBuy = {}; S.shPaid = 0; if (S.betLost) { S.shPaid = Math.min(2, S.coins || 0); S.coins = (S.coins || 0) - S.shPaid; }
  S.shProb = shProblems(); S.shSolved = new Set(); S.shLeft = 3; S.shApplying = false; S.shRested = false; S.shTrap = false; S.shRewarded = false; S.shPerks = {}; S.shGain = 0;
  const ac = $('sh-acts'); ac.innerHTML = ''; S.shSel = null; S.shChk = new Set(); S.shopChk = new Set();
  SHACT.forEach(a => {
    const b = document.createElement('button'); b.className = 'slot'; b.id = 'act-' + a.id;
    b.innerHTML = '<b>' + a.ic + '</b><span>' + actName(a) + '</span><i class="ck">✓</i>';
    b.addEventListener('click', () => selectAct(a.id)); ac.appendChild(b);
  });
  renderShelter(); renderShop(); renderEff(); show('scr-shelter');
  cupsGroup.visible = true; cups.forEach((c, i) => { c.visible = S.betLost ? i !== 1 : i === 1; });
  shOpening();
  blip(520, 780, 0.12, 'triangle', 0.15);
}
// 말풍선 장면 건너뛰기 (오른쪽 위 작은 버튼)
let skipFn = null;
function showSkip(fn) { skipFn = fn; $('sceneSkip').classList.toggle('on', !!fn); }
$('sceneSkip').addEventListener('click', e => { e.stopPropagation(); const f = skipFn; showSkip(null); clearQ(); $('bub').classList.remove('on'); bubT = 0; if (f) f(); });
// 쉼터 첫 장면: 핫초코 내기 이야기(말풍선 두세 개). 화면을 누르면 건너뛰어요.
function shOpening() {
  const scr = $('scr-shelter'); scr.classList.add('opening'); S.shIntro = 99; closePops();
  const L = S.betLoser || friends[0], others = friends.filter(f => f !== L);
  const c0 = S.coins + S.shPaid, seq = S.betLost
    ? [[friends[0], '약속은 약속이지~ 핫초코 잘 마실게!'], [friends[2], '고마워! 다음엔 이겨 봐~'], [friends[1], '이제 몸 상태부터 챙기자!']]
    : [[L, '내가 졌어! 핫초코는 내가 살게!'], [others[0], '와, 고마워 ' + L.name + '!'], [others[1], '이제 몸 상태부터 챙기자!']];
  const LN = L.name + (gBat(L.name) ? '이가' : '가');
  $('sh-open').innerHTML = S.betLost ? '<b>🍫 내가 꼴찌라서 내가 사요</b><span class="cn">🪙 ' + c0 + '</span>' : '<b>🍫 ' + LN + ' 꼴찌!</b><span>' + LN + ' 핫초코를 사 줬어요</span>';
  $('sh-open').classList.add('on'); showSkip(endShOpening);
  S.shOpenT = [];
  seq.forEach(([f, t], i) => S.shOpenT.push(setTimeout(() => { if (S.mode === 'shelter' && S.shIntro > 0) say(f, t); }, 300 + i * 1900)));
  if (S.betLost && S.shPaid > 0) S.shOpenT.push(setTimeout(() => {
    if (S.mode !== 'shelter' || !(S.shIntro > 0)) return; const cn = document.querySelector('#sh-open .cn'); if (!cn) return;
    cn.innerHTML = '🪙 ' + c0 + ' → <b>' + S.coins + '</b> <em>-' + S.shPaid + '</em>'; cn.classList.add('drop'); blip(700, 300, 0.3, 'triangle', 0.18);
  }, 1100));
  S.shOpenT.push(setTimeout(endShOpening, 300 + seq.length * 1900 + 300));
}
function endShOpening() {
  if (!(S.shIntro > 0)) return; (S.shOpenT || []).forEach(clearTimeout); S.shOpenT = [];
  S.shIntro = 0; showSkip(null); $('scr-shelter').classList.remove('opening'); $('sh-open').classList.remove('on'); renderShelter(); renderShop();
  const sb = $('sh-shopbtn'); if (!shSeen) { shSeen = true; sb.classList.remove('hey'); void sb.offsetWidth; sb.classList.add('hey'); }
}
$('sh-open').addEventListener('click', endShOpening);
$('scr-shelter').addEventListener('click', e => { if ($('scr-shelter').classList.contains('opening') && e.target === $('scr-shelter')) endShOpening(); });
// 행동 칸을 누르면 아래에 크게: 이름 + 다음 판 효과 + 고르기
function closePops() { $('sh-shopwin').classList.remove('on'); }
// 행동 칸을 누르면 ✓ 표시, 다시 누르면 지워요(3개까지). 아래 '선택하기'를 눌러야 한꺼번에 해요.
function shBusy() { return S.mode !== 'shelter' || S.shLeaving || S.shApplying || S.shIntro > 0 || $('sh-reward').classList.contains('on'); }
function selectAct(id) {
  if (shBusy()) return;
  S.shSel = id; const btn = $('act-' + id);
  if (!btn.classList.contains('used')) {
    if (S.shChk.has(id)) S.shChk.delete(id);
    else if (S.shChk.size < S.shLeft) { S.shChk.add(id); blip(700, 880, 0.05, 'triangle', 0.1); }
    else shFx(S.shLeft > 0 ? '3개까지 고를 수 있어요' : '3개를 다 골랐어요', 1600);
  }
  renderEff(); renderShelter();
}
function renderEff() {
  const e = $('sh-eff'), id = S.shSel;
  document.querySelectorAll('#sh-acts .slot').forEach(b => b.classList.toggle('chk', S.shChk.has(b.id.slice(4))));
  if (!id) e.innerHTML = '<span class="empty">3개까지 ✓하고 출발해요</span>';
  else {
    const a = SHACT.find(x => x.id === id), ef = (a.id === 'gear' && LV === 'ski' ? SHEFF.gearSki : SHEFF[a.id]).split('\n').join(' ');
    e.innerHTML = '<b>' + a.ic + ' ' + actName(a) + '</b><span>' + ef + '</span>';
  }
}
// 출발하기를 누르면 ✓한 행동을 한꺼번에 하고, 효과를 잠깐 보여 준 뒤 떠나요. 기다릴 시간(ms)을 돌려줘요.
function shConfirm() {
  if (!S.shChk.size) return 0;
  const ids = SHACT.map(a => a.id).filter(id => S.shChk.has(id)); S.shChk.clear();
  const msgs = []; let anyGood = false, said = false, anySolved = false;
  ids.forEach(id => {
    const r = applyAct(id); if (!r) return; msgs.push(r.msg); anySolved = anySolved || r.solved;
    if (!r.trap) { anyGood = true; const ss = SHSAY[id]; if (ss && !said) { said = true; setTimeout(() => { if (S.mode === 'shelter') say(friends[ss[0]], ss[1]); }, 700); } }
  });
  if (anySolved) { blip(660, 990, 0.12, 'triangle', 0.2); blip(990, 1320, 0.16, 'triangle', 0.18, 0.1); } else blip(720, 900, 0.08, 'triangle', 0.12);
  msgs.forEach((m, i) => setTimeout(() => { if (S.mode === 'shelter') shFx(m, 1000); }, i * 1050));
  renderShelter(); renderEff();
  const wait = 300 + Math.max(0, msgs.length - 1) * 1050 + 900, gets = shEval(anyGood, wait);
  return wait + (gets ? 2600 : 900);
}
{
  const el = $('sh-shopwin');
  el.addEventListener('click', e => { if (e.target === el) closePops(); });
  el.querySelectorAll('.x, .back').forEach(b => b.addEventListener('click', closePops));
}
$('sh-shopbtn').addEventListener('click', () => {
  if (S.mode !== 'shelter' || S.shLeaving || S.shIntro > 0 || $('sh-reward').classList.contains('on')) return;
  closePops(); S.shopSel = null; S.shopChk = new Set(); renderShop(); $('sh-shopwin').classList.add('on');
});
function shNext() {
  if (LV !== 'ski') return { t: '오후 2시 · 혼잡 시간', ic: ['👥', '↩', '🚩7'], help: { stretch: ['👥'], gear: ['👥'] } };
  const help = { stretch: ['⬇', '↔'], gear: ['❄', '👥'], drink: ['🥶'] };
  if (S.run === 1) return { t: '중급 코스', ic: ['❄', '↔', '⬇', '👥'], help };
  return { t: '코스 고르기', ic: ['초급', '중급', '고급'], help };
}
const SHSAY = { glove: [2, '장갑 말리는 사이에 나 먼저 간다~ㅋㅋ'], sock: [0, '양말 젖으면 발 진짜 시려!'], stretch: [1, '스트레칭 꼭 해야 돼, 다치면 안 돼!'], drink: [2, '따뜻하다~ 나도 한 잔!'], gear: [1, '끈 확인 좋아! 나도 해야지'] };
const POW_N = 60, powGeo = new THREE.BufferGeometry(), powPos = new Float32Array(POW_N * 3), powV = [], powL = new Float32Array(POW_N);
powGeo.setAttribute('position', new THREE.BufferAttribute(powPos, 3));
const powPts = new THREE.Points(powGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.35, transparent: true, opacity: 0.85, depthWrite: false }));
powPts.frustumCulled = false; skiGroup.add(powPts); for (let i = 0; i < POW_N; i++) { powV.push([0, 0, 0]); powPos[i * 3 + 1] = -9999; }
let powI = 0;
function speedFX(real) {
  const sl = $('spdLines'), ski = LV === 'ski' && S.mode === 'race';
  const sp = Math.hypot(P.vx, P.vz), f = ski ? clamp((sp / VMAXc - 0.55) / 0.35, 0, 1) : 0, ck = ({ easy: 0.6, mid: 0.85, hard: 1 })[S.course || 'easy'];
  if (sl) sl.style.opacity = (f * ck * 0.75).toFixed(2);
  if (ski && sp > 6) {
    const n = Math.min(4, Math.floor(sp / 5) + (S.course === 'hard' ? 1 : 0));
    for (let k = 0; k < n; k++) { const i = powI++ % POW_N; powPos[i * 3] = P.x - Math.cos(P.h) * 0.8; powPos[i * 3 + 1] = skiY(P.x) + 0.15; powPos[i * 3 + 2] = P.z - Math.sin(P.h) * 0.8 + (rnd() - 0.5) * 0.8; powV[i] = [P.vx * 0.25 + (rnd() - 0.5) * 2, 1.5 + rnd() * 2.5, P.vz * 0.25 + (rnd() - 0.5) * 2]; powL[i] = 0.6 + rnd() * 0.4; }
  }
  for (let i = 0; i < POW_N; i++) { if (powL[i] <= 0) { powPos[i * 3 + 1] = -9999; continue; } powL[i] -= real; powV[i][1] -= 6 * real; powPos[i * 3] += powV[i][0] * real; powPos[i * 3 + 1] += powV[i][1] * real; powPos[i * 3 + 2] += powV[i][2] * real; }
  powGeo.attributes.position.needsUpdate = true;
}
function coinFx() { const c = document.querySelector('#flagsRow .coin'); if (c) { c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); } blip(1320, 1760, 0.07, 'triangle', 0.12, 0.05); }
const SHOP = [
  { id: 'hotpack', ic: '🔥', t: '손난로', c: 2, d: '손이 덜 시려요' },
  { id: 'grip', ic: '🧊', t: '미끄럼 방지', c: 3, d: '얼음에서 덜 미끄러워요' },
  { id: 'protector', ic: '🛡', t: '보호 장비', c: 4, d: '처음 넘어질 때 한 번 하트를 지켜 줘요' },
  { id: 'glasses', ic: '🕶', t: '선글라스', c: 2, d: '눈부신 도착 길이 잘 보여요', ski: true }
];
// 상점: 칸을 누르면 ✓, 다시 누르면 지워요. '사기'를 누르면 ✓한 것을 한꺼번에 사요.
function shopTotal() { return SHOP.filter(it => S.shopChk.has(it.id)).reduce((t, it) => t + it.c, 0); }
function renderShop() {
  if (!S.shopChk) S.shopChk = new Set();
  $('sh-coins').textContent = '🪙 ' + (S.coins || 0);
  const sb = $('sh-shopbtn'); if (sb) sb.querySelector('b').textContent = '🪙 ' + (S.coins || 0);
  const box = $('sh-items'), tot = shopTotal(), left = (S.coins || 0) - tot; box.innerHTML = '';
  SHOP.filter(it => !it.ski || LV === 'ski').forEach(it => {
    const b = document.createElement('button'), got = !!S.shBuy[it.id], ck = S.shopChk.has(it.id);
    b.className = 'slot' + (got ? ' used' : '') + (ck ? ' chk' : '') + (!got && !ck && left < it.c ? ' poor' : '');
    b.innerHTML = '<b>' + it.ic + '</b><span>' + it.t + '</span><em>' + (got ? '샀어요' : '🪙 ' + it.c) + '</em><i class="ck">✓</i>';
    b.addEventListener('click', () => {
      S.shopSel = it.id;
      if (!S.shBuy[it.id]) { if (S.shopChk.has(it.id)) S.shopChk.delete(it.id); else { S.shopChk.add(it.id); blip(700, 880, 0.05, 'triangle', 0.1); } }
      renderShop();
    }); box.appendChild(b);
  });
  const it = SHOP.find(x => x.id === S.shopSel), desc = $('sh-shopdesc'), buy = $('sh-buy');
  desc.innerHTML = it ? '<b>' + it.ic + ' ' + it.t + '</b><br>다음 판에 ' + it.d : '사고 싶은 것을 눌러요';
  const n = S.shopChk.size;
  buy.disabled = n === 0 || tot > (S.coins || 0);
  buy.innerHTML = n === 0 ? '사기' : tot > (S.coins || 0) ? '동전이 모자라요 · 🪙 ' + tot : '사기 · 🪙 ' + tot;
}
$('sh-buy').addEventListener('click', () => shopBuy());
function shopBuy() {
  if (shBusy()) return;
  const list = SHOP.filter(it => S.shopChk.has(it.id) && !S.shBuy[it.id]), tot = list.reduce((t, it) => t + it.c, 0);
  if (!list.length || tot > (S.coins || 0)) return;
  S.coins -= tot; list.forEach(it => { S.shBuy[it.id] = true; }); S.shopChk.clear(); renderShop(); renderShelter();
  shFx(list.map(it => it.ic).join(' ') + ' 샀어요!', 1800); blip(880, 1320, 0.1, 'triangle', 0.18);
}
function glareTick() {
  const g = $('glare'); if (!g) return;
  const on = S.mode === 'race' && LV === 'ski' && P.x > SKI.L - 130 && P.x < SKI.L + 5;
  const gl = S.items && S.items.glasses;
  g.style.opacity = on ? (gl ? 0.12 : 0.62) : 0;
  if (on && !S.glareSaid) { S.glareSaid = true; toast(gl ? '🕶 눈부신데 선글라스 덕분에 잘 보여요' : '☀ 햇빛이 눈부셔요! 천천히 가요', gl ? 'good' : 'warn', 2400); }
}
function shLabel(k) {
  if (k === 'glove' && LV === 'ski' && !S.warmGear && !S.wet) return ['🧤', '장갑 없음'];
  if (k === 'cold' && LV === 'ski' && !S.warmGear && S.warm >= 30) return ['🥶', '손이 얼었어요'];
  return SHPROB[k];
}
function shFx(t, ms = 1800) { const e = $('sh-fx'); e.textContent = t; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); clearTimeout(shFx._t); shFx._t = setTimeout(() => e.classList.remove('on'), ms); }
function renderShelter() {
  const st = $('sh-state');
  const chips = S.shProb.length ? S.shProb.map(k => { const ok = S.shSolved.has(k), L = shLabel(k); return '<span class="' + (ok ? 'ok' : '') + '">' + (ok ? '✓ ' : L[0] + ' ') + L[1] + '</span>'; }).join('') : '<span class="ok">✨ 몸 상태 좋음</span>';
  st.innerHTML = '<em>지금 내 몸</em>' + chips;
  $('sh-hearts').innerHTML = heartsHTML(S.hearts);
  $('sh-count').innerHTML = '✓ <b>' + (3 - S.shLeft + S.shChk.size) + '</b> / 3';
  document.querySelectorAll('#sh-acts .slot').forEach(b => b.classList.toggle('full', !b.classList.contains('used') && !S.shChk.has(b.id.slice(4)) && S.shChk.size >= S.shLeft));
  $('sh-shopbtn').querySelector('b').textContent = '🪙 ' + (S.coins || 0);
  $('sh-go').classList.toggle('pulse', S.shChk.size > 0 || S.shLeft === 0 || (S.shRewarded && !$('sh-reward').classList.contains('on')));
}
function shReward(bonus) {
  S.shRewarded = true; { const h0 = S.hearts; S.hearts = Math.min(HMAX, S.hearts + 1); S.shGain = S.hearts > h0 ? 1 : 0; bonus = bonus && S.shGain; } $('hearts').innerHTML = heartsHTML(S.hearts);
  const rw = $('sh-reward');
  rw.innerHTML = '<div class="h' + (bonus ? ' gold' : '') + '">❤</div><div class="t">' + (bonus ? '푹 쉬어서 보너스 하트!' : S.shGain ? '하트가 하나 늘었어요!' : '몸이 가벼워졌어요!') + '</div><div class="c">' +
    S.shProb.map(k => '<span>☑ ' + shLabel(k)[1] + '</span>').join('') + '</div><div class="d">눌러서 닫기</div>';
  rw.classList.add('on'); $('sh-go').style.visibility = 'hidden';
  blip(780, 1170, 0.14, 'triangle', 0.22); blip(1170, 1560, 0.2, 'triangle', 0.2, 0.12); blip(1560, 2000, 0.25, 'triangle', 0.18, 0.26);
  clearTimeout(shReward._t); shReward._t = setTimeout(closeReward, 3200);
}
function closeReward() { const rw = $('sh-reward'); if (!rw.classList.contains('on')) return; rw.classList.remove('on'); $('sh-go').style.visibility = 'visible'; renderShelter(); }
$('sh-reward').addEventListener('click', closeReward);
// 고른 행동 하나를 해요 (효과 글은 돌려주기만)
function applyAct(id) {
  const a = SHACT.find(x => x.id === id), btn = $('act-' + id); if (!a || btn.classList.contains('used') || S.shLeft <= 0) return null;
  S.shLeft--; btn.classList.add('used');
  if (a.trap) {
    S.shTrap = true; if (S.shProb.includes('cold') && !S.shSolved.has('cold')) S.warm = Math.max(0, S.warm - 15);
    sfxBump(); setTimeout(() => { if (S.mode === 'shelter') say(friends[1], '너무 가까워! 천천히 녹여야 해'); }, 300);
    return { msg: '🔥 앗, 너무 뜨거워요!', trap: true };
  }
  S.shRested = true;
  const solved = S.shProb.includes(a.fix) && !S.shSolved.has(a.fix);
  if (solved) { S.shSolved.add(a.fix); if (a.fix === 'cold') S.warm = 100; if (a.fix === 'glove') S.warmGear = true; }
  const PF = { glove: '🧤 마른 장갑으로 갈아 꼈어요', sock: '🧦 마른 양말로 갈아 신었어요', stretch: '💪 다리가 가벼워졌어요', drink: '🔥 몸이 따뜻해졌어요', gear: '⛑ 헬멧이 딱 맞아요' };
  if (id === 'stretch') S.shPerks.legs = true; if (id === 'drink') S.shPerks.warm = true; if (id === 'gear') S.shPerks.gear = true;
  return { msg: PF[id], solved };
}
// 몸 상태가 다 풀렸는지 보고 하트 보상
function shEval(anyGood, wait) {
  if (S.shRewarded) return false;
  const all = S.shProb.length > 0 && S.shProb.every(k => S.shSolved.has(k));
  if (all && S.hearts < HMAX) { setTimeout(() => { if (S.mode === 'shelter' && !S.shRewarded) shReward(false); }, wait); return true; }
  else if (all) { S.shRewarded = true; setTimeout(() => shFx('하트는 이미 가득! 몸 상태도 다 해결 👍', 2400), wait); }
  else if (!S.shProb.length && anyGood && S.hearts < HMAX) { setTimeout(() => { if (S.mode === 'shelter' && !S.shRewarded) shReward(true); }, wait); return true; }
  return false;
}
function leaveShelter() {
  if (S.mode !== 'shelter' || S.shLeaving || S.shApplying) return;
  endShOpening(); closePops();
  if (S.shChk && S.shChk.size) {   // ✓한 행동을 먼저 하고, 효과를 본 뒤에 떠나요
    closeReward(); S.shApplying = true; const w = shConfirm(); $('sh-go').disabled = true;
    setTimeout(() => { S.shApplying = false; $('sh-go').disabled = false; leaveShelter(); }, w); return;
  }
  const pr = S.shProb, sv = S.shSolved, all = pr.length > 0 && pr.every(k => sv.has(k));
  S.wet = pr.includes('glove') && !sv.has('glove'); S.wetToast = !S.wet;
  S.sockWet = pr.includes('sock') && !sv.has('sock');
  if (pr.includes('helmet')) { S.strap = sv.has('helmet'); S.helmetEvent = false; S.riskT = 0; }
  S.tired = pr.includes('tired') && !sv.has('tired');
  S.numb = clamp((45 - S.warm) / 45, 0, 1);
  S.perk = Object.assign({}, S.shPerks); S.perkUse = {}; S.items = Object.assign({}, S.shBuy); if (S.perk.gear) { S.strap = true; S.helmetEvent = false; }
  renderPerkRow();
  S.shelterOk = all || (!pr.length && S.shRested);
  const next = S.run + 1, sk = LV === 'ski';
  hide('scr-shelter'); $('sh-reward').classList.remove('on'); $('sh-go').style.visibility = 'visible'; $('sh-fx').classList.remove('on'); S.shLeaving = true;
  const L = sk ? (next === 2 ? [[0, '이번엔 중급 코스에 가보자!'], [1, '조금 무서운데… 장비는 확인했지?'], [2, '일단 리프트 타러 가자~']] : [[1, '이번엔 어느 코스로 갈래?'], [0, '난 어려운 데가 좋아!'], [2, '각자 정해서 가자~']])
    : [[0, '이번엔 사람이 엄청 많대!'], [1, '천천히 가야겠다…'], [2, '헬멧 끈 확인하고 가자~']];
  const lt = L.map(([fi, t], i) => setTimeout(() => { if (S.mode === 'shelter') say(friends[fi], t); }, 200 + i * 2400));
  const depart = () => {
    lt.forEach(clearTimeout); clearTimeout(dt0); showSkip(null);
    if (S.mode !== 'shelter' || !S.shLeaving) return;
    S.shLeaving = false; cupsGroup.visible = false; $('bub').classList.remove('on'); bubT = 0; shelterGroup.visible = false; setLevel(LV);
    const go = () => startRunN(next);
    if (sk && next === 3) showCourseSelect(go); else if (sk) liftScene(go); else go();
  };
  const dt0 = setTimeout(depart, 200 + L.length * 2400 + 400);
  showSkip(depart);
}
function showCourseSelect(go) {
  clearQ();
  S.mode = 'course'; const rec = S.hearts >= 4 ? 'hard' : S.hearts >= 2 ? 'mid' : 'easy'; document.querySelector('#scr-course h2').innerHTML = '어느 코스로 갈까요? <span class="hh">' + heartsHTML(S.hearts) + '</span>';
  const box = $('crs-opts'); box.innerHTML = '';
  ['easy', 'mid', 'hard'].forEach(k => {
    const d = CRSD[k], b = document.createElement('button'); b.className = 'crs ' + k;
    b.innerHTML = (k === rec ? '<em>추천</em>' : '') + '<b>' + d.label + '</b><div>' + d.chips.map(c => '<span>' + c + '</span>').join('') + '</div>';
    b.addEventListener('click', () => { S.pick = k; hide('scr-course'); liftScene(go); }); box.appendChild(b);
  });
  show('scr-course');
}
function setChair(t, sway, bar) {
  const x = -60 + t * 860, y = 300 - x * 0.28;
  $('lf-ch').setAttribute('transform', 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ') rotate(' + sway.toFixed(2) + ')');
  $('lf-barline').setAttribute('transform', 'rotate(' + (bar * 85).toFixed(1) + ' 28 -4)');
}
const LRULES = ['🙅 의자를 흔들지 않아요', '🎿 스키와 스틱을 꼭 잡아요', '🧍 내릴 땐 앞으로 쭉 나가요'];
function liftScene(then) {
  clearQ();
  showHUDhearts(); $('lift').classList.add('on'); S.mode = 'lift'; S.lift = { t: 0, stage: 0, then, rules: 0, bar: 1 };
  $('lf-rules').innerHTML = ''; $('lf-bar').style.display = 'none'; $('lf-txt').textContent = '리프트가 와요!'; setChair(-0.15, 0, 1);
}
function lowerBar() { const L = S.lift; if (!L || L.stage !== 1) return; L.stage = 2; L.t = 0; $('lf-bar').style.display = 'none'; blip(420, 300, 0.12, 'square', 0.2); }
$('lf-bar').addEventListener('click', lowerBar);
function liftTick(real) {
  const L = S.lift; if (!L) return; L.t += real;
  if (L.stage === 0) {
    const k = Math.min(1, L.t / 1.6), e = 1 - Math.pow(1 - k, 3); setChair(-0.15 + 0.33 * e, Math.sin(L.t * 2) * 2, 1);
    if (k >= 1) { L.stage = 1; L.t = 0; $('lf-txt').textContent = '앉았으면 안전바를 내려요'; $('lf-bar').style.display = 'block'; }
  } else if (L.stage === 1) { setChair(0.18, Math.sin(L.t * 2) * 2, 1); if (L.t > 9) lowerBar(); }
  else if (L.stage === 2) { const k = Math.min(1, L.t / 0.6); setChair(0.18, 0, 1 - k); if (k >= 1) { L.stage = 3; L.t = 0; $('lf-txt').textContent = '리프트를 타고 올라가요'; blip(300, 300, 0.08, 'square', 0.2); } }
  else {
    if (!L.q) { L.q = [...LOX].sort(() => Math.random() - 0.5).slice(0, 3); L.qi = 0; L.qt = 0; L.ph = 'ask'; renderOX(); }
    L.qt += real;
    const prog = Math.min(1, (L.qi + (L.ph === 'ask' ? Math.min(1, L.qt / 5) * 0.6 : 0.8)) / 3);
    setChair(0.18 + 0.88 * prog, Math.sin(L.t * 1.6) * 1.2, 0);
    if (L.ph === 'ask' && L.qt > 6) oxAnswer(null);
    else if (L.ph === 'res' && L.qt > 1.9) { L.qi++; if (L.qi >= 3 || S.hearts <= 0) endLift(); else { L.ph = 'ask'; L.qt = 0; renderOX(); } }
  }
}
const LOX = [
  { t: '의자에서 몸을 흔들어도 된다.', a: false, why: '의자가 흔들려서 떨어질 수 있어요.', acc: '의자를 흔들다가 떨어져서 다쳤어요.' },
  { t: '스키와 스틱은 꼭 잡고 있어야 한다.', a: true, why: '놓치면 아래 사람이 다칠 수 있어요.', acc: '스틱을 놓쳐서 떨어뜨리고 손을 다쳤어요.' },
  { t: '안전바는 올라가는 도중에 올려도 된다.', a: false, why: '안전바가 몸을 잡아 줘요.', acc: '안전바를 올렸다가 의자에서 미끄러졌어요.' },
  { t: '내릴 때는 앞으로 쭉 나가야 한다.', a: true, why: '멈추면 뒤 의자에 부딪혀요.', acc: '내리는 곳에서 멈췄다가 뒤 의자에 부딪혔어요.' },
  { t: '의자 위에서 장난쳐도 된다.', a: false, why: '균형을 잃으면 위험해요.', acc: '장난을 치다가 균형을 잃고 떨어졌어요.' },
  { t: '내리는 곳에서 멈춰 서 있어도 된다.', a: false, why: '뒤에서 오는 의자와 부딪혀요.', acc: '내리는 곳에서 멈춰 서 있다가 부딪혔어요.' }
];
function renderOX() {
  const L = S.lift, q = L.q[L.qi], box = $('lf-rules');
  box.innerHTML = '<div class="ox"><div class="oxn">' + (L.qi + 1) + ' / 3</div><div class="oxq">' + q.t + '</div><div class="oxb"><button class="o" data-a="1">O</button><button class="x" data-a="0">X</button></div><div class="oxr"></div></div>';
  box.querySelectorAll('button').forEach(bt => bt.addEventListener('click', () => oxAnswer(bt.dataset.a === '1')));
  $('lf-txt').textContent = 'O일까요, X일까요?';
}
function oxAnswer(a) {
  const L = S.lift; if (!L || L.ph !== 'ask') return; const q = L.q[L.qi], ok = a === q.a, r = document.querySelector('#lf-rules .oxr');
  L.ph = 'res'; L.qt = 0; document.querySelectorAll('#lf-rules button').forEach(bt => bt.disabled = true);
  if (ok) { r.textContent = '✅ 정답! ' + q.why; r.style.color = '#2b8a55'; blip(660, 990, 0.15, 'triangle', 0.2); }
  else { L.hurt = true; S.hearts--; S.liftHurt = (S.liftHurt || 0) + 1; showHUDhearts(); heartFx(-1, '리프트 사고'); r.textContent = '💥 ' + (a === null ? '시간이 지났어요. ' : '') + q.acc; r.style.color = '#d63d3d'; thud(0.4); }
}
function endLift() {
  const L = S.lift; $('lift').classList.remove('on'); const f = L.then; S.lift = null;
  if (S.mode !== 'lift') return;
  if (S.hearts <= 0) { S.last = { cause: 'lift' }; S.choiceLine = '리프트에서 안전 수칙을 지키지 않아 다쳤어요.'; goHome(); } else f();
}
function startRunN(n) {
  const sk = LV === 'ski', c = sk ? (n === 2 ? 'mid' : n === 3 ? (S.pick || 'easy') : 'easy') : 'easy';
  setCourse(c); S.warm = Math.max(S.warm, 45); S.zeroT = 0; S.numb = clamp((45 - S.warm) / 45, 0, 1); S.respT = -99;
  Object.assign(S, { finPrev: undefined, revT: -99, run: n, next: 0, miss: [], missed: 0, time: 0, finishTime: 0, black: 0, riskT: 0, helmetEvent: false, crashT: 0, endT: 0, cd: 0, stopT: 0, stopCool: 0, closedT: 0, tKids: -99, tClosed: -99, tCrowd: -99, zoneK: false, zoneC: false, wasOff: false, zeroT: 0, zeroToast: false, tNumb1: S.warm < 45, tNumb2: S.warm < 22, tCross: -99, tWrong: -99, tBegin: -99, tCorner: -99, tRough: -99, tCone: -99, iceT: 0, bumpCd: 0, chatCd: 6, friendsGo: false, wrongT: 0, crossT: 0, camYaw: undefined });
  P.x = STc.x; P.z = STc.z; P.h = 0; P.vx = P.vz = 0; P.steer = 0; P.stun = 0; P.invul = 0; P.roughT = 0; P.tumble = 0; P.lastBrake = -99;
  resetFriends(); if (typeof skiInit === 'function') skiInit(); randomizeFlags(); setFlagStates();
  player.pivot.rotation.set(0, 0, 0); player.pivot.position.y = 0; player.pivot.scale.setScalar(player.sc); player.g.visible = true;
  setHelmet(S.strap ? 'ok' : 'loose'); $('dark').classList.remove('on');
  $('hearts').innerHTML = heartsHTML(S.hearts); if (S.shGain) { const hh = $('hearts'); hh.classList.add('hgain'); setTimeout(() => hh.classList.remove('hgain'), 1500); S.shGain = 0; } clearQ(); S.hiT = 0; S.roughT = 0; S.inSteep = false; S.steepSaid = false; S.glareSaid = false; startCountdown(false);
  if (sk) { showCrsCard(CRSD[c].label + ' 코스', CRSD[c].chips, CRSFUN[c].pt); CRSFUN[c].start.forEach(([fi, t], i) => setTimeout(() => { if (S.mode === 'race' || S.mode === 'count') say(friends[fi], t); }, 4200 + i * 3200)); } else { setAfternoon(true); showCrsCard('오후 2시 · 혼잡 시간', ['👥 사람이 많아요', '↩ 거꾸로 도는 사람', '🚩 깃발 7개']); }
}
function setAfternoon(on) { scene.background = on ? skyWarm : skyDay; scene.fog.color.setHex(on ? 0xffe6c8 : 0xe4f3ff); sun.color.setHex(on ? 0xffe2b8 : 0xfff3e0); }
function showCrsCard(title, chips, pt) {
  const e = $('crsCard'); e.innerHTML = '<div class="n">' + title + '</div><div class="c">' + chips.map(c => '<span>' + c + '</span>').join('') + '</div>' + (pt ? '<div class="pt">' + pt + '</div>' : '');
  e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); clearTimeout(showCrsCard._t); showCrsCard._t = setTimeout(() => e.classList.remove('on'), 3200);
}
function shelterAnim() {
  const T = S.t || 0;
  player.pivot.rotation.z = (S.shProb && S.shProb.includes('cold') && !S.shSolved.has('cold')) ? Math.sin(T * 38) * 0.045 : 0;
  [[friends[0].sk, friends[0]], [player, null], [friends[1].sk, friends[1]], [friends[2].sk, friends[2]]].forEach(([sk, f], i) => {
    const talk2 = f && bubF === f && bubT > 0;
    sk.pivot.position.y = Math.sin(T * 2.2 + i) * 0.03 + (talk2 ? Math.abs(Math.sin(T * 9)) * 0.12 : 0);
    sk.aL.rotation.x = Math.sin(T * 1.7 + i) * 0.08; sk.aR.rotation.x = -sk.aL.rotation.x;
  });
}
$('sh-go').addEventListener('click', leaveShelter);
function goHome() {
  blip(392, 196, 1.6, 'sine', 0.25);
  S.mode = 'home'; S.ending = 'home'; showHUD(false); $('frost').style.opacity = 0; canvas.classList.remove('dim');
  const sk = LV === 'ski';
  player.bandage.grp.visible = true; player.bandage.cast.visible = true; player.skis.visible = false;
  friends.forEach(f => { f.fin = null; f.done = false; f.state = 'skate'; f.hearts = 5; f.stun = 0; f.sk.pivot.rotation.x = 0; f.sk.pivot.position.y = 0; f.sk.pivot.scale.setScalar(f.sk.sc); f.s = 0; f.cut = false; f.rested = false; f.restT = 0; });
  if (sk) {
    const cx = clamp(P.x, 40, 400), ez = skiZc(cx) + SKI.W - 3;
    S.homeAt = { x: cx, z: ez, y: skiY(cx) };
    player.g.position.set(cx, skiY(cx), ez); setFace(player, -Math.PI / 2); player.pivot.rotation.set(0, 0, 0); player.pivot.scale.set(player.sc, player.sc * 0.62, player.sc); player.pivot.position.y = 0;
    friends.forEach((f, i) => { f.x = cx - 34 - i * 11; f.u = [-3, 4, 0.5][i]; f.z = skiZc(f.x) + f.u; f.s = 10; f.i = SKI_GATES.filter(g => g.x < f.x).length; f.h = 0; });
  } else {
    S.homeAt = { x: -34, z: 35.4, y: 0.5 };
    player.g.position.set(-34, 0.5, 35.4); setFace(player, -Math.PI / 2); player.pivot.rotation.set(0, 0, 0); player.pivot.scale.set(player.sc, player.sc * 0.8, player.sc); player.pivot.position.y = 0;
    friends.forEach((f, i) => { f.x = f.ox; f.z = f.oz; f.i = 0; f.h = 0; });
  }
  setHelmet(true);
  $('end-title').textContent = '오늘은 여기까지…';
  $('end-body').textContent = '다친 몸으로는 더 탈 수 없어요. 다음엔 어떤 선택을 바꿀까요?'; lineify($('end-body'));
  saveEnding('home');
  $('end-hearts').innerHTML = heartsHTML(0);
  renderBadges(); recCause();
  const tb = $('home-tbl'); tb.innerHTML = friends.map(f => '<div><b style="background:' + f.color + '"></b>' + f.name + ' <span class="hh">♥♥♥</span> 타는 중</div>').join('') + '<div class="me"><b style="background:#ff8fb1"></b>나 <span class="hh off">♥♥♥</span> 쉬는 중</div>'; tb.classList.add('on');
  $('spot1').classList.add('on'); $('spot2').classList.add('on');
  const choice = S.choiceLine ? '내가 한 선택: ' + S.choiceLine : '조심하지 않은 선택이 사고로 이어졌어요.';
  setTimeout(() => { if (S.mode === 'home') say(friends[1], sk ? '먼저 탈게~ 나중에 봐!' : '먼저 탈게~ 나중에 봐!'); }, 1800);
  startScene([choice, '다친 몸으로는 같이 탈 수 없어요.'], () => { tb.classList.remove('on'); $('spot1').classList.remove('on'); $('spot2').classList.remove('on'); startQuiz(() => { renderResult(); show('scr-end'); }); });
}
function saveEnding(k) {
  k = (LV === 'ski' ? 'ski_' : '') + k; endingsSeen.add(k); try { localStorage.setItem('rink_endings', JSON.stringify([...endingsSeen])); } catch (e) { }
}
function renderBadges() {
  const b = $('end-badges'); b.innerHTML = '';
  const ski = LV === 'ski';
  const list = ski ? [
    ['장갑·양말 챙기기', !!S.warmGear],
    ['쉼터에서 몸 챙기기', S.shelterOk],
    ['안전 완주', S.ending === 'safe'],
  ] : [
    ['끈 꼭 조이기', S.strap && S.strap !== 'x' && S.strapAtGear],
    ['흐름 지키기', S.wrongT < 2],
    ['쉼터에서 몸 챙기기', S.shelterOk],
    ['안전 완주', S.ending === 'safe'],
  ];
  list.forEach(([t, ok]) => { const d = document.createElement('div'); d.className = 'star' + (ok ? ' ok' : ''); d.innerHTML = '<b>' + (ok ? '★' : '☆') + '</b><span>' + t + '</span>'; b.appendChild(d); });
  $('btn-ski').style.display = (!ski && S.ending !== 'home') ? 'inline-block' : 'none';
  $('btn-guard').style.display = (ski && S.ending !== 'home') ? 'inline-block' : 'none';
  $('btn-rink').style.display = ski ? 'inline-block' : 'none'; $('btn-final').style.display = ski ? 'inline-block' : 'none';
  $('btn-restart').textContent = ski ? '스키장 다시 하기' : '처음부터 다시';
}
function finish() {
  S.mode = 'end'; S.endT = 0; S.finishTime = S.time;
  S.rank = 1 + friends.filter(f => f.fin !== null).length; sfxFlag();
  const F = LV === 'ski' ? CRSFUN[S.course || 'easy'] : null;
  if (F) { setTimeout(() => { if (S.mode === 'end') say(friends[F.end[0]], F.end[1]); }, 900); }
  if (S.run < (LV === 'ski' ? 3 : 2)) {
    if (S.run === 1) { const L = raceLoser(); S.betLost = !!L.me; S.betLoser = L.me ? null : L.f; }
    S.ending = '';
    toast(LV === 'ski' && !S.warmGear ? '장갑 없이 타서 손이 꽁꽁 얼었어요' : (F ? '🎉 ' + F.praise + ' 따뜻한 쉼터로 가요' : '1회차 완주! 따뜻한 쉼터로 가요'), LV === 'ski' && !S.warmGear ? 'warn' : 'good', 2600); return;
  }
  S.ending = (S.crashes === 0 && !S.liftHurt) ? 'safe' : 'bumpy';
  saveEnding(S.ending);
}
function perkLines() {
  const P2 = S.perk || {}, U = S.perkUse || {}, o = [];
  if (P2.legs) o.push(U.legs ? '💪 빨리 일어났어요 ' + U.legs + '번' : '💪 다리가 가벼워서 안정적으로 탔어요');
  if (P2.warm) o.push('🔥 몸이 덜 시렸어요');
  if (P2.gear) o.push(U.gear ? '⛑ 장비를 미리 확인해서 괜찮았어요' : '⛑ 장비가 튼튼했어요');
  const I = S.items || {};
  if (I.protector) o.push(I.protUsed ? '🛡 보호 장비가 한 번 막아 줬어요' : '🛡 보호 장비를 차고 탔어요');
  if (I.hotpack) o.push('🔥 손난로 덕분에 손이 덜 시렸어요'); if (I.grip) o.push('🧊 미끄럼 방지를 챙겼어요'); if (I.glasses) o.push('🕶 선글라스로 잘 보였어요');
  return o.length ? ' 쉼터에서 챙긴 덕분에: ' + o.join(' · ') : '';
}
// 이번 판 기록: 도착 시간 + 깃발을 놓친 만큼 (한 개에 10초). 넘어진 건 이미 시간이 늦어졌으니 더하지 않아요
function raceRows() {
  const ski = LV === 'ski';
  const me = { n: '나', c: '#ff8fb1', t0: S.finishTime, miss: S.missed || 0, me: true };
  return [me, ...friends.filter(f => f.state !== 'bench' && f.state !== 'tobench').map((f, i) => {
    let t = f.fin;
    if (t === null || t === undefined) {   // 아직 못 들어온 친구: 지금까지 빠르기로 남은 길을 계산해요
      const T0 = Math.max(1, S.finishTime);
      if (ski) { const done = Math.max(10, f.x - SKI_START.x); t = T0 + Math.max(1.5, (SKI.L - f.x) * T0 / done); }
      else { const segs = WP.length, done = Math.max(0.5, Math.min(f.i, segs)); t = T0 + Math.max(1.5, (segs - Math.min(f.i, segs) + 0.5) * T0 / done); }
      t += i * 0.3;
    }
    return { n: f.name, c: f.color, t0: t, miss: f.missed || 0, f };
  })];
}
function raceLoser() { const r = raceRows(); r.forEach(x => { x.t = x.t0 + 10 * x.miss; }); return r.sort((a, b) => b.t - a.t)[0]; }   // 최종 기록이 가장 늦은 사람
function showEnd() { showHUD(false); $('scr-end').classList.remove('scene'); renderResult(); show('scr-end'); }
// 결과 화면: 기록과 등수를 먼저 보여 주고, 넘어진 만큼 시간이 더해져 등수가 바뀌는 장면
function renderResult() {
  (renderResult._t || []).forEach(clearTimeout); renderResult._t = [];
  const later = (ms, f) => renderResult._t.push(setTimeout(f, ms));
  const ski = LV === 'ski', home = S.ending === 'home', falls = S.crashes || 0, hurt = home || falls > 0 || !!S.liftHurt;
  $('end-title').textContent = home ? '오늘은 여기까지…' : !hurt ? (ski ? CRSFUN[S.course || 'easy'].praise : '안전 완주!') : '도착했어요';
  // 기록판
  const race = $('res-race'); race.innerHTML = ''; race.style.display = home ? 'none' : '';
  if (!home) {
    const rows = raceRows(), me = rows.find(r => r.me), H = 34;
    race.style.height = rows.length * H + 'px';
    rows.forEach(r => { r.t = r.t0; r.pen = 0; });
    const order = () => rows.slice().sort((a, b) => a.t - b.t || (a.t0 - b.t0));
    rows.forEach(r => { r.el = document.createElement('div'); r.el.className = 'rrow still' + (r.me ? ' me' : ''); race.appendChild(r.el); });
    const draw = () => order().forEach((r, k) => { r.el.style.transform = 'translateY(' + (k * H) + 'px)'; r.el.innerHTML = '<b class="rk">' + (k + 1) + '등</b><i style="background:' + r.c + '"></i><span class="nm">' + r.n + '</span><span class="tm">' + r.t.toFixed(1) + '초</span>' + (r.pen ? '<em>🚩 +' + Math.round(r.pen) + '초</em>' : ''); });
    draw();   // 처음 자리는 움직이는 장면 없이 바로 (1등 자리에서 미끄러져 오지 않아요)
    void race.offsetWidth; rows.forEach(r => r.el.classList.remove('still'));
    const rank0 = order().indexOf(me) + 1;
    $('res-rank').textContent = rank0 + '등';
    // 진짜 도착 등수에서 시작해요. 깃발을 놓친 사람만 한 개에 10초씩 그 자리에서 조금씩 더하고,
    // 더한 시간이 다른 사람 기록을 넘는 순간에만 한 칸씩 자리가 바뀌어요.
    let at = 1400;
    rows.filter(r => r.miss > 0).sort((a, b) => (a.me ? -1 : b.me ? 1 : a.t0 - b.t0)).forEach(r => {
      const add = 10 * r.miss, steps = 20;
      later(at, () => { r.el.classList.remove('hit'); void r.el.offsetWidth; r.el.classList.add('hit'); thud(0.25); });
      for (let j = 1; j <= steps; j++) later(at + j * 55, () => {
        r.pen = add * j / steps; r.t = r.t0 + r.pen; draw();
        const rk = order().indexOf(me) + 1;
        $('res-rank').textContent = rk === rank0 ? rank0 + '등' : rank0 + '등 → ' + rk + '등'; $('res-time').textContent = me.t.toFixed(1) + '초';
      });
      at += 1700;
    });
  }
  if (!home && renderResult._key !== LV + S.finishTime) {   // 반 순위판에 보내기 (반으로 들어왔을 때만)
    renderResult._key = LV + S.finishTime; const miss = S.missed || 0, tt = Math.round((S.finishTime + 10 * miss) * 10) / 10;
    const rec = { b: tt, f: falls, m: miss }; if (!hurt && miss === 0) rec.s = tt;
    postRec(LV === 'ski' ? 2 : 1, rec);
  }
  // 숫자 칸
  $('res-time').textContent = home ? '-' : S.finishTime.toFixed(1) + '초';
  if (home) $('res-rank').textContent = '완주 못 했어요';
  $('res-falls').textContent = falls + '번';
  $('end-hearts').innerHTML = heartsHTML(S.hearts);
  // 안전 메달
  const md = $('res-medal'); md.className = hurt ? 'broken' : 'gold'; md.innerHTML = hurt ? '<b>💔</b><span>다쳤어요</span>' : '<b>🏅</b><span>안전 메달</span>';
  // 친구들
  const fr = $('res-friends'); fr.className = hurt ? 'hurt' : 'happy';
  fr.innerHTML = friends.map((f, i) => '<div class="av" style="--c:' + f.color + '"><i>' + f.name + '</i>' + (i === 1 ? '<q>' + (hurt ? '괜찮아?' : '최고야!') + '</q>' : '') + '</div>').join('') + '<div class="av me" style="--c:#ff8fb1"><i>나</i>' + (hurt ? '<s>🩹</s>' : '') + '</div>';
  $('res-confetti').classList.toggle('on', !hurt);
  // 마지막 문구 (두 문장은 두 줄로)
  $('end-body').innerHTML = hurt ? '다치는 순간 즐거움도 멈춰요.<br>다음엔 안전하게 끝까지 놀아요.' : '끝까지 신나게, 안전하게 놀아서 더 즐거웠어요.';
  renderBadges();
}
$('btn-restart').addEventListener('click', () => {
  hide('scr-end'); $('scr-end').classList.remove('scene'); canvas.classList.remove('dim');
  resetRun(); S.mode = 'gear'; S.gearT = 0; S.gk = -1; strapHold = 0; setHelmet(LV === 'ski' ? 'ok' : 'loose'); showHUD(false); show('scr-gear'); $('hearts').innerHTML = heartsHTML(3);
});
function enterLevel(lv, fromTitle) {
  canvas.classList.remove('dim'); hide('scr-final'); hide('scr-end'); hide('scr-story'); $('scr-end').classList.remove('scene'); showHUD(false);
  setLevel(lv); S.mode = 'intro'; resetRun(); initAudio();
  $('hearts').innerHTML = heartsHTML(3); show('scr-intro'); dlgI = 0; showDlg();
}
$('btn-ski').addEventListener('click', () => enterLevel('ski'));
$('btn-final').addEventListener('click', showFinal);
$('btn-fin-restart').addEventListener('click', () => { hide('scr-final'); canvas.classList.remove('dim'); setLevel('rink'); resetRun(); S.mode = 'gear'; S.gearT = 0; S.gk = -1; strapHold = 0; setHelmet('loose'); showHUD(false); show('scr-gear'); $('hearts').innerHTML = heartsHTML(3); });
$('btn-ski0').addEventListener('click', () => { if (!$('btn-ski0').disabled) enterLevel('ski'); });
$('btn-rink').addEventListener('click', () => { canvas.classList.remove('dim'); hide('scr-end'); $('scr-end').classList.remove('scene'); setLevel('rink'); resetRun(); S.mode = 'gear'; S.gearT = 0; S.gk = -1; strapHold = 0; setHelmet('loose'); showHUD(false); show('scr-gear'); $('hearts').innerHTML = heartsHTML(3); });

/* ---------- 물리 ---------- */
function ringPos(th) { return [RA * Math.cos(th), -RB * Math.sin(th)]; }
function ringR(th) { return Math.hypot(RA * Math.sin(th), RB * Math.cos(th)); }

function updNPCsRink(dt) {
  const T = S.t || 0;
  for (const n of ringNPCs) {
    if (n.extra && S.run < 2) { n.sk.g.visible = false; n.x = n.z = 9999; n.vx = n.vz = 0; continue; }
    n.sk.g.visible = true;
    n.v = n.base + Math.sin(T * 0.4 + n.sk.ph) * 0.5;
    if (S.mode === 'race' && n.vx !== undefined) {
      const hl = Math.hypot(n.vx, n.vz) || 1, ux = n.vx / hl, uz = n.vz / hl, px = P.x - n.x, pz = P.z - n.z;
      const ahead = px * ux + pz * uz, lat = Math.abs(px * -uz + pz * ux);
      if (ahead > 0 && ahead < 9 && lat < 3.4) n.v *= clamp((ahead - 2.4) / 6.6, 0.15, 1);
    }
    const ox = n.x, oz = n.z;
    n.th += n.v / ringR(n.th) * dt;
    const p = ringPos(n.th); n.x = p[0]; n.z = p[1];
    if (!n.init) { n.init = true; ox === 0; }
    const q = ringPos(n.th + 0.02);
    n.vx = (q[0] - n.x) / 0.02 * (n.v / ringR(n.th)); n.vz = (q[1] - n.z) / 0.02 * (n.v / ringR(n.th));
    n.sk.g.position.set(n.x, 0, n.z); setFace(n.sk, Math.atan2(n.vz, n.vx)); animSkater(n.sk, n.v, T);
  }
  for (const b of beginners) {
    if (b.extra && S.run < 2) { b.sk.g.visible = false; b.x = b.z = 9999; b.vx = b.vz = 0; continue; }
    if (b.extra && b.x > 9000) { const a = rnd() * 6.283, r = rnd() * 4; b.x = BEGIN.x + Math.cos(a) * r; b.z = BEGIN.z + Math.sin(a) * r; }
    b.sk.g.visible = true;
    if (b.wait > 0) { b.wait -= dt; b.vx = b.vz = 0; }
    else {
      if (!b.tx || Math.hypot(b.tx - b.x, b.tz - b.z) < 0.6) { const a = rnd() * 6.283, r = rnd() * (BEGIN.r - 1); b.tx = BEGIN.x + Math.cos(a) * r; b.tz = BEGIN.z + Math.sin(a) * r; b.wait = rnd() * 1.5; }
      const dx = b.tx - b.x, dz = b.tz - b.z, d = Math.hypot(dx, dz) || 1;
      b.vx = dx / d * 1.3; b.vz = dz / d * 1.3;
      const pdx = b.x - P.x, pdz = b.z - P.z, pd = Math.hypot(pdx, pdz) || 1;
      if (S.mode === 'race' && pd < 5.5) { const k = (5.5 - pd) / 5.5 * 3.2; b.vx += pdx / pd * k; b.vz += pdz / pd * k; }
      b.x += b.vx * dt; b.z += b.vz * dt;
      b.sk.g.rotation.y = Math.PI / 2 - Math.atan2(b.vz, b.vx);
    }
    b.sk.g.position.set(b.x, 0, b.z); animSkater(b.sk, Math.hypot(b.vx, b.vz) * 3, T, Math.sin(T * 3 + b.sk.ph) * 0.12);
  }
  for (const g of gateNPCs) {
    if (g.pause > 0) { g.pause -= dt; g.vx = g.vz = 0; }
    else {
      g.vx = g.dir * 4; g.vz = 0; g.x += g.vx * dt;
      if (g.x < 38) { g.dir = 1; }
      if (g.x > 53) { g.dir = -1; g.pause = 1.4 + rnd() * 1.4; g.vx = 0; g.x = 53; }
    }
    g.z = g.zz; g.sk.g.position.set(g.x, 0, g.z); setFace(g.sk, g.dir > 0 ? 0 : Math.PI); animSkater(g.sk, Math.abs(g.vx) * 1.6, T);
  }
}
const progOf = (x, z, i) => { const k = Math.min(i, WP.length - 1); return CUM[k + 1] - Math.hypot(x - WP[k].x, z - WP[k].z); };
// 친구도 사람·고깔에 부딪혀요: 빠르면 넘어지고, 느리면 비켜 가요
function friendBumps(f, v, people, cones) {
  const ski = LV === 'ski';
  for (const n of people) {
    if (!n.sk || !n.sk.g.visible || n.x > 9000) continue; const dx = f.x - n.x, dz = f.z - n.z, d = Math.hypot(dx, dz);
    if (d >= 1.6 || d < 1e-4) continue;
    if (v > f.hitV && f.hitCd <= 0) { f.hitCd = 3; if (ski) friendCrashSki(f, '으악, 사람이랑 부딪혔어!'); else friendCrash(f, '으악, 사람이랑 부딪혔어!'); return true; }
    if (ski) f.u += dz / d * (1.6 - d); else { f.x += dx / d * (1.6 - d); f.z += dz / d * (1.6 - d); }
  }
  for (const o of friends) {
    if (o === f || o.done || o.state !== 'skate' || o.stun > 0) continue; const dx = f.x - o.x, dz = f.z - o.z, d = Math.hypot(dx, dz);
    if (d >= 1.6 || d < 1e-4) continue;
    if (v > f.hitV + 2 && f.hitCd <= 0) { f.hitCd = 3; if (ski) friendCrashSki(f, '앗, 친구랑 부딪혔어!'); else friendCrash(f, '앗, 친구랑 부딪혔어!'); return true; }
    if (ski) f.u += dz / d * (1.6 - d) * 0.5; else { f.x += dx / d * (1.6 - d) * 0.5; f.z += dz / d * (1.6 - d) * 0.5; }
  }
  for (const c of cones) {
    const dx = f.x - c.x, dz = f.z - c.z, d = Math.hypot(dx, dz); if (d >= 1.2) continue;
    if (v > f.hitV && f.hitCd <= 0) { f.hitCd = 3; if (ski) friendCrashSki(f, '으악, 고깔에 부딪혔어!'); else friendCrash(f, '으악, 고깔에 부딪혔어!'); return true; }
    if (ski) f.u += (dz >= 0 ? 1 : -1) * (1.2 - d); else { f.x += dx / (d || 1) * (1.2 - d); f.z += dz / (d || 1) * (1.2 - d); }
  }
  return false;
}
function friendCrash(f, msg) {
  (f.log = f.log || []).push(msg || 'zone'); f.calm = 8;   // 넘어지고 나면 한동안 조심해요
  f.hearts--; f.stun = f.stunMax = 2.6; f.risk = 0; f.thr = f.th[0] + rnd() * (f.th[1] - f.th[0]);
  sfxBump(); say(f, msg || (f.hearts > 0 ? '아야…' : '더는 못 타겠어…'));
}
function updFriendsRink(dt, loop) {
  const T = S.t || 0;
  friends.forEach((f, idx) => {
    let v = 0;
    if (f.state === 'bench') {
      f.sk.g.position.set(BSPOT[idx], 0.5, 35.1); setFace(f.sk, -Math.PI / 2); f.sk.pivot.rotation.x = 0; animSkater(f.sk, 0, T); return;
    }
    if (f.state === 'tobench') {
      const dx = BSPOT[idx] - f.x, dz = 35.1 - f.z, d = Math.hypot(dx, dz) || 1; v = 4;
      f.x += dx / d * v * dt; f.z += dz / d * v * dt; f.h = Math.atan2(dz, dx);
      if (d < 0.7) f.state = 'bench';
    } else if (f.stun > 0) {
      f.stun -= dt; const t = f.stunMax - f.stun;
      f.sk.pivot.rotation.x = f.stun < 0.5 ? clamp(f.stun / 0.5, 0, 1) * 1.45 : Math.min(1.45, t * 7);
      f.sk.pivot.position.y = Math.max(0, Math.sin(Math.min(t * 6, Math.PI))) * 0.9;
      if (f.stun <= 0) {
        f.sk.pivot.rotation.x = 0; f.sk.pivot.position.y = 0;
        if (f.hearts <= 0) { f.state = 'tobench'; say(f, '나 벤치에 갈게…');  }
      }
    } else if (!f.done) {
      const nf = NF();
      if (!f.tgt) {   // 다음 목표: 깃발 옆을 지나가는 자리 (덤벙대는 친구는 너무 멀리 지나가서 다시 돌아오기도 해요)
        if (f.i < nf && !loop) { const w = WP[f.i], ang = Math.atan2(w.z - f.z, w.x - f.x) + Math.PI / 2, off = (f.retry ? 0 : (0.4 + rnd() * f.aim)) * (rnd() < 0.5 ? -1 : 1); f.tgt = { x: w.x + Math.cos(ang) * off, z: w.z + Math.sin(ang) * off }; }
        else if (f.i < nf) { const w = WP[f.i]; f.tgt = { x: w.x, z: w.z }; }
        else { const th = rinkTh(START.x, START.z) + RINK_FIN.th + 0.14, e = [0.82, 1.0, 1.16][idx]; f.tgt = { x: RA * e * Math.cos(th), z: -RB * e * Math.sin(th) }; }   // 빛의 장막 너머, 자기 줄로
      }
      const dx = f.tgt.x - f.x, dz = f.tgt.z - f.z, d = Math.hypot(dx, dz) || 1;
      v = f.v + (f.name === '시우' ? 1.5 * Math.sin(T * 0.8) : 0);
      const nb = Math.hypot(f.x - BEGIN.x, f.z - BEGIN.z) < BEGIN.r + 3, e = Math.hypot(f.x / RA, f.z / RB);
      const flow = e > 0.7 && e < 1.3, corner = f.x > 37 && f.x < 55 && f.z > 1 && f.z < 28, rg = inRough(f.x, f.z);
      const zone = nb ? 1 : (flow || corner) ? 0.8 : rg ? 0.6 : 0;
      v = Math.min(v, 0.62 * zoneInfo(f.x, f.z)[0] * VMAX * f.safeK);   // 나와 같은 안전 속도 (꼼꼼한 친구는 더 천천히, 덤벙대는 친구는 넘겨요)
      if (Math.hypot(f.x - BEGIN.x, f.z - BEGIN.z) < BEGIN.r + 6) v = Math.min(v, f.name === '태오' && !(f.calm > 0) ? 8 : f.name === '하은' ? 4.5 : 6);   // 초보자 구역 근처에서는 천천히 (태오는 가끔 너무 빨라요)
      f.calm = Math.max(0, (f.calm || 0) - dt); if (f.calm > 0) v = Math.min(v, 6);
      // 방향 틀기: 한 번에 확 못 돌아요. 많이 틀수록 느려지고, 덤벙대는 친구는 크게 돌아요
      let dh = Math.atan2(dz, dx) - f.h; while (dh > Math.PI) dh -= 6.2832; while (dh < -Math.PI) dh += 6.2832;
      f.h += clamp(dh, -f.turn * dt, f.turn * dt) + Math.sin(T * 2.1 + idx * 2) * f.wob * dt;
      if (!loop) {   // 앞사람 피하기 (덤벙대는 친구는 늦게 알아채요)
        const look = f.name === '태오' ? 3 : 5.5, hx = Math.cos(f.h), hz = Math.sin(f.h);
        for (const n of ringNPCs) { if (!n.sk.g.visible || n.x > 9000) continue; const ax = n.x - f.x, az = n.z - f.z, fw = ax * hx + az * hz, lat = -ax * hz + az * hx; if (fw > 0 && fw < look && Math.abs(lat) < 1.9) { f.h += (lat > 0 ? -1 : 1) * 1.6 * dt; v *= f.name === '하은' ? 0.6 : 0.85; } }
      }
      v *= lerp(1, f.tslow, Math.min(1, Math.abs(dh) / 1.2)); if (d < 7 && Math.abs(dh) > 0.7) v *= 0.45;
      let ax = 0, az = 0;
      for (const b of beginners) {
        if (b.x > 9000) continue; const bd = Math.hypot(f.x - b.x, f.z - b.z);
        if (bd < 3.6) { ax += (f.x - b.x) / (bd || 1) * (3.6 - bd); az += (f.z - b.z) / (bd || 1) * (3.6 - bd); if (bd < 2.6) v *= 0.82; if (bd < 2.2 && v > 6 && !loop) f.risk += dt * 2.5; }
      }
      f.x += ax * 2.2 * dt; f.z += az * 2.2 * dt;
      f.x += Math.cos(f.h) * v * dt; f.z += Math.sin(f.h) * v * dt;
      f.hitCd = Math.max(0, (f.hitCd || 0) - dt);
      if (!loop && friendBumps(f, v, [...ringNPCs, ...beginners, ...gateNPCs], RINK_CONES)) return;
      if (sdRR(f.x, f.z) > -1.2) { const [wx, wz] = wallNormal(f.x, f.z); f.x -= wx * 0.6; f.z -= wz * 0.6; if (!loop && v > f.hitV + 1.5 && f.hitCd <= 0) { friendCrash(f, '으악, 펜스에 부딪혔어!'); return; } }
      if (zone && v > 6 && !loop) { f.risk += dt * f.rk * zone * Math.pow(v / 8, 2); if (f.risk > f.thr) friendCrash(f); }
      if (f.i < nf) {
        const w = WP[f.i], fd = Math.hypot(f.x - w.x, f.z - w.z);
        if (fd < 3.3) { f.i++; f.tgt = null; f.retry = false; }   // 깃발 찍기 (나와 같은 거리)
        else if (d < 2.4) { f.tgt = null; f.retry = true; if (!loop) say(f, '앗, 너무 멀리 지나갔다!'); }   // 너무 멀리 지나가서 다시 돌아가요
      } else if (loop) { if (d < 2.6) { f.i = 0; f.tgt = null; } }
      else {
        const rel = rinkRel(f.x, f.z), pr = f.finRel === undefined ? rel : f.finRel; f.finRel = rel;
        if (pr < RINK_FIN.th && rel >= RINK_FIN.th && rel - pr < 0.6 && e > 0.4) { f.done = true; f.fin = S.time; f.vd = v; }   // 장막을 앞으로 지나가면 도착
        else if (d < 2.4) f.tgt = null;
      }
    } else {   // 도착한 뒤: 흐름을 따라 조금 더 가다가 바깥쪽에 천천히 멈춰요 (부딪히지 않아요)
      f.vd = (f.vd || 4) * Math.exp(-1.2 * dt); v = f.vd;
      const th = rinkTh(f.x, f.z) + 0.05, eo = 1.12 + idx * 0.06, tx = RA * eo * Math.cos(th), tz = -RB * eo * Math.sin(th), hd = Math.atan2(tz - f.z, tx - f.x);
      let dh = hd - f.h; while (dh > Math.PI) dh -= 6.2832; while (dh < -Math.PI) dh += 6.2832; f.h += clamp(dh, -2 * dt, 2 * dt);
      f.x += Math.cos(f.h) * v * dt; f.z += Math.sin(f.h) * v * dt;
    }
    f.sk.g.position.set(f.x, 0, f.z); setFace(f.sk, f.h); if (f.stun <= 0) animSkater(f.sk, v, T);
  });
}
function physicsRink(dt) {
  const fx = Math.cos(P.h), fz = Math.sin(P.h);
  let vf = P.vx * fx + P.vz * fz, vl = -P.vx * fz + P.vz * fx;
  const rough = inRough(P.x, P.z);
  const blind = S.black > 0;
  const brake = inp.brake || inp.kB, gas = (inp.gas || inp.kG) && P.stun <= 0 && S.startHold <= 0 && !blind;
  if (brake) P.lastBrake = S.time;
  const grip = rough ? 0.28 : 2.2 * (brake ? 1.5 : 1);
  vl *= Math.exp(-grip * dt);
  if (gas) vf += 7 * (1 - clamp(vf / VMAX, 0, 1)) * dt;
  vf *= Math.exp(-(gas ? 0.1 : rough ? 0.05 : 0.45) * dt);
  if (brake) { vf = Math.max(0, vf - (blind ? 3 : 9) * (rough ? 0.15 : 1) * dt); vf *= Math.exp(-(blind ? 0.1 : 0.5) * dt); }
  const sp = Math.hypot(vf, vl);
  let target = inp.steer; if (inp.kL) target -= 1; if (inp.kR) target += 1; target = clamp(target, -1, 1);
  if (P.stun > 0) target = 0; if (blind) target *= 0.25; target *= 1 - 0.35 * S.numb - (S.tired ? 0.12 : 0);
  P.steer = lerp(P.steer, target, 1 - Math.exp(-(12 - 5 * S.numb) * dt));
  const wobR = hiSpeed(dt, sp / VMAX, gas), rA = (1 + 1.2 * clamp((sp / VMAX - 0.6) / 0.3, 0, 1)) * (rough ? (S.items && S.items.grip ? 0.3 : 0.08) : 1) * (1 - 0.35 * S.numb - (S.tired ? 0.12 : 0)) * (blind ? 0.25 : 1);
  const dhR = P.stun > 0 ? 0 : (inp.dh || 0); inp.dh = 0;
  P.h += (P.steer * (2.5 / (1 + 0.07 * sp)) * dt + dhR * 0.65) * Math.min(1, (sp + 1.5) / 4) * rA + Math.sin(S.time * 11) * 0.35 * wobR * dt + (rough && gas ? Math.sin(S.time * 13) * 0.5 * Math.min(1, S.roughT / 1.5) * dt : 0);
  vf *= 1 - 0.1 * Math.abs(P.steer) * (sp / VMAX) * dt * 6;
  if (rough && sp > 3 && (S.slipCd || 0) <= 0) { S.slipCd = 6; toast(gas ? '⚠ 얼음! 가속을 멈춰요' : '⚠ 미끄러운 얼음!', 'warn', 2200); blip(520, 260, 0.35, 'sawtooth', 0.05); }
  S.slipCd = Math.max(0, (S.slipCd || 0) - dt);
  const nfx = Math.cos(P.h), nfz = Math.sin(P.h);
  P.vx = nfx * vf - nfz * vl; P.vz = nfz * vf + nfx * vl;
  P.x += P.vx * dt; P.z += P.vz * dt;
  P.stun = Math.max(0, P.stun - dt); P.invul = Math.max(0, P.invul - dt);
  S.startHold = Math.max(0, S.startHold - dt);
  const speed = Math.hypot(P.vx, P.vz); S.maxSp = Math.max(S.maxSp, speed);

  // 위험 행동 기록
  const e = Math.hypot(P.x / RA, P.z / RB);
  if (e > 0.62 && e < 1.38 && speed > 4) {
    const tx = P.z, tz = P.x, tl = Math.hypot(tx, tz) || 1; // 시계 반대 방향 접선
    const dot = (nfx * tx + nfz * tz) / tl;
    if (dot < -0.35) { S.wrongT += dt; S.tWrong = S.time; }
    else if (Math.abs(dot) < 0.55 && speed > 5.5) { S.crossT += dt; S.tCross = S.time; }
  }
  if (Math.hypot(P.x - BEGIN.x, P.z - BEGIN.z) < BEGIN.r + 3 && speed > 6) S.tBegin = S.time;
  if (P.x > 37 && P.x < 55 && P.z > 1 && P.z < 28 && speed > 8) S.tCorner = S.time;
  if (rough && speed > 8) S.tRough = S.time;
  if (rough && gas) { S.roughT += dt; if (S.roughT > 1.5) { S.roughT = 0; crash('rough'); } } else S.roughT = Math.max(0, S.roughT - dt * 1.5);

  // 펜스
  const d = sdRR(P.x, P.z);
  if (d > -0.85) {
    const n = wallNormal(P.x, P.z); P.x -= n[0] * (d + 0.85); P.z -= n[1] * (d + 0.85);
    const vn = P.vx * n[0] + P.vz * n[1];
    if (vn > 0) {
      if (vn > 6.2 && P.invul <= 0) { crash('fence'); }
      else { P.vx -= 1.3 * vn * n[0]; P.vz -= 1.3 * vn * n[1]; if (vn > 1.5) { sfxBump(); bumpToast('펜스에 부딪혔어요'); } }
    }
  }
  // 매점
  for (const k of KIOSK) {
    const dx = P.x - k.x, dz = P.z - k.z, dist = Math.hypot(dx, dz), minD = k.r + 0.85;
    if (dist < minD) {
      const nx = dx / dist, nz = dz / dist; P.x = k.x + nx * minD; P.z = k.z + nz * minD;
      const vn = -(P.vx * nx + P.vz * nz);
      if (vn > 0) { if (vn > 5.5 && P.invul <= 0) crash('kiosk'); else { P.vx += 1.3 * vn * nx; P.vz += 1.3 * vn * nz; sfxBump(); } }
    }
  }
  if (hitCones() || hitFriends(dt)) return;
  // 사람들
  if (S.mode === 'race') for (const n of allNPCs) {
    n.hitCd = Math.max(0, (n.hitCd || 0) - dt);
    const dx = P.x - n.x, dz = P.z - n.z, dist = Math.hypot(dx, dz);
    if (dist < 1.75) {
      const nx = dx / (dist || 1), nz = dz / (dist || 1);
      const closing = -((P.vx - n.vx) * nx + (P.vz - n.vz) * nz);
      if (closing > 6 && P.invul <= 0) { crash('person', { kind: n.kind }); break; }
      const soft = n.kind === 'begin' ? 0.3 : 1;
      P.x += nx * (1.78 - dist) * soft; P.z += nz * (1.78 - dist) * soft;
      if (closing > 0 && n.hitCd <= 0) {
        n.hitCd = 0.7; const light = closing < 2.5;
        P.vx += 1.1 * closing * nx * (light ? 0.4 : 1); P.vz += 1.1 * closing * nz * (light ? 0.4 : 1);
        const dm = light ? 0.97 : 0.85; P.vx *= dm; P.vz *= dm;
        if (!light) { sfxBump(); bumpToast('사람과 부딪혔어요'); }
      }
    }
  }
}
function bumpToast(m) { if (S.bumpCd <= 0) { toast(m, 'warn', 1400); S.bumpCd = 1.6; } }

function freeMoveRink(dt, drag) {
  P.vx *= Math.exp(-drag * dt); P.vz *= Math.exp(-drag * dt);
  P.x += P.vx * dt; P.z += P.vz * dt;
  const d = sdRR(P.x, P.z);
  if (d > -0.85) { const n = wallNormal(P.x, P.z); P.x -= n[0] * (d + 0.85); P.z -= n[1] * (d + 0.85); P.vx *= 0.3; P.vz *= 0.3; }
}

/* ---------- 매 프레임 ---------- */
function gearTick(dt) {
  S.gearT += dt;
  if (holding) strapHold += dt; else strapHold = Math.max(0, strapHold - dt * 1.5);
  const sk = LV === 'ski', sl = S.sloppy;
  if (holding && strapHold > 0.05 && !S.holdSaid) { S.holdSaid = true; const c = friends.find(f => f !== sl && f.name === '하은') || friends.find(f => f !== sl); say(c, sk ? '나도 장갑 확인할게~ 같이 가자!' : '나도 끈 확인할게~ 같이 가자!'); }
  $('strapRing').style.setProperty('--p', (clamp(strapHold / 3, 0, 1) * 100).toFixed(1));
  const careful = friends.find(f => f !== sl && f.name === '하은') || friends.find(f => f !== sl), other = friends.find(f => f !== sl && f !== careful);
  const L = [[careful, sk ? '장갑은 꼭 껴야 해~' : '끈은 꼭 조여야 해~'], [sl, sk ? '난 장갑 안 껴도 돼! 먼저 가자~' : '난 끈 안 조여도 돼! 먼저 가자~'], [other, '천천히 해도 돼~ 같이 출발하자!']];
  const k = Math.floor(S.gearT / 3.2) % L.length;
  if (k !== S.gk) { S.gk = k; say(L[k][0], L[k][1]); }
  friends.forEach(f => { f.sk.hel.rotation.z = (holding && strapHold > 0.05 && f !== sl) ? Math.sin(S.t * 30 + f.sk.ph) * 0.07 + 0.05 : 0; });
  if (holding && strapHold > 0.05) player.hel.rotation.z = Math.sin(S.t * 35) * 0.07 * (1 - strapHold / 3) + 0.05;
  if (strapHold >= 3) { holding = false; S.strapAtGear = true; strapHold = 0; $('strapRing').style.setProperty('--p', 0); chooseGear(true); }
}

function updateCamera(real, dt) {
  const sp = Math.hypot(P.vx, P.vz);
  const portrait = camera.aspect < 1;
  const baseFov = portrait ? 76 : 62;
  const gy = LV === 'ski' ? skiY(P.x) : 0;
  if (S.mode !== 'intro' && S.mode !== 'rule' && S.mode !== 'gear') S.cv = null;
  if (S.mode === 'shelter') { camera.position.set(SX, 3.9, 8.4); camera.lookAt(SX, 2.2, 0); camera.fov = baseFov; return; }
  if (['race', 'count', 'crash', 'report', 'end', 'tighten'].includes(S.mode)) {
    if (S.mode === 'crash' || S.mode === 'report') {
      if (S.camYaw === undefined) S.camYaw = P.h;
      S.camYaw += real * 1.1;
      const r = 9;
      camera.position.set(P.x - Math.cos(S.camYaw) * r, gy + 4.6, P.z - Math.sin(S.camYaw) * r);
      camera.lookAt(P.x, gy + 1.2, P.z);
      camera.fov = lerp(camera.fov, baseFov - 8, 0.1);
    } else {
      if (S.camYaw === undefined) S.camYaw = P.h;
      S.camYaw += angDiff(S.camYaw, P.h) * (1 - Math.exp(-5 * real));
      const ck = LV === 'ski' ? ({ easy: 0, mid: 1, hard: 2 })[S.course || 'easy'] : 0;
      const dist = 7.2 + sp * 0.2 - ck * 0.5, hgt = 3.5 + sp * 0.06 + ck * 0.7;
      const sk = S.mode === 'race' && sp > 10 ? (rnd() - 0.5) * (sp - 10) * 0.012 : 0;
      camera.position.set(P.x - Math.cos(S.camYaw) * dist, gy + hgt + sk, P.z - Math.sin(S.camYaw) * dist);
      const lx = P.x + Math.cos(S.camYaw) * 8;
      camera.lookAt(lx, (LV === 'ski' ? skiY(lx) : 0) + 1.1 - ck * 0.6, P.z + Math.sin(S.camYaw) * 8);
      camera.fov = lerp(camera.fov, baseFov + sp * (0.9 + ck * 0.12), 1 - Math.exp(-4 * real));
    }
  } else if (S.mode === 'intro' || S.mode === 'rule' || S.mode === 'gear') {
    const yb = x => LV === 'ski' ? skiY(x) : 0, sx = STc.x, sz = STc.z;
    const tp = S.mode === 'intro' ? [sx + 6.8, yb(sx + 6.8) + 3.1, sz - 0.8, sx, yb(sx) + 1.9, sz - 0.4] : [sx + 4.6, yb(sx + 4.6) + 2.5, sz, sx, yb(sx) + 2.05, sz];
    if (!S.cv) { S.cv = new THREE.Vector3(tp[0], tp[1], tp[2]); S.cl = new THREE.Vector3(tp[3], tp[4], tp[5]); }
    const k = 1 - Math.exp(-3 * real);
    S.cv.lerp(new THREE.Vector3(tp[0], tp[1], tp[2]), k); S.cl.lerp(new THREE.Vector3(tp[3], tp[4], tp[5]), k);
    camera.position.copy(S.cv); camera.lookAt(S.cl); camera.fov = baseFov;
    S.camYaw = undefined;
  } else if (S.mode === 'home') {
    const h = S.homeAt || { x: -34, z: 35.4, y: 0 };
    // 가까이 당겨서 다친 모습(붕대·깁스)이 크게 보이게, 뒤 배경은 조금 남겨요
    if (LV === 'ski') { camera.position.set(h.x + 3.6, h.y + 2.7, h.z - 4.4); camera.lookAt(h.x - 0.3, h.y + 0.95, h.z); }
    else { camera.position.set(h.x + 3.4, h.y + 2.4, h.z - 4.6); camera.lookAt(h.x - 0.2, h.y + 0.75, h.z); }
    camera.fov = baseFov;
  } else if (LV === 'ski') {
    S.camYaw = undefined; const a = 2.4 + (S.t || 0) * 0.15;
    camera.position.set(P.x + Math.cos(a) * 15, gy + 5, P.z + Math.sin(a) * 15); camera.lookAt(P.x, gy + 1.6, P.z); camera.fov = baseFov;
  } else {
    S.camYaw = undefined;
    const a = 2.15 + Math.sin((S.t || 0) * 0.12) * 0.35;
    camera.position.set(-22 + Math.cos(a) * 46, 16, 12 + Math.sin(a) * 46 * 0.8);
    camera.lookAt(-18, 1, 10); camera.fov = baseFov;
  }
  camera.updateProjectionMatrix();
}

function zoneInfo(x = P.x, z = P.z) {
  if (LV === 'ski') {
    if (iceAt(x, z)) return [0.6, '미끄러운 얼음 · 천천히', 'ice'];
    if (steepAt(x) > 0) return [0.7, '급경사 · 천천히', ''];
    if (x > KIDS.x0 - 8 && x < KIDS.x1) return [0.6, '어린이 강습 · 천천히', ''];
    if (ACT.cones.some(c => Math.abs(c.x - x) < 10)) return [0.7, '좁은 길 · 천천히', ''];
    if (x > CROWD.x0 - 8) return [0.7, '도착 지점 · 천천히', ''];
    return [1, '', ''];
  }
  if (Math.hypot(x - BEGIN.x, z - BEGIN.z) < BEGIN.r + 5) return [0.6, '초보자 구역 · 천천히', ''];
  if (Math.hypot(x - ROUGH.x, z - ROUGH.z) < ROUGH.r + 2) return [0.6, '미끄러운 얼음 · 천천히', 'ice'];
  return [1, '', ''];
}
let spBuilt = false;
function speedBarUpdate(sp) {
  const tr = $('speedTrack'); if (!spBuilt) { spBuilt = true; tr.innerHTML = ''; for (let i = 0; i < 12; i++) { const e = document.createElement('i'); e.style.height = (7 + i * 1.7) + 'px'; tr.appendChild(e); } }
  const [zf, label, kind] = zoneInfo(), sf = clamp(sp / VMAXc, 0, 1), T = [0.22 * zf, 0.62 * zf, 0.8 * zf];
  const zn = sf < T[0] ? 'slow' : sf < T[1] ? 'ok' : sf < T[2] ? 'fast' : 'danger';
  const COL = { slow: '#6cc4ff', ok: '#5fd08a', fast: '#ffc94d', danger: '#ff5a5a' };
  [...tr.children].forEach((e, i) => { const f = (i + 1) / 12, c = f < T[0] ? 'slow' : f < T[1] ? 'ok' : f < T[2] ? 'fast' : 'danger'; e.style.background = COL[c]; e.style.opacity = f <= sf + 0.001 ? 1 : 0.2; });
  S.spz = zn; $('speedZone').textContent = label; $('speedZone').style.opacity = label ? 1 : 0;
  const wh = $('wheel'); wh.classList.toggle('z-fast', zn === 'fast'); wh.classList.toggle('z-danger', zn === 'danger'); wh.classList.toggle('z-ice', kind === 'ice');
  const wm = $('wheelMsg'); wm.textContent = zn === 'danger' ? '너무 빨라요!' : (kind === 'ice' ? '미끄러워요' : ''); wm.style.opacity = wm.textContent ? 1 : 0;
  if (zn === 'danger' && !S.dangerSeen) { S.dangerSeen = true; toast('⚠ 너무 빨라서 핸들이 휙휙 꺾여요. 가속을 멈춰요!', 'warn', 2600); if (friends[1]) say(friends[1], '속도가 너무 빠르면 조절이 안 돼!'); }
}
function shieldTick() {
  const want = !!(S.items && S.items.protector && !S.items.protUsed), h = $('hearts'), el = h.querySelector('.shield');
  if (want && !el) { const e = document.createElement('span'); e.className = 'shield'; e.textContent = '🛡'; e.title = '보호 장비'; h.appendChild(e); }
  else if (!want && el && !el.classList.contains('crack')) el.remove();
}
function updateHUD(real) {
  shieldTick();
  const sp = Math.hypot(P.vx, P.vz);
  $('speedNum').textContent = fmtSp(sp); speedBarUpdate(sp);
  $('timer').textContent = S.time.toFixed(1) + '초';
  const w = WPc[Math.min(S.next, NF())];
  const dx = w.x - P.x, dz = w.z - P.z, dist = Math.hypot(dx, dz);
  const fx = Math.cos(P.h), fz = Math.sin(P.h);
  const dot = dx * fx + dz * fz, cr = -dx * fz + dz * fx;
  $('arrow').style.transform = 'rotate(' + (Math.atan2(cr, dot) * 180 / Math.PI).toFixed(1) + 'deg)';
  $('arrowTxt').textContent = (S.next >= NF() ? '도착 ' : (S.next + 1) + '번 ') + Math.round(dist) + 'm';
  const fr = $('friendsRow'); let html = '';
  friends.forEach(f => { html += '<div class="pill"><b style="background:' + f.color + '"></b>' + f.name + ' ' + (f.state === 'bench' || f.state === 'tobench' ? (LV === 'ski' ? '쉬는 중' : '벤치') : f.done ? '도착' : Math.min(f.i, NF()) + '/' + NF()) + ' <span class="fh">' + '♥'.repeat(f.hearts) + '</span></div>'; });
  if (fr._h !== html) { fr.innerHTML = html; fr._h = html; }
  { const w = clamp(S.warm, 0, 100); $('warmBox').classList.remove('hidden'); $('warmFill').style.width = w + '%'; $('warmFill').style.background = w > 45 ? '#ff9f43' : w > 22 ? '#8ec5ff' : '#3d7dff'; $('warmBox').classList.toggle('low', w < 45); }
  $('speedfx').style.opacity = S.mode === 'race' ? clamp((sp - 9) / 9, 0, 0.55) : 0;
}

function sloppyEvent() {
  const f = S.sloppy; if (!f || S.sloppyDone || S.mode !== 'race') return;
  if (f.state !== 'skate' || f.stun > 0 || f.done) return;
  const near = Math.hypot(f.x - P.x, f.z - P.z) < 32;
  if (!((S.time > 5 && near) || S.time > 16)) return;
  S.sloppyDone = true; const sk = LV === 'ski';
  if (sk) friendCrashSki(f, null); else friendCrash(f);
  say(f, sk ? '으악, 손이 시려워서 못 잡겠어!' : '으악, 헬멧 끈이 풀렸어!');
  const c = friends.find(x => x !== f && x.name === '하은') || friends.find(x => x !== f);
  setTimeout(() => { if (S.mode === 'race') say(c, sk ? '장갑을 안 껴서 그래!' : '끈을 안 조여서 그래!'); }, 1900);
  if (S.perk && S.perk.gear && S.run === 2) setTimeout(() => { if (S.mode === 'race') { S.perkUse.gear = (S.perkUse.gear || 0) + 1; flashPerk('gear'); toast('⛑ 미리 확인해서 나는 괜찮아요!', 'good', 2400); } }, 3600);
}
function tick(real) {
  S.t = (S.t || 0) + real; S.dtReal = real;
  if (toastTimer > 0) { toastTimer -= real; if (toastTimer <= 0) $('toast').className = ''; }
  bigT = Math.max(0, bigT - real);
  if (alCur) { alT -= real; if (alT <= 0) nextAlert(); } else if (ALQ.length && !bigBlock()) nextAlert();
  { const vis = ['rule', 'gear', 'count', 'race', 'crash', 'report', 'tighten', 'shelter', 'lift', 'end', 'guard', 'guardIntro', 'guardWait', 'guardEnd'].includes(S.mode); $('btnQuit').style.display = vis ? 'block' : 'none'; }
  if (S.mode && S.mode.startsWith('guard')) { guardTick(real); return; }
  if (S.mode === 'lift') liftTick(real);
  if (!wheelDown) wheelVis *= 0.85; if (S.mode !== 'race') inp.dh = 0;
  $('wheel').style.transform = 'rotate(' + (wheelVis + (Math.sin(performance.now() / 22) * 12 * (S.wob || 0) + (S.spz === 'danger' ? Math.sin(performance.now() / 30) * 6 : 0))).toFixed(1) + 'deg)';
  S.bumpCd = Math.max(0, (S.bumpCd || 0) - real);
  if (!bubBlock() || bubT <= 0) bubT -= real; if (bubT <= 0 && bubQ.length && !bubBlock()) { const q = bubQ.shift(); showBub(q[0], q[1]); }
  if (S.mode === 'report') {
    S.repT += real; const left = 1.0 - S.repT, btn = $('btn-continue');
    if (left > 0) btn.textContent = '읽어 보세요… ' + Math.ceil(left);
    else if (btn.disabled) { btn.disabled = false; btn.textContent = S.hearts > 0 ? '일어나서 계속하기' : '오늘은 여기까지'; }
  }
  if (S.mode === 'gear') gearTick(real);
  if (S.mode === 'tighten') tightenTick(real);
  let dt = real;
  if (S.mode === 'crash') dt = real * 0.22;

  if (S.mode === 'count') {
    S.cd -= real; const n = Math.ceil(S.cd);
    if (n !== lastCount) { lastCount = n; if (n >= 1) setCount(n); }
    if (S.cd <= 0) { setCount(0); goRace(); }
    if (S.friendsGo) updFriends(dt, false);
  }
  if (S.mode === 'race') {
    S.time += dt; physics(dt); if (S.mode === 'race') warmTick(dt); updFriends(dt, false);
    sloppyEvent();
    // 깃발
    if (S.mode === 'race') {
      const nf = NF(), w = WPc[Math.min(S.next, nf)], d = Math.hypot(P.x - w.x, P.z - w.z), crossedFin = LV === 'ski' ? P.x >= SKI_FIN.x - 0.5 && Math.abs(P.z - skiZc(P.x)) < SKI.W + 1 : rinkCrossed();
      if (LV === 'ski' && S.next < nf && d >= 3.3 && P.x > w.x + 3) { S.miss[S.next] = true; S.missed++; S.next++; setFlagStates(); toast('🚩 깃발을 놓쳤어요', 'warn', 2200); }
      else if (S.next < nf && d < 3.3) { S.next++; S.coins = (S.coins || 0) + 1; setFlagStates(); sfxFlag(); coinFx(); toast(S.next < nf ? '깃발 ' + S.next + '/' + nf + ' · 🪙+1' : '다 찍었어요! ✨ 빛의 장막을 지나가요 · 🪙+1', 'good', 1800); }
      else if (S.next >= nf && crossedFin) { finBurst(); finish(); }
    }
    // 헬멧 사고 (끈을 건너뛴 경우)
    if (S.mode === 'race' && !S.strap && !S.helmetEvent) {
      const hsp = Math.hypot(P.vx, P.vz);
      if (hsp > 0.3) S.riskT += dt;   // 빨리 타든 천천히 타든 몇 초 뒤에는 끈이 풀려요 (천천히 타면 다시 쓰기 화면만, 하트는 그대로)
      if (S.riskT > 3.5) {
        S.helmetEvent = true; S.black = 2.4; setHelmet(false); sfxWhoosh();
        const dk = $('dark'); dk.classList.remove('on'); void dk.offsetWidth; dk.classList.add('on');
      }
    }
    if (S.black > 0) {
      S.black -= dt;
      if (S.black <= 0 && S.mode === 'race') {
        S.black = 0; $('dark').classList.remove('on');
        if (Math.hypot(P.vx, P.vz) > 3) crash('helmet'); else softTighten();
      }
    }
    // 친구들 재촉 (말풍선)
    S.chatCd -= real;
    if (S.chatCd <= 0 && S.mode === 'race') {
      S.chatCd = 14;
      const act = friends.filter(f => f.state === 'skate' && f.stun <= 0);
      const lead = Math.max(0, ...act.map(f => Math.min(f.i, NF())));
      if (lead > S.next) { const f = act.find(x => Math.min(x.i, NF()) === lead); say(f, '빨리 와~ 벌써 ' + lead + '개째!'); }
    }
  } else if (S.mode === 'crash') {
    S.time += dt; S.crashT += real;
    freeMove(dt, 1.8);
    P.tumble += dt * 12;
    updFriends(dt, false);
    if (S.crashT > 1.9) showReport();
  } else if (S.mode === 'end') {
    S.endT += real; freeMove(dt, 1.2); updFriends(dt, false);
    if (S.endT > 1.2) { if (S.run < (LV === 'ski' ? 3 : 2)) enterShelter(); else { S.mode = 'endscr'; showHUD(false); recCause(); startQuiz(showEnd); } }
  } else if (S.mode === 'home') {
    updFriends(dt, true);
  } else if (S.mode === 'endscr') {
    freeMove(dt, 1.2); updFriends(dt, false);
  } else if (S.mode === 'shelter') {
    shelterAnim();
  }
  if (S.mode !== 'shelter') updNPCs(dt);
  { // 출발 지연 중에는 가속 버튼을 잠그고 남은 시간을 보여 줌
    const gb = $('gas'), lk = (S.mode === 'race' || S.mode === 'count') && S.startHold > 0;
    if (lk) { gb.classList.add('lock'); gb.firstChild.textContent = S.startHold.toFixed(1); gb.lastChild.textContent = '끈 조이는 중'; gb._lk = true; }
    else if (gb._lk) { gb._lk = false; gb.classList.remove('lock'); gb.firstChild.textContent = '▲'; gb.lastChild.textContent = '가속'; }
  }
  if (['story', 'intro', 'rule', 'gear', 'count'].includes(S.mode)) {
    if (!S.friendsGo) friends.forEach((f, i) => {
      f.sk.g.position.set(f.ox, LV === 'ski' ? skiY(f.ox) : 0, f.oz); setFace(f.sk, 0); animSkater(f.sk, 0, S.t);
      if (S.mode === 'gear') f.sk.pivot.position.y = Math.abs(Math.sin(S.t * 6 + i * 1.7)) * 0.1;
    });
    if (S.speaker) S.speaker.pivot.position.y = Math.abs(Math.sin(S.t * 9)) * 0.16;
  }

  // 플레이어 모델
  if (S.mode !== 'home' && S.mode !== 'shelter') {
    player.g.position.set(P.x, LV === 'ski' ? skiY(P.x) : 0, P.z); setFace(player, P.h);
    const sp = Math.hypot(P.vx, P.vz);
    if (S.mode === 'crash' || S.mode === 'report') {
      player.pivot.rotation.x = Math.min(P.tumble, Math.PI * 2 * 0.75 + 0.3) * 1.0;
      player.pivot.position.y = Math.max(0, Math.sin(Math.min(S.crashT * 6, Math.PI))) * 1.2;
      if (S.mode === 'report') player.pivot.rotation.x = 1.5;
    } else {
      animSkater(player, sp, S.t, -P.steer * 0.3 * clamp(sp / 12, 0, 1));
      player.pivot.rotation.x = 0;
      if (P.invul > 0 && S.mode === 'race') player.g.visible = Math.floor(S.t * 12) % 2 === 0; else player.g.visible = true;
    }
  } else player.g.visible = true;
  if (S.mode !== 'race' && S.mode !== 'crash') player.g.visible = true;

  frostFX(real); gloveTick(real); curtainTick(real); bgmTick(real); glareTick(); crowdTick(); speedFX(real); if (S.mode !== 'race') { $('speedfx').style.opacity = 0; $('spdLines').style.opacity = 0; }
  if (S.mode === 'race' || S.mode === 'crash' || S.mode === 'count') updateHUD(real);
  if (windG && AC) windG.gain.setTargetAtTime(S.mode === 'race' ? clamp(Math.hypot(P.vx, P.vz) / VMAXc, 0, 1) * 0.3 : 0, AC.currentTime, 0.1);
  updateCamera(real, dt);
}
function render() {
  const w = innerWidth, h = innerHeight;
  if (canvas._w !== w || canvas._h !== h) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); canvas._w = w; canvas._h = h; }
  curFO.forEach((f, i) => { if (f.beam.visible) { const s = 1 + Math.sin((S.t || 0) * 4) * 0.06; f.beam.scale.set(s, 1, s); } f.cloth.rotation.y = Math.sin((S.t || 0) * 3 + i) * 0.25; });
  renderer.render(scene, camera);
  updateBubble();
  if (S.mode === 'home' && S.homeAt) {
    const v = new THREE.Vector3(S.homeAt.x, S.homeAt.y + 1.4, S.homeAt.z).project(camera);
    const x = ((v.x * 0.5 + 0.5) * innerWidth).toFixed(0), y = ((-v.y * 0.5 + 0.5) * innerHeight).toFixed(0);
    $('spot1').style.setProperty('--sx', x + 'px'); $('spot1').style.setProperty('--sy', y + 'px'); $('spot2').style.setProperty('--sx', x + 'px'); $('spot2').style.setProperty('--sy', y + 'px');
  }
}

/* ============================================================
   3단계 · 안전요원 체험 — "안전요원의 하루"
   1·2단계 장면(스케이트장 1·2회차 → 스키장 1·2회차)을 그대로 쓰고,
   나는 펜스 밖 통로(스키장은 순찰 자리)에서 위험한 순간을 잡아요.
   ============================================================ */
const GT = {   // [아이콘, 찾을 사람, 경고 말, 짧은 이름]
  fast: ['💨', '너무 빠른 사람', '속도를 줄여요!', '과속'],
  cross: ['↔', '가로질러 가는 사람', '가로질러 가지 않아요!', '가로지르기'],
  wrong: ['🔄', '거꾸로 도는 사람', '모두 같은 방향으로 돌아요!', '역주행'],
  helmet: ['⛑', '헬멧 끈을 푼 사람', '헬멧 끈을 꼭 조여요!', '헬멧 끈 풀기'],
  begin: ['🐣', '초보자 옆에서 빠른 사람', '초보자 옆에서는 천천히!', '초보자 옆 과속'],
  closed: ['🚫', '출입 금지 구역에 간 사람', '로프 밖은 위험해요!', '출입 금지'],
  kids: ['🧒', '어린이 옆에서 빠른 사람', '어린이 옆에서는 천천히!', '어린이 옆 과속'],
  stop: ['🛑', '가운데 멈춰 앉은 사람', '쉴 때는 가장자리로 가요!', '가운데 멈춤'],
  skifast: ['💨', '너무 빠른 사람', '속도를 줄여요!', '과속'],
  weave: ['〰', '사람 사이로 끼어드는 사람', '사람 사이로 끼어들지 않아요!', '끼어들기'],
  out: ['↗', '슬로프 밖으로 나간 사람', '슬로프 밖은 위험해요!', '슬로프 밖으로'],
  glove: ['🧤', '장갑을 벗은 사람', '장갑을 꼭 껴요!', '장갑 없음']
};
const GD = {
  rink: { name: '스케이트장', ic: '⛸', types: ['fast', 'cross', 'wrong', 'helmet', 'begin'] },
  ski: { name: '스키장', ic: '⛷', types: ['closed', 'kids', 'weave', 'out', 'stop', 'glove'] }
};
const G_RUN = 40, G_SC = 1.6, G_R = 64;   // 한 회차 시간, 사람 크기, 누르는 범위(px)
const G_SKIW = 6;   // 스키장 순찰 길: 슬로프 가장자리에서 6만큼 밖
const GSEC = { x0: 140, x1: 245 };   // 스키장에서 지켜보는 구간 (어린이 강습 + 출입 금지 구역 앞). 한눈에 보이게 짧게
const gWin = () => G.place === 'rink' ? (G.run === 1 ? 3.3 : 2.6) : (G.run === 1 ? 4.5 : 3.4);   // 위험한 순간 길이 (12차: 1회차도 더 빨리, 2회차는 훨씬 빨리 빨개져요)
const gMaxRisky = () => G.place === 'rink' ? (G.run === 1 ? 2 : 3) : (G.run === 1 ? 2 : 3);   // 한꺼번에 위험한 사람은 2~3명까지
const G_HIDX = 1.4;   // 숨은 위험: 안 빛나는 시간을 이만큼 더 줘요
const gP = a => (a.t - (a.hx || 0)) / gWin();   // 위험 진행 (0~1), 숨은 위험은 늦게 시작
const gLv = a => { const p = gP(a); return p < 0.45 ? 0 : p < 0.75 ? 1 : 2; };   // 0 노랑 1 주황 2 빨강
const gHidNow = a => a.hid && gP(a) < 0.45;   // 아직 안 빛나는 숨은 위험
const WARN_COL = [0xffd21e, 0xff8a00, 0xff2a2a];
const G = { place: 'rink', run: 1, t: 0, ok: 0, miss: 0, bad: 0, out: 0, score: 0, streak: 0, safe: 100, sum: {}, missed: [], bubs: [], scaled: [], pool: null, ws: 0, wdir: 1, walk: 0, head: 0, sx: 150, skX0: 110, skX1: 380, nextT: 0, rush: [], tick: 0 };
// 펜스 밖 한 단 높은 통로: 스케이트장 둘레를 따라 한 바퀴
const GW = (() => {
  const pts = []; for (let i = 0; i < 360; i++) { const a = i / 360 * 6.2832, dx = Math.cos(a), dz = Math.sin(a); let r = 10; while (sdRR(r * dx, r * dz) < 4.5 && r < 140) r += 0.25; pts.push({ x: r * dx, z: r * dz }); }
  const L = [0]; for (let i = 1; i <= 360; i++) { const p = pts[i % 360], q = pts[i - 1]; L.push(L[i - 1] + Math.hypot(p.x - q.x, p.z - q.z)); }
  return { pts, L, total: L[360] };
})();
function gWalkAt(s) {
  s = ((s % GW.total) + GW.total) % GW.total; let i = 1; while (i < 360 && GW.L[i] < s) i++;
  const p = GW.pts[(i - 1) % 360], q = GW.pts[i % 360], k = (s - GW.L[i - 1]) / Math.max(1e-6, GW.L[i] - GW.L[i - 1]), tx = q.x - p.x, tz = q.z - p.z, tl = Math.hypot(tx, tz) || 1;
  return { x: p.x + (q.x - p.x) * k, z: p.z + (q.z - p.z) * k, tx: tx / tl, tz: tz / tl };
}
// 통로(난간이 있는 길)를 3단계에서만 보여요
const gWalkway = new THREE.Group(); gWalkway.visible = false; scene.add(gWalkway);
{
  const pm = new THREE.MeshLambertMaterial({ color: 0xc9a27a }), rm = new THREE.MeshLambertMaterial({ color: 0x8a6a4b });
  for (let i = 0; i < 360; i += 4) {
    const p = GW.pts[i], q = GW.pts[(i + 4) % 360], L = Math.hypot(q.x - p.x, q.z - p.z) + 0.2, a = Math.atan2(q.z - p.z, q.x - p.x);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(L, 0.3, 3), pm); deck.position.set((p.x + q.x) / 2, 3.2, (p.z + q.z) / 2); deck.rotation.y = -a; gWalkway.add(deck);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(L, 0.12, 0.12), rm); const nx = -p.x, nz = -p.z, nl = Math.hypot(nx, nz) || 1;
    rail.position.set((p.x + q.x) / 2 + nx / nl * 1.4, 4.3, (p.z + q.z) / 2 + nz / nl * 1.4); rail.rotation.y = -a; gWalkway.add(rail);
  }
}
// 출입 금지 구역: 3단계에서만 빨간 띠와 큰 표지판을 더 달아요
const gDeco = new THREE.Group(); gDeco.visible = false; skiGroup.add(gDeco);
{
  const red = new THREE.MeshBasicMaterial({ color: 0xff2d2d, side: THREE.DoubleSide }), wht = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  gDeco.add(new THREE.Mesh(ribbonGeo(-(SKI.W + 0.3), 0, 0.75, 1.05, CLOSED.x0, CLOSED.x1, 2, true), red));
  gDeco.add(new THREE.Mesh(ribbonGeo(-(SKI.W + 0.3), 0, 1.2, 1.5, CLOSED.x0, CLOSED.x1, 2, true), wht));
  gDeco.add(new THREE.Mesh(ribbonGeo(-(SKI.W + 0.3), 0, 1.55, 1.85, CLOSED.x0, CLOSED.x1, 2, true), red));
  [CLOSED.x0 + 14, CLOSED.x0 + 40].forEach(x => { const sg = makeSign('🚫 출입 금지', 640, 200, '#d63d3d', '#ffffff', 9, 2.8); sg.position.set(x, skiY(x) + 3.4, skiZc(x) - SKI.W - 1.4); gDeco.add(sg); });
  // 슬로프 옆 순찰 길 (주황 기둥이 줄지어 있어요)
  const pm2 = new THREE.MeshLambertMaterial({ color: 0xff9f1c });
  for (let x = 0; x <= 660; x += 30) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.4, 0.5), pm2); b.position.set(x, skiY(x) + 1.2, skiZc(x) + SKI.W + G_SKIW + 2.2); gDeco.add(b); }
}
function gPool() {
  if (G.pool) return;
  G.pool = { rink: [], ski: [], staff: [] };
  const extra = (sk) => {
    const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false });   // 빠른 사람 뒤 속도 줄
    [[-0.35, 0.7], [0.35, 1.2], [0, 1.75], [-0.25, 2.2]].forEach(([x, y], i) => { const b = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 1.6 + (i % 2) * 0.6), m); b.position.set(x, y, -1.5 - (i % 2) * 0.3); g.add(b); });
    g.visible = false; sk.pivot.add(g); sk.lines = g;
    const ice = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshLambertMaterial({ color: 0x9fe3ff, transparent: true, opacity: 0.6, emissive: 0x3a8fd0, depthWrite: false }));
    ice.scale.set(1.0, 1.55, 1.0); ice.position.y = 1.25; ice.visible = false; sk.pivot.add(ice); sk.ice = ice;   // 잡히면 얼음땡처럼 얼어요
    const glow = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: WARN_COL[0], transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.set(1.35, 1.9, 1.35); glow.position.y = 1.25; glow.visible = false; sk.pivot.add(glow); sk.glow = glow;   // 위험한 행동을 하면 몸이 빛나요
  };
  const cap = (sk) => { const c = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), new THREE.MeshLambertMaterial({ color: 0xff1e1e })); c.position.set(0, 0.78, 0); sk.hel.add(c); c.visible = false; sk.cap = c; };   // 늘 안 지키는 사람 표시(빨간 방울)
  for (let k = 0; k < 9; k++) { const sk = makeSkater(rndCol(NCOL), rndCol(HCOL), 0.8 * G_SC); sk.g.visible = false; extra(sk); cap(sk); G.pool.rink.push({ sk, place: 'rink', st: 'off', off: k < 2 }); }
  for (let k = 0; k < 9; k++) { const sk = makeSkater(rndCol(NCOL), rndCol(HCOL), 0.8 * G_SC); sk.skis.visible = true; sk.sh.visible = false; sk.g.visible = false; extra(sk); cap(sk); G.pool.ski.push({ sk, place: 'ski', st: 'off', off: k < 2, trap: k >= 7 }); }
  for (let k = 0; k < 2; k++) {   // 안전요원: 흰 옷, 새빨간 헬멧, 머리 위에 초록 십자가
    const sk = makeSkater(0xffffff, 0xff1010, 0.8 * G_SC); sk.g.visible = false;
    const cross = new THREE.Group(), gm = new THREE.MeshLambertMaterial({ color: 0x14c24a, emissive: 0x0b7a2c }), wm = new THREE.MeshBasicMaterial({ color: 0xffffff });
    [[1.5, 0.5, 0.5], [0.5, 1.5, 0.5], [0.5, 0.5, 1.5]].forEach(([x, y, z]) => { cross.add(new THREE.Mesh(new THREE.BoxGeometry(x, y, z), gm)); const o = new THREE.Mesh(new THREE.BoxGeometry(x + 0.18, y + 0.18, z + 0.18), wm); o.material.side = THREE.BackSide; cross.add(o); });
    cross.position.y = 3.7; sk.pivot.add(cross); sk.cross = cross;
    const sled = new THREE.Group(), om = new THREE.MeshLambertMaterial({ color: 0xff7a1a });   // 구조 썰매 (넘어진 사람이 누워요)
    const bed = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.35, 1.5), om); bed.position.y = 0.25; sled.add(bed);
    [-0.75, 0.75].forEach(z => { const r = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.45, 0.15), om); r.position.set(0, 0.45, z); sled.add(r); });
    const rope = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.08), new THREE.MeshBasicMaterial({ color: 0x333333 })); rope.position.set(2.9, 0.9, 0); sled.add(rope);
    sled.scale.setScalar(G_SC * 0.8); sled.visible = false; scene.add(sled);
    G.pool.staff.push({ sk, st: 'off', sled });
  }
}
function gScale(list) { list.forEach(sk => { if (sk._sc0 !== undefined) return; sk._sc0 = sk.sc; sk.sc = sk.sc * G_SC; sk.pivot.scale.setScalar(sk.sc); sk.sh.scale.setScalar(sk.sc); G.scaled.push(sk); }); }
const VEST = 0xfff200;
function gVest(on) { skiKids.forEach(n => { const t = n.sk.pivot.children[0]; if (on) { if (!t._m0) t._m0 = t.material; t.material = T3(VEST); } else if (t._m0) { t.material = t._m0; t._m0 = null; } }); }
// 3단계 동안: 거꾸로 도는 사람은 바르게, 두 명은 빠르지만 바르게 타는 사람(헷갈리는 사람)
function gRinkCrowd(on) {
  ringNPCs.forEach((n, i) => {
    if (on) { if (n._b0 === undefined) n._b0 = n.base; n.base = Math.abs(n._b0); n.wrong = false; if (i === 1 || i === 4) n.base = 6.2; }
    else if (n._b0 !== undefined) { n.base = n._b0; n.wrong = n._b0 < 0; delete n._b0; }
  });
}
function guardCleanup() {
  G.scaled.forEach(sk => { sk.sc = sk._sc0; delete sk._sc0; sk.pivot.scale.setScalar(sk.sc); sk.sh.scale.setScalar(sk.sc); }); G.scaled = [];
  if (G.pool) [...G.pool.rink, ...G.pool.ski, ...G.pool.staff].forEach(a => { a.st = 'off'; a.sk.g.visible = false; });
  G.bubs.forEach(b => b.el.remove()); G.bubs = []; gVest(false); gRinkCrowd(false); gDeco.visible = false; gWalkway.visible = false; gTouchReset();
  ['scr-gintro', 'scr-gend'].forEach(hide); $('ghud').classList.add('hidden'); $('guardLayer').classList.remove('on');
  document.querySelectorAll('.gx, .gwarn').forEach(e => e.classList.remove('on')); $('scene-cap').classList.remove('on'); document.querySelectorAll('.gcombo').forEach(e => e.remove());
}
function gLook(a) {   // 겉모습을 처음대로
  const sk = a.sk; sk.pivot.rotation.set(0, 0, 0); sk.pivot.position.y = 0; sk.pivot.scale.setScalar(sk.sc);
  sk.hel.rotation.set(0, 0, 0); sk.hel.position.y = 2.04; sk.hel.visible = true; sk.handMat.color.copy(sk.handC0); sk.lines.visible = false; sk.ice.visible = false; sk.glow.visible = false;
  if (a.place === 'ski') sk.handMat.color.setHex(0x3d6fe0);   // 장갑 낀 손
}
function enterGuard() {
  canvas.classList.remove('dim'); ['scr-story', 'scr-end', 'scr-final'].forEach(hide); $('scr-end').classList.remove('scene'); showHUD(false); clearQ();
  initAudio(); gPool();
  Object.assign(G, { ok: 0, miss: 0, bad: 0, out: 0, score: 0, streak: 0, safe: 100, sum: {}, missed: [], rts: [], early: 0 });
  gStartRun('rink', 1);
}
function gStartRun(place, run) {
  const first = run === 1;
  if (first) setLevel(place === 'ski' ? 'ski' : 'rink');   // (setLevel이 이전 3단계 정리도 해요)
  gPool(); Object.assign(G, { place, run, t: 0, nextT: run === 1 ? 3 : 1.5, rush: run === 2 ? [1.5, 2.4, 3.3] : [], tick: 0, walk: 0, hidWant: false });
  if (place === 'ski') { G.skX0 = GSEC.x0; G.skX1 = GSEC.x1; }
  if (first) G.p0 = { ok: G.ok, miss: G.miss, bad: G.bad, out: G.out };
  if (first || place === 'ski') gCamReset(place, run);
  S.run = place === 'rink' ? 1 : run; S.time = 0; $('frost').style.opacity = 0;   // (스케이트장 2회차 사람들은 문으로 들어와요)
  player.g.visible = false;
  rinkFlagPool.forEach(f => { f.g.visible = false; }); skiFlagPool.forEach(f => { f.g.visible = false; }); rinkFinLine.visible = false;
  if (place === 'rink') {
    setAfternoon(run === 2); gRinkCrowd(true); gWalkway.visible = true;
    gScale([...ringNPCs, ...beginners, ...gateNPCs].map(n => n.sk).concat(friends.map(f => f.sk)));
    if (first) { P.x = START.x; P.z = START.z; S.next = 0; resetFriends(); friends.forEach(f => { f.sk.g.visible = false; }); }   // 3단계에서는 친구들이 쉬어요 (경주 길이 위험해 보이지 않게)
  } else {
    setCourse(run === 2 ? 'mid' : 'easy'); skiInit(); gDeco.visible = true; gVest(true); gScale(skiKids.map(n => n.sk).concat(friends.map(f => f.sk)));
    resetFriends(); friends.forEach(f => { f.sk.g.visible = false; });
  }
  const pool = G.pool[place];
  if (first) pool.forEach(a => { a.cards = 0; a.gone = false; });
  const nUse = run === 1 ? 6 : 9;   // 1회차는 한가하게, 2회차는 붐벼요
  let k = 0;
  pool.forEach((a, i) => {
    const use = i < 2 || i >= 9 - nUse + 2;
    if (place === 'rink' && !first) { if (use && !a.use && !a.gone) { a.st = 'off'; a.back = 0.3 + (k++) * 0.8; } a.use = use; return; }   // 2회차: 있던 사람은 그대로, 새 사람은 문으로 들어와요
    a.use = use; if (a.gone || !use) { a.st = 'off'; a.back = 0; a.sk.g.visible = false; return; } gNormal(a, true, i);
  });
  if (first || place === 'ski') G.pool.staff.forEach(s => { s.st = 'off'; s.sk.g.visible = false; s.sled.visible = false; });
  if (place === 'ski') skiKids.forEach((n, j) => { n.use = run === 1 || j < 4; });   // 1회차는 어린이 강습이 크게, 2회차는 작게
  if (first) { S.mode = 'guardIntro'; gIntroCard(); }
  else { S.mode = 'guard'; showCrsCard(place === 'rink' ? '2회차 · 오후 · 사람 많아요' : '2회차 · 중급 코스', place === 'rink' ? ['🧊 정빙 끝!', '👥 한꺼번에 들어와요'] : ['⛷ 출발 지점이 붐벼요', '💨 빠른 사람도 있어요']); }
  gHud();
}
function gNormal(a, spawn, i) {   // 보통처럼 타기 (처음 들어올 때 자리도 정해요)
  gLook(a); a.st = 'norm'; a.t = 0; a.act = null; a.sk.g.visible = true; a.wp = null; a.called = false; a.medic = null; a.sk.cap.visible = !!a.off && !a.gone;
  if (a.place === 'rink') {
    if (spawn) { a.th = (i || 0) * 0.75 + rnd() * 0.4; a.e = 0.88 + rnd() * 0.26; }
    a.v = 2.4 + rnd() * 1.8; a.e0 = a.e;
  } else {
    const r2 = G.run === 2;   // 1회차 초급: 느리게, 2회차 중급: 빠르게. 모두 S자로 내려와요
    if (spawn) { a.x = GSEC.x0 - 40 + ((i || 0) / 9) * (GSEC.x1 - GSEC.x0 + 50) + rnd() * 8; }
    a.v = a.trap ? (r2 ? 10.5 : 7.5) : r2 ? 7 + rnd() * 3 : 4.2 + rnd() * 2;
    a.A = r2 ? 6 + rnd() * 6 : 4 + rnd() * 5; a.cw = 0.7 + rnd() * 0.5; a.ph = rnd() * 6.28; a.lane = (rnd() * 2 - 1) * 3;
    if (spawn) a.u = a.lane + a.A * Math.sin(a.ph);
  }
}
function gIntroCard() {
  const D = GD[G.place], first = G.place === 'rink';
  $('gi-top').innerHTML = first ? '' : '⛸ 스케이트장 · 🔔 ' + G.sum.rink.ok + ' · 💥 ' + G.sum.rink.miss + ' · 🟥 ' + G.sum.rink.out;
  $('gi-top').classList.toggle('hidden', first);
  $('gi-title').textContent = first ? '🦺 안전요원의 하루 · 스케이트장' : '🦺 안전요원의 하루 · 스키장';
  $('gi-sub').textContent = '';
  $('gi-tiles').className = 'gtiles mini';
  $('gi-tiles').innerHTML = D.types.map(k => '<div><b>' + GT[k][0] + '</b><span>' + GT[k][3] + '</span></div>').join('');
  $('gi-note').innerHTML = '<div><b>⚠</b>위험한 사람을 잡아요</div><div><b>👉</b>톡 → 잡기</div><div><b>☝</b>밀기 → 둘러보기</div><div><b>🤏</b>벌리기 → 가까이</div>';
  $('gi-go').textContent = '순찰 시작 ▶';
  $('ghud').classList.add('hidden'); show('scr-gintro');
}
$('gi-go').addEventListener('click', () => {
  if (S.mode !== 'guardIntro') return;
  hide('scr-gintro'); S.mode = 'guard'; G.hintT = 6; $('ghud').classList.remove('hidden'); $('guardLayer').classList.add('on');
  $('g-hint').classList.add('on'); blip(660, 990, 0.12, 'triangle', 0.2); gHud();
});
// 위험한 순간 시작
function gActs(a) {
  if (a.place === 'rink') { const o = ['fast', 'cross', 'wrong', 'helmet']; if (Math.hypot(a.x - BEGIN.x, a.z - BEGIN.z) < 20) o.push('begin', 'begin'); return o; }
  const o = ['stop', 'glove', 'weave', 'out']; if (G.run === 2) o.push('skifast', 'skifast', 'weave'); if (a.x > CLOSED.x0 - 25 && a.x < GSEC.x1 - 5) o.push('closed', 'closed', 'closed'); if (a.x > KIDS.x0 - 5 && a.x < KIDS.x1 - 15) o.push('kids', 'kids', 'kids'); return o;
}
function gStartAct(a, hid) {
  let o = gActs(a); if (hid) { const c = o.filter(k => k !== 'helmet' && k !== 'glove'); if (c.length) o = c; }   // 숨은 위험은 몸짓이 크게 보이는 것만
  const act = o[Math.floor(rnd() * o.length)], sk = a.sk, W = SKI.W;
  a.st = 'risky'; a.act = act; a.t = 0; a.ph = rnd() * 6; a.hid = !!hid; a.hx = hid ? G_HIDX : 0;
  if (act === 'fast' || act === 'begin' || act === 'kids' || act === 'skifast') sk.lines.visible = true;
  if (act === 'cross') a.de = a.e < 1 ? 0.34 : -0.34;
  if (act === 'begin') { a.ba = Math.atan2(a.z - BEGIN.z, a.x - BEGIN.x); a.br = BEGIN.r + 2.6; }
  if (act === 'glove') sk.handMat.color.setHex(0xff6b6b);   // 빨개진 맨손
  if (act === 'stop') a.su = (rnd() * 2 - 1) * 3;
}
function gVisible(x, z) { const p = gScreen(x, z, G_SC); return p.ok && p.x > 0.02 && p.x < 0.98 && p.y > 0.08 && p.y < 0.98; }
function gSchedule(dt) {
  G.t += dt;
  const pool = G.pool[G.place], live = pool.filter(a => a.st === 'risky').length;
  const due = (G.rush.length && G.t >= G.rush[0]) || (G.t >= G.nextT && G.t < G_RUN - 3);
  if (!due || live >= gMaxRisky()) return;
  const rushNow = G.rush.length && G.t >= G.rush[0];
  const iv = G.place === 'rink' ? (G.run === 1 ? [4.6, 2.4] : [3.8, 1.9]) : G.run === 1 ? [5.2, 3.0] : [3.9, 2.0];
  if (rushNow) G.rush.shift(); else G.nextT = G.t + lerp(iv[0], iv[1], clamp(G.t / G_RUN, 0, 1)) * (0.8 + rnd() * 0.4) * (G.t > G_RUN - 10 ? 0.65 : 1);   // 마지막 10초는 더 자주
  let c = pool.filter(a => a.st === 'norm' && !a.trap && (a.t > 2 || rushNow) && (a.place !== 'ski' || (a.x > GSEC.x0 + 5 && a.x < GSEC.x1 - 25)));
  if (!c.length) return;
  // 숨은 위험: 한 번에 한 명, 빛나는 사람이 적을 때만 섞어요 (1회차는 가끔, 2회차는 더 자주). 지금 화면 안 가운데 쪽 사람만
  const hidOn = pool.some(a => a.st === 'risky' && a.hid), glowing = pool.filter(a => a.st === 'risky' && !gHidNow(a)).length;
  if (!G.hidWant && !rushNow && G.t > 4 && rnd() < (G.run === 1 ? 0.3 : 0.5)) G.hidWant = true;   // 숨은 위험을 하나 넣고 싶어요 → 화면에 보이는 사람이 생길 때 넣어요
  if (G.hidWant && !rushNow && !hidOn && glowing <= 1) { const mid = c.filter(a => gVisible(a.x, a.z)); if (mid.length) { G.hidWant = false; gStartAct(mid[Math.floor(rnd() * mid.length)], true); return; } }
  const offs = c.filter(a => a.off); if (offs.length && rnd() < 0.35) c = offs;
  const vis = c.filter(a => gVisible(a.x, a.z)); if (vis.length && rnd() < 0.75) c = vis;
  gStartAct(c[Math.floor(rnd() * c.length)], false);
}
function gFlow(a, dt) { a.th += a.v / ringR(a.th) * dt; const p = ringPos(a.th); a.x = p[0] * a.e; a.z = p[1] * a.e; }
function gToFlow(a) { a.th = rinkTh(a.x, a.z); a.e = clamp(Math.hypot(a.x / RA, a.z / RB), 0.8, 1.2); }
function gExit(a) {   // 나가는 길: 스케이트장은 문으로, 스키장은 슬로프 옆(순찰 길 쪽)으로
  if (a.place === 'rink') return [{ x: 48, z: 17 }, { x: 58, z: 18.5 }, { x: 68, z: 18.5 }];
  return [{ x: a.x + 3, z: skiZc(a.x + 3) + SKI.W + 2 }, { x: a.x + 4, z: skiZc(a.x + 4) + SKI.W + G_SKIW + 14 }];
}
function gMove(a, dt) {
  const T = S.t || 0, sk = a.sk, ox = a.x, oz = a.z, W = SKI.W;
  let spd = 0, lean = 0;
  if (a.place === 'rink') {
    if (a.st === 'norm' || a.st === 'sorry') { a.e += ((a.e0 || 1) - a.e) * Math.min(1, dt * 0.8); a.v += ((a.st === 'sorry' ? 1.8 : a.vn || a.v) - a.v) * Math.min(1, dt * 2); gFlow(a, dt); spd = a.v; }
    else if (a.st === 'risky') {
      switch (a.act) {
        case 'fast': a.e = (a.e0 || 1) + 0.14 * Math.sin(a.t * 2 + a.ph); a.v = 11.5; gFlow(a, dt); spd = 15; lean = -0.3; break;
        case 'cross': a.e += a.de * dt; if (a.e > 1.45 || a.e < 0.5) a.de *= -1; { const p = ringPos(a.th); a.x = p[0] * a.e; a.z = p[1] * a.e; } spd = 9; break;
        case 'wrong': a.v = -3.8; gFlow(a, dt); spd = 4; break;
        case 'helmet': gFlow(a, dt); spd = a.v; break;
        case 'begin': a.ba += 9 / a.br * dt; a.x = BEGIN.x + Math.cos(a.ba) * a.br; a.z = BEGIN.z + Math.sin(a.ba) * a.br; spd = 14; lean = -0.35; break;
      }
    }
  } else {
    const carve = (k) => {   // S자로 내려가기 (구간 밖에서는 빨리 지나가요). 보통 사람은 간격을 두고, 끼어들지 않고, 슬로프 안에서만
      const far = a.x < GSEC.x0 - 12 || a.x > GSEC.x1 + 12 ? 2.2 : 1;
      let vk = a.v * k * far, A = a.A, lane = a.lane;
      for (const o of gSkiers()) {   // 앞사람이 있으면 앞지르지 않고 뒤따라가요
        if (o === a) continue; const ax = o.x - a.x, du = Math.abs((o.u !== undefined ? o.u : o.z - skiZc(o.x)) - a.u);
        if (ax > 0 && ax < 7 && du < 5) vk = Math.min(vk, Math.max(0.5, (o.vk || o.v || 2) * (ax < 4 ? 0.8 : 1)));
      }
      const kl = gKidsLead(); if (a.x > kl - 30 && a.x < kl + 6) { lane = a.u >= 0 ? 13 : -13; A = 2.5; }   // 어린이 강습 줄은 멀리 비켜 가요
      a.vk = vk; a.x += vk * dt; a.ph += a.cw * Math.max(0.5, k) * dt;
      const tu = clamp(lane + A * Math.sin(a.ph), -(W - 3), W - 3); a.u += clamp(tu - a.u, -7 * dt, 7 * dt);
      spd = vk; lean = -0.35 * Math.cos(a.ph);
    };
    if (a.st === 'norm' || a.st === 'sorry') {
      if (a.st === 'sorry' && (a.act === 'closed' || a.act === 'out') && Math.abs(a.u) > W - 4) { a.u -= Math.sign(a.u) * 5 * dt; a.x += 2 * dt; spd = 3; }   // 슬로프 안쪽으로 돌아와요
      else carve(a.st === 'sorry' ? 0.6 : 1);
      if (a.x > GSEC.x1 + 60 && (!gVisible(a.x, skiZc(a.x) + a.u) || a.x > GSEC.x1 + 260)) { gHide(a); a.back = 0.4 + rnd() * 1.5; return; }   // 아래로 다 내려가서 안 보이면 나가요
    } else if (a.st === 'risky') {
      switch (a.act) {
        case 'closed': a.u += clamp(-(W + 8) - a.u, -5 * dt, 5 * dt); a.x += a.v * 0.5 * dt; spd = 4; break;
        case 'skifast': a.x += 14 * dt; a.u += clamp(9 * Math.sin(a.t * 2.2 + a.ph) - a.u, -10 * dt, 10 * dt); spd = 18; lean = -0.45 * Math.cos(a.t * 2.2 + a.ph); break;
        case 'kids': a.x += 9 * dt; a.u += clamp(3 * Math.sin(a.t + a.ph) - a.u, -4 * dt, 4 * dt); spd = 16; lean = 0.2 * Math.sin(a.t * 3); break;
        case 'stop': a.u += clamp(a.su - a.u, -4 * dt, 4 * dt); if (Math.abs(a.u - a.su) < 0.5) sk.pivot.scale.set(sk.sc, sk.sc * 0.55, sk.sc); break;
        case 'glove': carve(0.5); break;
        case 'weave': a.x += a.v * 1.7 * dt; a.u += clamp(11 * Math.sin(a.t * 3.2 + a.ph) - a.u, -16 * dt, 16 * dt); spd = 16; lean = -0.5 * Math.cos(a.t * 3.2 + a.ph); break;   // 사람 사이를 지그재그로 빠르게
        case 'out': a.u += clamp((a.u >= 0 ? 1 : -1) * (W + 7) - a.u, -5 * dt, 5 * dt); a.x += a.v * 0.6 * dt; spd = 5; break;   // 슬로프 밖으로
      }
    }
    a.z = skiZc(a.x) + a.u;
  }
  if (a.st === 'off') return;
  if (['medic', 'outgo', 'leave', 'enter', 'wait'].includes(a.st)) {   // 길(wp)을 따라 들어오거나 나가요. 갑자기 생기거나 사라지지 않아요
    if (!a.wp) a.wp = gExit(a);
    const e = a.wp[0];
    if (e) {
      const dx = e.x - a.x, dz = e.z - a.z, d = Math.hypot(dx, dz), v = a.st === 'outgo' ? (a.medic && a.medic.st === 'escort' ? 3.2 : 1.2) : a.st === 'medic' ? 3 : a.st === 'enter' ? 3.5 : 5;
      if (a.st === 'medic' && a.t < 0.6) { /* 썰매에 눕히는 중 */ } else if (d > 0.5) { const m = Math.min(d, v * dt); a.x += dx / d * m; a.z += dz / d * m; } else a.wp.shift();
      if (a.place === 'ski') a.u = a.z - skiZc(a.x);
      spd = a.st === 'medic' ? 0 : v; if (d > 0.5) { const k = Math.min(1, dt * 4); a.mdx = lerp(a.mdx || 0, dx / d, k); a.mdz = lerp(a.mdz || 0, dz / d, k); const l = Math.hypot(a.mdx, a.mdz) || 1; a.mdx /= l; a.mdz /= l; }   // 방향은 부드럽게 바꿔요
    } else if (a.st === 'enter') { a.st = 'norm'; a.t = 0; a.wp = null; if (a.place === 'rink') { gToFlow(a); a.e0 = a.e; } }
    else if ((!gVisible(a.x, a.z) && !(a.medic && gVisible(a.medic.x, a.medic.z))) || Math.hypot(a.x - camera.position.x, a.z - camera.position.z) > 260) gHide(a);   // 다 나가서 보이지 않을 때만 없어져요
    else { a.wait = (a.wait || 0) + dt; const v = a.st === 'medic' ? 3 : 4; if (a.place === 'rink') { a.x += v * dt; a.mdx = 1; a.mdz = 0; } else { a.z += v * dt; a.u = a.z - skiZc(a.x); a.mdx = 0; a.mdz = 1; } spd = v; }   // 아직 보이면 계속 걸어서 멀어져요
  }
  sk.g.position.set(a.x, a.place === 'ski' ? skiY(a.x) : 0, a.z);
  const dx = a.x - ox, dz = a.z - oz; if (Math.hypot(dx, dz) > 0.002) a.h = Math.atan2(dz, dx);
  if (a.st === 'medic') a.h = Math.atan2(a.mdz || 0, a.mdx || 1) + Math.PI;   // 썰매 위에 누워서, 발이 앞쪽(끄는 사람 쪽)으로
  if (a.st !== 'frozen') setFace(sk, a.h || 0);
  if (a.st === 'fallen' || a.st === 'medic') {
    sk.pivot.rotation.x = Math.min(1.45, (a.ft = (a.ft || 0) + dt) * 7); sk.pivot.position.y = a.st === 'medic' ? 0.55 * G_SC : Math.max(0, Math.sin(Math.min(a.ft * 6, Math.PI))) * 0.9;
  } else if (a.st !== 'frozen') {
    animSkater(sk, spd, T, lean);
    if (a.st === 'risky' && a.act === 'helmet') { sk.hel.rotation.x = 0.55 + 0.3 * Math.sin(a.t * 9); sk.hel.rotation.z = 0.25 * Math.sin(a.t * 6); sk.hel.position.y = 1.92; sk.aR.rotation.x = -2.5 + 0.2 * Math.sin(a.t * 9); }
    if (a.st === 'risky' && a.act === 'glove') { const s2 = Math.sin(a.t * 40) * 0.18; sk.aL.rotation.x = -1.2 + s2; sk.aR.rotation.x = -1.2 - s2; }
    if (a.st === 'risky' && a.act === 'stop') sk.pivot.position.y = 0;
  }
  if (sk.lines.visible) sk.lines.children.forEach((b, i) => { b.scale.z = 0.7 + 0.3 * Math.sin(T * 20 + i * 2); });
}
function gSkiers() { return G.pool.ski.filter(o => o.st !== 'off'); }
function gKidsLead() { return KIDS.x0 + 12 + Math.min(G.t, 50) * 1.3; }
function gHide(a) {
  a.st = 'off'; a.sk.g.visible = false; a.wp = null; a.wait = 0; a.back = a.gone ? -1 : 3 + rnd() * 3;
  if (a.medic) { a.medic.st = 'off'; a.medic.sk.g.visible = false; a.medic.sled.visible = false; a.medic = null; }
  if (a.warn) a.warn.classList.remove('on');
}
// 들어오는 길: 스케이트장은 문 밖에서 걸어 들어오고, 스키장은 꼭대기(출발 지점)에서 내려와요
function gEnter(a) {
  if (a.place === 'rink') {
    gNormal(a, false); a.x = 66; a.z = 18.5; a.st = 'enter'; a.wp = [{ x: 58, z: 18.5 }, { x: 48, z: 17 }];
  } else {
    const x0 = GSEC.x0 - 120; if (gVisible(x0, skiZc(x0))) return false;   // 위쪽 출발 길이 보이면 기다려요 (툭 생기지 않게)
    gNormal(a, false); a.x = x0; a.u = a.lane + a.A * Math.sin(a.ph); a.z = skiZc(x0) + a.u;
  }
  a.sk.g.position.set(a.x, a.place === 'ski' ? skiY(a.x) : 0, a.z); return true;
}
function gStaff(dt) {   // 안전요원: 넘어진 사람은 구조 썰매에 눕혀 앞에서 끌고, 퇴장하는 사람은 옆에서 같이 걸어요
  for (const s of G.pool.staff) {
    if (s.st === 'off') continue;
    const a = s.to; if (!a || a.st === 'off') { s.st = 'off'; s.sk.g.visible = false; s.sled.visible = false; continue; }
    let dx = a.mdx, dz = a.mdz;
    if (s.st === 'go' || dx === undefined || (!dx && !dz)) { const e = gExit(a)[0]; dx = e.x - a.x; dz = e.z - a.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; }   // 나갈 쪽
    const esc = s.mode === 'escort', tx = esc ? a.x - dz * 1.9 : a.x + dx * 2.6 * G_SC * 0.8, tz = esc ? a.z + dx * 1.9 : a.z + dz * 2.6 * G_SC * 0.8;   // 끌 때는 앞, 데리고 나갈 때는 옆
    const gx = tx - s.x, gz = tz - s.z, d = Math.hypot(gx, gz); let face = Math.atan2(dz, dx), sp = 3;
    if (s.st === 'go') {
      if (d > 0.5) { s.x += gx / d * 7 * dt; s.z += gz / d * 7 * dt; face = Math.atan2(gz, gx); sp = 7; }
      else if (esc) { s.st = 'escort'; a.medic = s; }
      else { s.st = 'carry'; a.st = 'medic'; a.medic = s; a.wp = gExit(a); a.t = 0; a.mdx = dx; a.mdz = dz; }
    } else { s.x += clamp(gx, -8 * dt, 8 * dt); s.z += clamp(gz, -8 * dt, 8 * dt); }
    const gy = a.place === 'ski' ? skiY(s.x) : 0;
    s.sk.g.position.set(s.x, gy, s.z); setFace(s.sk, face); animSkater(s.sk, sp, S.t || 0);
    s.sk.cross.position.y = 3.7 + Math.sin((S.t || 0) * 3) * 0.15; s.sk.cross.rotation.y += dt * 1.5;
    s.sled.visible = a.st === 'medic';
    if (s.sled.visible) { s.sled.position.set(a.x - (a.mdx || 0) * 1.5, a.place === 'ski' ? skiY(a.x) : 0, a.z - (a.mdz || 0) * 1.5); s.sled.rotation.y = -Math.atan2(a.mdz || 0, a.mdx || 1); }
  }
}
function gOffPoint(p, dx, dz) {   // 화면 밖이 될 때까지 바깥쪽으로 물러난 자리
  const q = { x: p.x, z: p.z }; for (let k = 0; k < 40 && gVisible(q.x, q.z); k++) { q.x += dx * 6; q.z += dz * 6; } return q;
}
function gCallStaff(a, mode) {
  const s = G.pool.staff.find(x => x.st === 'off'); if (!s) { if (mode !== 'escort') a.st = 'medic'; return; }
  const e = gExit(a), p = gOffPoint(e[e.length - 1], a.place === 'rink' ? 1 : 0, a.place === 'rink' ? 0 : 1);   // 화면 밖(문 밖·슬로프 옆)에서 걸어와요
  s.st = 'go'; s.mode = mode || 'carry'; s.to = a; s.x = p.x; s.z = p.z; s.sk.g.visible = true; s.sled.visible = false;
}
function gStep(dt) {
  if (S.mode === 'guard') gSchedule(dt);
  camera.updateMatrixWorld();
  for (const a of G.pool[G.place]) {
    if (a.st === 'off') { if (a.back > 0 && a.use !== false) { a.back -= dt; if (a.back <= 0 && !gEnter(a)) a.back = 0.5; } continue; }
    a.t += dt;
    if (a.st === 'risky' && gP(a) > 1 && S.mode === 'guard') gAccident(a);
    else if (a.st === 'frozen' && a.red && !a.redDone && a.t > 0.6) { a.redDone = true; gRed(a); }
    else if (a.st === 'frozen' && a.t > 1.0) gThaw(a);
    else if (a.st === 'sorry' && a.t > 2.6) { a.st = 'norm'; a.t = 0; if (a.place === 'rink') a.v = 2.4 + rnd() * 1.8; }
    else if (a.st === 'fallen' && a.t > 1.1 && !a.called) { a.called = true; gCallStaff(a); }
    gMove(a, dt);
  }
  gStaff(dt);
  // 회차 끝
  if (S.mode === 'guard' && G.t >= G_RUN && !G.pool[G.place].some(a => a.st === 'risky')) {
    if (G.run === 1) { if (G.place === 'rink') gStartRun('rink', 2); else { S.mode = 'guardWait'; gFade(() => gStartRun('ski', 2)); } return; }
    G.sum[G.place] = { ok: G.ok - G.p0.ok, miss: G.miss - G.p0.miss, bad: G.bad - G.p0.bad, out: G.out - G.p0.out };
    $('guardLayer').classList.remove('on'); gTouchReset(); blip(880, 660, 0.2, 'triangle', 0.2);
    S.mode = 'guardWait'; setTimeout(() => { if (S.mode !== 'guardWait') return; if (G.place === 'rink') gStartRun('ski', 1); else gFade(gOutro); }, 1500);
  }
}
function gFade(fn) {   // 장소가 바뀔 때는 화면을 잠깐 하얗게 덮어요 (사람이 툭 생기지 않게)
  const f = $('g-fade'); f.classList.add('on');
  setTimeout(() => { if (!S.mode || !S.mode.startsWith('guard')) { f.classList.remove('on'); return; } fn(); setTimeout(() => f.classList.remove('on'), 120); }, 480);
}
function gAccident(a) {
  a.st = 'fallen'; a.t = 0; a.ft = 0; a.called = false; a.medicGo = false; a.sk.lines.visible = false;
  G.miss++; G.streak = 0; G.safe = Math.max(0, G.safe - 10); G.missed.push({ type: a.act, place: G.place });
  thud(0.6); gBub(a, '💥 쿵! 다쳤어요', 'bad', 2.2); gStreak(); gHud();
}
// 잡았을 때: 삐빅! + 얼음땡처럼 얼었다가 녹아요
function gCatch(a, cx, cy) {
  const early = gHidNow(a), lv = gLv(a), rt = Math.max(0, a.t);   // 얼리기 전에 몇 단계였는지 먼저 봐요
  a.st = 'frozen'; a.t = 0; a.sk.lines.visible = false; a.sk.ice.visible = true; a.sk.ice.scale.set(1, 1.55, 1); a.sk.ice.material.opacity = 0.6;
  // 12차: 일찍 잡을수록 점수 (👀 안 빛날 때 +20 · 🟡 +15 · 🟠 +10 · 🔴 +5) + 연속 덤 (최대 +5)
  const base = early ? 20 : [15, 10, 5][lv];
  G.ok++; G.streak++; const pts = base + Math.min(5, G.streak - 1); G.score += pts;
  G.rts.push(rt); if (early) G.early++;
  gWhistle(); setTimeout(() => sfxIce(), 120); gRipple(cx, cy, 'ok big'); gShake(); gPop(cx, cy - 40, '+' + pts, 'plus ' + (early ? 'e' : 'l' + lv)); gSnow(cx, cy);
  if (early) { gPop(cx, cy - 92, '👀 미리 알아챘어요!', 'early'); gSpark(cx, cy, 8, '✨'); }
  gBub(a, '<b>' + GT[a.act][0] + ' ' + GT[a.act][3] + '</b><span>🔔 ' + GT[a.act][2] + '</span>', 'ok', 2.4, true);
  if (a.off) {   // 늘 안 지키는 사람: 🟨 → 🟨🟨 → 🟥 퇴장
    a.cards = (a.cards || 0) + 1;
    if (a.cards >= 3) { a.red = true; a.redDone = false; }
    else gPop(cx, cy - 86, a.cards === 1 ? '🟨 경고' : '🟨🟨 마지막 경고', 'card');
  }
  gStreak(); gHud();
}
function gThaw(a) {
  a.sk.ice.visible = false; sfxCrack();
  if (a.red) { a.st = 'outgo'; a.t = 0; a.gone = true; a.wp = gExit(a); gCallStaff(a, 'escort'); return; }
  a.st = 'sorry'; a.t = 0; const sk = a.sk; sk.hel.rotation.set(0, 0, 0); sk.hel.position.y = 2.04; sk.pivot.scale.setScalar(sk.sc);
  if (a.place === 'ski') sk.handMat.color.setHex(0x3d6fe0); else sk.handMat.color.copy(sk.handC0);
  if (a.place === 'rink' && (a.act === 'cross' || a.act === 'begin')) { gToFlow(a); }
  if (a.place === 'rink') a.v = 1.8;
  gBub(a, '앗, 죄송해요!', 'sorry', 1.8);
}
function gRed(a) {
  G.out++; const c = $('g-red'); c.classList.remove('on'); void c.offsetWidth; c.classList.add('on'); setTimeout(() => c.classList.remove('on'), 1000);
  gSpark(innerWidth / 2, innerHeight * 0.4, 8, '✦');
  gLongWhistle(); gBub(a, '🟥 퇴장!', 'bad', 2);
  // 다른 사람들이 잠깐 박수
  const near = G.pool[G.place].filter(x => x !== a && x.st === 'norm').slice(0, 2); near.forEach((x, i) => setTimeout(() => gBub(x, '👏 와아!', 'sorry', 1.4), 300 + i * 250));
  gHud();
}
function gWhistle() { if (!AC) return; blip(2400, 2500, 0.09, 'square', 0.1); blip(2400, 2600, 0.12, 'square', 0.1, 0.13); }   // 삐빅!
function gLongWhistle() { if (!AC) return; blip(2400, 2500, 0.12, 'square', 0.1); blip(2500, 2350, 0.9, 'square', 0.1, 0.18); }   // 삐-익!
function sfxIce() { blip(2600, 3400, 0.18, 'triangle', 0.16); blip(3400, 2900, 0.25, 'sine', 0.1, 0.05); }   // 쨍
function sfxCrack() { blip(900, 300, 0.12, 'sawtooth', 0.06); }
function gShake() { const c = canvas; c.classList.remove('gshake'); void c.offsetWidth; c.classList.add('gshake'); }
function gPop(x, y, t, k) { const e = document.createElement('div'); e.className = 'gpop ' + (k || ''); e.textContent = t; e.style.left = x + 'px'; e.style.top = y + 'px'; document.body.appendChild(e); setTimeout(() => e.remove(), 1100); }
function gSnow(x, y) { for (let i = 0; i < 5; i++) { const e = document.createElement('div'); e.className = 'gsnow'; e.textContent = '❄'; const a = i / 5 * 6.283; e.style.left = x + 'px'; e.style.top = y + 'px'; e.style.setProperty('--dx', (Math.cos(a) * 46).toFixed(0) + 'px'); e.style.setProperty('--dy', (Math.sin(a) * 46).toFixed(0) + 'px'); document.body.appendChild(e); setTimeout(() => e.remove(), 800); } }
function gStreak() {   // 연속으로 잡으면 화면 가운데에 커다란 글자가 튀어나와요 (네모 칸 없이)
  const n = G.streak; if (n < 2) return;
  document.querySelectorAll('.gcombo').forEach(e => e.remove());
  const e = document.createElement('div'); e.className = 'gcombo';
  e.textContent = n + '연속!';
  e.style.color = ['#ffffff', '#ffe14d', '#ffa21e', '#ff4d3d'][Math.min(3, n - 2)]; e.style.fontSize = Math.min(64, 36 + n * 6) + 'px';
  document.body.appendChild(e); setTimeout(() => e.remove(), 1000);
  const r = e.getBoundingClientRect(), cx = r.left + r.width / 2 || innerWidth / 2, cy = r.top + r.height / 2 || innerHeight * 0.28;
  gSpark(cx, cy, Math.min(10, 4 + n), n >= 4 ? '⭐' : '✦');
}
function gSpark(x, y, k, ch) { for (let i = 0; i < k; i++) { const e = document.createElement('div'); e.className = 'gsnow spark'; e.textContent = ch; const a = i / k * 6.283 + 0.3, r = 70 + (i % 2) * 30; e.style.left = x + 'px'; e.style.top = y + 'px'; e.style.setProperty('--dx', (Math.cos(a) * r).toFixed(0) + 'px'); e.style.setProperty('--dy', (Math.sin(a) * r * 0.6).toFixed(0) + 'px'); document.body.appendChild(e); setTimeout(() => e.remove(), 800); } }
const gV = new THREE.Vector3();
function gScreen(x, z, k) { gV.set(x, (G.place === 'ski' ? skiY(x) : 0) + 1.3 * k, z).project(camera); return { x: gV.x * 0.5 + 0.5, y: -gV.y * 0.5 + 0.5, ok: gV.z < 1 }; }
function gTapAt(cx, cy) {
  if (S.mode !== 'guard') return;
  camera.updateMatrixWorld();
  const w = innerWidth, h = innerHeight, scr = (x, z) => { const p = gScreen(x, z, G_SC); return p.ok ? Math.hypot(p.x * w - cx, p.y * h - cy) : 1e9; };
  const pool = G.pool[G.place];
  let best = null, bd = 1e9;
  for (const a of pool) { if (a.st !== 'risky') continue; const d = scr(a.x, a.z); if (d < G_R * 1.25 && d < bd) { bd = d; best = a; } }
  if (best) { gCatch(best, cx, cy); return; }
  for (const a of pool) { if (!['fallen', 'medic', 'frozen', 'sorry', 'outgo'].includes(a.st)) continue; if (scr(a.x, a.z) < G_R * 0.8) { if (a.st === 'fallen') gBub(a, '⏰ 늦었어요', 'no', 1.2); gRipple(cx, cy, ''); return; } }
  const safe = G.place === 'rink'
    ? [...ringNPCs.filter(n => n.sk.g.visible), ...beginners.filter(b => b.sk.g.visible), ...gateNPCs, ...pool.filter(a => a.st === 'norm')]
    : [...skiKids.filter(n => n.fade > 0.5), ...pool.filter(a => a.st === 'norm')];
  let sb = null; bd = 1e9;
  for (const n of safe) { const d = scr(n.x, n.z); if (d < G_R && d < bd) { bd = d; sb = n; } }
  if (sb) { G.bad++; G.streak = 0; G.score = Math.max(0, G.score - 5); blip(160, 120, 0.3, 'square', 0.12); gBub(sb, '🙂 괜찮은 친구예요', 'no', 1.6); gPop(cx, cy - 40, '−5', 'minus'); gRipple(cx, cy, 'no'); gStreak(); gHud(); return; }
  gRipple(cx, cy, '');
}
// 손가락으로 움직이기 (지도 앱처럼): 한 손가락 밀기 = 옮겨 가기, 두 손가락 벌리기·오므리기 = 가까이·멀리,
// 두 손가락 돌리기 = 화면 돌리기, 톡 누르기 = 사람 잡기
const GC = { tx: 0, tz: 4, yaw: Math.PI / 2, pitch: 0.82, dist: 30, tilt: 0 };   // 보는 곳(tx,tz), 도는 각도, 내려다보는 각도, 거리
const GC_DMIN = 11, GC_DMAX = 62, G_TAPMOVE = 12;   // 내려다보는 각도는 29°~83°
function gCamReset(place, run) {
  if (place === 'rink') Object.assign(GC, { tx: 0, tz: 12, yaw: Math.PI / 2, dist: 28 });
  else { const x = (GSEC.x0 + GSEC.x1) / 2; Object.assign(GC, { tx: x, tz: skiZc(x) + 2, yaw: Math.PI / 2 + 0.15, dist: 30 }); }
  GC.tilt = 0;
  G.place = place; gCamClamp();
}
function gCamClamp() {
  GC.dist = clamp(GC.dist, GC_DMIN, GC_DMAX); const base = lerp(0.62, 1.25, (GC.dist - GC_DMIN) / (GC_DMAX - GC_DMIN));   // 가까이 가면 조금 눕고, 멀리 가면 더 내려다봐요
  GC.tilt = clamp(GC.tilt || 0, 0.5 - base, 1.45 - base); GC.pitch = base + GC.tilt;   // 두 손가락을 아래로 밀면 위에서 내려다봐요 (거의 탑뷰까지, 얼음 밑은 안 돼요)
  if (G.place === 'rink') { GC.tx = clamp(GC.tx, -50, 50); GC.tz = clamp(GC.tz, -28, 28); }
  else { GC.tx = clamp(GC.tx, GSEC.x0, GSEC.x1); const zc = skiZc(GC.tx); GC.tz = clamp(GC.tz, zc - SKI.W - 2, zc + SKI.W + 2); }   // 지켜보는 구간 밖으로는 못 가요
}
const gT = { pts: new Map(), multi: false, moved: false, x0: 0, y0: 0, d0: 0, a0: 0, my0: 0, dy: [0, 0] };
function gTouchReset() { gT.pts.clear(); gT.multi = false; gT.moved = false; }
function gTwo() { const [a, b] = [...gT.pts.values()]; return { d: Math.hypot(b.x - a.x, b.y - a.y), a: Math.atan2(b.y - a.y, b.x - a.x), my: (a.y + b.y) / 2 }; }
{
  const L = $('guardLayer');
  L.addEventListener('pointerdown', e => {
    e.preventDefault(); if (S.mode !== 'guard') return;
    try { L.setPointerCapture(e.pointerId); } catch (_) { }
    gT.pts.set(e.pointerId, { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY });
    if (gT.pts.size === 1) { gT.multi = false; gT.moved = false; gT.x0 = e.clientX; gT.y0 = e.clientY; }
    else { gT.multi = true; const t = gTwo(); gT.d0 = t.d; gT.a0 = t.a; gT.my0 = t.my; }
  });
  L.addEventListener('pointermove', e => {
    const p = gT.pts.get(e.pointerId); if (!p || S.mode !== 'guard') return;
    p.x = e.clientX; p.y = e.clientY;
    if (gT.pts.size >= 2) {   // 두 손가락: 벌리기·오므리기, 돌리기, 같이 위아래로 밀면 기울기
      const t = gTwo();
      if (gT.d0 > 10 && t.d > 10) GC.dist *= gT.d0 / t.d;
      { let dA = Math.abs(t.a - gT.a0); if (dA > Math.PI) dA = 6.2832 - dA; if (Math.abs(t.d - gT.d0) < 5 && dA < 0.06) GC.tilt = (GC.tilt || 0) + (t.my - gT.my0) * 0.008; }   // 두 손가락을 같이 위아래로 밀면 기울기
      let da = t.a - gT.a0; if (da > Math.PI) da -= 6.2832; if (da < -Math.PI) da += 6.2832; GC.yaw -= da;
      gT.d0 = t.d; gT.a0 = t.a; gT.my0 = t.my; gCamClamp();
    } else if (!gT.multi) {   // 한 손가락: 손가락을 따라 화면이 미끄러지듯 옮겨 가요
      if (!gT.moved && Math.hypot(p.x - gT.x0, p.y - gT.y0) > G_TAPMOVE) { gT.moved = true; p.lx = p.x; p.ly = p.y; }
      if (gT.moved) {
        const k = GC.dist * Math.tan(camera.fov * Math.PI / 360) * 2 / innerHeight, dx = (p.x - p.lx) * k, dy = (p.y - p.ly) * k / Math.max(0.45, Math.sin(GC.pitch));
        const fx = -Math.cos(GC.yaw), fz = -Math.sin(GC.yaw), rx = -fz, rz = fx;   // 앞쪽·오른쪽 (땅 위)
        GC.tx -= rx * dx - fx * dy; GC.tz -= rz * dx - fz * dy; gCamClamp();
      }
    }
    p.lx = p.x; p.ly = p.y;
  });
  const up = e => {
    const p = gT.pts.get(e.pointerId); if (!p) return;
    gT.pts.delete(e.pointerId);
    if (!gT.multi && !gT.moved && S.mode === 'guard') gTapAt(gT.x0, gT.y0);   // 조금만 움직였으면 누르기로 쳐요
    if (gT.pts.size === 1) { const q = [...gT.pts.values()][0]; q.lx = q.x; q.ly = q.y; }   // 두 손가락 중 하나만 떼도 누르기는 아니에요
    if (!gT.pts.size) { gT.multi = false; gT.moved = false; }
  };
  L.addEventListener('pointerup', up); L.addEventListener('pointercancel', e => { gT.pts.delete(e.pointerId); if (!gT.pts.size) gT.multi = false; });
  L.addEventListener('wheel', e => { e.preventDefault(); if (S.mode !== 'guard') return; GC.dist *= e.deltaY > 0 ? 1.12 : 1 / 1.12; gCamClamp(); }, { passive: false });
  L.addEventListener('contextmenu', e => e.preventDefault());
}
function gRipple(x, y, k) { const r = document.createElement('div'); r.className = 'gripple ' + k; r.style.left = x + 'px'; r.style.top = y + 'px'; document.body.appendChild(r); setTimeout(() => r.remove(), 650); }
function gBub(obj, text, kind, ttl, html) {
  G.bubs = G.bubs.filter(b => { if (b.o === obj) { b.el.remove(); return false; } return true; });
  const el = document.createElement('div'); el.className = 'gbub ' + kind; if (html) el.innerHTML = text; else el.textContent = text; $('gbubs').appendChild(el);
  G.bubs.push({ el, o: obj, ttl });
}
function gWarnTick() {   // 위험한 사람: 몸이 빛나고 머리 위에 ⚠ (노랑 → 주황 → 빨강)
  const w = innerWidth, h = innerHeight, T = performance.now() / 1000;
  for (const a of (G.pool && G.pool[G.place]) || []) {
    const on = a.st === 'risky' && S.mode === 'guard' && !gHidNow(a);   // 숨은 위험은 주황이 될 때까지 안 빛나요
    a.sk.glow.visible = on;
    if (!on) { if (a.warn) a.warn.classList.remove('on'); continue; }
    const lv = gLv(a);
    a.sk.glow.material.color.setHex(WARN_COL[lv]); a.sk.glow.material.opacity = 0.28 + 0.22 * (0.5 + 0.5 * Math.sin(T * (6 + lv * 5)));
    if (!a.warn) { a.warn = document.createElement('div'); a.warn.className = 'gwarn'; a.warn.textContent = '⚠'; $('gbubs').appendChild(a.warn); }
    gV.set(a.x, (G.place === 'ski' ? skiY(a.x) : 0) + 3.3 * G_SC, a.z).project(camera);
    const vis = gV.z < 1 && Math.abs(gV.x) < 1.05 && Math.abs(gV.y) < 1.05;
    a.warn.className = 'gwarn l' + lv + (vis ? ' on' : '');
    a.warn.style.left = ((gV.x * 0.5 + 0.5) * w).toFixed(0) + 'px'; a.warn.style.top = ((-gV.y * 0.5 + 0.5) * h).toFixed(0) + 'px';
  }
}
function gBubTick(real) {
  gWarnTick();
  camera.updateMatrixWorld();
  const w = innerWidth, h = innerHeight;
  G.bubs = G.bubs.filter(b => {
    b.ttl -= real; if (b.ttl <= 0) { b.el.remove(); return false; }
    gV.set(b.o.x, (G.place === 'ski' ? skiY(b.o.x) : 0) + 2.9 * G_SC, b.o.z).project(camera);
    if (gV.z > 1) { b.el.style.opacity = 0; return true; }
    b.el.style.left = clamp((gV.x * 0.5 + 0.5) * w, 110, w - 110).toFixed(0) + 'px'; b.el.style.top = clamp((-gV.y * 0.5 + 0.5) * h, 80, h - 20).toFixed(0) + 'px';
    b.el.style.opacity = b.ttl < 0.3 ? (b.ttl / 0.3).toFixed(2) : 1; return true;
  });
  // 화면 밖에서 위험한 순간: 화면 끝에 ❗
  const off = G.pool[G.place].filter(a => a.st === 'risky' && !gVisible(a.x, a.z)), xs = document.querySelectorAll('.gx');
  xs.forEach((e, i) => {
    const a = off[i]; if (!a || S.mode !== 'guard') { e.classList.remove('on'); return; }
    gV.set(a.x, 1, a.z).applyMatrix4(camera.matrixWorldInverse); const right = gV.x > 0;
    e.textContent = right ? '❗▶' : '◀❗'; e.style.left = right ? '' : '8px'; e.style.right = right ? '8px' : ''; e.style.top = (26 + i * 12) + '%'; e.classList.add('on');
  });
}
function gHud() {
  $('g-ok').textContent = G.ok; $('g-miss').textContent = G.miss; $('g-out').textContent = G.out; $('g-score').textContent = G.score;
  $('g-place').textContent = GD[G.place].ic + ' ' + GD[G.place].name + ' ' + G.run + '회차';
  const s = $('g-safe').querySelector('.bar i'); s.style.width = G.safe + '%'; s.style.background = G.safe > 60 ? '#36c46d' : G.safe > 30 ? '#ffb21e' : '#ff5a5a';
}
// 카메라: 보는 곳(GC)을 비스듬히 내려다봐요. 바로 위(탑뷰)는 아니에요
function gCamera() {
  const portrait = camera.aspect < 1, gy = G.place === 'ski' ? skiY(GC.tx) : 0, h = GC.dist * Math.cos(GC.pitch);
  camera.position.set(GC.tx + Math.cos(GC.yaw) * h, gy + GC.dist * Math.sin(GC.pitch), GC.tz + Math.sin(GC.yaw) * h);
  if (G.place === 'ski') { const gy2 = skiY(camera.position.x); if (camera.position.y < gy2 + 3) camera.position.y = gy2 + 3; }   // 눈 밑으로는 안 가요
  camera.lookAt(GC.tx, gy, GC.tz); camera.fov = portrait ? 62 : 46; camera.updateProjectionMatrix();
}
function guardTick(real) {
  const dt = real;
  S.time += dt;
  if (G.place === 'rink') updNPCsRink(dt);
  else {
    P.x = GC.tx; updNPCsSki(dt);
    skiNPCs.forEach(n => { if (n.kind !== 'kid') n.sk.g.visible = false; });
    const lead = gKidsLead(), T = S.t || 0;   // 어린이 강습: 강사를 따라 한 줄로 S자를 그리며 천천히 내려와요
    skiKids.forEach((n, j) => {
      if (n.use === false) { n.sk.g.visible = false; n.fade = 0; n.on = false; return; }
      n.x = lead - j * 3.6; const k = 0.16, u = 6 * Math.sin(k * n.x); n.z = skiZc(n.x) + u; n.fade = 1; n.on = true;
      n.sk.g.position.set(n.x, skiY(n.x), n.z); n.sk.pivot.scale.setScalar(n.sk.sc); n.sk.g.visible = true;
      setFace(n.sk, Math.atan2(6 * k * Math.cos(k * n.x) + skiDz(n.x), 1)); animSkater(n.sk, 2.5, T, -0.25 * Math.cos(k * n.x));
    });
  }
  if (S.mode === 'guard') {
    const left = Math.max(0, Math.ceil(G_RUN - G.t)); $('g-sec').textContent = left; $('g-time').classList.toggle('end', left <= 10);
    $('g-bar').firstElementChild.style.width = (100 * Math.max(0, 1 - G.t / G_RUN)).toFixed(1) + '%';
    if (left <= 10 && left > 0 && left !== G.tick) { G.tick = left; blip(1300, 1300, 0.05, 'square', 0.07); }   // 째깍
    if (G.hintT > 0) { G.hintT -= dt; if (G.hintT <= 0) $('g-hint').classList.remove('on'); }
  }
  if (S.mode === 'guardOutro') gOutroTick(real); else gCamera();
  gStep(dt); gBubTick(real); bgmTick(real);
}
// 끝 장면: 모두 규칙을 지키는 날 (8초, 누를 것 없음)
function gOutro() {
  setLevel('rink'); gPool(); G.place = 'rink'; G.run = 1; S.run = 1; setAfternoon(false); gRinkCrowd(true); gWalkway.visible = true;
  gScale([...ringNPCs, ...beginners, ...gateNPCs].map(n => n.sk).concat(friends.map(f => f.sk)));
  player.g.visible = false; rinkFlagPool.forEach(f => { f.g.visible = false; }); rinkFinLine.visible = false; friends.forEach(f => { f.sk.g.visible = false; });
  G.pool.rink.forEach((a, i) => { a.gone = false; a.off = false; gNormal(a, true, i); a.sk.cap.visible = false; });
  S.mode = 'guardOutro'; G.ot = 0; $('ghud').classList.add('hidden');
  const cap = $('scene-cap'); cap.innerHTML = '모두 규칙을 지키는 날이에요'; cap.classList.add('on');
  [1.6, 3.4, 5.2].forEach((t, i) => setTimeout(() => { if (S.mode === 'guardOutro') gBub(G.pool.rink[i * 3], ['고마워요!', '오늘 정말 안전해요!', '안전요원님 최고!'][i], 'sorry', 2.2); }, t * 1000));
}
function gOutroTick(real) {
  G.ot += real; const a = 2.15 + G.ot * 0.12;
  camera.position.set(-6 + Math.cos(a) * 52, 18, 6 + Math.sin(a) * 40); camera.lookAt(0, 0, 0); camera.fov = 60; camera.updateProjectionMatrix();
  if (G.ot > 8) { $('scene-cap').classList.remove('on'); gEnd(); }
}
function gEnd() {
  S.mode = 'guardEnd'; G.bubs.forEach(b => b.el.remove()); G.bubs = [];
  endingsSeen.add('guard_done'); try { localStorage.setItem('rink_endings', JSON.stringify([...endingsSeen])); } catch (e) { }
  const tot = G.ok + G.miss, rate = tot ? G.ok / tot : 1, md = rate >= 0.8 ? ['🥇', '최고의 안전요원', 'gold'] : rate >= 0.6 ? ['🥈', '듬직한 안전요원', 'ok'] : ['🥉', '새내기 안전요원', 'ok'];
  $('ge-medal').className = md[2]; $('ge-medal').innerHTML = '<b>' + md[0] + '</b><span>' + md[1] + '</span>';
  $('ge-ok').textContent = G.ok + '번'; $('ge-miss').textContent = G.miss + '번'; $('ge-out').textContent = G.out + '명'; $('ge-score').textContent = G.score;
  $('ge-parts').innerHTML = ['rink', 'ski'].map(p => { const s = G.sum[p] || { ok: 0, miss: 0, bad: 0, out: 0 }; return '<div>' + GD[p].ic + ' ' + GD[p].name + ' <span>🔔 ' + s.ok + '</span><span>💥 ' + s.miss + '</span><span>🟥 ' + s.out + '</span><span>❌ ' + s.bad + '</span></div>'; }).join('');
  $('ge-body').innerHTML = '안전요원 혼자서는 다 못 막아요.<br>내가 지키면 모두가 안전해요.';
  $('res-confetti2').classList.toggle('on', md[2] === 'gold');
  G.revI = 0; gReview();
  { const rt = G.rts.length ? Math.round(G.rts.reduce((x, y) => x + y, 0) / G.rts.length * 100) / 100 : 99;   // 평균 잡는 시간 (같은 점수면 빠른 친구가 앞)
    const rec = { sc: Math.round(G.score), r: rt, s: Math.round(G.score), sr: rt }; postRec(3, rec); }   // 13차: 안전요원은 잘못 눌러도 안전왕에 올라가요 (−5점이 이미 깎여요)
  show('scr-gend'); blip(660, 990, 0.15, 'triangle', 0.2); blip(990, 1320, 0.2, 'triangle', 0.18, 0.12);
}
function gBat(w) { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c <= 11171 && c % 28 !== 0; }   // 받침이 있는 말인지
function gReview() {   // 놓친 사람 다시 보기: 한 사람씩
  const box = $('ge-rev'), L = G.missed;
  if (!L.length) { box.innerHTML = '<div class="none">👏 놓친 사람이 없어요</div>'; return; }
  const m = L[G.revI], k = GT[m.type];
  box.innerHTML = '<div class="hd">놓친 사람 다시 보기 <em>' + (G.revI + 1) + ' / ' + L.length + '</em></div>' +
    '<div class="card1"><b>' + k[0] + '</b><div><span class="pl">' + GD[m.place].ic + ' ' + GD[m.place].name + '</span><span class="tx">이 사람은 ' + k[3] + (gBat(k[3]) ? '이었어요.' : '였어요.') + '</span><span class="tip">' + k[2] + '</span></div></div>' +
    (L.length > 1 ? '<button id="ge-next">' + (G.revI + 1 < L.length ? '다음 사람 ▶' : '처음으로 ↺') + '</button>' : '');
  const nb = $('ge-next'); if (nb) nb.addEventListener('click', () => { G.revI = (G.revI + 1) % L.length; gReview(); });
}
$('ge-again').addEventListener('click', enterGuard);
$('ge-final').addEventListener('click', () => { hide('scr-gend'); showFinal(); });
$('ge-title').addEventListener('click', () => location.reload());
$('btn-guard0').addEventListener('click', () => { if (!$('btn-guard0').disabled) enterGuard(); });
$('btn-guard').addEventListener('click', enterGuard);
// 첫 화면 단계 단추: 마친 단계 다음 단계만 열려요. 폰에 기억해서 링크를 다시 열어도 그대로예요
function titleLocks() {
  const solo = true;   // 13차: 반으로 들어가도 세 단계가 처음부터 다 열려요 (HN 12/22 수업 중 요청)
  const rinkDone = solo || ['safe', 'bumpy'].some(k => endingsSeen.has(k)), skiDone = solo || ['ski_safe', 'ski_bumpy'].some(k => endingsSeen.has(k)), guardDone = endingsSeen.has('guard_done');
  const set = (id, open, lockNote, next) => { const b = $(id); b.disabled = !open; b.classList.toggle('locked', !open); b.classList.toggle('next', open && next); const n = b.querySelector('.lk'); if (n) n.textContent = open ? '' : '🔒 ' + lockNote; };
  set('btn-story', true, '', !rinkDone);
  set('btn-ski0', rinkDone, '스케이트장을 마치면 열려요', rinkDone && !skiDone);
  set('btn-guard0', skiDone, '스키장을 마치면 열려요', skiDone && !guardDone);
}
titleLocks();

// ---------- 반 순위판: 반 코드 · 번호 · 별명 (이름은 저장하지 않아요) ----------
const DBU = 'https://ssing-winter-game-default-rtdb.asia-southeast1.firebasedatabase.app/c/';
const CODE_RE = /^[A-HJ-NP-Z2-9]{4}$/;
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } };
const CL = { on: false, code: '', num: 0, nick: '', dev: lsGet('ssw_dev') };
if (!/^[a-z0-9]{6}$/.test(CL.dev || '')) { CL.dev = Array.from({ length: 6 }, () => 'abcdefghijkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 32)]).join(''); lsSet('ssw_dev', CL.dev); }
try { const sv = JSON.parse(lsGet('ssw_class') || 'null'); if (sv && CODE_RE.test(sv.code) && sv.num >= 1 && sv.num <= 40) { CL.code = sv.code; CL.num = sv.num; CL.nick = sv.nick || ''; } } catch (e) { }
const cleanNick = v => Array.from(String(v || '').replace(/[<>&"'\\/\u0000-\u001f]/g, '').trim()).slice(0, 6).join('');
let entCur = 'ent-home';
function entShow(id) {
  entCur = id; document.querySelectorAll('#st-card .ent').forEach(e => { e.hidden = e.id !== id; });
  $('st-card').classList.toggle('wide', id === 'ent-num');
  if (id === 'ent-stages') { $('who-t').textContent = CL.on ? '🏫 ' + CL.num + '번' + (CL.nick ? ' ' + CL.nick : '') : '🎿 혼자 연습 중'; titleLocks(); }
}
async function classExists(code) {
  const [r, c] = await Promise.all([fetch(DBU + code + '/meta.json', { cache: 'no-store' }), fetch(DBU + code + '/cfg/n.json', { cache: 'no-store' }).catch(() => null)]);
  if (!r.ok) throw new Error('net');
  let n = 35; try { const v = c && c.ok ? await c.json() : null; if (Number.isInteger(v) && v >= 1 && v <= 40) n = v; } catch (e) { }
  numMax(n);   // 선생님이 정한 우리 반 인원만큼 번호 단추를 보여요 (안 정했으면 35)
  return !!(await r.json());
}
function numMax(n) { document.querySelectorAll('#num-grid button').forEach((b, i) => { b.hidden = i >= n; }); }
async function tryCode(code, fromQR) {
  code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const msg = $('code-msg');
  if (!CODE_RE.test(code)) { msg.textContent = '글자 4개를 다시 봐 주세요'; return; }
  msg.textContent = '반을 찾는 중…'; msg.style.color = '#5b86a8';
  const at = fromQR ? 'ent-wait' : 'ent-code';
  try {
    if (!(await classExists(code))) { if (entCur !== at) return; msg.style.color = ''; msg.textContent = '없는 반이에요. 글자를 다시 봐 주세요'; if (fromQR) entShow('ent-code'); return; }
  } catch (e) { if (entCur !== at) return; msg.style.color = ''; msg.textContent = '인터넷 연결을 확인해 주세요'; if (fromQR) entShow('ent-code'); return; }
  if (entCur !== at) return;   // 그사이 혼자 연습하기나 뒤로를 눌렀으면 번호판으로 가지 않아요
  msg.textContent = ''; msg.style.color = '';
  if (code !== CL.code) { CL.num = 0; CL.nick = ''; }
  CL.code = code; entShow('ent-num');
}
(function buildNums() {
  const g = $('num-grid');
  for (let n = 1; n <= 40; n++) { const b = document.createElement('button'); b.textContent = n; b.addEventListener('click', () => { const same = n === CL.num; CL.num = n; if (!same) CL.nick = ''; $('nick-num').textContent = n + '번'; $('nick-in').value = CL.nick; $('nick-in').placeholder = n + '번'; entShow('ent-nick'); }); g.appendChild(b); }
})();
$('ent-class').addEventListener('click', () => { $('code-msg').textContent = ''; $('code-in').value = CL.code || ''; entShow('ent-code'); });
const goSolo = () => { CL.on = false; entShow('ent-stages'); };
$('ent-solo').addEventListener('click', goSolo);
$('num-solo').addEventListener('click', goSolo);   // 12차: 번호판에서도 바로 혼자 연습하기
$('code-go').addEventListener('click', () => tryCode($('code-in').value));
$('code-in').addEventListener('keydown', e => { if (e.key === 'Enter') tryCode($('code-in').value); });
$('nick-go').addEventListener('click', () => {
  CL.nick = cleanNick($('nick-in').value); CL.on = true;
  lsSet('ssw_class', JSON.stringify({ code: CL.code, num: CL.num, nick: CL.nick })); entShow('ent-stages');
});
document.querySelectorAll('#st-card .eback').forEach(b => b.addEventListener('click', () => entShow(b.dataset.to)));
$('who-chg').addEventListener('click', () => entShow('ent-home'));
let recNoteT = 0;
function recNote(msg) { const e = $('recNote'); e.textContent = msg; e.classList.add('on'); clearTimeout(recNoteT); recNoteT = setTimeout(() => e.classList.remove('on'), 3200); }
// 한 판 기록을 반 순위판에 보내요. 이 폰의 가장 좋은 기록보다 나아졌을 때만 바꾸고, 끝나면 우리 반에서 내 순위를 보여 줘요
const STN = [null, '스케이트장', '스키장', '안전요원'];
async function postRec(stage, rec) {
  const box = $(stage === 3 ? 'ge-myrank' : 'res-myrank'); if (box) { box.innerHTML = ''; box.classList.remove('on'); }
  if (!CL.on || !CL.code || !CL.num) return;
  const url = DBU + CL.code + '/p/' + CL.num + '/' + CL.dev + '.json';
  try {
    const r0 = await fetch(url, { cache: 'no-store' }); if (!r0.ok) throw new Error('net');
    const cur = (await r0.json()) || {}, key = 's' + stage, old = cur[key] || null;
    let nw = old ? Object.assign({}, old) : null, better = false;
    if (stage === 3) {
      const up = (v, r, ov, or) => ov === undefined || v > ov || (v === ov && r < (or === undefined ? 99 : or));   // 같은 점수면 더 빨리 잡은 쪽
      if (!old || up(rec.sc, rec.r, old.sc, old.r)) { nw = Object.assign(nw || {}, { sc: rec.sc, r: rec.r }); better = true; }
      if (rec.s !== undefined && up(rec.s, rec.sr, nw.s, nw.sr)) { nw.s = rec.s; nw.sr = rec.sr; better = true; }
    } else {
      if (!old || old.b === undefined || rec.b < old.b) { nw = Object.assign(nw || {}, { b: rec.b, f: rec.f, m: rec.m }); better = true; }
      if (rec.s !== undefined && (nw.s === undefined || rec.s < nw.s)) { nw.s = rec.s; better = true; }
    }
    if (better || cur.nk !== CL.nick) {
      const body = Object.assign({}, cur, { nk: CL.nick, at: { '.sv': 'timestamp' } }); body[key] = nw;
      const r = await fetch(url, { method: 'PUT', body: JSON.stringify(body) });
      if (!r.ok) throw new Error('save');
      if (better) recNote(rec.s !== undefined ? '🛡 안전왕 기록! 반 순위판에 올렸어요' : '🏆 새 기록! 반 순위판에 올렸어요');
    }
    showMyRank(stage, rec.s !== undefined, box);
  } catch (e) { recNote('📶 인터넷이 안 돼서 기록을 못 보냈어요'); }
}
// 우리 반 모두의 기록을 번호별로 모아서 내 자리를 세요 (같은 기록이면 같은 등수)
async function showMyRank(stage, safe, box) {
  if (!box) return;
  const r = await fetch(DBU + CL.code + '/p.json', { cache: 'no-store' }); if (!r.ok) return;
  const all = (await r.json()) || {}, k = 's' + stage, best = {};
  Object.entries(all).forEach(([n, devs]) => Object.values(devs || {}).forEach(d => {
    const x = d && d[k]; if (!x) return; const c = best[n] || (best[n] = {});
    if (stage === 3) {   // 같은 점수면 평균 잡는 시간이 짧은 쪽이 앞
      const up = (v, r, ov, or) => ov === undefined || v > ov || (v === ov && r < or);
      if (typeof x.sc === 'number' && up(x.sc, x.r ?? 99, c.b, c.br)) { c.b = x.sc; c.br = x.r ?? 99; }
      if (typeof x.s === 'number' && up(x.s, x.sr ?? 99, c.s, c.sr)) { c.s = x.s; c.sr = x.sr ?? 99; }
    }
    else { if (typeof x.b === 'number' && (c.b === undefined || x.b < c.b)) c.b = x.b; if (typeof x.s === 'number' && (c.s === undefined || x.s < c.s)) c.s = x.s; }
  }));
  if (stage === 3) safe = true;   // 안전요원은 모두 안전왕 순위 (가장 높은 점수)
  const f = stage === 3 ? 'b' : safe ? 's' : 'b', fr = stage === 3 ? 'br' : safe ? 'sr' : 'br', me = best[CL.num], mine = me && me[f]; if (mine === undefined) return;
  const cs = Object.values(best).filter(c => c[f] !== undefined), vals = cs.map(c => c[f]);
  const rank = 1 + cs.filter(c => stage === 3 ? (c[f] > mine || (c[f] === mine && c[fr] < me[fr])) : c[f] < mine).length;
  const tip = stage === 3 ? '잘못 누르지 않고 끝내면 🛡 안전왕에 올라가요' : '안 넘어지고 깃발을 다 모으면 🛡 안전왕에 올라가요';
  box.innerHTML = '<b>🏫 우리 반 ' + STN[stage] + (safe ? ' 🛡 안전왕 ' : ' ⚡ 기록 순위 ') + '<em>' + rank + '등</em> / ' + vals.length + '명</b>' + (safe ? '' : '<small>' + tip + '</small>');
  box.classList.add('on');
}
(function entStart() {
  const m = location.search.match(/[?&]c=([A-Za-z0-9]{4})/), q = m ? m[1].toUpperCase() : '';
  if (q && CODE_RE.test(q)) {
    if (q === CL.code && CL.num) { CL.on = true; entShow('ent-stages'); return; }
    $('code-in').value = q; entShow('ent-wait'); tryCode(q, true); return;   // QR로 오면 첫 화면 없이 "반을 찾는 중" → 번호판
  }
  if (CL.code && CL.num) { CL.on = true; entShow('ent-stages'); return; }
  entShow('ent-home');
})();

let last = performance.now();
function frame(now) {
  const real = Math.min(0.05, (now - last) / 1000); last = now;
  if (!S.paused) tick(real); render(); requestAnimationFrame(frame);
}
$('btnQuit').addEventListener('click', () => { S.paused = true; $('quitDlg').classList.add('on'); });
$('q-no').addEventListener('click', () => { S.paused = false; $('quitDlg').classList.remove('on'); });
$('q-yes').addEventListener('click', () => { location.reload(); });
$('hearts').innerHTML = heartsHTML(3);
if (!MANUAL) requestAnimationFrame(frame); else render();

// 테스트용 훅 (교실에서는 사용하지 않음)
window.__g = {
  S, P, inp, FLAGS, START, THREE, camera, scene, renderer, friends, ringNPCs, beginners, gateNPCs,
  step(sec) { const n = Math.round(sec * 60); for (let i = 0; i < n; i++) tick(1 / 60); },
  advance(sec) { const n = Math.round(sec * 60); for (let i = 0; i < n; i++) tick(1 / 60); render(); },
  G, GC, gCamReset, titleLocks, CL, entShow, postRec, showMyRank, endingsSeen, raceRows, raceLoser, safeSpeed, NF, flagList: () => FL.slice(0, NF()), RINK_FIN, renderResult, hitCones, zoneInfo, tap: (x, y) => gTapAt(x, y), catchAt: a => gCatch(a, 0, 0), get pool() { return G.pool; }, skiFlagPool,
  render, resetRun, setLevel, enterLevel, crash, liftScene, toast, say, startRunN, enterShelter, goHome, randomizeFlags, finish, sdRR, BEGIN, ROUGH, KIOSK, skiNPCs, skiBeg, skiKids, skiSit, skiCrowd, dasher, SKI, HUT, KIDS, CLOSED, skiZc, skiY, skiTrees, SKI_GATES, rinkFlagPool, finG, CRSD, get LV() { return LV; }
};
