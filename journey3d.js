// Joseph Jin — the journey in 3D.
// A line-art train winds along one railway through space. Scroll moves it at a
// steady rate; at every station the camera takes a different angle (side, overhead,
// chasing, low in front, circling), and glides between them.
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const root = document.documentElement;
const journey = document.getElementById("journey");
const caps = [...journey.querySelectorAll(".cap")];
const canvas = document.getElementById("world");
const lightEl = document.getElementById("light");
const header = document.querySelector(".top");
const teaching = document.getElementById("teaching");
const cards = [...document.querySelectorAll(".card")];
const route = document.getElementById("route");
const routeFill = document.getElementById("routeFill");
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const mobileQ = matchMedia("(max-width: 860px)");

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = t => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const isKo = () => root.dataset.lang === "ko";
const FILM = document.body.dataset.mode === "film";   // the film version plays itself, then hands over to scrolling

const GOLD = new THREE.Color("#B9D86A");          // the line colour: Baton green, softened
const GOLD_HOT = new THREE.Color("#D7FF3A").multiplyScalar(1.05); // glows through bloom
const INK = new THREE.Color("#3b4a16");
const LIME = new THREE.Color("#D7FF3A").multiplyScalar(1.1);
const ORANGE = new THREE.Color("#FF6B3D").multiplyScalar(1.8);
const WARM = new THREE.Color("#F1F6E4").multiplyScalar(1.05);

// ---------- stations ----------
const st = caps.map(c => {
  const [i, x, y, col] = c.dataset.light.split(",");
  return { el: c, shape: c.dataset.shape, en: c.dataset.signEn, ko: c.dataset.signKo, sea: !!c.dataset.sea, light: { i: +i, x: +x, y: +y, c: hex(col) } };
});
const n = st.length;
st.forEach((s, i) => { s.beside = i > 0 && i < n - 1; if (s.beside) s.el.classList.add("beside"); });
// a thin line from the train to the words it brings
const leader = document.createElementNS("http://www.w3.org/2000/svg", "svg");
leader.setAttribute("class", "leader"); leader.innerHTML = '<line x1="0" y1="0" x2="0" y2="0"/><circle r="4"/>';
journey.querySelector(".stage").appendChild(leader);
const leadLine = leader.querySelector("line"), leadDot = leader.querySelector("circle");
let capSide = 1, capX = null, capY = null;

// route map
st.forEach((s, i) => {
  if (!s.en && i !== 0) return;
  const b = document.createElement("button");
  b.type = "button";
  b.style.left = (i / (n - 1) * 100) + "%";
  b.innerHTML = `<span class="en">${i === 0 ? "Start" : s.en}</span><span class="ko">${i === 0 ? "출발" : s.ko}</span>`;
  b.addEventListener("click", () => scrollTo({ top: journey.offsetTop + (i / (n - 1)) * (journey.offsetHeight - innerHeight) + 2, behavior: reduce ? "auto" : "smooth" }));
  s.btn = b; route.appendChild(b);
});

// ---------- renderer ----------
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" }); }
catch (e) { document.documentElement.classList.add("flat"); console.info("WebGL unavailable: showing the 2D page"); }
if (!renderer) await new Promise(() => {});   // 2D page: stop here quietly
window.__j3d = true;
renderer.setClearColor(0x0a0a09, 1);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x0a0a09, 0.012);
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 600);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.6, 0.45, 0.42);
composer.addPass(bloom);
composer.addPass(new OutputPass());

scene.add(new THREE.HemisphereLight(0xeaf5d0, 0x0a0a09, 0.5));
const keyLight = new THREE.DirectionalLight(0xf2f8e4, 0.9);
keyLight.position.set(30, 50, 20); scene.add(keyLight);

// ---------- the railway ----------
// Stations, laid out so the line climbs, turns back, flies over the sea and rises at the end.
const SP = (n === 11 ? [
  [0, 0, 0], [38, 1, -12], [70, 5, 10], [66, 10, 48], [32, 13, 66],
  [-10, 4, 52], [-52, 3, 22], [-58, 7, -20], [-28, 15, -48], [14, 9, -44], [44, 20, -22]
] : [
  [0, 0, 0], [38, 1, -12], [70, 5, 10], [66, 10, 48], [32, 13, 66],
  [-10, 4, 52], [-52, 3, 22], [-58, 7, -20], [-28, 15, -48]
]).map(p => new THREE.Vector3(...p));
const ctrl = [];
for (let i = 0; i < SP.length; i++) {
  ctrl.push(SP[i]);
  if (i < SP.length - 1) {                     // a bend between stations
    const a = SP[i], b = SP[i + 1], m = a.clone().lerp(b, 0.5);
    const d = b.clone().sub(a); const side = new THREE.Vector3(-d.z, 0, d.x).normalize();
    m.addScaledVector(side, (i % 2 ? -1 : 1) * d.length() * 0.18); m.y += (i % 3 === 0 ? 2.5 : -1.5);
    ctrl.push(m);
  }
}
const curve = new THREE.CatmullRomCurve3(ctrl, false, "centripetal");
const LEN = curve.getLength();
// arc position of each station, so every station sits at an even step of the scroll
const stationU = SP.map(p => {
  let best = 0, bd = 1e9;
  for (let k = 0; k <= 2000; k++) { const u = k / 2000, d = curve.getPointAt(u).distanceToSquared(p); if (d < bd) { bd = d; best = u; } }
  return best;
});
const uAt = q => { // q in [0,1] -> arc u, piecewise between stations
  const f = clamp(q) * (n - 1), i = Math.min(Math.floor(f), n - 2);
  return mix(stationU[i], stationU[i + 1], f - i);
};
const UP = new THREE.Vector3(0, 1, 0);
function frameAt(u) {
  u = clamp(u, 0, 1);
  const p = curve.getPointAt(u), t = curve.getTangentAt(u).normalize();
  const s = new THREE.Vector3().crossVectors(t, UP).normalize();
  const up = new THREE.Vector3().crossVectors(s, t).normalize();
  return { p, t, s, up };
}

