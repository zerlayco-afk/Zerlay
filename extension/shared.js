// Shared by the popup and the blocked page. No tracking, no remote code.
export const $ = (s) => document.querySelector(s);
export const msg = (k, subs) => chrome.i18n.getMessage(k, subs) || k;
export function localize(root = document) {
  root.querySelectorAll("[data-i18n]").forEach((el) => { el.textContent = msg(el.dataset.i18n); });
  root.querySelectorAll("[data-i18n-ph]").forEach((el) => { el.placeholder = msg(el.dataset.i18nPh); });
  root.querySelectorAll("[data-i18n-label]").forEach((el) => { el.setAttribute("aria-label", msg(el.dataset.i18nLabel)); });
  document.documentElement.lang = chrome.i18n.getUILanguage().slice(0, 2);
}
export const send = (m) => chrome.runtime.sendMessage(m);
export function clock(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return `${h ? `${h}:` : ""}${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}`;
}
/** Press and hold for `ms` to confirm: avoids ending a session by a stray click. */
export function holdButton(btn, ms, onDone) {
  let t = null, start = 0, raf = 0;
  const fill = btn.querySelector(".fill");
  const reset = () => { clearTimeout(t); cancelAnimationFrame(raf); t = null; if (fill) fill.style.transform = "scaleX(0)"; };
  const step = () => { if (fill) fill.style.transform = `scaleX(${Math.min(1, (Date.now() - start) / ms)})`; raf = requestAnimationFrame(step); };
  const down = (e) => { if (e.type === "keydown" && e.key !== " " && e.key !== "Enter") return; if (t) return; e.preventDefault(); start = Date.now(); step(); t = setTimeout(() => { reset(); onDone(); }, ms); };
  btn.addEventListener("pointerdown", down); btn.addEventListener("keydown", down);
  ["pointerup", "pointerleave", "pointercancel", "keyup", "blur"].forEach((ev) => btn.addEventListener(ev, reset));
}
