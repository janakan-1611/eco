# Verdant Watch — G0483 (Eco Ranger)

Original single-screen 2D HTML5 Canvas / vanilla JavaScript game.
**Playable objective:** Efficiently identify and remove pollution from Willowbend Reserve while protecting untouched native wildlife and flora.

## Static Release Files (Relative Paths Only)
- `index.html` — Semantic layout, HUD, accessible overlays, inline SVG favicon, relative links (`style.css`, `game.js`).
- `style.css` — Responsive 3-row viewport grid fitting the `960×540` logical canvas with reserved top HUD and bottom instructions/Retry bars, touch targets, `:focus-visible`, and `prefers-reduced-motion`.
- `game.js` — Single `requestAnimationFrame` loop, exact sprite-bound collision (`ENTITY_VISUAL_SCALE = 0.88`), two-level configs (`LEVEL_CONFIGS[1]`, `LEVEL_CONFIGS[2]`, `LEVEL2_CONSTRAINTS`), Web Audio API cues, and clean reset/flow handling. Zero external dependencies, zero debug overlays, zero global debug hooks.

Run locally from this folder with any static server, e.g.:
```powershell
python -m http.server 4830 --bind 127.0.0.1 --directory G0483
```

## Controls
- `Arrows` / `WASD` — Move focus across pollution markers, recycling bins, cleaned sites, and natural features
- `Enter` / `Space` or Left-Click — Identify / select / remove focused marker
- `1` (Plastic) · `2` (Metal) · `3` (Toxin) or click bin — Sort selected hazard into matching bin
- `F` or Right-Click — Ranger Scan pulse
- `P` / `Esc` — Pause / Resume
- `R` or **Retry** — Reset current stage cleanly
- `N` or **Next Level** — Advance to Level 2 after Level 1 victory
- **Play Again** — Restore Level 1 tutorial from Level 2 end screen
- `M` or sound button — Mute / unmute Web Audio cues

## Winning Steps
### Level 1 — Tutorial (`0/5 → 5/5`)
1. Click **Start Patrol**.
2. Select the marked **Plastic Bottle** (`(404, 252)` or `Enter`), then sort it into the blue **PLASTIC** bin (`[1]`, bin click, or re-click). This clears the hint and activates the remaining 4 hazards.
3. Clear the remaining 4 hazards:
   - **Oil Slick** → `[3]` **TOXIN**
   - **Toxic Barrel** → `[3]` **TOXIN**
   - **Crushed Can** → `[2]` **METAL**
   - **Litter Bag** → `[1]` **PLASTIC**
4. Avoid disturbing untouched natural features (butterfly, lily pad, pebble, mushroom, dragonfly — `-6%` purity each).

### Level 2 — Eco Ranger Challenge (`0/6 → 6/6`)
1. Click **Next Level** (or press `N`) after winning Level 1.
2. In Level 2, hazards **must** be sorted into their matching bin (`re-clicking` alone is rejected).
3. Clear **both dual simultaneous targets** (`l2-battery-1` → `[2]` **METAL** and drifting `l2-oil-1` → `[3]` **TOXIN**) within the **`6.5s` overlap window** so the indicator turns **`SYNCED`**.
4. Clear the remaining 4 hazards (including the drifting **Windblown Bag**):
   - **Windblown Bag** → `[1]` **PLASTIC**
   - **Plastic Bottle** → `[1]` **PLASTIC**
   - **Toxic Barrel** → `[3]` **TOXIN**
   - **Crushed Can** → `[2]` **METAL**
5. Avoid disturbing untouched natural features (`-8%` purity each).

## Clean-Folder Release Verification
- Copied `G0483/` to an isolated temp folder and verified:
  - Relative links (`style.css`, `game.js`) resolve inside the folder with no absolute paths or external network requests.
  - `node --check game.js` passed.
  - No `console.*`, `debugger`, `#coord-readout`, `drawBoundaryMarkers()`, or `window.verdantWatchSnapshot` debug hook in the release build.
  - Automated DOM-only walkthrough passed: **L1 (`5/5`, `Level 1 Cleared!`) → Next → L2 (`6/6`, `SYNCED`, `Reserve Restored!`) → Play Again (`L1`, `0/5`, `#dual-panel` hidden)**.

