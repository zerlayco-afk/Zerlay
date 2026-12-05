# ZERLAY design system — "Warm Dawn"

## Palette (tokens in `app/globals.css`)

Token names `--color-violet*` are historical: they now hold the **accent (ember)**. Do not hard-code hex values in components; use tokens.

| Token | Dark | Light | Use |
|---|---|---|---|
| `ink-950` | #0f0c0a | #f8f3ec | page background |
| `ink-900` / `850` / `800` / `700` | #15110e / #1a1511 / #211b16 / #2c241d | #fffcf8 / #fffaf4 / #f1e9de / #e6dccd | surfaces, raised surfaces |
| `fg` / `fg-2` / `muted` / `subtle` | #f7f1ea / #d9cfc4 / #9d9184 / #6d6359 | #1e1813 / #3f342a / #6f6355 / #988b7c | text levels |
| `violet` (accent) | #ee8f4a | same | primary actions, highlights |
| `violet-2` / `violet-3` / `violet-deep` | #f8b86e / #fcd3a5 / #c75a24 | — / #a8481a / — | gradients, accent text |
| `on-accent` | #1b1008 | same | text on accent buttons (never white) |
| `z-green` / `z-pink` / `z-blue` / `z-orange` | #7bd389 / #f2789a / #8ab4e8 / #f59e5b | #2f8f4e / #c43d63 / #3a6fb0 / #b8571a | status, charts |

Light theme uses the same warm hues, darker where text contrast needs it.

## Where each theme applies

- **Public pages** (landing, pricing, sign-in, public profiles, `/demo/tour`): `<html data-theme>` holds the visitor's choice from the sun/moon toggle (saved in `localStorage` as `zerlay-theme`, applied before first paint by the script in `app/layout.tsx`). Without a choice they follow the system setting.
- **App and admin**: the `.zapp` wrapper's `data-theme` is the user's setting (light, dark or system) and overrides the page. `data-theme="site"` means "follow the page". Admin and the sandbox payment page stay dark.
- Never use `white/N` or `#fff` for surfaces or lines: use `fg/N`, `line`, `--surface-a/b`, so both themes work.
- The 3D logo switches to a dark warm-ink mark on light pages.

## Type

- Body: **Inter Tight** (Latin, Latin-ext, Cyrillic — all Azerbaijani letters verified by render test).
- Headings (`h1–h3`, `--font-display`): **Bricolage Grotesque** for now.
  Render test (Dec 2026): it has **no ə/Ə and no Cyrillic** — the browser falls back. Must be replaced before the az/ru launch (candidates that pass the test: Geologica, Onest, Commissioner, Montserrat, Unbounded).
- Numbers/timers: Geist Mono.

## Calm focus

Timer and execution screens add the `calm` class: muted accent (#c99a72), animated background hidden. Keep these screens free of badges, confetti and bright colour until the session ends.

## Rules

- Primary button: gradient `violet-2 → violet`, `text-on-accent`.
- 8-px spacing grid; cards `rounded-2xl`, 1-px `line` border.
- Every layout is checked at 1440, 1280, 820 and 390 px, dark and light, with no sideways scroll, clipped text or overlapping controls.