const seaI = st.findIndex(s => s.sea);
// over the sea the railway stops: a plane takes off from one coast and lands on the other
const uA = mix(stationU[seaI - 1], stationU[seaI], 0.45), uB = mix(stationU[seaI], stationU[seaI + 1], 0.55);
const inAir = u => u > uA && u < uB;
const goldLine = new THREE.LineBasicMaterial({ color: GOLD_HOT, transparent: true, opacity: 0.9, toneMapped: false });
const goldSoft = new THREE.LineBasicMaterial({ color: GOLD, transparent: true, opacity: 0.35, toneMapped: false });
{
  const R = 1400; let rails = [[], []]; const ties = [];
  const flush = () => { rails.forEach(r => { if (r.length > 1) scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(r), goldLine)); }); rails = [[], []]; };
  for (let k = 0; k <= R; k++) {
    const u = k / R;
    if (inAir(u)) { flush(); continue; }
    const f = frameAt(u);
    rails[0].push(f.p.clone().addScaledVector(f.s, 0.55));
    rails[1].push(f.p.clone().addScaledVector(f.s, -0.55));
  }
  flush();
  const T = Math.floor(LEN / 0.9);
  for (let k = 0; k <= T; k++) {
    if (inAir(k / T)) continue;
    const f = frameAt(k / T), a = f.p.clone().addScaledVector(f.s, 0.85).addScaledVector(f.up, -0.06), b = f.p.clone().addScaledVector(f.s, -0.85).addScaledVector(f.up, -0.06);
    ties.push(a, b);
  }
  scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(ties), goldSoft));
  // runways: a lit strip at each coast
  const rw = [], lights = [];
  for (const [u0, dir] of [[uA, -1], [uB, 1]]) {
    for (let k = 0; k <= 24; k++) {
      const f = frameAt(u0 + dir * (k / 24) * (14 / LEN));
      if (k % 2 === 0) { const c = f.p.clone().addScaledVector(f.up, -0.04); rw.push(c, c.clone().addScaledVector(f.t, 0.3)); }
      for (const sd of [2.2, -2.2]) lights.push(f.p.clone().addScaledVector(f.s, sd));
    }
  }
  scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(rw), new THREE.LineBasicMaterial({ color: LIME, toneMapped: false })));
  const lg = new THREE.BufferGeometry().setFromPoints(lights);
  scene.add(new THREE.Points(lg, new THREE.PointsMaterial({ color: ORANGE, size: 0.22, toneMapped: false })));
}

// ---------- the sea ----------

const seaCenter = SP[seaI].clone(); seaCenter.y = -2.5;
const seaGeo = new THREE.PlaneGeometry(120, 120, 60, 60); seaGeo.rotateX(-Math.PI / 2);
const sea = new THREE.LineSegments(new THREE.WireframeGeometry(seaGeo), new THREE.LineBasicMaterial({ color: GOLD, transparent: true, opacity: 0.03, toneMapped: false }));
sea.position.copy(seaCenter); scene.add(sea);
const seaPos = sea.geometry.attributes.position, seaBase = seaPos.array.slice();

// ---------- sky of stars ----------
{
  const g = new THREE.BufferGeometry(), N = 2200, a = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { const r = 140 + Math.random() * 200, th = Math.random() * 6.283, ph = Math.acos(2 * Math.random() - 1); a.set([r * Math.sin(ph) * Math.cos(th), Math.abs(r * Math.cos(ph)) * 0.8 - 20, r * Math.sin(ph) * Math.sin(th)], i * 3); }
  g.setAttribute("position", new THREE.BufferAttribute(a, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xe6ecd8, size: 0.9, sizeAttenuation: true, transparent: true, opacity: 0.7, fog: false })));
}
// floating dust near the line
const dust = (() => {
  const g = new THREE.BufferGeometry(), N = 700, a = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { const f = frameAt(Math.random()); a.set([f.p.x + (Math.random() - 0.5) * 40, f.p.y + Math.random() * 18 - 3, f.p.z + (Math.random() - 0.5) * 40], i * 3); }
  g.setAttribute("position", new THREE.BufferAttribute(a, 3));
  const m = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xcfe89a, size: 0.12, transparent: true, opacity: 0.6, toneMapped: false }));
  scene.add(m); return m;
})();

