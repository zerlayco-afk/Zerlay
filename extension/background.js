// ZERLAY Focus Shield service worker.
// Safety rules: restrictions exist only while a shielded focus session runs on the server, and every
// rule has a local end time. When that time passes the rules are removed here, even with no internet
// (fail-open). Logging out, revoking the device or an unknown token removes everything at once.

const DEFAULT_BASE = "https://zerlay.onrender.com";
const POLL = "zs-poll", END = "zs-end";
const MAX_MS = (4 * 60 + 5) * 60 * 1000; // never longer than the longest focus session (4 h) plus a margin

const get = () => chrome.storage.local.get({ base: DEFAULT_BASE, token: null, state: null, lastSync: 0, lastError: null });

async function clearRules() {
  const old = await chrome.declarativeNetRequest.getDynamicRules();
  if (old.length) await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: old.map((r) => r.id) });
  await chrome.alarms.clear(END);
  await chrome.action.setBadgeText({ text: "" });
}

export const originsFor = (d) => [`*://${d}/*`, `*://*.${d}/*`];

/**
 * Blocking works with no access to any site. Chrome only lets an extension *redirect* a page it has
 * access to, so for sites the user allowed (optional, per site) the page opens the ZERLAY "blocked"
 * screen with the timer; other sites show the browser's own "blocked" error.
 * Everything else the site loads (frames, data requests, scripts, media, images) is blocked too, so a tab
 * that was already open (YouTube, X and others load new pages without a full page load) stops working as well.
 */
const SUB_TYPES = ["sub_frame", "xmlhttprequest", "script", "media", "image", "stylesheet", "font", "websocket", "object", "ping", "other"];
async function rulesFor(domains) {
  const rules = [];
  for (const [i, d] of domains.entries()) {
    const nice = await chrome.permissions.contains({ origins: originsFor(d) }).catch(() => false);
    rules.push(
      { id: i * 2 + 1, priority: 1, action: nice ? { type: "redirect", redirect: { extensionPath: `/blocked.html#${encodeURIComponent(d)}` } } : { type: "block" }, condition: { requestDomains: [d], resourceTypes: ["main_frame"] } },
      { id: i * 2 + 2, priority: 1, action: { type: "block" }, condition: { requestDomains: [d], resourceTypes: SUB_TYPES } },
    );
  }
  return rules;
}

/** Tabs already open on a blocked site switch to the ZERLAY page (only for sites the user gave access to). */
async function coverOpenTabs(domains) {
  for (const d of domains) {
    const origins = originsFor(d);
    if (!(await chrome.permissions.contains({ origins }).catch(() => false))) continue;
    const tabs = await chrome.tabs.query({ url: origins }).catch(() => []);
    for (const t of tabs) await chrome.tabs.update(t.id, { url: chrome.runtime.getURL(`blocked.html#${encodeURIComponent(d)}`) }).catch(() => {});
  }
}

async function badge(state) {
  if (!state) return chrome.action.setBadgeText({ text: "" });
  const min = Math.max(1, Math.ceil((state.endsAt - Date.now()) / 60000));
  await chrome.action.setBadgeBackgroundColor({ color: "#7c5cff" });
  await chrome.action.setBadgeText({ text: min > 99 ? "99+" : `${min}m` });
}

/** Applies a state from the server (or null). endsAt is a local timestamp. */
async function setState(state) {
  await chrome.storage.local.set({ state });
  if (!state || state.endsAt <= Date.now() || !state.domains.length) return clearRules();
  const old = await chrome.declarativeNetRequest.getDynamicRules();
  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: old.map((r) => r.id), addRules: await rulesFor(state.domains) });
  await chrome.alarms.create(END, { when: state.endsAt });
  await badge(state);
  await coverOpenTabs(state.domains);
}

/** Without the server: keep the last known restriction only until its own end time. */
async function enforceLocal() {
  const { state } = await get();
  if (!state || state.endsAt <= Date.now()) { await chrome.storage.local.set({ state: null }); return clearRules(); }
  await badge(state);
}

async function api(path, init = {}) {
  const { base, token } = await get();
  return fetch(`${base}${path}`, { ...init, cache: "no-store", credentials: "omit", headers: { ...(init.headers || {}), Authorization: `Bearer ${token}`, "Content-Type": "application/json" } });
}

