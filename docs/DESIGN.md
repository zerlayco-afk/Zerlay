# ZERLAY design system — Nordic Mist

Nordic Mist is the default palette (id `sage` in the database, kept so no migration is needed): a pale misty blue-white with deep navy text and slate-teal buttons (light), or a deep navy night (dark). Token names `--color-violet*` hold the **accent** (kept for history). Other palettes can be picked in Settings (`lib/palettes.ts`: Dusty Blue, Lavender, Momentum, Midnight, Ocean, Forest, Sunset), or an accent bought in the Store. Do not hard-code hex values in components; use tokens.

| Token | Dark | Light | Use |
|---|---|---|---|
| `ink-950` | #141a24 | #eef1f7 (mist) | page background |
| `ink-900` / `850` / `800` / `700` | #1a2230 / #1e2735 / #232d3d / #2b3648 | #ffffff / #f6f8fb / #e6eaf3 / #d9dfec | surfaces, highlights |
| `line` / `line-strong` | white 7% / 12% | #dde3ee / #c5cee0 | borders |
| `fg` / `fg-2` / `muted` | #eef1f7 / #c9d2e2 / #9aa6ba | #2c4565 (navy) / #3e5574 / #53627a | text levels (all ≥ 4.5:1 on surfaces) |
| `violet` (accent) | #9fb2d3 (dusty blue) | #4d6872 (slate teal, white text 5.9:1) | primary actions |
| `violet-2` / `violet-3` / `violet-deep` | #b0c0dc / #b7c6e0 / #7f93b8 | #526d77 / #3f5a66 / #36505b | gradients, accent text |
| `on-accent` | #141a24 | #ffffff | text on accent buttons |
| `tg-3` | #c3bde0 | #6f78a8 | end of gradient headings, AI moments |
| `--card-shadow` | soft dark drop | soft navy drop | cards (`rounded-3xl`) |

The landing hero is a misty panel (`.hero-mist`) with dusty-blue (#9FB2D3) watercolour hills and the 3D logo. The focus timer is a translucent accent "glass" card (`.focus-glass`) with Pomodoro / Short break / Long break tabs. Home shows "Today's progress" as four ring cards (`TodayProgress`).

## Where each theme applies

- **Public pages** (landing, pricing, sign-in, public profiles, `/demo/tour`): `<html data-theme>` holds the visitor's choice from the sun/moon toggle (saved in `localStorage` as `zerlay-theme`, applied before first paint by the script in `app/layout.tsx`). Without a choice they follow the system setting.
- **App and admin**: the `.zapp` wrapper's `data-theme` is the user's setting (light, dark or system) and overrides the page. `data-theme="site"` means "follow the page". Admin and the sandbox payment page stay dark.
- Never use `white/N` or `#fff` for surfaces or lines: use `fg/N`, `line`, `--surface-a/b`, so both themes work.
- The 3D logo switches to a dark violet-ink mark on light pages.

## Type

- Body: **Inter Tight** (Latin, Latin-ext, Cyrillic — all Azerbaijani letters verified by render test).
- Headings (`h1–h3`, `--font-display`): **Geologica** (Latin, Latin-ext, Cyrillic). Replaced Bricolage Grotesque, which had no ə/Ə and no Cyrillic (render test, Dec 2026).
- Numbers/timers: Geist Mono.

## Calm focus

Timer and execution screens add the `calm` class: muted violet accent (#6d5bb5), animated background hidden. Keep these screens free of badges, confetti and bright colour until the session ends.

## Rules

- Primary button: gradient `violet-2 → violet`, `text-on-accent`.
- 8-px spacing grid; cards `rounded-2xl`, 1-px `line` border.
- Every layout is checked at 1440, 1280, 820 and 390 px, dark and light, with no sideways scroll, clipped text or overlapping controls.

## Later, the coach character

Later is ZERLAY's fluffy orange coach (`components/later`). He is drawn in SVG, not loaded as an image file, so he stays sharp at any size and needs no assets.
- `Later`: the character. Eyes follow the pointer, he blinks and breathes. Moods: `happy`, `excited`, `worried`.
- `LaterInline`: Later next to a heading. Tap him for a motivating line.
- `LaterBuddy`: lives on every app page. Drag him anywhere (or move him with arrow keys); he remembers the spot. Tap for a tip for the page, unfinished tasks with a Start button, a quick "add a task for today" box and "Talk to Later". Every 40–70 s he walks to a new spot and gives a tip ("Stay here" stops that). He reminds you of tasks still open today, at most every 2 hours. Hidden on focus and execution pages and on the coach page.
- Lines live in `messages/*.json` under `later.q1`–`later.q12`.
- All motion stops under `prefers-reduced-motion`.