// ---------- landmarks: each chapter's shape, standing beside the line ----------
const SHAPES = {
  violin: "M500 40 C468 40 466 92 500 96 L500 300 C432 300 382 322 386 390 C390 440 424 456 440 470 C400 492 350 540 350 640 C350 782 430 882 500 882 C570 882 650 782 650 640 C650 540 600 492 560 470 C576 456 610 440 614 390 C618 322 568 300 500 300 L500 962",
  door: "M500 960 L290 960 L290 250 Q500 90 710 250 L710 960 L500 960 L500 140",
  clock: "M500 150 A350 350 0 1 1 499.99 150 L500 500 L690 560",
  staff: "M80 360 L920 360 Q960 400 920 440 L80 440 Q40 480 80 520 L920 520 Q960 560 920 600 L80 600 Q40 640 80 680 L920 680",
  skyline: "M20 960 L20 760 L110 760 L110 640 L170 640 L170 700 L250 700 L250 520 L300 520 L300 430 L330 330 L360 430 L360 520 L410 520 L410 700 L480 700 L480 600 L560 600 L560 380 L590 380 L605 240 L620 380 L650 380 L650 640 L720 640 L720 740 L800 740 L800 560 L870 560 L870 800 L980 800 L980 960",
  hall: "M40 960 L40 460 Q260 170 480 460 L480 960 L520 960 L520 460 Q740 170 960 460 L960 960",
  star: "M500 220 L560 420 L770 420 L600 540 L665 745 L500 620 L335 745 L400 540 L230 420 L440 420 Z",
  beat: "M500 140 C500 360 500 600 480 740 C400 660 300 580 240 520 C410 575 600 575 780 520 C720 420 575 250 500 140",
  sunrise: "M0 900 L300 900 A200 200 0 0 1 700 900 L1000 900"
};
const svgNS = "http://www.w3.org/2000/svg";
const probe = document.createElementNS(svgNS, "svg");
probe.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
document.body.appendChild(probe);
function shapePoints(d, N = 320) {
  const p = document.createElementNS(svgNS, "path"); p.setAttribute("d", d); probe.appendChild(p);
  const L = p.getTotalLength(), out = [];
  for (let i = 0; i < N; i++) { const q = p.getPointAtLength(L * i / (N - 1)); out.push(new THREE.Vector3(q.x / 1000 - 0.5, 1 - q.y / 1000, 0)); }
  return out;
}
const SIZE = { violin: 9, door: 8, clock: 8, staff: 10, skyline: 16, hall: 12, star: 7, beat: 9, sunrise: 26 };
const marks = [];
const SHAPE_AT = st.map(x => !!x.shape && x.shape !== "sunrise" && x.shape !== "star");
st.forEach((s, i) => {
  if (!s.shape) return;
  const pts = shapePoints(SHAPES[s.shape]);
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({ color: GOLD_HOT, transparent: true, opacity: 0.25, toneMapped: false });
  const line = new THREE.Line(geo, mat);
  const g = new THREE.Group(); g.add(line);
  const f = frameAt(stationU[i]);
  const side = i % 2 ? -1 : 1, size = SIZE[s.shape];
  line.scale.setScalar(size);
  const base = f.p.clone().addScaledVector(f.s, side * (size * 0.5 + 3)).addScaledVector(UP, -0.2);
  if (s.shape === "star") base.copy(f.p).addScaledVector(f.t, 14).addScaledVector(UP, 4);
  if (s.shape === "sunrise") base.copy(f.p).addScaledVector(f.t, 30).addScaledVector(UP, -8);
  g.position.copy(base);
  g.lookAt(base.clone().add(s.shape === "sunrise" || s.shape === "star" ? f.t.clone().negate() : f.s.clone().multiplyScalar(-side)));
  scene.add(g);
  // a spark that runs along the shape
  const spark = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), new THREE.MeshBasicMaterial({ color: GOLD_HOT, toneMapped: false }));
  line.add(spark); spark.scale.setScalar(1 / size * 1.4);
  const lamp = new THREE.PointLight(0xd7ff3a, 0, 26, 1.6); lamp.position.copy(base).addScaledVector(UP, 4); scene.add(lamp);
  marks.push({ g, i, mat, spark, pts, lamp, line, center: base.clone().addScaledVector(UP, size * 0.45) });
});

// photographs: they hang in the air at a fixed place in the view, right (slot 0) or left (slot 1)
const loader = new THREE.TextureLoader();
const PHOTOS = n === 11 ? [
  { i: 7, src: "carnegie", slot: 0 },
  { i: 8, src: "portrait-baton", slot: 0 },
  { i: 9, src: "choir-orchestra", slot: 0 },
  { i: 9, src: "conduct-hall", slot: 1 }
] : [
  { i: 4, src: "carnegie", slot: 0 },
  { i: 5, src: "portrait-baton", slot: 0 },
  { i: 5, src: "conduct-hall", slot: 1 },
  { i: 6, src: "choir-orchestra", slot: 0 },
  { i: 6, src: "conduct-smile", slot: 1 }
];
const frames = PHOTOS.map(ph => {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0x9a9a9a, transparent: true, opacity: 0, toneMapped: false, depthTest: false, depthWrite: false }); // dimmed so bloom leaves it alone
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); plane.renderOrder = 11; g.add(plane);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x0a0a09, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
  back.position.z = -0.01; back.renderOrder = 10; g.add(back);
  const rim = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(1, 1)), new THREE.LineBasicMaterial({ color: GOLD_HOT, transparent: true, opacity: 0, toneMapped: false, depthTest: false }));
  rim.position.z = 0.01; rim.renderOrder = 12; g.add(rim);
  const fm = { ...ph, g, mat, back, rim, aspect: 0.75, seed: Math.random() * 6 };
  loader.load(`assets/photos/${ph.src}-sm.jpg`, t => {
    t.colorSpace = THREE.SRGBColorSpace; mat.map = t; mat.needsUpdate = true;
    fm.aspect = t.image.width / t.image.height;
    plane.scale.set(fm.aspect, 1, 1); back.scale.set(fm.aspect + 0.05, 1.05, 1); rim.scale.set(fm.aspect + 0.05, 1.05, 1);
  });
  g.visible = false; scene.add(g);
  return fm;
});
const camFwd = new THREE.Vector3(), camRight = new THREE.Vector3(), camUp = new THREE.Vector3();
function placeFrames(f, time) {
  camera.getWorldDirection(camFwd); camRight.crossVectors(camFwd, camera.up).normalize(); camUp.crossVectors(camRight, camFwd).normalize();
  const D = 12, halfH = D * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), halfW = halfH * camera.aspect, m = mobileQ.matches;
  frames.forEach(fm => {
    const near = 1 - smooth(clamp((Math.abs(f - fm.i) - 0.16) / 0.3));
    const show = near > 0.01 && !(m && fm.slot === 1);
    fm.g.visible = show; if (!show) return;
    const pair = frames.some(o => o !== fm && o.i === fm.i);   // two photos: stack them on the far side
    const dir = -capSide, sx = m ? 0.3 * (fm.slot === 0 ? 1 : -1) : 0.64 * dir;
    let h = halfH * (m ? 0.22 : pair ? 0.3 : 0.4);
    if (fm.aspect > 1.2) h *= 0.78;
    const drift = Math.sin(time * 0.6 + fm.seed) * 0.02;
    fm.g.position.copy(camera.position).addScaledVector(camFwd, D)
      .addScaledVector(camRight, (sx + dir * (1 - near) * 0.08) * halfW)
      .addScaledVector(camUp, ((m ? -0.12 : pair ? (fm.slot === 0 ? 0.3 : -0.36) : -0.06) + drift - (1 - near) * 0.06) * halfH);
    fm.g.quaternion.copy(camera.quaternion);
    fm.g.rotateY(-dir * (m ? 0 : 0.22));
    fm.g.scale.setScalar(h * 2 * (0.9 + 0.1 * near));
    fm.mat.opacity = near; fm.back.material.opacity = near; fm.rim.material.opacity = near * 0.9;
  });
}

