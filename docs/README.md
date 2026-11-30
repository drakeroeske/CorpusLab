# Corpus design notes

One place to start. Each file below records a decision we agreed on, in the order it happened. The newest note wins when two disagree.

| Date | Note | What it covers |
|---|---|---|
| 2026-11-08 | [UI-REDESIGN.md](UI-REDESIGN.md) | Calmer look, fewer tabs (5 → 4), plain-language labels, first-run tour |
| 2026-11-09 | [CUSTOM-WORKOUTS.md](CUSTOM-WORKOUTS.md) | Rename RXS → Corpus, pledge hidden, custom exercises, freestyle and saved workouts |
| 2026-11-09 | [BRAND-PASS.md](BRAND-PASS.md) | Current colors: bone background, logo pink `#E94191`, logo black text |
| 2026-11-09 | [READINESS-RING.md](READINESS-RING.md) | Today cleanup, Space Grotesk body font (replaces Plex Mono), readiness ring |
| 2026-11-09 | [GYMS.md](GYMS.md) | Gym search (Google Places, OpenStreetMap fallback), check-ins, home gym, finding people at your gym |

## Superseded details

- **Colors and fonts in UI-REDESIGN.md** (cobalt, Archivo, Space Mono) were replaced by BRAND-PASS.md. Use the brand pass for colors.
- **Fonts in BRAND-PASS.md and READINESS-RING.md** (Plex Mono, Space Grotesk, Archivo Black / Anton, Inter) are replaced. Current fonts, self-hosted in `client/src/assets/fonts/` and set as tokens in `client/src/index.css`: Pear Sans (`--font-display`) for h1/h2, screen titles and big stat numbers (500/700, 20px+, -0.01em); Geist (`--font-body`) for body, buttons, labels and nav (400/500/600); Geist Mono (`--font-mono`, tabular) for sets, reps, weights, timers and numeric columns.
- **The RXS name** in UI-REDESIGN.md is out of date; the app is Corpus everywhere users can see it. The live site address is still `rxs-lab.pplx.app`.

## Adding a new note

Name it after the feature (for example `NUTRITION.md`), put the agreed date on the first line, and add a row to the table above.
