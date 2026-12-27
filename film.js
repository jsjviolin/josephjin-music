// Joseph Jin — the film version.
// A one-minute storybook film that plays by itself: painted scenes of his life with slow camera
// moves, soft cross-fades and drifting fireflies, captions from the page. Then scrolling takes over.
const root = document.documentElement;
const journey = document.getElementById("journey");
const caps = [...journey.querySelectorAll(".cap")];
const canvas = document.getElementById("world");
// paintings are drawn with WebGL (depth parallax); fireflies and vignette on a 2D layer above
const fx = document.createElement("canvas"); fx.className = "fx-layer"; canvas.after(fx);
const ctx = fx.getContext("2d");
const gl = canvas.getContext("webgl2", { premultipliedAlpha: false, antialias: false });
const header = document.querySelector(".top");
const teaching = document.getElementById("teaching");
const cards = [...document.querySelectorAll(".card")];
const bar = document.getElementById("filmBar");
const cue = document.getElementById("scrollCue");
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = t => t * t * (3 - 2 * t);

// one scene per caption. img: painted frame; z0/z1: zoom; x/y: drift (fraction of overflow)
const SCENES = [
  { d: 5.0, img: 0, fx: "stars", f: 0.5, z0: 1.137, z1: 1.066, x0: 0, x1: 0, y0: -1, y1: -0.6, dim: 0.2 },   // title: a boy flying over a sleeping town
  { d: 6.0, img: 1, fx: "dust", f: 0.45, z0: 1.044, z1: 1.110, x0: -0.3, x1: 0.2, y0: 0, y1: 0 },
  { d: 5.5, img: 2, fx: "rain", f: 0.5, z0: 1.099, z1: 1.033, x0: 0.4, x1: -0.2, y0: 0, y1: 0.2 },
  { d: 5.5, img: 3, fx: "stars", f: 0.5, z0: 1.033, z1: 1.099, x0: 0.3, x1: 0.5, y0: 0, y1: -0.3 },
  { d: 5.5, img: 4, fx: "dust", f: 0.5, z0: 1.083, z1: 1.028, x0: -0.4, x1: 0.2, y0: 0, y1: 0 },
  { d: 5.5, img: 5, fx: "stars", f: 0.55, z0: 1.028, z1: 1.083, x0: -0.6, x1: 0.6, y0: 0, y1: 0 },
  { d: 6.0, img: 6, fx: "snow", f: 0.45, z0: 1.028, z1: 1.121, x0: 0, x1: 0, y0: 0.2, y1: 0 },
  { d: 5.5, img: 7, fx: "dust", f: 0.5, z0: 1.110, z1: 1.033, x0: 0.2, x1: -0.2, y0: -0.2, y1: 0 },
  { d: 6.0, img: 8, fx: "stars", f: 0.4, z0: 1.028, z1: 1.099, x0: -0.2, x1: 0.2, y0: 0.4, y1: -0.4 },
  { d: 7.0, img: 9, fx: "dust", f: 0.5, z0: 1.083, z1: 1.022, x0: 0.2, x1: -0.2, y0: 0, y1: 0 },
  { d: 7.0, img: 10, fx: "motes", f: 0.5, z0: 1.022, z1: 1.077, x0: 0, x1: 0, y0: 0.4, y1: -0.2, last: true }
];
let acc = 0; SCENES.forEach(s => { s.t0 = acc; acc += s.d; });
const TOTAL = acc, XF = 0.65;   // transition: the old scene sinks into dark, then the new one rises

const imgs = {}, deps = {}, tex = {};
for (let i = 0; i <= 10; i++) {
  const n = String(i).padStart(2, "0");
  const im = new Image(); im.decoding = "async"; im.src = `assets/story/s${n}.jpg`; imgs[i] = im;
  const dm = new Image(); dm.decoding = "async"; dm.src = `assets/story/s${n}-d.png`; deps[i] = dm;
}

