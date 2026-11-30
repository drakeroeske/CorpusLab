# Corpus clean redesign mockup

A clickable, single-file mockup of the redesigned Today, Workout, Progress and Social tabs. It keeps the Corpus brand (bone, logo pink, Pear Sans / Geist / Geist Mono) with a cleaner layout and Apple-style motion. Nothing here is wired to the real app; the data is made up.

## Run it

```bash
npx vite mockup-clean --config mockup-clean/vite.config.mjs --port 5175
```

Then open http://localhost:5175. On a wide screen it shows in a phone frame with review notes beside it; on a phone it fills the screen.

## What's in it

- **Today** opens on a greeting ("Hi Drake. How are you feeling today?") with **Start check-in**. The check-in has every field the app has: watch sync, body weight, sleep hours, sleep quality, energy, stress, the soreness body map (front/back, tap to cycle), the experiment question, More details (HRV, resting HR, steps, notes), Save and Skip (assume 70). After that: the readiness dial with its breakdown, Start workout, alerts, the workout, activities, goals, fuel and the week.
- **Workout**: one exercise at a time with steppers, Log set and a rest timer.
- **Progress**: recovery by muscle, goals, an e1RM trend chart (hover or arrow keys, with a table view) and history.
- **Social**: crew streak, feed with PR cards and reactions, crews.

## Design rules applied

- **Clean**: 8pt spacing, a 12/14/16/20/24/32 type scale, pink as the one accent, one main button per screen, 44px tap targets, empty states.
- **Apple design**: large titles that fold into a frosted bar, a floating glass tab bar, spring-driven sheets that follow the finger, keep a flick's speed and can be caught mid-way.
- **Web interface guidelines**: visible focus, focus kept inside open sheets, `aria-live` toasts, tabular numbers, `Intl` dates, the URL hash follows the tab, reduced motion / reduced transparency / more contrast.
- Sentence-case titles; the Today title is the date.

Fonts in `fonts/` are copies of the self-hosted ones in `client/src/assets/fonts/` (OFL).
