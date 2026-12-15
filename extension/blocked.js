import { $, msg, localize, send, clock, holdButton } from "./shared.js";
localize();
const site = decodeURIComponent(location.hash.slice(1) || "");
$("#site").textContent = site;
document.title = `${msg("blockedTitle")} · ZERLAY`;

let tick = 0;
async function render() {
  const { state, base } = await chrome.storage.local.get({ state: null, base: "https://zerlay.onrender.com" });
  $("#open").href = `${base}/app/focus`;
  clearInterval(tick);
  if (!state || state.endsAt <= Date.now()) {
    // The session is over (or was ended): nothing is blocked any more, go back to the site.
    $("#left").textContent = "00:00";
    $("#note").textContent = msg("liftedReturn");
    if (site) setTimeout(() => location.replace(`https://${site}/`), 1200);
    return;
  }
  const upd = () => { const ms = state.endsAt - Date.now(); $("#left").textContent = clock(ms); if (ms <= 0) render(); };
  upd(); tick = setInterval(upd, 500);
}
holdButton($("#end"), 1500, async () => { await send({ type: "end" }); render(); });
chrome.storage.onChanged.addListener(render);
render();