// ---------- WebGL: a painting with a depth map, so near things slide more than far things ----------
let prog = null, U = {};
if (gl) {
  const vs = `#version 300 es
  in vec2 p; out vec2 v; void main(){ v = p * 0.5 + 0.5; v.y = 1.0 - v.y; gl_Position = vec4(p, 0.0, 1.0); }`;
  const fs = `#version 300 es
  precision highp float;
  in vec2 v; out vec4 o;
  uniform sampler2D img; uniform sampler2D dep;
  uniform vec4 rect;      // image rect on screen in 0..1: x, y, w, h
  uniform vec4 back;      // cover rect for the blurred backdrop (phones)
  uniform vec2 cam;       // parallax push
  uniform float alpha, dim, tall;
  void main(){
    vec2 uv = (v - rect.xy) / rect.zw;
    float d = texture(dep, clamp(uv, 0.0, 1.0)).r;
    vec2 puv = uv + cam * (d - 0.35);
    d = texture(dep, clamp(puv, 0.0, 1.0)).r;
    puv = uv + cam * (d - 0.35);
    vec3 c;
    bool inside = all(greaterThanEqual(puv, vec2(0.0))) && all(lessThanEqual(puv, vec2(1.0)));
    if (inside) c = texture(img, puv).rgb;
    else { vec2 bu = (v - back.xy) / back.zw; c = textureLod(img, clamp(bu, 0.0, 1.0), 5.0).rgb * 0.45; }
    if (tall > 0.5 && inside) { float e = min(min(puv.y, 1.0 - puv.y) * 14.0, 1.0); vec2 bu = (v - back.xy) / back.zw; c = mix(textureLod(img, clamp(bu,0.0,1.0), 5.0).rgb * 0.45, c, e); }
    c *= 1.0 - dim;
    o = vec4(c, alpha);
  }`;
  const sh = (t, src) => { const x = gl.createShader(t); gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(x)); return x; };
  prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(prog); gl.useProgram(prog);
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  for (const k of ["img", "dep", "rect", "back", "cam", "alpha", "dim", "tall"]) U[k] = gl.getUniformLocation(prog, k);
  gl.uniform1i(U.img, 0); gl.uniform1i(U.dep, 1);
  gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
}
function texFor(i) {
  if (tex[i]) return tex[i];
  const im = imgs[i], dm = deps[i];
  if (!im.complete || !im.naturalWidth || !dm.complete || !dm.naturalWidth) return null;
  const mk = (src, mip) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (mip) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); } else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    return t; };
  return (tex[i] = { img: mk(im, true), dep: mk(dm, false), w: im.naturalWidth, h: im.naturalHeight });
}

// weather particles for each scene
const rain = Array.from({ length: 160 }, () => ({ x: Math.random(), y: Math.random(), l: 0.02 + Math.random() * 0.03, s: 0.9 + Math.random() * 0.6 }));
const snow = Array.from({ length: 140 }, () => ({ x: Math.random(), y: Math.random(), r: 0.8 + Math.random() * 2.2, s: 0.04 + Math.random() * 0.05, p: Math.random() * 6.3 }));
const twinkle = Array.from({ length: 60 }, () => ({ x: Math.random(), y: Math.random() * 0.45, r: 0.6 + Math.random() * 1.4, p: Math.random() * 6.3, w: 1 + Math.random() * 2 }));
const dust = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.6, s: 0.006 + Math.random() * 0.01, p: Math.random() * 6.3 }));
function weather(kind, a, time, W, H) {
  if (a <= 0.01) return;
  const k = dpr;
  if (kind === "rain") {
    ctx.strokeStyle = `rgba(200,220,240,${0.6 * a})`; ctx.lineWidth = 1.4 * k; ctx.beginPath();
    for (const d of rain) { const y = ((d.y + time * d.s) % 1) * H, x = (d.x + 0.02 * ((d.y + time * d.s) % 1)) * W; ctx.moveTo(x, y); ctx.lineTo(x + d.l * H * 0.18, y + d.l * H); }
    ctx.stroke();
  } else if (kind === "snow") {
    ctx.fillStyle = `rgba(255,255,255,${0.75 * a})`;
    for (const d of snow) { const y = ((d.y + time * d.s) % 1) * H, x = (d.x + Math.sin(time * 0.6 + d.p) * 0.012) * W; ctx.beginPath(); ctx.arc(x, y, d.r * k, 0, 6.283); ctx.fill(); }
  } else if (kind === "stars") {
    for (const d of twinkle) { const b = 0.5 + 0.5 * Math.sin(time * d.w + d.p); ctx.fillStyle = `rgba(255,250,220,${a * b * 0.9})`; ctx.beginPath(); ctx.arc(d.x * W, d.y * H, d.r * k * (0.6 + b * 0.6), 0, 6.283); ctx.fill(); }
  } else if (kind === "dust" || kind === "motes") {
    ctx.fillStyle = kind === "dust" ? `rgba(255,236,190,${0.4 * a})` : `rgba(240,255,190,${0.45 * a})`;
    for (const d of dust) { const y = ((d.y - time * d.s) % 1 + 1) % 1 * H, x = (d.x + Math.sin(time * 0.4 + d.p) * 0.02) * W; ctx.beginPath(); ctx.arc(x, y, d.r * k, 0, 6.283); ctx.fill(); }
  }
}
// fireflies
const flies = Array.from({ length: 26 }, () => ({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 2.2, s: 0.004 + Math.random() * 0.012, p: Math.random() * 6.3, w: 0.3 + Math.random() }));

