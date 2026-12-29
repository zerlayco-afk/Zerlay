# ZERLAY design system — Momentum

## Palette (tokens in `app/globals.css`)

Momentum palette: Deep Navy #111827 canvas, Electric Violet #7657F6 for actions and AI moments, cyan for highlights (XP, progress, galaxy). Token names `--color-violet*` hold the **accent**: violet by default, or the accent theme the user bought in the Store. Do not hard-code hex values in components; use tokens.

| Token | Dark | Light | Use |
|---|---|---|---|
| `ink-950` | #0b1120 | #f8fafc (Soft White) | page background |
| `ink-900` / `850` / `800` / `700` | #111827 (Deep Navy) / #151d2e / #1a2233 / #232d40 | #ffffff / #fbfcfe / #f1f3f6 / #e5e7eb | surfaces, raised surfaces |
| `fg` / `fg-2` / `muted` / `subtle` | #f8fafc / #e5e7eb / #9ca3af / #94a3b8 | #111827 / #374151 (Slate) / #4b5563 / #4b5563 | text levels (all ≥ 4.5:1 on surfaces) |
| `violet` (accent) | #7657f6 (Electric Violet) | same | primary actions |
| `violet-2` / `violet-3` / `violet-deep` | #8b72f8 / #b9a9fb / #5a3fd9 | — / #5b3fe0 / — | gradients, accent text |
| `on-accent` | #ffffff (violet), #0b0716 on the lighter store accents | same | text on accent buttons |
| `z-cyan` | #22d3ee | #0b5f73 | highlights: XP, progress, galaxy |
| `z-green` / `z-pink` / `z-blue` / `z-orange` | #a7f3d0 (Fresh Mint) / #f472b6 / #60a5fa / #fb923c | #047857 / #9d174d / #1d4ed8 / #9a3412 | status, charts |

Light theme lines use Cool Grey #E5E7EB. Fresh Mint is too light for text on white, so light theme uses #047857 for success text.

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
