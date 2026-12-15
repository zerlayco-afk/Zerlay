# ZERLAY Focus Shield (browser extension)

Manifest V3 extension for Chrome, Edge, Brave and Opera. It blocks the sites a user chose on
ZERLAY (Focus → Focus Shield), only while a shielded focus session runs.

- **Pairing:** a one-time code from `/app/focus` is exchanged for a device token at `/api/shield/pair`.
- **Sync:**
  - every 30 s it calls `GET /api/shield/state`;
  - rules are `declarativeNetRequest` dynamic rules;
  - an alarm at the end time removes them even offline.
- **Privacy:** no browsing history, no page content, no analytics. Only the user's own site list is used.
- **Optional per-site access:** lets blocked pages open `blocked.html` with the timer. Without it, the browser shows its own "blocked" page.
- **Install for testing:** `chrome://extensions` → Developer mode → Load unpacked → this folder.
- **Pack:** `python3 scripts/pack-extension.py` → `public/downloads/zerlay-focus-shield.zip`.
- **Publishing:**
  - Chrome Web Store needs a developer account registered by an adult (parent/guardian).
  - Before publishing, remove the `localhost` / `127.0.0.1` entries from `host_permissions`; they are only for local testing.
