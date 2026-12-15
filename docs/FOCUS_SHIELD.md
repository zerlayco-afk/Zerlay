# ZERLAY Focus Shield: technical feasibility report

Status: **website + browser extension built** (branch `feature/focus-shield`, e2e `tests/e2e/s29.js`). iOS and Android: not started (see sections 2–3).
Website first, native apps after.

## Built so far (web)
- **Migration** `supabase/migrations/025_focus_shield.sql` (additive) + `supabase/rollback/025_focus_shield.down.sql`.
  It must run on production **before** this code is deployed: `DATABASE_URL=... node scripts/migrate.mjs`, done by an adult with database access.
- **Server:** `lib/shield.ts` (domain cleaning, pairing codes, shield window), `lib/server/shield.ts`, `lib/actions/shield.ts`.
  - The device API is `/api/shield/pair`, `/api/shield/state` and `/api/shield/end`. It uses Bearer device tokens. Only token hashes are stored, and tokens can be revoked.
  - `startFocus` takes `shield: boolean`.
- **UI:** a Focus Shield card on `/app/focus` with:
  - the site list, presets and the "turn on with every session" toggle;
  - "Connect browser" (one-time code) and the list of connected browsers with "Disconnect";
  - a plain note that a website can't block phone apps, and a notification permission prompt.
  - The timer has a per-session shield switch and a "Focus Shield is on" badge. A system notification is shown when focus ends (if allowed).
- **Extension:** `extension/` (MV3, en/ru/az). The download zip `public/downloads/zerlay-focus-shield.zip` is built by `python3 scripts/pack-extension.py`.
  - Blocks with `declarativeNetRequest` and needs no site access.
  - For sites the user allows (optional, per site), it shows the ZERLAY page with the timer instead of the browser's error page.
  - Rules have a local end alarm (fail-open). "Hold to end" works offline and syncs later.
  - Revoking the browser or logging out clears everything.
- **XP:** unchanged. A finished shielded session is paid once by the existing server check; ending it early pays nothing. Tested in s29.
- **Pause** lifts restrictions until the session is resumed.

Items marked *(verify)* must be re-checked against current Apple / Google documentation at build time.

---

## 0. What ZERLAY already has (inspected)

| Piece | Where | Reused by Focus Shield |
|---|---|---|
| Server-side focus sessions (`running/paused/completed/abandoned`, 1 live session per user, max 4 h) | `focus_sessions`, `lib/actions/focus.ts` | Yes: a shielded session **is** a normal focus session |
| Server decides completion: XP only when the full timer ran (`finishFocusSession`, grace window) | `lib/server/engine.ts` | Yes, unchanged |
| No duplicate XP: award keyed `focus:<sessionId>`, row locked `for update`, status moves to `completed` once | `engine.ts`, `awardStudyPoints` | Yes |
| Anti-idle "tab active" pings (max 1 per 50 s) | `focusPing` | Yes |
| Expired sessions settled by cron / on next start | `settleExpiredFocus` | Yes |
| Live timer on every page | `FocusWatcher.tsx` | Shows a shield icon |
| Cookie sessions (hashed tokens in `sessions`) | `lib/server/auth.ts` | Pattern copied for extension tokens |
| Migrations run by hand: `node scripts/migrate.mjs` (not on deploy) | `scripts/migrate.mjs` | New additive migration `025` |

**Conclusion:** the trusted part (timer, verification, XP, no double claims) already exists on the server. Focus Shield adds **restrictions** around it. The XP rules do not change, and **no extra XP is paid for using the shield**, so nobody gains by gaming it.

---

## 1. Website (Next.js)

### What a normal website can and cannot do
- **Can:** run the timer, show a full-screen focus mode, keep the session in sync with the account, notice when the tab is hidden (already used for anti-idle), show a browser notification when the session ends *while a ZERLAY tab is open*, and refuse duplicate XP.
- **Cannot:** block other websites, other tabs or **any installed app** on a phone or computer. A web page is sandboxed and has no access to other tabs or apps. The UI will say this plainly.

### Website blocking = a browser extension (feasible)
- **Manifest V3 extension** for Chrome, Edge, Brave and Opera; Firefox also supports MV3 `declarativeNetRequest` *(verify the minimum version)*.
- **How it blocks:** `declarativeNetRequest` dynamic rules redirect blocked domains to a page inside the extension showing "Focus Shield is on" with the remaining time.
  - The browser applies the rules itself, so the extension **never reads browsing history or page contents**.
  - The only permission needed is to act on the blocked domains.
- **Pairing:**
  - On `/app/focus/shield` the user presses "Connect browser" and gets a one-time code.
  - The extension exchanges the code for a **device token**. It is random, only its hash is stored in the database, it can be revoked in settings, and it is only allowed to *read shield state* and *end the session early*.
  - The login cookie is never shared with the extension.
- **Sync:**
  - The extension asks `GET /api/shield/state` (Bearer device token) about every 30 s, and immediately when the browser starts.
  - The answer is: `{active, endsAt, domains}`.