async function fromServer(r) {
  if (r.status === 401) { await chrome.storage.local.set({ token: null, state: null, lastError: "revoked" }); await clearRules(); return; }
  if (!r.ok) { await chrome.storage.local.set({ lastError: "server" }); return enforceLocal(); }
  const s = await r.json();
  await chrome.storage.local.set({ lastSync: Date.now(), lastError: null });
  if (!s.active) return setState(null);
  const endsAt = Date.now() + Math.min(MAX_MS, Math.max(0, s.remainingSec * 1000)); // device clock may be wrong: use the remaining time
  return setState({ sessionId: s.sessionId, endsAt, domains: (s.domains || []).slice(0, 50) });
}

let polling = null;
async function poll() {
  if (polling) return polling;
  polling = (async () => {
    const { token } = await get();
    if (!token) { await chrome.storage.local.set({ state: null }); return clearRules(); }
    try {
      // An "End session" pressed while offline is sent first, so the server does not turn the shield back on.
      const { pendingEnd } = await chrome.storage.local.get({ pendingEnd: null });
      if (pendingEnd) {
        const r = await api("/api/shield/end", { method: "POST", body: JSON.stringify({ sessionId: pendingEnd }) });
        if (r.ok || r.status === 400 || r.status === 401) await chrome.storage.local.set({ pendingEnd: null });
        if (r.ok) return fromServer(r);
      }
      await fromServer(await api("/api/shield/state"));
    }
    catch { await chrome.storage.local.set({ lastError: "offline" }); await enforceLocal(); }
  })().finally(() => { polling = null; });
  return polling;
}

async function boot() {
  await chrome.alarms.create(POLL, { periodInMinutes: 0.5 });
  await enforceLocal();
  await poll();
}
chrome.runtime.onStartup.addListener(boot);
chrome.runtime.onInstalled.addListener(boot);

chrome.alarms.onAlarm.addListener(async (a) => {
  if (a.name === END) {
    const { state } = await get();
    await chrome.storage.local.set({ state: null });
    await clearRules();
    if (state) chrome.notifications.create("zs-done", { type: "basic", iconUrl: "icons/128.png", title: chrome.i18n.getMessage("doneTitle"), message: chrome.i18n.getMessage("doneBody") });
    setTimeout(poll, 3000); // lets the server settle the session (it pays XP itself)
  } else if (a.name === POLL) {
    await poll();
  }
});

// Access granted from the popup: switch those sites to the ZERLAY page right away.
chrome.permissions.onAdded.addListener(async () => { const { state } = await get(); if (state) await setState(state); });
chrome.permissions.onRemoved.addListener(async () => { const { state } = await get(); if (state) await setState(state); });

chrome.notifications.onClicked.addListener(async () => { const { base } = await get(); chrome.tabs.create({ url: `${base}/app/focus` }); });

chrome.runtime.onMessage.addListener((m, _sender, reply) => {
  (async () => {
    if (m.type === "pair") {
      const base = String(m.base || DEFAULT_BASE).replace(/\/+$/, "");
      if (!/^https:\/\/(www\.)?zerlay\.co$|^https:\/\/zerlay\.onrender\.com$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) return { ok: false, error: "badServer" };
      let r;
      try { r = await fetch(`${base}/api/shield/pair`, { method: "POST", credentials: "omit", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: m.code, kind: "extension", label: m.label || "" }) }); }
      catch { return { ok: false, error: "offline" }; }
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.token) return { ok: false, error: r.status === 429 ? "tooMany" : "badCode" };
      await chrome.storage.local.set({ base, token: j.token, lastError: null });
      await poll();
      return { ok: true };
    }
    if (m.type === "end") {
      const { state } = await get();
      if (!state) return { ok: true };
      try { await fromServer(await api("/api/shield/end", { method: "POST", body: JSON.stringify({ sessionId: state.sessionId }) })); }
      catch {
        // Offline: the emergency exit still works. Restrictions lift now; the server is told on the next sync.
        await chrome.storage.local.set({ state: null, pendingEnd: state.sessionId });
        await clearRules();
        return { ok: true, offline: true };
      }
      return { ok: true };
    }
    if (m.type === "disconnect") { await chrome.storage.local.set({ token: null, state: null }); await clearRules(); return { ok: true }; }
    if (m.type === "refresh") { await poll(); return { ok: true }; }
    return { ok: false };
  })().then(reply, () => reply({ ok: false, error: "server" }));
  return true;
});
