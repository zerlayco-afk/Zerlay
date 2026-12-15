import { $, msg, localize, send, clock, holdButton } from "./shared.js";
localize();

let tick = 0;
async function render() {
  const { token, state, base, lastSync, lastError } = await chrome.storage.local.get({ token: null, state: null, base: "https://zerlay.onrender.com", lastSync: 0, lastError: null });
  $("#pair").hidden = !!token; $("#foot").hidden = !token;
  const live = !!token && !!state && state.endsAt > Date.now();
  $("#on").hidden = !live; $("#off").hidden = !token || live;
  $("#open").href = `${base}/app/focus`;
  $("#note").textContent = lastError === "revoked" && !token ? msg("revoked") : token && lastError === "offline" ? msg("offline") : "";
  clearInterval(tick);
  if (live) {
    const ul = $("#domains"); ul.replaceChildren(...state.domains.map((d) => Object.assign(document.createElement("li"), { textContent: d })));
    const upd = () => { const ms = state.endsAt - Date.now(); $("#left").textContent = clock(ms); if (ms <= 0) { clearInterval(tick); setTimeout(render, 1500); } };
    upd(); tick = setInterval(upd, 500);
    const origins = state.domains.flatMap((d) => [`*://${d}/*`, `*://*.${d}/*`]);
    const has = await chrome.permissions.contains({ origins }).catch(() => true);
    $("#nice").hidden = has;
    $("#niceBtn").onclick = () => chrome.permissions.request({ origins }).then(render, render);
    $("#sync").textContent = lastSync ? msg("synced", [new Date(lastSync).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })]) : "";
  }
}

$("#code").addEventListener("input", (e) => {
  const v = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
  e.target.value = v.length > 4 ? `${v.slice(0, 4)}-${v.slice(4)}` : v;
});
$("#pairForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("#pairBtn").disabled = true; $("#pairErr").textContent = "";
  const r = await send({ type: "pair", code: $("#code").value, base: $("#base").value.trim(), label: navigator.userAgentData?.brands?.find((b) => !/Not.A.Brand|Chromium/.test(b.brand))?.brand ?? "Chrome" });
  $("#pairBtn").disabled = false;
  if (!r?.ok) { $("#pairErr").textContent = msg(`err_${r?.error ?? "server"}`); return; }
  render();
});
holdButton($("#end"), 1500, async () => { const r = await send({ type: "end" }); if (r?.offline) $("#note").textContent = msg("endedOffline"); render(); });
$("#disc").addEventListener("click", async () => { if (confirm(msg("disconnectConfirm"))) { await send({ type: "disconnect" }); render(); } });

chrome.storage.onChanged.addListener(render);
render();
send({ type: "refresh" });
