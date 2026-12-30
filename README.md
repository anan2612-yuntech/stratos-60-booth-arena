# STRATOS // 60 — Esports Booth Reflex & Aim Arena

**Cloud9 × JetBrains: Sky's The Limit Hackathon — Category 3: Event Mini Game**

`STRATOS // 60` is a zero-tutorial, 60-second esports reflex & aim-precision mini-game engineered specifically for **live offline event booths** (zero Wi-Fi required). Fans step up to the booth PC or touchscreen, click or tap through three escalating competitive phases, receive a **5-axis Esports Scouting Card**, and watch their live score & arcade tag flash onto a **separate 2nd-monitor Broadcast Leaderboard** synced 100% locally.

### Live Screenshots
| Player Booth Station (`index.html`) | 2nd-Monitor Live Arena Display (`leaderboard.html`) |
|---|---|
| ![Booth Station](./docs/preview_booth.png) | ![Live Leaderboard](./docs/preview_monitor.png) |

---

## Why It's Built for Live Event Booths

- **Under 60 Seconds Per Run (+ 20s Judge Express Mode):** Keeps event booth lines moving smoothly while delivering a dramatic 3-phase competitive arc:
  1. **Phase 1 (0–20s) — Flick Calibration (`1.0x`):** Crisp concentric bullseye targets (`OUTER / INNER / CRIT`).
  2. **Phase 2 (20–42s) — Tactical Mix (`1.5x`):** Adds gliding **Strafe Orbs**, high-speed **Reflex Nodes** (tracking real millisecond reaction time), and crimson **Decoy Hazards (`✕`)** that reward esports trigger discipline.
  3. **Phase 3 (42–60s) — Skyline Overdrive (`2.0x`):** High-tempo clutch finale with golden `2X` Overdrive Cores for a crowd-pleasing buzzer-beater finish.
- **Zero-Wi-Fi Dual-Monitor Broadcast Leaderboard (`leaderboard.html`):** Click **"Open 2nd-Monitor Live Leaderboard"** from the title screen (or booth drawer) to drag a live arena scoreboard onto a second monitor. Real-time score, combo, phase, accuracy, and "NEW BOOTH RECORD!" banners sync locally via `BroadcastChannel` + `localStorage` with **zero internet dependency**.
- **Sustained Kiosk Reliability:** Clean state-machine reset (`ATTRACT → COUNTDOWN → PLAYING → SUMMARY`), optional 25-second idle auto-reset, and a hidden **Booth Staff Controls Drawer (`Ctrl+Shift+B`)** with CSV export, demo score reset, and instant clear.
- **100% Original Assets & Zero-Copyright Procedural Audio:** Custom HTML5 Canvas 2D visuals and a procedural Web Audio API esports synthesizer (pentatonic combo chimes, crit harmonics, phase risers, countdown ticks) with zero third-party copyrighted audio or IP.

---

## Quick Start (Runs 100% Offline)

**Requirements:** Node.js 20+ (zero external npm packages needed!)

```bash
# 1. Run automated unit tests (scoring, telemetry, offline leaderboard, spawner)
node --test tests/*.test.mjs

# 2. Launch offline booth server
node server.mjs
```

- **Player Booth Station:** `http://127.0.0.1:4173/`
- **2nd-Monitor Live Leaderboard:** `http://127.0.0.1:4173/leaderboard.html`

Or simply deploy the repository directly to any static host (GitHub Pages / Netlify / Cloudflare Pages).

---

## Project Architecture

```text
├── index.html                  # Primary player booth station (60fps canvas + attract/HUD/scouting UI)
├── leaderboard.html            # 2nd-monitor live broadcast leaderboard (zero Wi-Fi)
├── server.mjs                  # Zero-dependency local offline booth HTTP server
├── styles/booth.css            # Esports broadcast UI & responsive booth styling
├── src/
│   ├── engine/
│   │   ├── scoring.js          # Pure scoring math, reaction median, 5-axis radar & rank grading
│   │   ├── leaderboard.js      # Offline localStorage persistence, CSV export & BroadcastChannel sync
│   │   ├── spawner.js          # 3-phase non-overlapping arena target director
│   │   └── audio.js            # Zero-copyright procedural Web Audio API synth engine
│   ├── game/
│   │   ├── game.js             # 60fps Canvas loop, particles, screen-shake & booth kiosk state machine
│   │   └── radar.js            # 5-axis esports skill radar renderer
│   └── monitor/
│       └── monitor.js          # Real-time 2nd-monitor broadcast display controller
├── tests/
│   └── engine.test.mjs         # Node native unit test suite
├── AI_SHOWCASE.md              # Optional Bonus Prize write-up (JetBrains + AI workflow)
└── LICENSE                     # MIT Open-Source License
```

---

## JetBrains Tooling

Built and verified with **JetBrains WebStorm** (JavaScript/HTML5/CSS3 editing, built-in Node.js test runner for `tests/engine.test.mjs`, local run configuration for `server.mjs`, and code inspections). See [`AI_SHOWCASE.md`](./AI_SHOWCASE.md) for the complete AI + JetBrains development workflow story.

## License

MIT License — see [`LICENSE`](./LICENSE).
