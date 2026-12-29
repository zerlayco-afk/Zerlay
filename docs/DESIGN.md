# ZERLAY design system — Sage + Cream

## Palette (tokens in `app/globals.css`)

Sage + Cream is the default palette: calm sage green on a warm off-white (light) or a deep green-grey (dark). Token names `--color-violet*` hold the **accent** (kept for history): sage by default, another palette picked in Settings (`lib/palettes.ts`: Dusty Blue, Lavender, Momentum, Midnight, Ocean, Forest, Sunset), or an accent bought in the Store. Do not hard-code hex values in components; use tokens.

| Token | Dark | Light | Use |
|---|---|---|---|
| `ink-950` | #121815 | #f7f8f4 (Warm Off-white) | page background |
| `ink-900` / `850` / `800` / `700` | #182019 / #1c251f / #222c25 / #2b372f | #ffffff / #fbfcf9 / #eef3ef / #dce9e1 (Soft Sage) | surfaces, highlights |
| `line` / `line-strong` | white 7% / 12% | #e3e9e4 / #cbd7cf | borders |
| `fg` / `fg-2` / `muted` | #f1f4ef / #dce9e1 / #a3b3aa | #35443d (Forest Slate) / #45554d / #56665e | text levels (all ≥ 4.5:1 on surfaces) |
| `violet` (accent) | #8ba99a (Sage Green) | #4f6f5f (deeper sage, so white text passes 4.5:1) | primary actions |
| `violet-2` / `violet-3` / `violet-deep` | #9db8aa / #a9c4b6 / #6f8f7f | #587a68 / #4a6a5a / #3e5a4c | gradients, accent text |
| `on-accent` | #13201a | #ffffff | text on accent buttons |
| `tg-3` | #b9afcf (Muted Lavender) | #6e5f96 | end of gradient headings, AI moments |
| `z-green` | #a7d9bc | #3f7a5a | success |

Sage #8BA99A is too light for white text, so light mode uses a deeper sage for buttons; dark mode keeps #8BA99A with dark text. Mist Blue #DCE5EA and Muted Lavender #B9AFCF appear in celebrations and AI accents.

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
