# Weight Trend

A calm, offline-first daily weight logger for phones, tablets, and desktops. Log a reading in seconds and watch gap-aware **7-day and 14-day moving average curves** smooth out daily water fluctuations, paired with weekly pace and a realistic goal countdown.

- **Status**: `v001 · Beta` (pending GitHub Pages deployment)
- **Planned URL**: `https://peterkuo.github.io/weight-trend/`
- **Privacy**: 100% client-side. No account, no cloud sync, no ads, and zero external runtime CDNs.

## Features

- **Opens ready to explore**: Includes 35 days of realistic sample data so you can see how daily fluctuations compare against the 7-day and 14-day trend lines right away. Clear it in one click when starting your own log.
- **Gap-aware smoothing (EMA / SMA)**: Uses time-decay Exponential Moving Average by default (handling missed days smoothly, inspired by Happy Scale), with a switch to calendar-window Simple Moving Average.
- **Goal countdown & checkpoints**: Tracks remaining trend weight, completion bar, weekly pace, gentle intermediate milestones, and an estimated target date (hidden gracefully when pacing is steady or opposite).
- **Fast daily logging**: Local-date default, `−0.1` / `+0.1` quick steppers, optional note, edit/delete with single-step Undo, and instant `kg` / `lb` conversion.
- **Backups & portability**: One-click JSON backup export and validated import (merge or replace), CSV export with formula-injection protection, and confirmation dialog before clearing all data.
- **Accessible & responsive**: Pure inline SVG chart with interactive point inspection, desktop two-column layout, mobile single-column thumb-friendly controls (≥ 44px touch targets), and safe-area padding.

## Page views

On the official site, [GoatCounter](https://www.goatcounter.com/help/privacy) counts online page visits under the fixed path `/weight-trend/`. The request uses a fixed title and a random cache buster. It excludes URL parameters, fragments, weight entries, notes, and actions. Local previews, offline launches, and downloaded HTML files skip counting.

## Updates and offline use

Browser tabs check for a new release each time you open or reload the page. An installed app keeps a separate copy — use **? → Check for updates and install** inside the installed app to upgrade. Both modes keep their last complete copy offline.

Use **Ctrl+S**, **⌘S**, or **? → Download offline HTML** to save a fixed standalone HTML snapshot that never updates itself even online.

For **iPhone / iPad**, open Safari → Share → Add to Home Screen. For **Android**, open Chrome → ⋮ menu → Install or Add to Home screen.

## Languages

`Beta` provides full English and Traditional Chinese (`zh-TW`) app UI along with the starter's 18-language help, install, update, and history labels (app-specific keys in the other 16 languages currently fall back to English). Automatic detection uses the browser's primary language or English if unsupported.

## Version history

Open **?** and expand **Version history** while online to open or download earlier published builds with isolated preferences.

## Development

Use Node.js 22.15+ or 24+ and Git. Run from the project root:

```sh
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

Open [the preview](http://127.0.0.1:4173/). Before publishing to GitHub Pages, `tools/directory-names.json` already contains all 18 localized display names.

## Author and license

I write under the pen name TaiOne, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they’ll bring Taiwan a little closer to your heart.

[MIT License](LICENSE) · [Handoff](docs/HANDOFF.md) · [Rights](docs/RIGHTS.md)