// station signs: a post and a lit plate with the name, drawn to a small canvas texture
const signs = [];
function signTexture(text) {
  const c = document.createElement("canvas"), x = c.getContext("2d");
  c.width = 512; c.height = 128;
  x.fillStyle = "#0b0b0a"; x.fillRect(0, 0, 512, 128);
  x.strokeStyle = "#D7FF3A"; x.lineWidth = 4; x.strokeRect(6, 6, 500, 116);
  x.fillStyle = "#F2F2EC"; x.textAlign = "center"; x.textBaseline = "middle";
  x.font = isKo() ? "300 54px 'Noto Serif KR', serif" : "italic 66px 'Cormorant Garamond', serif";
  x.fillText(text, 256, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function buildSigns() {
  signs.forEach(s => { scene.remove(s.g); s.mat.map.dispose(); });
  signs.length = 0;
  st.forEach((s, i) => {
    const name = isKo() ? s.ko : s.en;
    if (!name) return;
    const f = frameAt(stationU[i]), side = i % 2 ? 1 : -1;
    const g = new THREE.Group();
    const base = f.p.clone().addScaledVector(f.s, side * 2.2);
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 2.4, 0)]), goldLine));
    const mat = new THREE.MeshBasicMaterial({ map: signTexture(name), toneMapped: false, side: THREE.DoubleSide });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), mat); plate.position.y = 2.7; g.add(plate);
    g.position.copy(base); g.lookAt(base.clone().add(f.s.clone().multiplyScalar(side)));
    scene.add(g); signs.push({ g, mat });
  });
}
document.fonts?.ready.then(buildSigns); buildSigns();

// ---------- the train ----------
const bodyMat = new THREE.MeshStandardMaterial({ color: 0x14110e, metalness: 0.85, roughness: 0.28 });
const windowMat = new THREE.MeshBasicMaterial({ color: WARM, toneMapped: false });
const edgeMat = new THREE.LineBasicMaterial({ color: new THREE.Color("#F2F2EC"), toneMapped: false, transparent: true, opacity: 0.85 });
const limeMat = new THREE.MeshBasicMaterial({ color: LIME, toneMapped: false });
const orangeMat = new THREE.MeshBasicMaterial({ color: ORANGE, toneMapped: false });
const whiteMat = new THREE.MeshBasicMaterial({ color: new THREE.Color("#FFF6E0").multiplyScalar(2.4), toneMapped: false });
function edged(geo, pos, thr = 30) {
  const m = new THREE.Mesh(geo, bodyMat); if (pos) m.position.copy(pos);
  m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, thr), edgeMat));
  return m;
}
const wheels = [];
function bogie(g, x) {
  for (const dx of [-0.28, 0.28]) for (const z of [0.36, -0.36]) {
    const geo = new THREE.CylinderGeometry(0.15, 0.15, 0.08, 16); geo.rotateX(Math.PI / 2);
    const w = edged(geo, new THREE.Vector3(x + dx, 0.17, z)); wheels.push({ w, r: 0.15 }); g.add(w);
  }
}
function strip(g, len, x, y, mat, h = 0.022) {           // a glowing line along both sides
  for (const z of [0.47, -0.47]) { const m = new THREE.Mesh(new THREE.BoxGeometry(len, h, 0.01), mat); m.position.set(x, y, z); g.add(m); }
}
// the nose: a long tapered lathe, squashed a little so it reads as a bullet train
function noseGeo() {
  const pts = [];
  for (let i = 0; i <= 24; i++) { const t = i / 24; pts.push(new THREE.Vector2(0.46 * Math.pow(Math.sin(t * Math.PI / 2), 0.62) + 0.002, t * 2.1)); }
  const g = new THREE.LatheGeometry(pts, 28); g.rotateZ(-Math.PI / 2); g.scale(-1, 1, 1); g.translate(2.1, 0, 0);
  return g; // from x=0 (full width) to x=2.1 (tip)
}
function makeLoco() {
  const g = new THREE.Group();
  g.add(edged(new RoundedBoxGeometry(2.0, 0.92, 0.94, 3, 0.2), new THREE.Vector3(-1.0, 0.78, 0), 50));
  const nose = new THREE.Mesh(noseGeo(), bodyMat); nose.scale.set(1, 0.98, 1.02); nose.position.set(0, 0.78, 0);
  nose.add(new THREE.LineSegments(new THREE.EdgesGeometry(nose.geometry, 18), edgeMat)); g.add(nose);
  // windscreen: a dark glass sweep with a lime rim
  const ws = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 12, 0, Math.PI * 2, 0, Math.PI / 3.2), new THREE.MeshStandardMaterial({ color: 0x050505, metalness: 1, roughness: 0.05 }));
  ws.scale.set(1.5, 0.5, 0.9); ws.position.set(0.35, 1.05, 0); g.add(ws);
  strip(g, 2.0, -1.0, 0.62, limeMat); strip(g, 2.0, -1.0, 1.02, windowMat, 0.16);
  // the lime line runs down the nose to a point
  const nl = []; for (let i = 0; i <= 20; i++) { const t = i / 20, r = 0.47 * Math.pow(Math.sin((1 - t) * Math.PI / 2), 0.62); nl.push(new THREE.Vector3(t * 2.08, 0.62 - 0.78 + 0.78 - t * 0.1, r)); }
  for (const sg of [1, -1]) g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(nl.map(v => new THREE.Vector3(v.x, v.y, v.z * sg))), new THREE.LineBasicMaterial({ color: LIME, toneMapped: false })));
  for (const z of [0.2, -0.2]) { const h = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 10), whiteMat); h.position.set(1.55, 0.6, z); g.add(h); }
  for (const z of [0.3, -0.3]) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.05, 0.14), orangeMat); t.position.set(-2.0, 0.6, z); g.add(t); }
  bogie(g, -1.3); bogie(g, 0.3);
  const head = new THREE.SpotLight(0xf4ffe0, 36, 46, 0.4, 0.6, 1.4); head.position.set(1.8, 0.6, 0); head.target.position.set(9, 0.2, 0); g.add(head, head.target);
  return g;
}
function makeCar() {
  const g = new THREE.Group();
  g.add(edged(new RoundedBoxGeometry(2.4, 0.92, 0.94, 3, 0.2), new THREE.Vector3(0, 0.78, 0), 50));
  strip(g, 2.3, 0, 0.62, limeMat); strip(g, 2.0, 0, 1.02, windowMat, 0.16);
  for (let k = 0; k < 6; k++) for (const z of [0.475, -0.475]) { const d = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.17, 0.01), bodyMat); d.position.set(-0.9 + k * 0.36, 1.02, z); g.add(d); }
  bogie(g, -0.8); bogie(g, 0.8);
  return g;
}
const train = [makeLoco(), makeCar(), makeCar(), makeCar()];
train.forEach(c => scene.add(c));
const CAR_GAP = [0, 2.25, 4.75, 7.25];        // distance behind the front, along the track