let vw = 1, vh = 1, dpr = 1;
function layout() {
  vw = innerWidth; vh = innerHeight; dpr = Math.min(2, devicePixelRatio || 1);
  for (const c of [canvas, fx]) { c.width = vw * dpr; c.height = vh * dpr; c.style.width = vw + "px"; c.style.height = vh + "px"; }
  if (gl) gl.viewport(0, 0, canvas.width, canvas.height);
  journey.style.setProperty("--len", "100vh");
}
addEventListener("resize", layout); layout();

function drawScene(s, l, alpha) {
  if (gl) {
    const t = texFor(s.img); if (!t) return;
    const W = canvas.width, H = canvas.height, e = smooth(l), tall = W / H < 0.9;
    const cover = tall ? (H * 0.62) / t.h : Math.max(W / t.w, H / t.h);
    const z = cover * (s.z0 + (s.z1 - s.z0) * e) * (tall ? 1 : 1.04);
    const dw = t.w * z, dh = t.h * z, ox = (dw - W) / 2, oy = tall ? 0 : (dh - H) / 2;
    const x = tall ? Math.min(0, Math.max(W - dw, W / 2 - dw * (s.f ?? 0.5))) + (W - dw) * 0.04 * (s.x1 - s.x0) * (e - 0.5) : (W - dw) / 2 + ox * 0.6 * (s.x0 + (s.x1 - s.x0) * e), y = tall ? H * (s.my ?? 0.4) - dh / 2 : (H - dh) / 2 + oy * 0.6 * (s.y0 + (s.y1 - s.y0) * e);
    const bc = Math.max(W / t.w, H / t.h) * 1.05, bw = t.w * bc, bh = t.h * bc;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t.img);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t.dep);
    gl.uniform4f(U.rect, x / W, y / H, dw / W, dh / H);
    gl.uniform4f(U.back, (W - bw) / 2 / W, (H - bh) / 2 / H, bw / W, bh / H);
    // the camera drifts sideways and slightly down: near layers slide against far ones
    const px = (s.x1 - s.x0) * -0.018 * (e - 0.5) * 2 + Math.sin(l * 3.1) * 0.004, py = 0.012 * (e - 0.5);
    gl.uniform2f(U.cam, px, py);
    gl.uniform1f(U.alpha, alpha); gl.uniform1f(U.dim, s.dim || 0); gl.uniform1f(U.tall, tall ? 1 : 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return;
  }
  const im = imgs[s.img]; if (!im.complete || !im.naturalWidth) return;
  const W = fx.width, H = fx.height, e = smooth(l);
  const cover = Math.max(W / im.naturalWidth, H / im.naturalHeight), z = cover * (s.z0 + (s.z1 - s.z0) * e);
  const dw = im.naturalWidth * z, dh = im.naturalHeight * z;
  ctx.globalAlpha = alpha; ctx.drawImage(im, (W - dw) / 2, (H - dh) / 2, dw, dh); ctx.globalAlpha = 1;
}

