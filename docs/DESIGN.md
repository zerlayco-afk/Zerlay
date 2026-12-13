# ZERLAY design system — Midnight Violet

## Palette (tokens in `app/globals.css`)

Midnight navy canvas, electric violet for actions and AI moments, cyan for highlights (XP, progress, galaxy). Token names `--color-violet*` hold the **accent**: violet by default, or the accent theme the user bought in the Store. Do not hard-code hex values in components; use tokens.

| Token | Dark | Light | Use |
|---|---|---|---|
| `ink-950` | #05060b | #f5f6fb | page background |
| `ink-900` / `850` / `800` / `700` | #090b13 / #0d1019 / #121522 / #1a1e2e | #ffffff / #fbfbfe / #eceef6 / #dfe2ee | surfaces, raised surfaces |
| `fg` / `fg-2` / `muted` / `subtle` | #f3f3f7 / #c9cad6 / #8a8ca0 / #868aa3 | #12131c / #2f3142 / #555872 / #5f637e | text levels (all ≥ 4.5:1 on surfaces) |
| `violet` (accent) | #7c3aed | same | primary actions |
| `violet-2` / `violet-3` / `violet-deep` | #8b5cf6 / #c4b5fd / #5b21b6 | — / #6d28d9 / — | gradients, accent text |
| `on-accent` | #ffffff (violet), #0b0716 on the lighter store accents | same | text on accent buttons |
| `z-cyan` | #22d3ee | #0b5f73 | highlights: XP, progress, galaxy |
| `z-green` / `z-pink` / `z-blue` / `z-orange` | #4ade80 / #f472b6 / #60a5fa / #fb923c | #166534 / #9d174d / #1d4ed8 / #9a3412 | status, charts |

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