// ---------- the plane, waiting on the runway by the sea ----------
function makePlane() {
  const g = new THREE.Group();
  const pts = [];
  for (let i = 0; i <= 30; i++) { const t = i / 30; const r = 0.42 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.15)), 0.5) * (t > 0.85 ? 1 - (t - 0.85) * 2.5 : 1); pts.push(new THREE.Vector2(Math.max(0.02, r), t * 6)); }
  const fg = new THREE.LatheGeometry(pts, 24); fg.rotateZ(-Math.PI / 2); fg.scale(-1, 1, 1); fg.translate(3, 0, 0);
  const body = new THREE.Mesh(fg, bodyMat); body.add(new THREE.LineSegments(new THREE.EdgesGeometry(fg, 20), edgeMat)); g.add(body);
  const wing = new THREE.Shape(); wing.moveTo(0.7, 0); wing.lineTo(-0.9, 3.4); wing.lineTo(-1.5, 3.4); wing.lineTo(-0.9, 0); wing.closePath();
  for (const sg of [1, -1]) {
    const wg = new THREE.ExtrudeGeometry(wing, { depth: 0.06, bevelEnabled: false }); wg.rotateX(Math.PI / 2); if (sg < 0) wg.scale(1, 1, -1);
    g.add(edged(wg, new THREE.Vector3(0.2, 0.05, 0)));
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), sg > 0 ? limeMat : orangeMat); tip.position.set(-1.25, 0.03, 3.4 * sg); g.add(tip);
    const eng = new THREE.CylinderGeometry(0.17, 0.15, 0.8, 14); eng.rotateZ(Math.PI / 2);
    g.add(edged(eng, new THREE.Vector3(0.0, -0.18, 1.2 * sg)));
    const tw = new THREE.Shape(); tw.moveTo(0, 0); tw.lineTo(-0.5, 1.1); tw.lineTo(-0.85, 1.1); tw.lineTo(-0.6, 0); tw.closePath();
    const tg = new THREE.ExtrudeGeometry(tw, { depth: 0.04, bevelEnabled: false }); tg.rotateX(Math.PI / 2); if (sg < 0) tg.scale(1, 1, -1);
    g.add(edged(tg, new THREE.Vector3(-2.3, 0.1, 0)));
  }
  const fin = new THREE.Shape(); fin.moveTo(0, 0); fin.lineTo(-0.7, 1.3); fin.lineTo(-1.05, 1.3); fin.lineTo(-0.8, 0); fin.closePath();
  g.add(edged(new THREE.ExtrudeGeometry(fin, { depth: 0.05, bevelEnabled: false }), new THREE.Vector3(-2.1, 0.25, -0.025)));
  for (const z of [0.4, -0.4]) { const w = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.07, 0.01), windowMat); w.position.set(0.3, 0.12, z * 1.02); g.add(w); }
  for (const z of [0.41, -0.41]) { const ls = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.025, 0.01), limeMat); ls.position.set(0.1, -0.06, z); g.add(ls); }
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), orangeMat); beacon.position.set(-2.9, 1.55, 0); g.add(beacon);
  g.userData.beacon = beacon;
  for (const k of [0, 1]) { const gear = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 10), bodyMat); gear.rotation.x = Math.PI / 2; gear.position.set(k ? 1.8 : -0.2, -0.5, 0); g.add(gear); }
  g.scale.setScalar(1.25);
  return g;
}
const plane = makePlane(); scene.add(plane);
const planePos = new THREE.Vector3(), planeT = new THREE.Vector3();
function placePlane(u, time) {
  // parked on the near runway, flying in between, parked on the far runway after
  const k = clamp((u - uA) / (uB - uA));
  const uu = mix(uA, uB, k), f = frameAt(uu);
  const lift = Math.sin(Math.PI * k) ** 0.7 * 14;
  planePos.copy(f.p).addScaledVector(UP, 0.75 + lift);
  const k2 = clamp(k + 0.01), f2 = frameAt(mix(uA, uB, k2));
  planeT.copy(f2.p).addScaledVector(UP, 0.75 + Math.sin(Math.PI * k2) ** 0.7 * 14).sub(planePos);
  if (planeT.lengthSq() < 1e-6) planeT.copy(f.t); planeT.normalize();
  plane.position.copy(planePos);
  const s = new THREE.Vector3().crossVectors(planeT, UP).normalize(), up = new THREE.Vector3().crossVectors(s, planeT);
  plane.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(planeT, up, s));
  const bank = k > 0 && k < 1 ? Math.sin(k * Math.PI * 2) * 0.18 : 0;
  plane.rotateX(bank);
  plane.userData.beacon.visible = Math.sin(time * 6) > 0.3;
  return k;
}