## AI Assistance & Team Changes
- **AI Assistance:** Built and iteratively refined with AI assistance (Antigravity / Gemini) for canvas scene art, layout fitting, unified keyboard/pointer controls, Web Audio API synthesis, state-driven motion feedback, Level 2 dual-target constraint logic, and automated Node VM verification.
- **Change Summary (Commits / Phases):**
  1. `g0483 project setup` — Created `G0483/` with `index.html`, `style.css`, `game.js`, Start button, and single `requestAnimationFrame` loop.
  2. `g0483 canvas layout` — Fitted `960×540` logical canvas with reserved top HUD, bottom instructions/Retry bars, and `getBoundingClientRect()` pointer mapping.
  3. `G0483 scene art` — Original Eco Ranger scene with contrast-separated layers, two-step hint flow, and inactive later hazards.
  4. `G0483 interactive objects` — Declarative `BIN_BLUEPRINT` / `OPENING_ENTITIES` pairs with position, shape, state (`inactive`/`idle`/`selected`/`completed`), and exact reset values.
  5. `G0483 controls` — Unified keyboard and pointer actions, visible bindings, auto-repeat suppression, and blur input clearing.
  6. `G0483 core rules` — Level 1 rule evaluation inside `update(dt)` with on-screen feedback pill.
  7. `G0483 interactions` — Exact sprite-bound hit testing (`ENTITY_VISUAL_SCALE = 0.88`), held-input guards, and `completedIds` double-credit prevention.
  8. `G0483 HUD` — Compact Level 1 goal progress bar, score, and elapsed timer.
  9. `G-0483 results and retry` — Direct win/loss detection, exact reasons, and `R` / Retry clean reset.
  10. `G0483 level 1 test` — Fresh-load Level 1 playthrough recorded in `README.md`.
  11. `G0483 level 2 layout` — Separate `LEVEL_CONFIGS[2]`, twin bridges, fallen log, Golden Hour palette, and `Next Level` button.
  12. `G0483 advanced rules` — Separate `LEVEL2_CONSTRAINTS` (`requireExplicitBinMatch`, `dynamicDriftPrecision`).
  13. `G0483 Hazard behaviour` — Separate dual target states (`A`/`B`), `overlapRemaining` countdown, expiry re-arm, and stage-clear gating.
  14. `G0483 Difficulty tuning` — Config-driven `LEVEL_CONFIGS[2].tuning` (`overlapWindowSec: 6.5`, `purityPenaltyOnNature: 8`) and expiry score rollback.
  15. `G0483 Level 2 goal` — `evaluateFinalOutcome()` mandatory checks and single-result `endCallCount` guard.
  16. `G0483 Motion feedback` — State-driven emerald success outline, crimson invalid-action cue, aligned hitboxes, and `prefers-reduced-motion`.
  17. `G0483 Sound cues` — Distinguishable Web Audio cues gated behind user input with mute toggle and visual equivalents.
  18. `G0483 Level flow` — Connected Start, L1, Next, L2, Win/Loss, Retry (current stage), and Play Again (L1 tutorial) with verified single RAF loop.
  19. `G0483 Regression tests` — Full L1 → L2 regression test suite (11/11 PASS).
  20. `G0483 Release check` — Removed debug overlays/global hook, fixed frame-1 drift offset so drifting hazards start at exact blueprint coordinates, verified clean-folder relative-path run, and finalized release documentation.

## Open Issues
- **Live Chrome visual & console check (unrun):** Automated browser verification could not connect to Chrome on this machine because remote debugging is not enabled (`DevToolsActivePort` missing; enable at `chrome://inspect/#remote-debugging`).
- **Real speaker audio audition (unrun):** Audio cues were verified via mock `AudioContext` oscillator counts; subjective volume/balance should be auditioned once in a real browser.