- **Fail-open safety (never stuck blocked):**
  - The extension sets a `chrome.alarms` alarm at `endsAt` and removes all rules then, even when it is offline.
  - On every browser start it drops rules whose `endsAt` has passed.
  - If the server says "no session", the token is revoked, or the user logs out, all rules are removed.
  - Hard ceiling: 4 h, the existing focus maximum.
- **Emergency exit:**
  - The extension popup and the website both have an "End session" button.
  - It ends the session as `abandoned` with no XP, after a 3-second hold to prevent taps by accident.
  - It is never hidden.
- **Completion notification:**
  - The extension uses `chrome.notifications` at `endsAt`, which works without a ZERLAY tab open.
  - The website uses the Notification API when its tab is open.
  - Real push to a closed browser needs Web Push with a service worker, which is a later, optional step.
- **Safari** needs the extension wrapped in a macOS/iOS app with Xcode and an Apple developer account (see the iOS section). Later.
- **Publishing:**
  - A Chrome Web Store developer account is required (one-time fee). The account holder must meet Google's age requirement *(verify)*, so a **parent/guardian registers it**.
  - Until then, the extension can be tested "unpacked" (developer mode).

### Database (additive, reversible)
Migration `025_focus_shield.sql` plus a rollback file:
- `focus_sessions.shield boolean not null default false`
- `shield_lists (user_id pk, domains text[] not null default '{}', updated_at)`. These are the user's own chosen domains, not usage data.
- `shield_devices (id, user_id, token_hash unique, kind 'extension'|'ios'|'android', label, created_at, last_seen_at, revoked_at)`
- `shield_pair_codes (code_hash, user_id, expires_at)`. Codes last 10 minutes and are used once.

Nothing is deleted or rewritten. An adult with database access runs `node scripts/migrate.mjs` on production.

### Web user flow (the 8 steps)
1. **Focus → Shield** tab.
2. Pick sites to block: presets (YouTube, TikTok, Instagram, X, Reddit, Twitch, Netflix) plus custom domains. Apps are picked in the phone apps.
3. Choose duration (existing 5–240 min presets).
4. **Start Focus** starts a normal focus session with `shield = true`.
5. Paired extension / phone apps turn restrictions on within about 30 s, or at once on mobile through the app.
6. The remaining timer shows in the shield screen, the floating watcher, the extension badge and the phone apps.
7. A completion notification appears and the server pays XP once (existing logic).
8. Restrictions are lifted by the server state **and** independently by the local alarm.

### Web verdict: **Feasible. Build first.** Estimated: website and API ~1–2 days; extension ~2 days; tests ~1 day.

---

## 2. iOS app

### Apple's official Screen Time API
| Framework | Role |
|---|---|
| **FamilyControls** | Asks permission. `AuthorizationCenter.shared.requestAuthorization(for: .individual)` (iOS 16+) lets a person restrict **their own** device. `FamilyActivityPicker` lets them choose apps, categories and websites. |
| **ManagedSettings** | `ManagedSettingsStore().shield.applications / .applicationCategories / .webDomains` turns the shield on. `store.clearAllSettings()` lifts it. |
| **DeviceActivity** | `DeviceActivityCenter.startMonitoring(schedule:)` plus a **DeviceActivityMonitor extension**, whose `intervalDidEnd` lifts the shield **even if the app was killed or the phone restarted**. |
| ShieldConfiguration / ShieldAction extensions | Custom ZERLAY-branded blocking screen and its buttons. |

### Privacy (strong by design)
- The picker returns **opaque tokens**. ZERLAY never learns which apps the person picked, their names, or how they are used.
- Tokens stay on the device in an App Group. Nothing about app usage is sent to the server.
- The server only sees: session started, ended and verified.

### Reliability
- The restriction store is kept by iOS across restarts.
- `intervalDidEnd` in the monitor extension clears it when time ends.
- The app also clears it at launch if the session is over, and when the server says the session ended.
- **Permission revoked:** if the user turns it off in Settings → Screen Time, `authorizationStatus` is no longer `.approved`. The app shows "Shield is off" and the session continues as a normal focus session. The extension cannot block without the permission, so it never blocks wrongly.
- **Emergency exit:** an "End session" button in the app clears the store at once and ends the session with no XP.
- **Limitation:** DeviceActivity schedules have a **minimum length of about 15 minutes** *(verify)*. Sessions under 15 minutes need a tested workaround, or the shield is limited to sessions of 15 minutes or more.
- FamilyControls needs a **real iPhone**. The simulator is not enough.

### Entitlement and App Store (do not assume approval)
- `com.apple.developer.family-controls` works for **development** builds once enabled for the App ID.
- **Distribution** (TestFlight / App Store) needs a **separate request to Apple** ("Family Controls (Distribution)"), sent for the app **and each extension** bundle ID. Apple can refuse or take weeks. **No approval is assumed.**
- An **Apple Developer Program** membership (annual fee) is required. Enrollment requires an adult or an organization, so a **parent/guardian or a registered company must enroll** and sign the agreements.
- App Review: a thin wrapper around the website risks rejection as "minimal functionality". A native Focus Shield screen plus the timer makes the app substantial.