// ---------- camera shots, one per station, in the train's own frame ----------
// s: to the side, u: up, b: behind, la: look ahead, ly: look up. orbit: circle the train.
const SHOTS11 = [
  { s: 18, u: 14, b: 26, la: 3 },              // opening: high and wide
  { s: 13, u: 3, b: 3, la: 0 },                // Seoul: side on
  { s: 4, u: 15, b: 9, la: 1 },                // the door: from above
  { s: 2.5, u: 3.2, b: 13, la: 8 },            // one more year: chasing behind
  { s: -7, u: 1.8, b: -15, la: -3 },           // SNU: low, in front, the train coming at us
  { s: 9, u: 6, b: 11, la: 4 },                // the sea: flying alongside the plane
  { s: -15, u: 4, b: 4, la: 3 },               // New York: the other side, city behind
  { s: 5, u: 16, b: -6, la: 0 },               // the stage: overhead again
  { s: 3, u: 1.6, b: 10, la: 12, ly: 3 },       // the dream: low, looking up at the star
  { orbit: 15, u: 5 },                         // Roslyn: circling
  { s: 6, u: 9, b: 22, la: 26, ly: 4 }         // coda: behind, rising towards the sunrise
];
const SHOTS9 = [
  { s: 18, u: 14, b: 26, la: 3 },              // opening: high and wide
  { s: 13, u: 3, b: 3, la: 0 },                // Seoul: side on
  { s: 9, u: 6, b: 11, la: 4 },                // the sea: flying alongside the plane
  { s: -15, u: 4, b: 4, la: 3 },               // New York: the other side, city behind
  { s: 12, u: 7, b: 9, la: 4 },                // stages: high to the side
  { orbit: 15, u: 5 },                         // conductor: circling
  { s: 3, u: 1.6, b: 10, la: 12, ly: 3 },      // recent: low, looking up at the star
  { s: -7, u: 1.8, b: -15, la: -3 },           // lessons: in front, the train coming towards us
  { s: 6, u: 9, b: 22, la: 26, ly: 4 }         // coda: behind, rising towards the light
];
const SHOTS = n === 11 ? SHOTS11 : SHOTS9;
const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpL = new THREE.Vector3(), tmpM = new THREE.Vector3();
function shotPose(shot, fr, time, outPos, outLook, i) {
  if (shot.orbit) {
    const a = time * 0.18;
    const Mo = mobileQ.matches ? 1.5 : 1;
    outPos.copy(fr.p).addScaledVector(fr.s, Math.cos(a) * shot.orbit * Mo).addScaledVector(fr.t, Math.sin(a) * shot.orbit * Mo).addScaledVector(UP, shot.u * Mo);
    outLook.copy(fr.p).addScaledVector(UP, 0.8);
    return;
  }
  const M = mobileQ.matches ? 1.55 : 1;
  // side shots stand across the line from the station's landmark, so both share the frame
  const side = i % 2 ? -1 : 1, sx = shot.u < 15 && SHAPE_AT[i] ? -side * Math.abs(shot.s) : shot.s;
  outPos.copy(fr.p).addScaledVector(fr.s, sx * M).addScaledVector(UP, shot.u * M).addScaledVector(fr.t, -shot.b * M);
  // aim above the train so it sits in the lower third
  const dist = Math.hypot(shot.s, shot.u, shot.b) * M;
  outLook.copy(fr.p).addScaledVector(fr.t, shot.la).addScaledVector(UP, 0.8 + (shot.ly || 0) + (shot.u < 15 ? dist * 0.16 : 0));
}

// ---------- layout ----------
let vw = 0, vh = 0, top0 = 0, span = 1;
function layout() {
  vw = innerWidth; vh = innerHeight;
  const m = mobileQ.matches;
  renderer.setPixelRatio(Math.min(m ? 1.5 : 2, devicePixelRatio || 1));
  renderer.setSize(vw, vh, false); composer.setSize(vw, vh);
  bloom.resolution.set(vw / 2, vh / 2);
  camera.aspect = vw / vh; camera.fov = m ? 58 : 42; camera.updateProjectionMatrix();
  journey.style.setProperty("--len", FILM ? "100vh" : ((n - 1) * 120 + 100) + "vh");
  top0 = journey.offsetTop; span = Math.max(1, journey.offsetHeight - vh);
}
addEventListener("resize", layout);
addEventListener("load", layout);
layout();

