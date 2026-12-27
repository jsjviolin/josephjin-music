// Joseph Jin — the film version.
// A one-minute storybook film that plays by itself: painted scenes of his life with slow camera
// moves, soft cross-fades and drifting fireflies, captions from the page. Then scrolling takes over.
const root = document.documentElement;
const journey = document.getElementById("journey");
const caps = [...journey.querySelectorAll(".cap")];
const canvas = document.getElementById("world");
const ctx = canvas.getContext("2d");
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
  { d: 5.0, img: 8, z0: 1.25, z1: 1.12, x0: 0, x1: 0, y0: -1, y1: -0.6, dim: 0.55 },   // title, over the starry sky
  { d: 6.0, img: 1, z0: 1.08, z1: 1.2, x0: -0.3, x1: 0.2, y0: 0, y1: 0 },
  { d: 5.5, img: 2, z0: 1.18, z1: 1.06, x0: 0.4, x1: -0.2, y0: 0, y1: 0.2 },
  { d: 5.5, img: 3, z0: 1.06, z1: 1.18, x0: 0.3, x1: 0.5, y0: 0, y1: -0.3 },
  { d: 5.5, img: 4, z0: 1.15, z1: 1.05, x0: -0.4, x1: 0.2, y0: 0, y1: 0 },
  { d: 5.5, img: 5, z0: 1.05, z1: 1.15, x0: -0.6, x1: 0.6, y0: 0, y1: 0 },
  { d: 6.0, img: 6, z0: 1.05, z1: 1.22, x0: 0, x1: 0, y0: 0.2, y1: 0 },
  { d: 5.5, img: 7, z0: 1.2, z1: 1.06, x0: 0.2, x1: -0.2, y0: -0.2, y1: 0 },
  { d: 6.0, img: 8, z0: 1.05, z1: 1.18, x0: -0.2, x1: 0.2, y0: 0.4, y1: -0.4 },
  { d: 7.0, img: 9, z0: 1.15, z1: 1.04, x0: 0.3, x1: -0.1, y0: 0, y1: 0 },
  { d: 7.0, img: 10, z0: 1.04, z1: 1.14, x0: 0, x1: 0, y0: 0.4, y1: -0.2, last: true }
];
let acc = 0; SCENES.forEach(s => { s.t0 = acc; acc += s.d; });
const TOTAL = acc, XF = 1.3;   // cross-fade seconds

const imgs = {};
for (let i = 1; i <= 10; i++) { const im = new Image(); im.decoding = "async"; im.src = `assets/story/s${String(i).padStart(2, "0")}.jpg`; imgs[i] = im; }

// fireflies
const flies = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 2.2, s: 0.004 + Math.random() * 0.012, p: Math.random() * 6.3, w: 0.3 + Math.random() }));

let vw = 1, vh = 1, dpr = 1;
function layout() {
  vw = innerWidth; vh = innerHeight; dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = vw * dpr; canvas.height = vh * dpr; canvas.style.width = vw + "px"; canvas.style.height = vh + "px";
  journey.style.setProperty("--len", "100vh");
}
addEventListener("resize", layout); layout();

function drawScene(s, l, alpha) {
  const im = imgs[s.img]; if (!im.complete || !im.naturalWidth) return;
  const W = canvas.width, H = canvas.height, e = smooth(l);
  const tall = W / H < 0.9;
  if (tall) {   // phones: a soft blurred backdrop, then the painting large enough to read
    const bc = Math.max(W / im.naturalWidth, H / im.naturalHeight) * 1.05;
    ctx.globalAlpha = alpha * 0.55; ctx.filter = "blur(18px) brightness(.6)";
    ctx.drawImage(im, (W - im.naturalWidth * bc) / 2, (H - im.naturalHeight * bc) / 2, im.naturalWidth * bc, im.naturalHeight * bc);
    ctx.filter = "none";
  }
  const cover = tall ? (H * 0.62) / im.naturalHeight : Math.max(W / im.naturalWidth, H / im.naturalHeight);
  const z = cover * (s.z0 + (s.z1 - s.z0) * e);
  const dw = im.naturalWidth * z, dh = im.naturalHeight * z;
  const ox = (dw - W) / 2, oy = tall ? 0 : (dh - H) / 2;
  const x = (W - dw) / 2 + ox * (s.x0 + (s.x1 - s.x0) * e), y = tall ? H * 0.64 - dh / 2 : (H - dh) / 2 + oy * (s.y0 + (s.y1 - s.y0) * e);
  ctx.globalAlpha = alpha; ctx.drawImage(im, x, y, dw, dh);
  if (s.dim) { ctx.fillStyle = `rgba(5,8,6,${s.dim * alpha})`; ctx.fillRect(0, 0, W, H); }
  ctx.globalAlpha = 1;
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

  ctx.fillStyle = "#0A0A09"; ctx.fillRect(0, 0, W, H);
  SCENES.forEach((s, i) => {
    const end = s.t0 + s.d;
    // scene i is visible from its start until the next one has faded in
    if (t < s.t0 - (i ? 0 : 0) || t > end + XF) return;
    const fin = i === 0 ? smooth(clamp(t / 1.6)) : smooth(clamp((t - s.t0) / XF));
    const l = clamp((t - s.t0) / (s.d + XF));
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
