# Breathe

Guided breathing to calm down, focus, or fall asleep.

**Live app:** https://hsnatbnc.github.io/breathe/

![screenshot](screenshot.png)

## Features

- **Five patterns:** Box 4-4-4-4 (focus), 4-7-8 Relax (sleep), Coherent 5.5-5.5 (balance), Energize (physiological sigh: in, top-up sip, long out) and Custom (set your own in / hold / out / hold seconds in half-second steps).
- **A breathing orb** that expands as you breathe in, rests while you hold and contracts as you breathe out, with the phase label ("Breathe in", "Hold", "Breathe out") and a seconds countdown. Its colour shifts with each phase.
- **Session length** of 1, 3, 5 or 10 minutes, or no limit. Timed sessions are rounded to whole breaths so you never stop mid-inhale.
- **Progress ring, breath counter, time left,** plus pause, resume and stop.
- **Optional sound cues**, made on the fly with the Web Audio API (no audio files), and **optional vibration** at each phase change. Both settings are remembered.
- **Keeps the screen awake** during a session with the Screen Wake Lock API, where supported.
- **Simple stats:** total sessions, total minutes and your current daily streak (sessions of 30 seconds or more count).
- **"What it's for" sheet** for each pattern: what it helps with and how to do it.
- Slowly drifting full-screen gradient, light and dark themes, and a calmer opacity-based animation when *Reduce motion* is on.
- Keyboard: <kbd>Space</kbd> starts, pauses and resumes; <kbd>Esc</kbd> stops.
- Home-screen shortcuts for Box breathing and 4-7-8 (`./?start=box`, `./?start=relax`).

## Install on your phone

- **iOS (Safari):** open the link, tap **Share**, then **Add to Home Screen**.
- **Android (Chrome):** open the link, tap the **⋮ menu**, then **Install app** (or **Add to Home screen**).

Once installed it works fully offline.

## Privacy

No accounts, no tracking, data stays on your device. Settings and stats live in your browser's `localStorage` and are never sent anywhere. The app makes no network requests beyond loading its own files.

## Run locally

```sh
python3 -m http.server
```

Then open http://localhost:8000/.

## Tech notes

- Plain HTML, CSS and vanilla JavaScript. No build step, no frameworks, no external requests, system fonts only.
- The breathing engine runs on `requestAnimationFrame` with an accumulated clock, so pausing, resuming and backgrounding never drift. Leaving the app pauses the session automatically.
- Orb colour transitions use a registered CSS custom property (`@property --phase`).
- Service worker (`sw.js`) precaches every file and serves cache-first, falling back to `index.html` for navigations.
- All paths are relative, so the app works under any sub-path (such as GitHub Pages).

## License

MIT, see [LICENSE](LICENSE).