// ---------- the film: a fixed clock, a pause at each station ----------
const SEG = 5.6, HOLD = 2.2, LEAD = 1.2;       // seconds per station, of which the train rests HOLD
const FILM_LEN = LEAD + (n - 1) * SEG + 1.5;
const filmBar = document.getElementById("filmBar");
const cue = document.getElementById("scrollCue");
let filmStart = null, filmDone = !FILM;
function finishFilm() {
  if (filmDone) return; filmDone = true;
  root.classList.remove("locked"); document.body.classList.add("film-done");
}
function filmQ(now) {
  if (filmStart === null) filmStart = now;
  let t = (now - filmStart) / 1000 - LEAD;
  if (filmDone) t = Math.max(t, (n - 1) * SEG);
  const k = Math.min(Math.floor(Math.max(t, 0) / SEG), n - 2);
  const local = clamp((t - k * SEG - HOLD) / (SEG - HOLD));
  const ff = t <= 0 ? 0 : Math.min(n - 1, k + smooth(local));
  if (filmBar) filmBar.style.setProperty("--fp", (clamp(t / ((n - 1) * SEG)) * 100).toFixed(2) + "%");
  if (t > (n - 1) * SEG - 2.5 && cue) cue.classList.add("show");
  if (t > (n - 1) * SEG) finishFilm();
  return ff / (n - 1);
}
if (FILM) {
  root.classList.add("locked");
  document.getElementById("skipFilm")?.addEventListener("click", () => { filmStart = performance.now() - ((n - 1) * SEG + LEAD) * 1000; cue?.classList.add("show"); finishFilm(); });
  document.getElementById("replayFilm")?.addEventListener("click", () => { scrollTo({ top: 0, behavior: "auto" }); filmDone = false; root.classList.add("locked"); document.body.classList.remove("film-done"); cue?.classList.remove("show"); filmStart = null; });
  if (reduce) { filmStart = -1e9; }
}

// ---------- loop ----------
let cur = scrollY, lastU = 0, dist = 0;
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
let first = true;
const fogCol = new THREE.Color();