// ---------- the clock ----------
let start = null, done = false;
root.classList.add("locked");
function finish() { if (done) return; done = true; root.classList.remove("locked"); document.body.classList.add("film-done"); cue?.classList.add("show"); }
document.getElementById("skipFilm")?.addEventListener("click", () => { start = performance.now() - TOTAL * 1000; finish(); });
document.getElementById("replayFilm")?.addEventListener("click", () => { scrollTo({ top: 0, behavior: "auto" }); done = false; start = null; root.classList.add("locked"); document.body.classList.remove("film-done"); cue?.classList.remove("show"); });
if (reduce) start = -1e12;

function frame(now) {
  if (start === null) start = now + 500;
  let t = (now - start) / 1000;
  if (done) t = Math.max(t, TOTAL - 0.001);
  t = clamp(t, 0, TOTAL - 0.001);
  if (t >= TOTAL - 1.5) finish();
  bar?.style.setProperty("--fp", (t / TOTAL * 100).toFixed(2) + "%");
  const time = now / 1000, W = canvas.width, H = canvas.height;

  ctx.clearRect(0, 0, W, H);
  if (gl) { gl.clearColor(0.04, 0.04, 0.035, 1); gl.clear(gl.COLOR_BUFFER_BIT); } else { ctx.fillStyle = "#0A0A09"; ctx.fillRect(0, 0, W, H); }
  SCENES.forEach((s, i) => {
    const end = s.t0 + s.d;
    // scene i is visible from its start until the next one has faded in
    if (t < s.t0 || t > end + XF) return;
    const fin = i === 0 ? smooth(clamp(t / 1.6)) : smooth(clamp((t - s.t0 - XF * 0.45) / (XF * 0.55)));
    const fout = s.last ? 1 : 1 - smooth(clamp((t - end) / (XF * 0.5)));
    const l = clamp((t - s.t0) / (s.d + XF));
    if (t > end && !s.last) { drawScene(s, l, fout); return; }
    drawScene(s, l, fin);
    // caption
  });
  // captions
  SCENES.forEach((s, i) => {
    const l = (t - s.t0) / s.d, on = (l >= 0 && l < 1) || (s.last && l >= 1);
    let o = i === 0 ? smooth(clamp((l - 0.1) / 0.15)) * (1 - smooth(clamp((l - 0.82) / 0.14)))
                    : smooth(clamp((l - 0.18) / 0.14)) * (s.last ? 1 : 1 - smooth(clamp((l - 0.86) / 0.1)));
    if (!on) o = 0;
    const c = caps[i]; c.style.opacity = o.toFixed(3); c.style.visibility = o < 0.01 ? "hidden" : "visible";
    c.style.transform = `translateX(-50%) translateY(${((1 - o) * 12).toFixed(1)}px)`;
  });
  SCENES.forEach((s, i) => {
    const end = s.t0 + s.d;
    let a = smooth(clamp((t - s.t0 - XF * 0.45) / (XF * 0.55)));
    if (i === 0) a = smooth(clamp(t / 1.6));
    if (!s.last) a *= 1 - smooth(clamp((t - end) / (XF * 0.5)));
    if (t >= s.t0 && t <= end + XF) weather(s.fx, a, time, W, H);
  });
  // fireflies drifting up, softly blinking
  ctx.globalCompositeOperation = "lighter";
  for (const f of flies) {
    const y = ((f.y - time * f.s) % 1 + 1) % 1, x = f.x + Math.sin(time * f.w + f.p) * 0.015;
    const a = 0.15 + 0.45 * (0.5 + 0.5 * Math.sin(time * 2 * f.w + f.p));
    const r = f.r * dpr * (W / H < 0.9 ? 1.6 : 2.4), g = ctx.createRadialGradient(x * W, y * H, 0, x * W, y * H, r * 3);
    g.addColorStop(0, `rgba(230,255,150,${a})`); g.addColorStop(0.3, `rgba(215,255,58,${a * 0.45})`); g.addColorStop(1, "rgba(215,255,58,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x * W, y * H, r * 3, 0, 6.283); ctx.fill();
  }
  ctx.globalCompositeOperation = "source-over";
  // vignette
  const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
  v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,0.6)"); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);

  const onPaper = scrollY >= teaching.offsetTop - header.offsetHeight || cards.some(cd => { const b = cd.getBoundingClientRect(); return b.top < header.offsetHeight && b.bottom > 0; });
  header.classList.toggle("paper", onPaper);
  document.body.classList.toggle("end", scrollY > vh * 0.2);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
