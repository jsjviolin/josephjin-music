// Joseph Jin — the journey: a line-art train on one continuous railway.
// Scroll moves the train at a steady rate; stations mark the chapters.
// Apps Script web app URL goes here after deployment (see apps-script/Code.gs).
const INQUIRY_ENDPOINT = "";

{
  const root = document.documentElement;
  const journey = document.getElementById("journey");
  const caps = [...journey.querySelectorAll(".cap")];
  const canvas = document.getElementById("world");
  const ctx = canvas.getContext("2d");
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

  // ---- landmark shapes (1000 x 1000 box, one continuous stroke each) ----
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
  const N = 360;
  const svgNS = "http://www.w3.org/2000/svg";
  const probe = document.createElementNS(svgNS, "svg");
  probe.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
  document.body.appendChild(probe);
  const sampled = {};
  for (const [k, d] of Object.entries(SHAPES)) {
    const p = document.createElementNS(svgNS, "path");
    p.setAttribute("d", d); probe.appendChild(p);
    const L = p.getTotalLength(), a = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) { const q = p.getPointAtLength((L * i) / (N - 1)); a[i * 2] = q.x / 1000 - 0.5; a[i * 2 + 1] = q.y / 1000 - 1; }
    sampled[k] = a; // anchored at bottom-centre so landmarks stand on the ground
  }

  // ---- stations ----
  const st = caps.map(c => {
    const [i, x, y, col] = c.dataset.light.split(",");
    return { el: c, shape: sampled[c.dataset.shape] || null, en: c.dataset.signEn, ko: c.dataset.signKo, sea: !!c.dataset.sea, light: { i: +i, x: +x, y: +y, c: hex(col) } };
  });
  const n = st.length;

  // route map buttons (named stations only)
  st.forEach((s, i) => {
    if (!s.en && i !== 0) return;
    const b = document.createElement("button");
    b.type = "button";
    b.style.left = (i / (n - 1) * 100) + "%";
    b.innerHTML = `<span class="en">${i === 0 ? "Start" : s.en}</span><span class="ko">${i === 0 ? "출발" : s.ko}</span>`;
    b.addEventListener("click", () => scrollTo({ top: journey.offsetTop + (i / (n - 1)) * (journey.offsetHeight - innerHeight) + 2, behavior: reduce ? "auto" : "smooth" }));
    s.btn = b; route.appendChild(b);
  });

  // ---- world geometry ----
  let vw, vh, dpr, D, Xend, top0, span;
  function layout() {
    vw = innerWidth; vh = innerHeight; dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = vw * dpr; canvas.height = vh * dpr;
    journey.style.setProperty("--len", ((n - 1) * 115 + 100) + "vh");
    D = Math.max(vw * 0.9, 860);           // distance between stations
    Xend = (n - 1) * D;
    top0 = journey.offsetTop; span = journey.offsetHeight - vh;
  }
  const seaIdx = st.findIndex(s => s.sea);
  const seaA = () => (seaIdx - 0.62) * D, seaB = () => (seaIdx + 0.62) * D;
  function trackY(x) {
    const hills = Math.sin(x / 640) * 0.45 + Math.sin(x / 2100 + 1) * 0.9;
    let y = vh * 0.72 + vh * 0.022 * hills;
    const a = seaA(), b = seaB();
    if (x > a - 300 && x < b + 300) {           // level bridge over the sea
      const k = smooth(clamp((x - (a - 300)) / 300)) * (1 - smooth(clamp((x - b) / 300)));
      y = mix(y, vh * 0.69, k);
    }
    return y;
  }
  const hash = i => { const s = Math.sin(i * 127.1) * 43758.5453; return s - Math.floor(s); };

  // ---- state ----
  let cur = scrollY, prevX = 0, time = 0, vel = 0;
  const steam = [];
  const motes = Array.from({ length: 60 }, () => ({ x: Math.random(), y: Math.random(), r: 0.5 + Math.random() * 1.3, s: 0.2 + Math.random() * 0.8, ph: Math.random() * 6.28 }));

  function strokePath(pts) { ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.stroke(); }

  let TS = 1.2;
  function drawCar(wx, camX, camDY, kind, gold, dist) {
    const sx = wx - camX, sy = trackY(wx) - camDY;
    if (sx < -120 || sx > vw + 120) return;
    const ang = Math.atan2(trackY(wx + 6) - trackY(wx - 6), 12);
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(ang); ctx.scale(TS, TS);
    ctx.strokeStyle = gold; ctx.lineWidth = 1.3; ctx.fillStyle = "#15110D";
    const wheel = (x, r) => {
      ctx.beginPath(); ctx.arc(x, -r, r, 0, 6.283); ctx.fill(); ctx.stroke();
      const a = dist / r;
      ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r, -r + Math.sin(a) * r); ctx.lineTo(x - Math.cos(a) * r, -r - Math.sin(a) * r);
      ctx.moveTo(x + Math.cos(a + 1.57) * r, -r + Math.sin(a + 1.57) * r); ctx.lineTo(x - Math.cos(a + 1.57) * r, -r - Math.sin(a + 1.57) * r); ctx.stroke();
    };
    if (kind === "loco") {
      ctx.beginPath(); // boiler + cab, one outline
      ctx.moveTo(-50, -12); ctx.lineTo(-50, -54); ctx.lineTo(-22, -54); ctx.lineTo(-22, -36);
      ctx.lineTo(30, -36); ctx.quadraticCurveTo(44, -36, 44, -24); ctx.lineTo(44, -12); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-54, -54); ctx.lineTo(-18, -54); ctx.stroke(); // roof
      ctx.fillStyle = "rgba(242,213,154,.85)"; ctx.fillRect(-44, -48, 14, 10); ctx.strokeRect(-44, -48, 14, 10);
      ctx.fillStyle = "#15110D";
      ctx.beginPath(); ctx.moveTo(20, -36); ctx.lineTo(18, -50); ctx.lineTo(30, -50); ctx.lineTo(28, -36); ctx.fill(); ctx.stroke(); // chimney
      ctx.beginPath(); ctx.moveTo(44, -12); ctx.lineTo(54, -4); ctx.stroke(); // cow-catcher
      wheel(-34, 9); wheel(-8, 7); wheel(18, 7); wheel(34, 5);
      ctx.fillStyle = "#FFF4DC"; ctx.beginPath(); ctx.arc(44, -26, 2.4, 0, 6.283); ctx.fill();
    } else {
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-36, -48, 72, 36, 4) : ctx.rect(-36, -48, 72, 36); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-40, -48); ctx.lineTo(40, -48); ctx.stroke();
      ctx.fillStyle = "rgba(242,213,154,.8)";
      for (let k = 0; k < 4; k++) ctx.fillRect(-28 + k * 15, -42, 10, 11);
      for (let k = 0; k < 4; k++) ctx.strokeRect(-28 + k * 15, -42, 10, 11);
      ctx.fillStyle = "#15110D";
      wheel(-22, 6); wheel(22, 6);
      ctx.beginPath(); ctx.moveTo(36, -18); ctx.lineTo(44, -18); ctx.stroke(); // coupling
    }
    ctx.restore();
  }

  function frame(now) {
    time = now / 1000;
    const target = scrollY;
    cur = reduce ? target : cur + (target - cur) * 0.2;
    if (Math.abs(target - cur) < 0.4) cur = target;

    const q = clamp((cur - top0) / span);
    const tx = q * Xend;                        // train front, world x
    vel = mix(vel, Math.abs(tx - prevX), 0.2); prevX = tx;
    const m = mobileQ.matches;
    TS = m ? 0.95 : 1.2;
    const camX = tx - vw * (m ? 0.62 : 0.56);
    const camDY = (trackY(tx) - vh * 0.72) * 0.7;

    // station nearest the train, and blend for light
    const f = tx / D, i0 = Math.floor(clamp(f, 0, n - 1)), i1 = Math.min(i0 + 1, n - 1);
    const tl = smooth(clamp((f - i0 - 0.35) / 0.5));
    const A = st[i0].light, B = st[i1].light;
    const I = mix(A.i, B.i, tl);
    lightEl.style.setProperty("--lx", mix(A.x, B.x, tl) + "%");
    lightEl.style.setProperty("--ly", mix(A.y, B.y, tl) + "%");
    lightEl.style.setProperty("--lc", `rgb(${A.c.map((v, j) => Math.round(mix(v, B.c[j], tl)))})`);
    lightEl.style.setProperty("--lr", (34 + I * 76) + "%");
    lightEl.style.setProperty("--li", (0.35 + I * 0.65).toFixed(3));
    const dk = clamp((I - 0.85) / 0.3);
    const gold = `rgb(${Math.round(mix(214, 140, dk))},${Math.round(mix(190, 104, dk))},${Math.round(mix(144, 56, dk))})`;

    // captions: fully shown near their station, fading between
    st.forEach((s, i) => {
      const d = Math.abs(f - i);
      let o = i === 0 ? 1 - smooth(clamp((f - 0.12) / 0.3)) : 1 - smooth(clamp((d - 0.2) / 0.24));
      if (i === n - 1) o = smooth(clamp((f - (n - 1.44)) / 0.24));
      const y = (f - i) * -24;
      s.el.style.opacity = o.toFixed(3);
      s.el.style.transform = `translateX(-50%) translateY(${(o < 1 ? y : 0).toFixed(1)}px)`;
      s.el.style.visibility = o < 0.01 ? "hidden" : "visible";
      if (s.btn) s.btn.classList.toggle("on", f >= i - 0.5);
    });
    routeFill.style.setProperty("--rf", (q * 100).toFixed(2) + "%");

    // ---- draw ----
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, vw, vh);
    ctx.lineJoin = ctx.lineCap = "round";

    // dust
    ctx.fillStyle = "rgb(214,190,144)";
    for (const mo of motes) {
      const y = ((mo.y - time * 0.004 * mo.s) % 1 + 1) % 1;
      const x = ((mo.x - camX * 0.00008 * mo.s) % 1 + 1) % 1;
      ctx.globalAlpha = (0.1 + 0.16 * Math.sin(time * mo.s + mo.ph) ** 2) * (0.4 + I * 0.6);
      ctx.beginPath(); ctx.arc(x * vw, y * vh, mo.r, 0, 6.283); ctx.fill();
    }

    // far layer: hills before the sea, city after, with parallax
    const par = 0.35, seaMid = seaIdx * D;
    ctx.strokeStyle = gold; ctx.lineWidth = 1; ctx.shadowBlur = 0;
    ctx.globalAlpha = 0.16;
    ctx.beginPath();
    for (let sx = -10; sx <= vw + 10; sx += 6) {
      const wx = sx + camX * par;
      const city = smooth(clamp((sx + camX - seaMid) / 600));
      const hill = vh * 0.6 + vh * 0.04 * Math.sin(wx / 520) + vh * 0.03 * Math.sin(wx / 1700 + 2);
      const tower = vh * 0.66 - (0.04 + hash(Math.floor(wx / 46)) * 0.16) * vh;
      const y = mix(hill, tower, city) - camDY * 0.3;
      sx === -10 ? ctx.moveTo(sx, y) : ctx.lineTo(sx, y);
    }
    ctx.stroke();

    // sea under the bridge
    const sa = seaA() - camX, sb = seaB() - camX;
    if (sb > -200 && sa < vw + 200) {
      const x0 = Math.max(-10, sa - 200), x1 = Math.min(vw + 10, sb + 200);
      for (let k = 0; k < 3; k++) {
        ctx.globalAlpha = 0.28 - k * 0.07;
        ctx.beginPath();
        for (let sx = x0; sx <= x1; sx += 6) {
          const y = vh * 0.69 - camDY + 46 + k * 16 + Math.sin((sx + camX) / (60 + k * 20) + time * (0.8 + k * 0.3)) * 3;
          sx === x0 ? ctx.moveTo(sx, y) : ctx.lineTo(sx, y);
        }
        ctx.stroke();
      }
    }

    // landmarks standing beside the track at each station
    const pts = new Float32Array(N * 2);
    st.forEach((s, i) => {
      if (!s.shape) return;
      const wx = i * D, sx = wx - camX;
      const S = Math.min(vh * 0.32, vw * (m ? 0.7 : 0.4));
      if (sx < -S || sx > vw + S) return;
      const near = 1 - smooth(clamp((Math.abs(f - i) - 0.15) / 0.5));
      const gy = trackY(wx) - camDY - 84;
      for (let k = 0; k < N * 2; k += 2) {
        const w = reduce ? 0 : Math.sin(time * 0.8 + k * 0.015) * 0.003;
        pts[k] = sx + (s.shape[k] + w) * S;
        pts[k + 1] = gy + (s.shape[k + 1] - w) * S;
      }
      ctx.globalAlpha = 0.25 + near * 0.55;
      ctx.strokeStyle = gold; ctx.lineWidth = 1.3;
      ctx.shadowColor = "rgba(232,200,140,.7)"; ctx.shadowBlur = 8 * near;
      strokePath(pts);
      // a spark travelling along the landmark when the train is there
      if (near > 0.05) {
        const head = Math.floor(((time * 0.08) % 1) * (N - 1)), tail = 30;
        ctx.shadowBlur = 16;
        for (let j = 1; j < tail && head - j >= 0; j++) {
          ctx.globalAlpha = near * (1 - j / tail);
          ctx.lineWidth = 2 * (1 - j / tail) + 0.5;
          const a = head - j;
          ctx.beginPath(); ctx.moveTo(pts[a * 2], pts[a * 2 + 1]); ctx.lineTo(pts[a * 2 + 2], pts[a * 2 + 3]); ctx.stroke();
        }
      }
      ctx.shadowBlur = 0;
      // station sign
      const name = isKo() ? s.ko : s.en;
      if (name) {
        const off = m ? -(S * 0.5 + 10) : S * 0.5 + 34;
        const px = sx + off, py = trackY(wx + off) - camDY;
        ctx.globalAlpha = 0.5 + near * 0.5; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(px, py - 4); ctx.lineTo(px, py - 46); ctx.stroke();
        ctx.font = isKo() ? "300 13px 'Noto Serif KR', serif" : "italic 16px 'Cormorant Garamond', serif";
        const w = ctx.measureText(name).width + 18;
        ctx.fillStyle = "#15110D"; ctx.fillRect(px - w / 2, py - 66, w, 22); ctx.strokeRect(px - w / 2, py - 66, w, 22);
        ctx.fillStyle = gold; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(name, px, py - 55);
      }
    });

    // the railway: rail, sleepers, bridge piers over the sea
    ctx.globalAlpha = 0.7; ctx.strokeStyle = gold; ctx.lineWidth = 1.4;
    ctx.shadowColor = "rgba(232,200,140,.6)"; ctx.shadowBlur = 6;
    ctx.beginPath();
    for (let sx = -10; sx <= vw + 10; sx += 4) { const y = trackY(sx + camX) - camDY; sx === -10 ? ctx.moveTo(sx, y) : ctx.lineTo(sx, y); }
    ctx.stroke(); ctx.shadowBlur = 0;
    ctx.globalAlpha = 0.35; ctx.lineWidth = 2;
    const step = 18, start = Math.floor(camX / step) * step;
    ctx.beginPath();
    for (let wx = start; wx < camX + vw + step; wx += step) { const sx = wx - camX, y = trackY(wx) - camDY; ctx.moveTo(sx - 4, y + 4); ctx.lineTo(sx + 4, y + 4); }
    ctx.stroke();
    ctx.lineWidth = 1; ctx.globalAlpha = 0.3;
    ctx.beginPath();
    for (let wx = Math.floor(seaA() / 150) * 150; wx < seaB(); wx += 150) { const sx = wx - camX; if (sx < -20 || sx > vw + 20) continue; const y = trackY(wx) - camDY; ctx.moveTo(sx, y + 6); ctx.lineTo(sx, vh * 0.69 - camDY + 46); }
    ctx.stroke();

    // headlight beam
    const hx = tx - camX + 44 * TS, hy = trackY(tx) - camDY - 26 * TS;
    const g = ctx.createLinearGradient(hx, hy, hx + 260, hy);
    g.addColorStop(0, "rgba(255,236,190,.28)"); g.addColorStop(1, "rgba(255,236,190,0)");
    ctx.globalAlpha = 1; ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(hx, hy - 3); ctx.lineTo(hx + 260, hy - 46); ctx.lineTo(hx + 260, hy + 34); ctx.lineTo(hx, hy + 3); ctx.fill();

    // steam: puffs stay where they were made, so the train leaves them behind
    if (!reduce && (vel > 0.3 || Math.random() < 0.04)) {
      steam.push({ x: tx + 24 * TS, y: trackY(tx) - 52 * TS, r: 4, a: 0.35, vy: -0.35 - Math.random() * 0.3, vx: -0.1 + Math.random() * 0.2 });
      if (steam.length > 60) steam.shift();
    }
    ctx.strokeStyle = gold; ctx.lineWidth = 1;
    for (const p of steam) {
      p.y += p.vy; p.x += p.vx; p.r += 0.22; p.a *= 0.975;
      ctx.globalAlpha = p.a * 0.6;
      ctx.beginPath(); ctx.arc(p.x - camX, p.y - camDY, p.r, 0, 6.283); ctx.stroke();
    }

    // the train: locomotive + three carriages
    ctx.globalAlpha = 1;
    drawCar(tx, camX, camDY, "loco", gold, tx);
    for (let k = 1; k <= 3; k++) drawCar(tx - (92 + (k - 1) * 82) * TS, camX, camDY, "car", gold, tx);

    // header colour and end state
    const onPaper = scrollY >= teaching.offsetTop - header.offsetHeight || cards.some(cd => { const r = cd.getBoundingClientRect(); return r.top < header.offsetHeight && r.bottom > 0; });
    header.classList.toggle("paper", onPaper);
    document.body.classList.toggle("end", scrollY > top0 + span + vh * 0.2);

    requestAnimationFrame(frame);
  }

  addEventListener("resize", layout);
  addEventListener("load", layout);
  layout();
  requestAnimationFrame(frame);

  // ---- language ----
  const btn = document.getElementById("lang");
  const titles = { en: "Joseph Jin | Violinist and Conductor", ko: "진요셉 | 바이올리니스트 · 지휘자" };
  document.querySelectorAll("option[data-ko]").forEach(o => (o.dataset.en = o.textContent));
  function setLang(l) {
    root.dataset.lang = l; root.lang = l;
    document.title = titles[l];
    document.querySelectorAll("option[data-ko]").forEach(o => (o.textContent = o.dataset[l]));
    try { localStorage.setItem("jj-lang", l); } catch (e) {}
    setTimeout(layout, 50);
  }
  let saved = null; try { saved = localStorage.getItem("jj-lang"); } catch (e) {}
  if (saved === "ko" || saved === "en") setLang(saved);
  btn.addEventListener("click", () => setLang(isKo() ? "en" : "ko"));

  // ---- films: show the whole frame once playing ----
  document.querySelectorAll(".film video").forEach(v => v.addEventListener("play", () => v.classList.add("playing")));

  // ---- inquiry form ----
  const form = document.getElementById("inquiry");
  const note = document.getElementById("formNote");
  const msg = {
    need: { en: "Please add your name and a valid email.", ko: "성함과 이메일을 입력해 주세요." },
    sending: { en: "Sending...", ko: "보내는 중..." },
    ok: { en: "Thank you. Your inquiry has been received, and Joseph will reply personally.", ko: "감사합니다. 문의가 접수되었습니다. 진요셉 선생님이 직접 답장드립니다." },
    preview: { en: "Preview only: the form will be connected before launch.", ko: "미리보기입니다. 공개 전에 문의 접수가 연결됩니다." },
    fail: { en: "Something went wrong. Please try again in a moment.", ko: "전송에 실패했습니다. 잠시 후 다시 시도해 주세요." }
  };
  const say = k => { note.textContent = msg[k][root.dataset.lang]; note.classList.toggle("ok", k === "ok"); };
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const fd = new FormData(form);
    if (fd.get("website")) return;
    const email = String(fd.get("email") || "");
    if (!String(fd.get("name") || "").trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return say("need");
    if (!INQUIRY_ENDPOINT) return say("preview");
    fd.append("lang", root.dataset.lang);
    const send = form.querySelector(".send");
    send.disabled = true; say("sending");
    try {
      await fetch(INQUIRY_ENDPOINT, { method: "POST", mode: "no-cors", body: new URLSearchParams(fd) });
      form.reset(); say("ok");
    } catch (err) { say("fail"); }
    send.disabled = false;
  });
}
