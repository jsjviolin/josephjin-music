// Joseph Jin — film engine: one golden line that travels and changes shape
// through the story, plus language toggle and the lesson inquiry form.
// Apps Script web app URL goes here after deployment (see apps-script/Code.gs).
const INQUIRY_ENDPOINT = "";

{
  const root = document.documentElement;
  const scenes = [...document.querySelectorAll(".scene")];
  const lightEl = document.getElementById("light");
  const canvas = document.getElementById("thread");
  const ctx = canvas.getContext("2d");
  const header = document.querySelector(".top");
  const teaching = document.getElementById("teaching");
  const cards = [...document.querySelectorAll(".card")];
  const slate = document.getElementById("slate");
  const slateNo = document.getElementById("slateNo");
  const slateName = document.getElementById("slateName");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mobileQ = matchMedia("(max-width: 860px)");

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = t => t * t * (3 - 2 * t);
  const mix = (a, b, t) => a + (b - a) * t;
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

  // ---- shapes, drawn in a 1000 x 1000 box, each one continuous stroke ----
  const SHAPES = {
    point: "M494 500 A6 6 0 1 1 494.01 500",
    violin: "M500 40 C468 40 466 92 500 96 L500 300 C432 300 382 322 386 390 C390 440 424 456 440 470 C400 492 350 540 350 640 C350 782 430 882 500 882 C570 882 650 782 650 640 C650 540 600 492 560 470 C576 456 610 440 614 390 C618 322 568 300 500 300 L500 962",
    door: "M500 920 L300 920 L300 240 Q500 96 700 240 L700 920 L500 920 L500 150",
    clock: "M500 150 A350 350 0 1 1 499.99 150 L500 500 L690 560",
    staff: "M110 340 L890 340 Q930 380 890 420 L110 420 Q70 460 110 500 L890 500 Q930 540 890 580 L110 580 Q70 620 110 660 L890 660",
    flight: "M60 650 C260 210 620 200 760 560 L760 720 L790 720 L790 540 L820 540 L820 480 L836 430 L852 480 L852 580 L884 580 L884 630 L914 630 L914 720 L980 720",
    hall: "M70 880 L70 430 Q270 170 470 430 L470 880 L530 880 L530 430 Q730 170 930 430 L930 880",
    dream: "M360 600 L640 600",
    beat: "M500 180 C500 380 500 600 480 720 C400 650 300 570 250 520 C410 570 600 570 770 520 C710 420 570 260 500 180",
    sunrise: "M40 640 L320 640 A180 180 0 0 1 680 640 L960 640"
  };
  const N = 420;
  const LINE = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) { LINE[i * 2] = -0.42 + 0.84 * i / (N - 1); LINE[i * 2 + 1] = 0; }
  const svgNS = "http://www.w3.org/2000/svg";
  const probe = document.createElementNS(svgNS, "svg");
  probe.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
  document.body.appendChild(probe);
  const sampled = {};
  for (const [k, d] of Object.entries(SHAPES)) {
    const p = document.createElementNS(svgNS, "path");
    p.setAttribute("d", d); probe.appendChild(p);
    const L = p.getTotalLength(), pts = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) { const q = p.getPointAtLength((L * i) / (N - 1)); pts[i * 2] = q.x / 1000 - 0.5; pts[i * 2 + 1] = q.y / 1000 - 0.5; }
    sampled[k] = pts;
  }

  // ---- per-scene settings ----
  const cfg = scenes.map(s => {
    const [i, x, y, c] = s.dataset.light.split(",");
    const [bx, by, bs, ba] = s.dataset.box.split(",").map(Number);
    return { shape: sampled[s.dataset.shape], name: s.dataset.shape, light: { i: +i, x: +x, y: +y, c: hex(c) }, box: { x: bx, y: by, s: bs, a: ba }, late: !!s.querySelector(".beat.late") };
  });

  // ---- layout cache ----
  let vw = 0, vh = 0, dpr = 1, tops = [], hs = [], keys = [];
  function layout() {
    vw = innerWidth; vh = innerHeight; dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = vw * dpr; canvas.height = vh * dpr;
    tops = scenes.map(s => s.offsetTop); hs = scenes.map(s => s.offsetHeight);
    keys = scenes.map((s, i) => tops[i] + (hs[i] - vh) * 0.45);
  }

  // ---- dust in the light ----
  const motes = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), r: 0.5 + Math.random() * 1.4, s: 0.2 + Math.random() * 0.8, ph: Math.random() * 6.28 }));

  let cur = scrollY, time = 0;
  const pts = new Float32Array(N * 2);

  function beat(el, p, a, b) {
    const ramp = 0.2;
    let o = smooth(clamp((p - a) / ramp)) * (1 - smooth(clamp((p - (b - ramp)) / ramp)));
    if (reduce) o = p > a && p < b ? 1 : 0;
    const y = (1 - o) * 30 * (p < (a + b) / 2 ? 1 : -1);
    let base = "translateY(-50%)";
    if (el.classList.contains("center")) base = "translate(-50%,-50%)";
    else if (el.classList.contains("upper")) base = "translateX(-50%)";
    else if (mobileQ.matches) base = "";
    el.style.opacity = o.toFixed(3);
    el.style.transform = `${base} translateY(${y.toFixed(1)}px)`;
  }

  function tick(now) {
    time = now / 1000;
    const target = scrollY;
    cur = reduce ? target : cur + (target - cur) * 0.14;
    if (Math.abs(target - cur) < 0.3) cur = target;

    // scenes: text, video, halls
    let active = -1;
    scenes.forEach((s, i) => {
      const p = (cur - tops[i]) / (hs[i] - vh);
      if (cur + vh * 0.5 >= tops[i] && cur + vh * 0.5 < tops[i] + hs[i]) active = i;
      if (p < -1.2 || p > 2.2) return;
      s.style.setProperty("--p", clamp(p).toFixed(4));
      s.querySelectorAll(".beat").forEach(b => {
        if (!cfg[i].late) beat(b, p, i === 0 ? -9 : -0.25, 1.25);
        else if (b.classList.contains("late")) beat(b, p, 0.5, 1.25);
        else beat(b, p, -0.25, 0.5);
      });
      const v = s.querySelector(".bg-video");
      if (v) {
        const w = smooth(clamp((p + 0.2) / 0.4)) * (1 - smooth(clamp((p - 0.85) / 0.3)));
        s.style.setProperty("--v", w.toFixed(3));
        if (w > 0.02 && v.paused) v.play().catch(() => {}); else if (w <= 0.02 && !v.paused) v.pause();
      }
      s.querySelectorAll(".halls li").forEach((li, k) => li.style.setProperty("--o", smooth(clamp((p + 0.25 - k * (mobileQ.matches ? 0.015 : 0.06)) / 0.2)).toFixed(3)));
    });

    // which two shapes, and how far between them
    let k = 0;
    while (k < keys.length - 1 && cur >= keys[k + 1]) k++;
    let t = 0;
    if (k < keys.length - 1 && cur > keys[k]) t = clamp(((cur - keys[k]) / (keys[k + 1] - keys[k]) - 0.38) / 0.4);
    if (cur < keys[0]) t = 0;
    const A = cfg[k], B = cfg[Math.min(k + 1, cfg.length - 1)];
    const te = smooth(t);

    // light
    const I = mix(A.light.i, B.light.i, t);
    const c = A.light.c.map((v, j) => Math.round(mix(v, B.light.c[j], t)));
    lightEl.style.setProperty("--lx", mix(A.light.x, B.light.x, te) + "%");
    lightEl.style.setProperty("--ly", mix(A.light.y, B.light.y, te) + "%");
    lightEl.style.setProperty("--lc", `rgb(${c})`);
    lightEl.style.setProperty("--lr", (34 + I * 76) + "%");
    lightEl.style.setProperty("--li", (0.35 + I * 0.65).toFixed(3));

    // box for the line
    const box = cb => {
      const m = mobileQ.matches;
      const hasText = cb === cfg[0] ? false : true;
      const x = m ? 0.5 : cb.box.x;
      const y = m ? (cb.name === "flight" || cb.name === "hall" || cb.name === "dream" || cb.name === "sunrise" || cb.name === "point" ? cb.box.y : 0.34) : cb.box.y;
      const size = m ? Math.min(cb.box.s * vw * 0.95, vh * (hasText ? 0.5 : 0.8)) : cb.box.s * Math.min(vw, vh);
      return { x: x * vw, y: y * vh, s: size, a: cb.box.a };
    };
    const bA = box(A), bB = box(B);
    const bx = mix(bA.x, bB.x, te), by = mix(bA.y, bB.y, te), bs = mix(bA.s, bB.s, te);
    const alpha = mix(bA.a, bB.a, t);
    for (let i = 0; i < N * 2; i += 2) {
      // slight breathing so the line is never frozen
      const w = reduce ? 0 : Math.sin(time * 0.8 + i * 0.015) * 0.0025;
      // unwind to a straight line, then wind into the next shape
      let sx, sy;
      if (t < 0.5) { const u = smooth(t * 2); sx = mix(A.shape[i], LINE[i], u); sy = mix(A.shape[i + 1], LINE[i + 1], u); }
      else { const u = smooth((t - 0.5) * 2); sx = mix(LINE[i], B.shape[i], u); sy = mix(LINE[i + 1], B.shape[i + 1], u); }
      pts[i] = bx + (sx + w) * bs;
      pts[i + 1] = by + (sy - w) * bs;
    }

    // draw
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, vw, vh);
    // dust
    ctx.fillStyle = "rgb(214,190,144)";
    for (const m of motes) {
      const y = ((m.y - time * 0.004 * m.s - cur * 0.00004 * m.s) % 1 + 1) % 1;
      ctx.globalAlpha = (0.12 + 0.18 * Math.sin(time * m.s + m.ph) ** 2) * (0.4 + I * 0.6);
      ctx.beginPath(); ctx.arc(m.x * vw, y * vh, m.r, 0, 6.283); ctx.fill();
    }
    // the line
    ctx.lineJoin = ctx.lineCap = "round";
    ctx.globalAlpha = 0.62 * alpha;
    const dk = clamp((I - 0.85) / 0.3);
    const stroke = `rgb(${Math.round(mix(214, 140, dk))},${Math.round(mix(190, 104, dk))},${Math.round(mix(144, 56, dk))})`;
    ctx.strokeStyle = stroke;
    ctx.shadowColor = "rgba(232,200,140,.8)";
    ctx.shadowBlur = 10;
    ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < N * 2; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.stroke();
    // the comet: a bright point that keeps travelling along the line
    const head = Math.floor((((time * 0.07 + cur * 0.00012) % 1) + 1) % 1 * (N - 1));
    const tail = 36;
    ctx.shadowBlur = 18;
    for (let j = 1; j < tail; j++) {
      const a = head - j, b = head - j + 1;
      if (a < 0) break;
      ctx.globalAlpha = alpha * (1 - j / tail) * 0.95;
      ctx.lineWidth = 2.2 * (1 - j / tail) + 0.6;
      ctx.beginPath(); ctx.moveTo(pts[a * 2], pts[a * 2 + 1]); ctx.lineTo(pts[b * 2], pts[b * 2 + 1]); ctx.stroke();
    }
    ctx.globalAlpha = alpha; ctx.fillStyle = "#FFF4DC";
    ctx.beginPath(); ctx.arc(pts[head * 2], pts[head * 2 + 1], 2.4, 0, 6.283); ctx.fill();
    // place names on the flight
    const fw = (A.name === "flight" ? 1 - t : 0) + (B.name === "flight" ? t : 0);
    if (fw > 0.01) {
      ctx.shadowBlur = 0; ctx.globalAlpha = fw * 0.9; ctx.fillStyle = "#E6DECF";
      ctx.font = `italic ${Math.round(Math.max(15, bs * 0.022))}px "Cormorant Garamond", serif`;
      const ko = root.dataset.lang === "ko";
      ctx.textAlign = "left"; ctx.fillText(ko ? "서울" : "Seoul", pts[0] - 4, pts[1] + 30);
      const ny = Math.floor(N * 0.72);
      ctx.textAlign = "center"; ctx.fillText(ko ? "뉴욕" : "New York", pts[ny * 2], by + 0.26 * bs);
    }
    ctx.shadowBlur = 0; ctx.globalAlpha = 1;

    // letterbox, slate, header
    root.style.setProperty("--lb", (1 - smooth(clamp(cur / (vh * 0.7)))).toFixed(3));
    const onPaper = cur >= teaching.offsetTop - header.offsetHeight || cards.some(cd => { const r = cd.getBoundingClientRect(); return r.top < header.offsetHeight && r.bottom > 0; });
    header.classList.toggle("paper", onPaper);
    const sc = active >= 0 ? scenes[active] : null;
    if (sc && sc.dataset.no && !onPaper) {
      slateNo.textContent = sc.dataset.no;
      slateName.textContent = sc.dataset[root.dataset.lang === "ko" ? "capKo" : "capEn"];
      slate.style.setProperty("--so", "1");
      slate.style.setProperty("--sp", clamp((cur - tops[active]) / (hs[active] - vh)).toFixed(3));
    } else slate.style.setProperty("--so", "0");

    requestAnimationFrame(tick);
  }

  addEventListener("resize", layout);
  addEventListener("load", layout);
  layout();
  requestAnimationFrame(tick);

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
  btn.addEventListener("click", () => setLang(root.dataset.lang === "en" ? "ko" : "en"));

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
