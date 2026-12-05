# Living Galaxy

What users spend XP on. A sleeping star system (star **Solmira**, 5 planets, station **Haven**, beacons,
satellites, a moon, a garden module and an asteroid belt) comes back to life piece by piece.

## Rules (lib/game/galaxy.ts, unit tested)
- 14 objects, **5400 XP** to restore everything (small 40–110, medium 300–600, large 1500/1600).
  Upgrades cost ×1.5 (≈8130 XP), an optional "mastered" layer.
- The star is not bought. It brightens with the focus streak (dim → amber → warm → gold).
- Inactivity only adds dust and dims the star (after 1 grace day, full after 6 more days).
  Nothing is ever removed; the next completed focus session clears it.
- Prices/decay can be tuned by admins in `app_config` key `galaxy`
  (`{"prices":{"planet-orin":1800},"upgradeFactor":1.5,"graceDays":1,"dustDays":6}`).
- XP can never be bought with money and purchases are never refunded for money.

## Purchases
`advanceGalaxyObject` (lib/actions/galaxy.ts) runs in one transaction with the user row locked, re-reads the
current level and the server price, spends through `spendXp` with a unique ledger key
`galaxy:<object>:<level>` and stores the ledger row id in `galaxy_objects`. Migration 013 is additive;
revert with `drop table if exists galaxy_objects` (ledger rows stay).

## Rendering
- `components/app/galaxy/engine.ts`: plain three.js, loaded only when the 3D view opens. Low-poly style:
  planets are displaced icospheres (real crater/plateau/band relief, flat-shaded facets, banded colours),
  upgrades add rings and moonlets. Everything is
  procedural (GLSL noise, canvas textures, primitive geometry). Quality tiers low/medium/high change pixel
  ratio, star count, geometry detail, belt size and ship count; rendering pauses when hidden or off-screen.
- 2D illustrated view (SVG) is used for low quality, `prefers-reduced-motion`, and when WebGL is missing.
  It is also the server-rendered default and a full keyboard/screen-reader alternative.
- Sound is off by default (a short WebAudio chime, no audio files).

## Third-party assets
None. No models, textures, fonts or sounds were downloaded for the galaxy, so there is nothing to license
beyond three.js itself (MIT, already a dependency).

## Translations
`messages/{en,ru,az}.json`, namespace `galaxy`. The ru and az texts are drafts that need native-speaker
review. `node scripts/i18n-check.mjs` fails on missing keys or placeholder mismatches.

## Visual check (test database only)
`node scripts/galaxy-shots.mjs` refuses to run unless DATABASE_URL and BASE_URL are on localhost.
Screenshots go to `shots/galaxy/` (git-ignored).
