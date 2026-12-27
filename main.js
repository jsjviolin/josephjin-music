// Joseph Jin — scroll film engine + language + inquiry form
// Apps Script web app URL goes here after deployment (see apps-script/Code.gs).
const INQUIRY_ENDPOINT = "";

(() => {
  const root = document.documentElement;
  const scenes = [...document.querySelectorAll(".scene")];
  const light = document.getElementById("light");
  const rail = [...document.querySelectorAll("#rail li")];
  const threadFill = document.getElementById("threadFill");
  const header = document.querySelector(".top");
  const teaching = document.getElementById("teaching");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = t => t * t * (3 - 2 * t);
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => a + (b - a) * t;

  const cfg = scenes.map(s => {
    const [i, x, y, c] = s.dataset.light.split(",");
    return { i: +i, x: +x, y: +y, c: hex(c) };
  });

  function beatState(el, p, a, b) {
    const ramp = 0.12;
    let o = smooth(clamp((p - a) / ramp)) * (1 - smooth(clamp((p - (b - ramp)) / ramp)));
    if (reduce) o = p > a && p < b ? 1 : 0;
    const y = (1 - o) * 28 * (p < (a + b) / 2 ? 1 : -1);
    const base = el.classList.contains("center") ? "translate(-50%,-50%)" : "translateY(-50%)";
    el.style.opacity = o.toFixed(3);
    el.style.transform = `${base} translateY(${y.toFixed(1)}px)`;
  }

  function frame() {
    const vh = innerHeight, sy = scrollY;
    let active = 0;
    scenes.forEach((s, idx) => {
      const top = s.offsetTop, h = s.offsetHeight;
      const p = clamp((sy - top) / (h - vh));
      s.style.setProperty("--p", p.toFixed(4));
      if (sy + vh * 0.5 >= top) active = idx;
      const beats = s.querySelectorAll(".beat");
      const hasLate = s.querySelector(".beat.late");
      beats.forEach(b => {
        if (!hasLate) beatState(b, p, idx === 0 ? -0.2 : 0.06, 0.92);
        else if (b.classList.contains("late")) beatState(b, p, 0.5, 0.96);
        else beatState(b, p, 0.04, 0.52);
      });
      if (s.id === "door") s.style.setProperty("--d", smooth(clamp((p - 0.42) * 2.6)).toFixed(3));
      const v = s.querySelector(".bg-video");
      if (v) { const on = p > 0 && p < 1; if (on && v.paused) v.play().catch(() => {}); if (!on && !v.paused) v.pause(); }
    });

    // light travels between scenes
    const s = scenes[active], next = cfg[active + 1] || cfg[active];
    const p = clamp((sy - s.offsetTop) / (s.offsetHeight - vh));
    const t = smooth(clamp((p - 0.7) / 0.3));
    const a = cfg[active];
    const I = mix(a.i, next.i, t);
    const c = a.c.map((v, k) => Math.round(mix(v, next.c[k], t)));
    light.style.setProperty("--lx", mix(a.x, next.x, t) + "%");
    light.style.setProperty("--ly", mix(a.y, next.y, t) + "%");
    light.style.setProperty("--lc", `rgb(${c.join(",")})`);
    light.style.setProperty("--lr", (34 + I * 80) + "%");
    light.style.setProperty("--li", (0.35 + I * 0.65).toFixed(3));

    rail.forEach(li => li.classList.toggle("on", li.dataset.for === s.id));
    const end = teaching.offsetTop - vh;
    threadFill.style.setProperty("--t", (clamp(sy / end) * 100).toFixed(2) + "%");
    const onPaper = sy >= teaching.offsetTop - 70 || isOverCard();
    header.classList.toggle("paper", onPaper);
    document.body.classList.toggle("on-paper", sy >= teaching.offsetTop - vh * 0.5);
  }
  const cards = [...document.querySelectorAll(".card")];
  function isOverCard() {
    return cards.some(c => { const r = c.getBoundingClientRect(); return r.top < 60 && r.bottom > 30; });
  }

  let ticking = false;
  addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { frame(); ticking = false; }); } }, { passive: true });
  addEventListener("resize", frame);
  frame();

  // language
  const btn = document.getElementById("lang");
  const titles = { en: "Joseph Jin | Violinist and Conductor", ko: "진요셉 | 바이올리니스트 · 지휘자" };
  document.querySelectorAll("option[data-ko]").forEach(o => (o.dataset.en = o.textContent));
  function setLang(l) {
    root.dataset.lang = l; root.lang = l;
    document.title = titles[l];
    document.querySelectorAll("option[data-ko]").forEach(o => (o.textContent = o.dataset[l]));
    try { localStorage.setItem("jj-lang", l); } catch (e) {}
  }
  let saved = null; try { saved = localStorage.getItem("jj-lang"); } catch (e) {}
  if (saved) setLang(saved);
  btn.addEventListener("click", () => setLang(root.dataset.lang === "en" ? "ko" : "en"));

  // inquiry form
  const form = document.getElementById("inquiry");
  const note = document.getElementById("formNote");
  const msg = {
    need: { en: "Please add your name and a valid email.", ko: "성함과 이메일을 입력해 주세요." },
    sending: { en: "Sending...", ko: "보내는 중..." },
    ok: { en: "Thank you. Your inquiry has been sent, and Joseph will reply soon.", ko: "감사합니다. 문의가 전달되었습니다. 곧 답장드리겠습니다." },
    preview: { en: "Preview only: the form will be connected before launch.", ko: "미리보기입니다. 공개 전에 문의 접수가 연결됩니다." },
    fail: { en: "Something went wrong. Please try again in a moment.", ko: "전송에 실패했습니다. 잠시 후 다시 시도해 주세요." }
  };
  const say = k => (note.textContent = msg[k][root.dataset.lang]);
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const fd = new FormData(form);
    if (fd.get("website")) return; // bot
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
})();
