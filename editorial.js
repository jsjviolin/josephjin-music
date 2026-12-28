// Joseph Jin — editorial version: menu, words that light up, sideways photo strip, giant sliding words.
{
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = t => 1 - Math.pow(1 - t, 3);

  // ---- menu ----
  const menu = $("#menu"), btn = $("#menuBtn");
  const setMenu = open => { menu.classList.toggle("open", open); menu.setAttribute("aria-hidden", !open); btn.setAttribute("aria-expanded", open); };
  btn.addEventListener("click", () => setMenu(true));
  $("#menuClose").addEventListener("click", () => setMenu(false));
  $$("a", menu).forEach(a => a.addEventListener("click", () => setMenu(false)));
  addEventListener("keydown", e => { if (e.key === "Escape") setMenu(false); });

  // ---- split reveal paragraphs into words; *word* marks the accent ----
  $$(".reveal").forEach(p => {
    const parts = p.innerHTML.trim().split(/\s+/);
    p.innerHTML = parts.map(w => {
      const hi = /\*/.test(w);
      return `<span class="w${hi ? " hi" : ""}">${w.replace(/\*/g, "")}</span>`;
    }).join(" ");
  });

  // ---- fade-ups and photo wipes when they come into view ----
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -12% 0px" });
  $$(".up, .clip, .bio .photo").forEach(el => io.observe(el));

  // ---- scroll-driven pieces ----
  const strips = $$(".strip").map(s => ({ s, imgs: $$(".fr img", s), cnt: $(".count", s), track: $(".track", s), n: $(".count .n", s), bar: $(".count .bar-p i", s), count: $$("figure", s).length }));
  const giants = $$(".giant").map(g => ({ g, word: $(".word", g) }));
  let vh = innerHeight;
  // the strip stays pinned exactly as long as it takes the last photo to reach the right margin
  function sizeStrips() {
    strips.forEach(o => {
      const travel = Math.max(0, o.track.scrollWidth - innerWidth);
      o.s.style.height = (innerHeight + travel) + "px";
    });
  }
  sizeStrips();
  addEventListener("resize", sizeStrips);
  // each giant word is sized so it fits the screen width exactly (between the margins)
  function fitWords() {
    const W = innerWidth, pad = Math.min(56, Math.max(20, W * 0.04));
    giants.forEach(o => {
      o.word.style.fontSize = "";
      const span = [...o.word.children].find(s => s.offsetParent !== null) || o.word;
      const base = parseFloat(getComputedStyle(o.word).fontSize);
      const w = span.getBoundingClientRect().width;
      if (w > 0) o.word.style.fontSize = Math.min(base, base * (W - 2 * pad) / w * 0.98) + "px";
    });
  }
  fitWords();
  addEventListener("resize", fitWords);
  document.fonts && document.fonts.ready.then(() => { fitWords(); frame(); });
  $("#lang").addEventListener("click", () => setTimeout(() => { fitWords(); frame(); }, 0));
  addEventListener("load", () => { sizeStrips(); frame(); });
  $$(".strip img").forEach(im => im.complete || im.addEventListener("load", () => { sizeStrips(); frame(); }));
  // header takes the colour of the panel under it, with a solid band once we leave the hero
  const bar = $(".bar");
  const darkEls = () => $$(".panel.dark, .giant.dark");

  function frame() {
    vh = innerHeight;
    // words light up from the bottom third to the middle of the screen
    $$(".reveal").forEach(p => {
      if (p.offsetParent === null) return;
      const r = p.getBoundingClientRect();
      if (r.bottom < -vh || r.top > vh * 1.5) return;
      const words = p.children, n = words.length;
      const prog = clamp((vh * 0.82 - r.top) / (r.height + vh * 0.35));
      const lit = Math.round(prog * n);
      for (let i = 0; i < n; i++) words[i].classList.toggle("on", i < lit);
    });
    // photo strip: vertical scroll -> sideways
    strips.forEach(o => {
      const r = o.s.getBoundingClientRect();
      const t = clamp(-r.top / (r.height - vh));
      const max = o.track.scrollWidth - innerWidth;
      o.track.style.transform = `translate3d(${-max * t}px,0,0)`;
      o.bar.style.transform = `scaleX(${t})`;
      o.cnt.style.opacity = t > 0.985 ? "0" : "1";
      // each photo drifts a little inside its frame, against the direction of travel
      o.imgs.forEach(im => { const r2 = im.parentNode.getBoundingClientRect(); const c = Math.max(-0.6, Math.min(0.6, (r2.left + r2.width / 2) / innerWidth - 0.5)); im.style.transform = `translate3d(${(-c * 6).toFixed(2)}%,0,0)`; });
      o.n.textContent = String(1 + Math.min(o.count - 1, Math.floor(t * o.count))).padStart(2, "0");
    });
    // giant word slides right to left, sharpening as it arrives
    giants.forEach(o => {
      const r = o.g.getBoundingClientRect();
      const t = clamp(-r.top / (r.height - vh));
      const vis = [...o.word.children].find(s => s.offsetParent !== null) || o.word;
      const w = vis.getBoundingClientRect().width, W = innerWidth, pad = Math.min(56, Math.max(20, W * 0.04));
      // in from the right, then hold readable (drifting slowly if wider than the screen), then out to the left
      const holdA = pad, holdB = Math.min(pad, W - w - pad);
      let x;
      const start = W * 0.55;   // already half on screen when the section arrives
      if (t < 0.25) x = start + (holdA - start) * ease(t / 0.25);
      else if (t < 0.55) x = holdA + (holdB - holdA) * ((t - 0.25) / 0.3);
      else { const u = (t - 0.55) / 0.45; x = holdB + (-w - W * 0.1 - holdB) * u * u; }
      o.word.style.transform = `translate3d(${x}px,0,0)`;
      // blurred only while part of the word is still off the right edge; sharp the moment it is all in
      const blur = t < 0.5 ? Math.min(10, Math.max(0, x + w - W) / W * 40) : 0;
      o.word.style.filter = blur > 0.3 ? `blur(${blur.toFixed(1)}px)` : "none";
    });
    const y = 30;
    const heroPic = $(".hero .side figure").getBoundingClientRect();
    const overPic = scrollY < vh * 0.6 && heroPic.top <= y && heroPic.bottom > y && heroPic.left < 60;
    const onDark = overPic || darkEls().some(el => { const r = el.getBoundingClientRect(); return r.top <= y && r.bottom > y; });
    bar.classList.toggle("on-dark", onDark);
    bar.classList.toggle("solid", scrollY > vh * 0.6);
    // hero drifts and dims as the first panel slides over it
    const hero = $(".hero");
    const k = clamp(scrollY / vh);
    hero.style.transform = `scale(${1 - k * 0.06})`;
    hero.style.opacity = String(1 - k * 0.7);
  }
  let ticking = false;
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { frame(); ticking = false; }); } };
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", onScroll);
  // language switch changes which paragraph is visible
  $("#lang").addEventListener("click", () => setTimeout(frame, 0));
  frame();
}

// the violin loop plays only while it is on screen
(() => {
  const v = document.querySelector(".carn video");
  if (!v) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { v.removeAttribute("autoplay"); v.pause(); return; }
  new IntersectionObserver(([e]) => { if (e.isIntersecting) v.play().catch(() => {}); else v.pause(); }, { threshold: 0.2 }).observe(v);
})();