### Build shape
A SwiftUI app with the native Focus Shield, timer and sign-in.
- Other ZERLAY pages can open in a web view.
- Targets: app, DeviceActivityMonitor extension, ShieldConfiguration extension, ShieldAction extension, and one App Group.
- Talks to the same API with a device token, like the extension.
- Completion notifications are local notifications scheduled at the end time, so they work offline.

### iOS verdict: **Technically feasible with Apple's official API. Blocked on two adult/Apple steps:** developer enrollment by a guardian, and the distribution entitlement approval. Development can start once a Mac with Xcode and a real iPhone are available. This container cannot build iOS apps.

---

## 3. Android app

### Options compared
| Approach | Works for consumers? | Google Play policy | Verdict |
|---|---|---|---|
| **UsageStatsManager** (Usage access, granted by the user in Settings) + **foreground service** + a full-screen ZERLAY "blocked" screen over the chosen app | Yes, on Android 7+ | Allowed with a clear in-app disclosure. The foreground service needs a declared type: Android 14 requires one, likely `specialUse` with a written justification in Play Console *(verify)* | **Recommended** |
| AccessibilityService (reads the foreground app) | Yes | Restricted: Play requires a declaration and review, and non-accessibility uses are often rejected | Avoid |
| Device Owner / `setPackagesSuspended` | Only on managed or factory-reset devices | n/a | Not for consumers |
| Digital Wellbeing | No public API | n/a | Not possible |

### Design
- **Picking apps:**
  - Show launcher apps via a `<queries>` intent filter (MAIN/LAUNCHER).
  - **No `QUERY_ALL_PACKAGES`**, which is restricted on Play.
  - The chosen package names **stay on the device**.
- **Blocking:**
  - While a shield session runs, a foreground service with an ongoing notification showing the remaining time checks the foreground app every 1–2 s through UsageStats events.
  - If a chosen app comes to the front, the service opens the ZERLAY shield screen with the remaining time, "Back to focus" and "End session".
  - Any fallback that draws over other apps (`SYSTEM_ALERT_WINDOW`) needs its own permission. Avoid it if the activity approach works.
- **Fail-open:**
  - If the service is killed, nothing is blocked. The user is never trapped.
  - An `AlarmManager` alarm at the end time posts the completion notification and stops the service.
- **Restart:** a `BOOT_COMPLETED` receiver restarts the service only if the session is still running according to the server or local state. Otherwise it does nothing.
- **Permission revoked:** if usage access is removed, the service stops, shows "Shield is off", and the session continues without restrictions.
- **Device limits:**
  - Xiaomi, Huawei, Samsung and others kill background services aggressively.
  - The app needs a guided "allow background running / ignore battery optimization" step, and must say honestly that on some phones the shield can stop early.
  - It is less strict than iOS: a determined user can force-stop the app.
- **Privacy:** only "is the current foreground app on your list?" is checked, on the device. No usage history is stored or sent.

### Publishing
- A Google Play developer account (one-time fee, identity verification) is required, and its holder must be an adult, so a **guardian or company registers it**.
- A Data safety form and the special-permission declarations are required.

### Build shape
Kotlin app with the native shield and timer, plus web views for the rest. Same device-token API.

### Android verdict: **Feasible with UsageStats + foreground service.** Weaker than iOS: depends on the phone maker and the user can force-stop it. Needs an adult Play account. Can be built and tested on an emulator, but the final check must be on real phones from several makers.

---

## 4. XP rules (all platforms)
- XP comes only from the existing server check: the full timer ran (`finishFocusSession`). It is paid once per session id, under a row lock.
- A session cancelled with "End session" is **abandoned** and gets no XP.
- Clients (website, extension, apps) **never** send "I finished, pay me". They can only ask the server to check.
- Duplicate taps, two devices or retries hit an already-`completed` row and get nothing.
- Daily focus XP cap and anti-idle rules apply as today.

## 5. Safety and privacy summary
- Restrictions always have a local end time and are removed by the device itself even without internet (fail-open).
- "End session" is visible on every surface. There is no lock that cannot be undone.
- No browsing history, app usage history, or list of installed apps is sent to ZERLAY.
- Every permission is explained in plain words before the system prompt.
- Device tokens can be seen and revoked in Settings.

## 6. Steps an adult must do (user is under 18)
1. Run the database migration on production (`node scripts/migrate.mjs` with the production `DATABASE_URL`).
2. Chrome Web Store developer account to publish the extension.
3. Apple Developer Program enrollment, then the Family Controls (Distribution) entitlement request.
4. Google Play developer account, Data safety form, foreground-service and usage-access declarations.

## 7. Proposed order
1. **Web:** migration 025, shield list UI, pairing, `/api/shield/*`, shield mode in the focus screen, e2e tests.
2. **Browser extension** (Chrome/Edge MV3) in `extension/`, tested unpacked with Playwright.
3. **iOS** SwiftUI app (needs a Mac and an iPhone, plus Apple steps).
4. **Android** Kotlin app (emulator here, real phones later).
