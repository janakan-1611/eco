# Verdant Watch — G0483 (Eco Ranger)

Single-screen 2D HTML5 Canvas nature-reserve game (`960×540` logical playfield, vanilla HTML/CSS/JS, one `requestAnimationFrame` loop).

## Levels
- **Level 1 (`LEVEL_CONFIGS[1]`)**: Two-step tutorial (`1. Identify → 2. Remove`) with static reserve obstacles (watchtower, sorting station, signpost, bridge, boulders). Clearing the marked plastic bottle unlocks the remaining 4 hazards (`5` total). Protected wildlife disturbance: `-6%` purity.
- **Level 2 (`LEVEL_CONFIGS[2]`, `LEVEL2_CONSTRAINTS`)**: Changed Golden Hour layout with twin boardwalk crossings and a fallen mossy log. `6` simultaneously active hazards with **dual simultaneous targets** (`l2-battery-1` ↔ `METAL [2]` and drifting `l2-oil-1` ↔ `TOXIN [3]`), **`6.5s` overlap window**, explicit bin-match rule (`bin-required`), continuous drift precision, and `-8%` nature disturbance penalty.

## Controls
- `Arrows` / `WASD`: move spatial focus across markers & bins
- `Enter` / `Space` or Left-Click: identify / select / remove
- `1` (Plastic) · `2` (Metal) · `3` (Toxin) or click bin: sort selected hazard
- `F` or Right-Click: Ranger Scan pulse
- `P` / `Esc`: pause · `R` / **Retry**: reset current stage · `N`: Next Level (on L1 win) · **Play Again**: restore L1 tutorial · `M`: mute

## L1 → L2 Regression Test Results
Executed sequentially against `G0483/game.js` in Node VM (stepping the real `requestAnimationFrame` loop).

| Check | Status | Actual Result |
| --- | --- | --- |
| Corner mapping (`0.5×` offset rect) | PASS | `TL(0,0)`, `TR(960,0)`, `BL(0,540)`, `BR(960,540)` |
| L1 boundaries & invalid cues | PASS | `x=416` miss, `x=415` hit, `[2]` `wrong-bin`, oil `inactive-hazard` |
| L1 failure condition | PASS | `purity=0%`, `mode=gameover`, `endCallCount=1` |
| Restart #1 (`R` key on L1 loss) | PASS | `level=1`, `purity=86`, `tutorialStep=identify`, `endCallCount=0` |
| L1 win (mixed pointer + keyboard) | PASS | `mode=victory`, `cleared=5/5`, `score=1230` |
| L2 old tactic & overlap expiry | PASS | Re-click blocked (`bin-required`); `7.0s` expiry rolled back `score=0` |
| L2 failure condition | PASS | `purity=0%`, `mode=gameover`, `level=2` |
| Restart #2 (`#retry-btn` on L2 loss) | PASS | `level=2`, `purity=82`, `dualTargets` reset (`pairLocked=false`) |
| L2 near-win & victory | PASS | `5/6` stayed `playing`, `6/6` `victory`, `endCallCount=1` |
| Restart #3 (`#play-again-btn`) | PASS | Restored L1 tutorial (`purity=86`, `hintRemoved=false`, `completedIds=[]`), `rafStartCount=1`, `rafRegs=197 === steps+1 (197)` |
| Blur clears held input | PASS | `heldKeys=[]` after `window` `blur` |

## Regressions Fixed Earlier in Suite
- Prevented `'expired'` dual-target badge from being overwritten back to `'idle'` on the next frame.
- Rolled back awarded score and reset streak on overlap expiry to prevent score farming.
- Tightened `actionMoveFocus()` directional cone so `ArrowLeft` selects adjacent horizontal targets cleanly.

## Unrun Checks
- **Live Chrome visual rendering, pixel contrast, responsive resize across physical viewports, real speaker audio playback, and live DevTools console inspection** — unrun because Chrome remote debugging is not enabled (`DevToolsActivePort` not found; enable at `chrome://inspect/#remote-debugging`).
