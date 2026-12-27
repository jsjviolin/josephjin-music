// Joseph Jin — language toggle, films, lesson inquiry form. The journey itself is journey3d.js.
// Apps Script web app URL goes here after deployment (see apps-script/Code.gs).
const INQUIRY_ENDPOINT = "";

{
  const root = document.documentElement;
  const isKo = () => root.dataset.lang === "ko";

  // ---- language ----
  const btn = document.getElementById("lang");
  const titles = { en: "Joseph Jin | Violinist and Conductor", ko: "진요셉 | 바이올리니스트 · 지휘자" };
  document.querySelectorAll("option[data-ko]").forEach(o => (o.dataset.en = o.textContent));
  function setLang(l) {
    root.dataset.lang = l; root.lang = l;
    document.title = titles[l];
    document.querySelectorAll("option[data-ko]").forEach(o => (o.textContent = o.dataset[l]));
    try { localStorage.setItem("jj-lang", l); } catch (e) {}
    dispatchEvent(new Event("resize"));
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
