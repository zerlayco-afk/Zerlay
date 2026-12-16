// Runs only on the ZERLAY website (see "content_scripts" in manifest.json). It reads nothing from the page.
// When a focus session starts, pauses, resumes or ends there, the site fires "zerlay:focus-changed" and the
// extension syncs right away, instead of waiting for its next 30-second check.
(() => {
  const ping = () => { try { chrome.runtime.sendMessage({ type: "refresh" }).catch(() => {}); } catch { /* extension was reloaded */ } };
  window.addEventListener("zerlay:focus-changed", ping);
  ping();
})();