let lastNow = 0;
function tick(now) {
  const time = now / 1000;
  const dt = Math.min(0.1, lastNow ? (now - lastNow) / 1000 : 1 / 60); lastNow = now;
  const ease = r => 1 - Math.pow(1 - r, dt * 60);   // the same feel at any frame rate
  const target = scrollY;
  cur = reduce ? target : cur + (target - cur) * ease(0.12);
  if (Math.abs(target - cur) < 0.4) cur = target;
  let q = clamp((cur - top0) / span);
  if (FILM) q = filmQ(now);
  // the train pulls into each station and stands there for a stretch of scrolling
  const fr0 = q * (n - 1), kq = Math.min(Math.floor(fr0), n - 2);
  const f = FILM ? fr0 : kq + smooth(clamp((fr0 - kq - 0.28) / 0.44));
  const u = uAt(q);
  const du = (u - lastU) * LEN; lastU = u; dist += du;

  // captions and route
  st.forEach((s, i) => {
    const d = Math.abs(f - i);
    let o = i === 0 ? 1 - smooth(clamp((f - 0.06) / 0.2)) : 1 - smooth(clamp((d - 0.03) / 0.1));
    if (i === n - 1) o = smooth(clamp((f - (n - 1.12)) / 0.1));
    s.el.style.opacity = o.toFixed(3);
    s.o = o;
    if (!s.beside) s.el.style.transform = `translateX(-50%) translateY(${(o < 1 ? (f - i) * -24 : 0).toFixed(1)}px)`;
    s.el.style.visibility = o < 0.01 ? "hidden" : "visible";
    if (s.btn) { s.btn.classList.toggle("on", f >= i - 0.5); s.btn.classList.toggle("here", Math.abs(f - i) < 0.5); }
  });
  routeFill.style.setProperty("--rf", (q * 100).toFixed(2) + "%");

  // light and fog follow the station
  const i0 = Math.min(Math.floor(f), n - 1), i1 = Math.min(i0 + 1, n - 1);
  const tl = smooth(clamp((f - i0 - 0.3) / 0.5));
  const A = st[i0].light, B = st[i1].light, I = mix(A.i, B.i, tl);
  const lc = A.c.map((v, j) => Math.round(mix(v, B.c[j], tl)));
  lightEl.style.setProperty("--lx", mix(A.x, B.x, tl) + "%");
  lightEl.style.setProperty("--ly", mix(A.y, B.y, tl) + "%");
  lightEl.style.setProperty("--lc", `rgb(${lc})`);
  lightEl.style.setProperty("--lr", (34 + I * 76) + "%");
  lightEl.style.setProperty("--li", (0.35 + I * 0.65).toFixed(3));
  const br = 0.05 + 0.1 * clamp(I);
  fogCol.setRGB(lc[0] / 255 * br + 0.035, lc[1] / 255 * br + 0.035, lc[2] / 255 * br + 0.032, THREE.SRGBColorSpace);
  scene.fog.color.copy(fogCol); scene.background = fogCol;
  const dk = clamp((I - 0.9) / 0.25);
  goldLine.color.copy(GOLD_HOT).lerp(INK, dk); edgeMat.color.copy(goldLine.color);
  marks.forEach(m => m.mat.color.copy(goldLine.color));
  scene.fog.density = 0.009;

  // train cars along the track
  train.forEach((car, k) => {
    const uk = clamp(u - CAR_GAP[k] / LEN);
    car.visible = !(uk > uA - 0.3 / LEN && uk < uB);
    const fr = frameAt(uk);
    car.position.copy(fr.p);
    const m4 = new THREE.Matrix4().makeBasis(fr.t, fr.up, fr.s);
    car.quaternion.setFromRotationMatrix(m4);
  });
  wheels.forEach(({ w, r }) => { w.rotation.z = -dist / r; });

  // landmarks wake up as the train comes near
  signs.forEach(sg => sg.g.lookAt(camera.position.x, sg.g.position.y, camera.position.z)); // plates always read the right way
  marks.forEach(mk => {
    if (SHAPE_AT[mk.i]) mk.g.lookAt(camera.position.x, mk.g.position.y, camera.position.z); // always turn to face us
    const near = 1 - smooth(clamp((Math.abs(f - mk.i) - 0.1) / 0.6));
    // on the title screen the first landmark stays out of the way of the name
    const intro = mk.i === 1 && !FILM ? smooth(clamp((f - 0.08) / 0.3)) : 1;
    mk.mat.opacity = (0.3 + near * 0.7) * intro;
    mk.lamp.intensity = near * 40;
    const k = Math.floor(((time * 0.09) % 1) * (mk.pts.length - 1));
    mk.spark.position.copy(mk.pts[k]); mk.spark.visible = near > 0.05;
  });

  // the sea breathes
  for (let k = 0; k < seaPos.count; k++) {
    const x = seaBase[k * 3], z = seaBase[k * 3 + 2];
    seaPos.array[k * 3 + 1] = Math.sin(x * 0.15 + time * 0.9) * 0.35 + Math.cos(z * 0.12 + time * 0.7) * 0.35;
  }
  seaPos.needsUpdate = true;
  dust.rotation.y = time * 0.004;

  // camera: blend the shot of this station into the next, holding near each station
  const fr = frameAt(u);
  const pk = placePlane(u, time);
  if (pk > 0 && pk < 1) { fr.p = planePos.clone(); }
  const j0 = Math.min(Math.floor(f), n - 1), j1 = Math.min(j0 + 1, n - 1);
  const tb = smooth(clamp((f - j0 - 0.22) / 0.56));
  shotPose(SHOTS[j0], fr, time, tmpA, tmpL, j0);
  shotPose(SHOTS[j1], fr, time, tmpB, tmpM, j1);
  tmpA.lerp(tmpB, tb); tmpL.lerp(tmpM, tb);
  // between two shots, keep a fair distance from the train and keep it in view
  { const away = tmpA.clone().sub(fr.p), d = away.length(), dmin = (mobileQ.matches ? 1.5 : 1) * 12;
    if (d < dmin) { if (d < 0.01) away.copy(fr.s); away.normalize(); away.y = Math.max(away.y, 0.25); away.normalize(); tmpA.copy(fr.p).addScaledVector(away, dmin); }
    const mid = Math.sin(Math.PI * tb); tmpL.lerp(fr.p.clone().addScaledVector(UP, 1.5), mid * 0.6); }
  const ns = Math.round(f), mk = marks.find(m => m.i === ns);
  if (mk) tmpL.lerp(mk.center, 0.28 * (1 - smooth(clamp(Math.abs(f - ns) / 0.5))));
  // a slow drift so the picture is never still
  if (!reduce) { tmpA.x += Math.sin(time * 0.3) * 0.25; tmpA.y += Math.sin(time * 0.23) * 0.18; }
  if (first) { camPos.copy(tmpA); camLook.copy(tmpL); first = false; }
  const k = reduce ? 1 : ease(0.14);
  camPos.lerp(tmpA, k); camLook.lerp(tmpL, k);
  camera.position.copy(camPos); camera.lookAt(camLook);
  // words beside the train: find the train on screen and set the card next to it
  { const mid = train[1].position.clone().add(UP.clone().multiplyScalar(1.2));
    if (inAir(u)) mid.copy(planePos);
    const v = mid.project(camera), tx = (v.x + 1) / 2 * vw, ty = (1 - v.y) / 2 * vh;
    const act = st.find(x => x.beside && x.o > 0.01), m = mobileQ.matches;
    let lo = 0;
    if (act) {
      const el = act.el, w = el.offsetWidth, h = el.offsetHeight;
      if (Math.abs(f - st.indexOf(act)) > 0.2 || capX === null) capSide = tx < vw * 0.5 ? 1 : -1;
      let x, y;
      if (m) { x = vw / 2 - w / 2; y = Math.max(78, Math.min(ty - h - 70, vh * 0.5 - h)); }
      else { x = capSide > 0 ? tx - w * 0.12 : tx - w * 0.88; y = ty - h - 90; }
      x = Math.min(Math.max(x, 24), vw - w - 24); y = Math.min(Math.max(y, 78), vh - h - 120);
      if (capX === null || act !== st.lastAct) { capX = x; capY = y; }
      capX += (x - capX) * ease(0.2); capY += (y - capY) * ease(0.2); st.lastAct = act;
      el.style.left = capX + "px"; el.style.top = capY + "px";
      el.style.transform = `translateY(${((1 - act.o) * 14).toFixed(1)}px)`;
      const ex = Math.min(Math.max(tx, capX + 20), capX + w - 20), ey = capY + h;
      leadLine.setAttribute("x1", tx); leadLine.setAttribute("y1", ty); leadLine.setAttribute("x2", ex); leadLine.setAttribute("y2", ey);
      leadDot.setAttribute("cx", tx); leadDot.setAttribute("cy", ty);
      lo = act.o;
    }
    leader.style.opacity = lo.toFixed(3);
  }
  placeFrames(f, time);

  // only draw while the journey can be seen
  const r = journey.getBoundingClientRect();
  if (r.bottom > 0 && r.top < vh) composer.render();

  const onPaper = f > n - 1.5 && scrollY <= top0 + span + vh || scrollY >= teaching.offsetTop - header.offsetHeight || cards.some(cd => { const b = cd.getBoundingClientRect(); return b.top < header.offsetHeight && b.bottom > 0; });
  header.classList.toggle("paper", onPaper);
  document.body.classList.toggle("end", scrollY > top0 + span + vh * 0.2);
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

// rebuild station plates when the language changes
new MutationObserver(() => buildSigns()).observe(root, { attributes: true, attributeFilter: ["data-lang"] });
