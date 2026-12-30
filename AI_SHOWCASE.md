# AI & JetBrains Workflow Showcase — Building STRATOS // 60

*Submission for the **Best AI-Powered Workflow Story ($1,000 Bonus Prize)** at Cloud9 × JetBrains: Sky's The Limit Hackathon.*

---

## The Challenge: Building a Zero-Wi-Fi Dual-Monitor Esports Booth Game Solo

Event booths at esports tournaments are notoriously harsh environments for software: venue Wi-Fi drops constantly, dozens of fans cycle through every hour with zero patience for tutorials, and staff need a second TV/monitor displaying live hype scores without configuring a backend database.

To hit a **60fps arcade feel + offline dual-screen sync + clean automated tests** on a tight hackathon timeline, I combined **JetBrains WebStorm** with AI-assisted architecture and verification.

---

## How JetBrains Tools Powered the Build

1. **Modular Separation in JetBrains WebStorm:**
   - I separated pure game math (`src/engine/scoring.js`, `src/engine/leaderboard.js`, `src/engine/spawner.js`) from Canvas rendering (`src/game/game.js`) so WebStorm's built-in **Node.js Test Runner** could execute `node --test tests/*.test.mjs` in under 100ms on every refactor.
2. **Real-Time Dual-Window Debugging:**
   - Using WebStorm's built-in Run Configuration for `server.mjs`, I ran the player booth (`index.html`) and 2nd-monitor display (`leaderboard.html`) side-by-side to verify `BroadcastChannel` + `localStorage` offline synchronization and kiosk auto-reset behavior without any external server.
3. **Static Code Inspections & Clean Zero-Dependency Architecture:**
   - WebStorm's inspections caught unused variables, edge cases in DOM null guards, and ES module import paths, letting the final build run with **zero third-party runtime dependencies** and **zero copyrighted assets** (including a custom procedural Web Audio API sound synthesizer).

---

## Key AI-Assisted Breakthroughs

- **Designing the 3-Phase 60-Second Pacing Curve:** Iterated on target lifetimes, decoy caps (strictly `<= 1` concurrent decoy so the arena never locks out valid targets), and non-overlapping spawn geometry so beginners immediately feel heroic while competitive players chase `S+ SKYLINE ACE` rank.
- **Procedural Zero-Copyright Sound Engine:** Instead of risking DMCA or license issues with external MP3s, generated pentatonic combo escalation chimes, crit harmonics, and phase transition risers directly in `src/engine/audio.js` using Web Audio oscillators.
- **Automated Regression Suite:** Generated and verified unit tests covering precision rings (`CRIT/INNER/OUTER`), median reaction milliseconds, tie-breaker leaderboard sorting, CSV export, and boundary-safe spawning.

*(Tip before submitting: Add 2–3 real screenshots of your project running inside JetBrains WebStorm — e.g. the passing Node test runner & Run Configuration — right here in `docs/` and link them!)*
