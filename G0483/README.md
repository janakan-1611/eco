# Verdant Watch — G0483 (Eco Ranger)

Single-screen 2D HTML5 Canvas nature-reserve game (`960×540` logical playfield, vanilla HTML/CSS/JS, one `requestAnimationFrame` loop).

## Goal & Rules (Level 1)
- **Two-step teaching flow**:
  1. **Identify**: Select the marked pollution hazard (`idle → selected`).
  2. **Remove**: Click it again, click the matching Recycling Bin, or press its bin hotkey (`selected → completed`).
- **Sorting bins**: `[1]` Blue **PLASTIC** · `[2]` Amber **METAL** · `[3]` Green **TOXIN**.
- **Inactive hazards**: Downstream hazards remain inactive until the first marked pair (`poll-bottle-1` ↔ `bin-plastic`) is completed.
- **Win condition**: Identify, remove, and sort all **5** Level 1 pollution hazards.
- **Failure condition**: Reserve purity reaches **0%** from repeatedly disturbing untouched native wildlife/flora (`-6%` per disturbance).
- **Controls**: `Arrows`/`WASD` focus · `Enter`/`Space` or Left-Click identify/remove · `1`/`2`/`3` or bin click sort · `F` or Right-Click scan · `P`/`Esc` pause · `R` or **Retry** clean reset · `M` mute.

## Level 1 Fresh-Load Test Record
Executed against `G0483/game.js` (automated Node VM playthrough stepping the real `requestAnimationFrame` loop).

| Step | Input | Observed Result |
| --- | --- | --- |
| Fresh load & Start | Click `#start-btn` | `mode=playing`, `step=identify`, `hintRemoved=false`, `poll-bottle-1=idle`, `oil/barrel/can/bag=inactive`, `goal=0/5`, `score=0` |
| Incorrect bin | Click `(404, 252)` → Press `[2]` METAL | `reason=wrong-bin`, bottle stays `selected`, `score=0`, `goal=0/5`, feedback: `Wrong bin — use PLASTIC` |
| Inactive hazard click | Click `(704, 312)` `poll-oil-1` | `reason=inactive-hazard`, oil stays `inactive`, `score=0` |
| Untouched nature click | Click `(266, 224)` `nature-butterfly` | `reason=protected-nature`, purity `86 → 80`, `mistakes=1`, `streak=0` |
| Reset via `R` key | Press `[R]` | `mode=playing`, `step=identify`, `hintRemoved=false`, purity `86`, `mistakes=0`, `score=0`, `goal=0/5` |
| Clear `poll-bottle-1` | Click `(404, 252)` → Press `[1]` | `state=completed`, `goal=1/5`, `score=100`, purity `89`, `hintRemoved=true` (later hazards unlocked) |
| Clear `poll-oil-1` | Click `(704, 312)` → Press `[3]` | `state=completed`, `goal=2/5`, `score=260`, purity `93`, `hintRemoved=true` |
| Clear `poll-barrel-1` | Click `(784, 214)` → Press `[3]` | `state=completed`, `goal=3/5`, `score=620`, purity `98`, `hintRemoved=true` |
| Clear `poll-can-1` | Click `(640, 446)` → Press `[2]` | `state=completed`, `goal=4/5`, `score=840`, purity `100`, `hintRemoved=true` |
| Clear `poll-bag-1` | Click `(166, 250)` → Press `[1]` | `state=completed`, `goal=5/5`, `score=1230`, purity `100`, `hintRemoved=true` |
| Victory screen | Automatic check in `update(dt)` | `mode=victory`, title `Reserve Restored!`, accuracy `100%`, reason: `All 5 pollution hazards identified, removed, and sorted in 0:00.` |
| Retry after win | Click `#restart-btn` | `mode=playing`, `goal=0/5`, `score=0`, `completedIds=[]` |

## Blockers
- **None** in core Level 1 rules, controls, HUD, or reset flow. Ready for Level 2.
- *(Note: Live Chrome visual inspection via the browser verifier requires enabling remote debugging at `chrome://inspect/#remote-debugging`.)*
