(() => {
  'use strict';

  // --- Logical Playfield Constants (16:9 exact 960 x 540) ---
  const WORLD_W = 960;
  const WORLD_H = 540;
  const PATROL_SECONDS = 75;
  const SCAN_COOLDOWN = 7;
  const SCAN_REVEAL_TIME = 3.2;
  const BEST_STORAGE_KEY = 'g0483_verdant_watch_best_v1';

  // Eco Ranger Landmark Anchors
  const RANGER_POS = { x: 294, y: 168 };
  const BRIDGE_X = 486;

  // --- Shared Control Bindings (Single Source of Truth for Display & Handlers) ---
  const BIN_HOTKEYS = {
    '1': 'bin-plastic',
    '2': 'bin-metal',
    '3': 'bin-toxin',
  };

  // =========================================================================
  // --- SEPARATE LEVEL 2 CONSTRAINT STORE (does NOT affect Level 1) ---
  // In Level 2, the old Level 1 tactic (double-clicking a hazard at a static
  // spot without sorting it) must change:
  //   1) requireExplicitBinMatch: selected hazards MUST be sorted into their
  //      matching bin ([1]/[2]/[3] or bin click), not re-clicked in place.
  //   2) dynamicDriftPrecision: oil slick & bag drift continuously, so stale
  //      opening coordinates miss after motion.
  //   3) dualSimultaneousBonusWindowSec: clear pairs promptly while both
  //      simultaneous hazards stay live.
  // =========================================================================
  const LEVEL2_CONSTRAINTS = Object.freeze({
    requireExplicitBinMatch: true,
    dynamicDriftPrecision: true,
    dualSimultaneousBonusWindowSec: 8.0,
    dualPairBonusPoints: 50,
    dualTargetAId: 'l2-battery-1',
    dualTargetBId: 'l2-oil-1',
    overlapWindowSec: 8.0,
  });

  // --- Separate Level Configurations (Level 1 original setup preserved verbatim) ---
  const LEVEL_CONFIGS = {
    1: {
      level: 1,
      badge: 'G0483 · L1',
      label: 'Level 1',
      isTutorial: true,
      palette: 'morning',
      bridges: [486],
      riverOffset: 324,
      riverAmp: 44,
      startPurity: 86,
      obstacles: [
        { id: 'watchtower', x: 180, y: 124, rx: 68, ry: 52 },
        { id: 'station', x: 382, y: 158, rx: 72, ry: 34 },
        { id: 'signpost', x: 584, y: 174, rx: 28, ry: 22 },
        { id: 'boulderA', x: 742, y: 152, rx: 46, ry: 26 },
        { id: 'boulderB', x: 248, y: 454, rx: 42, ry: 24 },
        { id: 'boulderC', x: 724, y: 432, rx: 38, ry: 22 },
      ],
      extraLog: null,
      // Uses the exact original OPENING_ENTITIES array unchanged!
      entities: null,
      dualTargets: false,
      dynamicHazards: false,
      precisionHit: true,
    },
    2: {
      level: 2,
      badge: 'G0483 · L2',
      label: 'Level 2',
      isTutorial: false,
      palette: 'golden',
      bridges: [272, 686],
      riverOffset: 300,
      riverAmp: 58,
      startPurity: 82,
      obstacles: [
        { id: 'watchtower', x: 180, y: 124, rx: 68, ry: 52 },
        { id: 'station', x: 382, y: 158, rx: 72, ry: 34 },
        { id: 'signpost', x: 584, y: 174, rx: 28, ry: 22 },
        { id: 'boulderA', x: 790, y: 158, rx: 44, ry: 24 },
        { id: 'boulderB', x: 210, y: 452, rx: 42, ry: 22 },
        { id: 'fallenLog', x: 488, y: 442, rx: 56, ry: 18 },
      ],
      extraLog: { x: 488, y: 442, w: 108, h: 24 },
      dualTargets: true,
      dynamicHazards: true,
      precisionHit: true,
      // Medium-challenge tuning limits stored directly in the Level 2 config
      tuning: Object.freeze({
        overlapWindowSec: 6.5,
        driftSpeedScale: 1.0,
        driftAmpScale: 1.0,
        purityPenaltyOnNature: 8,
        dualPairBonusPoints: 50,
      }),
      entities: [
        // Protected wildlife & flora placed tightly beside hazards for precision checks
        {
          id: 'l2-nature-butterfly', isPollution: false, kind: 'butterfly', label: 'Blue Morpho',
          pairId: null, category: 'nature', position: { x: 472, y: 224 }, shape: { type: 'circle', r: 20 },
          resetValue: { x: 472, y: 224, angle: 0, state: 'idle', growth: 1, wobble: 0, scanTag: 0 }, persistent: true,
        },
        {
          id: 'l2-nature-lilypad', isPollution: false, kind: 'lilypad', label: 'Lotus Lily',
          pairId: null, category: 'nature', position: { x: 384, y: 312 }, shape: { type: 'circle', r: 21 },
          resetValue: { x: 384, y: 312, angle: 0.2, state: 'idle', growth: 1, wobble: 0, scanTag: 0 }, persistent: true,
        },
        {
          id: 'l2-nature-dragonfly', isPollution: false, kind: 'dragonfly', label: 'Golden Dragonfly',
          pairId: null, category: 'nature', position: { x: 618, y: 294 }, shape: { type: 'circle', r: 19 },
          resetValue: { x: 618, y: 294, angle: -0.1, state: 'idle', growth: 1, wobble: 0, scanTag: 0 }, persistent: true,
        },
        {
          id: 'l2-nature-mushroom', isPollution: false, kind: 'mushroom', label: 'Woodland Mushroom',
          pairId: null, category: 'nature', position: { x: 356, y: 438 }, shape: { type: 'circle', r: 19 },
          resetValue: { x: 356, y: 438, angle: 0.04, state: 'idle', growth: 1, wobble: 0, scanTag: 0 }, persistent: true,
        },
        {
          id: 'l2-nature-pebble', isPollution: false, kind: 'pebble', label: 'River Pebble',
          pairId: null, category: 'nature', position: { x: 814, y: 342 }, shape: { type: 'ellipse', rx: 19, ry: 14 },
          resetValue: { x: 814, y: 342, angle: -0.15, state: 'idle', growth: 1, wobble: 0, scanTag: 0 }, persistent: true,
        },
        // 6 Level 2 Hazards — starts with DUAL SIMULTANEOUS ACTIVE TARGETS + dynamic drift!
        {
          id: 'l2-battery-1', isPollution: true, kind: 'battery', label: 'Leaking Battery',
          pairId: 'bin-metal', category: 'metal', points: 150, heal: 3.6, drain: 0.55,
          position: { x: 526, y: 212 }, shape: { type: 'rect', w: 22, h: 28 },
          drift: { ax: 0, ay: 0, speed: 0 },
          resetValue: { x: 526, y: 212, angle: -0.15, state: 'idle', growth: 1, wobble: 0, scanTag: 0 },
        },
        {
          id: 'l2-oil-1', isPollution: true, kind: 'oil', label: 'Drifting Oil Slick',
          pairId: 'bin-toxin', category: 'toxin', points: 180, heal: 4.2, drain: 0.65,
          position: { x: 516, y: 320 }, shape: { type: 'ellipse', rx: 30, ry: 20 },
          drift: { ax: 36, ay: 10, speed: 0.9 },
          resetValue: { x: 516, y: 320, angle: 0, state: 'idle', growth: 1, wobble: 0, scanTag: 0 },
        },
        {
          id: 'l2-bottle-1', isPollution: true, kind: 'bottle', label: 'Plastic Bottle',
          pairId: 'bin-plastic', category: 'plastic', points: 120, heal: 3.0, drain: 0.45,
          position: { x: 162, y: 266 }, shape: { type: 'capsule', w: 24, h: 34 },
          drift: { ax: 0, ay: 0, speed: 0 },
          resetValue: { x: 162, y: 266, angle: 0.25, state: 'idle', growth: 1, wobble: 0, scanTag: 0 },
        },
        {
          id: 'l2-barrel-1', isPollution: true, kind: 'barrel', label: 'Toxic Barrel',
          pairId: 'bin-toxin', category: 'toxin', points: 200, heal: 4.5, drain: 0.72,
          position: { x: 836, y: 222 }, shape: { type: 'rect', w: 32, h: 40 },
          drift: { ax: 0, ay: 0, speed: 0 },
          resetValue: { x: 836, y: 222, angle: -0.06, state: 'idle', growth: 1, wobble: 0, scanTag: 0 },
        },
        {
          id: 'l2-can-1', isPollution: true, kind: 'can', label: 'Crushed Can',
          pairId: 'bin-metal', category: 'metal', points: 130, heal: 2.8, drain: 0.42,
          position: { x: 652, y: 448 }, shape: { type: 'capsule', w: 24, h: 30 },
          drift: { ax: 0, ay: 0, speed: 0 },
          resetValue: { x: 652, y: 448, angle: -0.38, state: 'idle', growth: 1, wobble: 0, scanTag: 0 },
        },
        {
          id: 'l2-bag-1', isPollution: true, kind: 'bag', label: 'Windblown Bag',
          pairId: 'bin-plastic', category: 'plastic', points: 150, heal: 3.4, drain: 0.5,
          position: { x: 312, y: 412 }, shape: { type: 'circle', r: 22 },
          drift: { ax: 24, ay: 14, speed: 1.15 },
          resetValue: { x: 312, y: 412, angle: 0.14, state: 'idle', growth: 1, wobble: 0, scanTag: 0 },
        },
      ],
    },
  };

  let activeConfig = LEVEL_CONFIGS[1];

  // --- River Curve Geometry (driven by active level config) ---
  function riverCenterY(x) {
    return (
      activeConfig.riverOffset +
      Math.sin((x / WORLD_W) * Math.PI * 1.85 - 0.5) * activeConfig.riverAmp +
      Math.cos((x / WORLD_W) * Math.PI * 2.9 + 0.6) * 14
    );
  }

  function riverHalfWidth(x) {
    return 54 + Math.sin((x / WORLD_W) * Math.PI * 2.2 + 0.8) * 10;
  }

  function isInWater(x, y, margin = 0) {
    const cy = riverCenterY(x);
    return Math.abs(y - cy) <= riverHalfWidth(x) - margin;
  }

  function isOnBridge(x, y) {
    for (let i = 0; i < activeConfig.bridges.length; i++) {
      const bx = activeConfig.bridges[i];
      if (Math.abs(x - bx) < 48 && Math.abs(y - riverCenterY(bx)) < 88) return true;
    }
    return false;
  }

  function isNearStaticObstacle(x, y, pad = 0) {
    const list = activeConfig.obstacles;
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      const dx = (x - o.x) / (o.rx + pad);
      const dy = (y - o.y) / (o.ry + pad);
      if (dx * dx + dy * dy <= 1) return true;
    }
    return false;
  }

  // =========================================================================
  // --- DECLARATIVE OPENING BLUEPRINT (Position, Shape, State, Reset Value) ---
  // =========================================================================
  const BIN_BLUEPRINT = [
    {
      id: 'bin-plastic',
      category: 'plastic',
      label: 'PLASTIC',
      hotkey: '1',
      color: '#2563eb',
      lidColor: '#60a5fa',
      position: { x: 348, y: 158 },
      shape: { type: 'rect', w: 28, h: 32 },
      resetValue: { state: 'idle', count: 0, flash: 0 },
    },
    {
      id: 'bin-metal',
      category: 'metal',
      label: 'METAL',
      hotkey: '2',
      color: '#d97706',
      lidColor: '#fbbf24',
      position: { x: 386, y: 158 },
      shape: { type: 'rect', w: 28, h: 32 },
      resetValue: { state: 'idle', count: 0, flash: 0 },
    },
    {
      id: 'bin-toxin',
      category: 'toxin',
      label: 'TOXIN',
      hotkey: '3',
      color: '#15803d',
      lidColor: '#4ade80',
      position: { x: 424, y: 158 },
      shape: { type: 'rect', w: 28, h: 32 },
      resetValue: { state: 'idle', count: 0, flash: 0 },
    },
  ];

  const OPENING_ENTITIES = [
    // Protected Native Flora & Fauna (untouched natural features)
    {
      id: 'nature-butterfly',
      isPollution: false,
      kind: 'butterfly',
      label: 'Blue Morpho',
      pairId: null,
      category: 'nature',
      position: { x: 266, y: 224 },
      shape: { type: 'circle', r: 21 },
      resetValue: { x: 266, y: 224, angle: 0, state: 'idle', growth: 1, wobble: 0, scanTag: 0 },
      persistent: true,
    },
    {
      id: 'nature-lilypad',
      isPollution: false,
      kind: 'lilypad',
      label: 'Lotus Lily',
      pairId: null,
      category: 'nature',
      position: { x: 356, y: Math.round(riverCenterY(356) + 4) },
      shape: { type: 'circle', r: 22 },
      resetValue: { x: 356, y: Math.round(riverCenterY(356) + 4), angle: 0.12, state: 'idle', growth: 1, wobble: 0, scanTag: 0 },
      persistent: true,
    },
    {
      id: 'nature-pebble',
      isPollution: false,
      kind: 'pebble',
      label: 'River Pebble',
      pairId: null,
      category: 'nature',
      position: { x: 614, y: Math.round(riverCenterY(614) + 12) },
      shape: { type: 'ellipse', rx: 20, ry: 15 },
      resetValue: { x: 614, y: Math.round(riverCenterY(614) + 12), angle: -0.18, state: 'idle', growth: 1, wobble: 0, scanTag: 0 },
      persistent: true,
    },
    {
      id: 'nature-mushroom',
      isPollution: false,
      kind: 'mushroom',
      label: 'Woodland Mushroom',
      pairId: null,
      category: 'nature',
      position: { x: 188, y: 424 },
      shape: { type: 'circle', r: 20 },
      resetValue: { x: 188, y: 424, angle: 0.05, state: 'idle', growth: 1, wobble: 0, scanTag: 0 },
      persistent: true,
    },
    {
      id: 'nature-dragonfly',
      isPollution: false,
      kind: 'dragonfly',
      label: 'Golden Dragonfly',
      pairId: null,
      category: 'nature',
      position: { x: 774, y: Math.round(riverCenterY(774) - 8) },
      shape: { type: 'circle', r: 20 },
      resetValue: { x: 774, y: Math.round(riverCenterY(774) - 8), angle: -0.08, state: 'idle', growth: 1, wobble: 0, scanTag: 0 },
      persistent: true,
    },

    // Interactive Pollution Pairs
    {
      id: 'poll-bottle-1',
      isPollution: true,
      kind: 'bottle',
      label: 'Plastic Bottle',
      pairId: 'bin-plastic',
      category: 'plastic',
      points: 100,
      heal: 3.0,
      drain: 0.45,
      position: { x: 404, y: 252 },
      shape: { type: 'capsule', w: 26, h: 36 },
      isTutorialTarget: true,
      resetValue: { x: 404, y: 252, angle: -0.26, state: 'idle', growth: 1, wobble: 0, scanTag: 0 },
    },
    {
      id: 'poll-oil-1',
      isPollution: true,
      kind: 'oil',
      label: 'Oil Slick',
      pairId: 'bin-toxin',
      category: 'toxin',
      points: 160,
      heal: 4.2,
      drain: 0.7,
      position: { x: 704, y: Math.round(riverCenterY(704) + 6) },
      shape: { type: 'ellipse', rx: 32, ry: 22 },
      isTutorialTarget: false,
      resetValue: { x: 704, y: Math.round(riverCenterY(704) + 6), angle: 0, state: 'inactive', growth: 1, wobble: 0, scanTag: 0 },
    },
    {
      id: 'poll-barrel-1',
      isPollution: true,
      kind: 'barrel',
      label: 'Toxic Barrel',
      pairId: 'bin-toxin',
      category: 'toxin',
      points: 180,
      heal: 4.5,
      drain: 0.78,
      position: { x: 784, y: 214 },
      shape: { type: 'rect', w: 34, h: 42 },
      isTutorialTarget: false,
      resetValue: { x: 784, y: 214, angle: 0.06, state: 'inactive', growth: 1, wobble: 0, scanTag: 0 },
    },
    {
      id: 'poll-can-1',
      isPollution: true,
      kind: 'can',
      label: 'Crushed Can',
      pairId: 'bin-metal',
      category: 'metal',
      points: 110,
      heal: 2.8,
      drain: 0.42,
      position: { x: 640, y: 446 },
      shape: { type: 'capsule', w: 26, h: 32 },
      isTutorialTarget: false,
      resetValue: { x: 640, y: 446, angle: 0.42, state: 'inactive', growth: 1, wobble: 0, scanTag: 0 },
    },
    {
      id: 'poll-bag-1',
      isPollution: true,
      kind: 'bag',
      label: 'Litter Bag',
      pairId: 'bin-plastic',
      category: 'plastic',
      points: 130,
      heal: 3.4,
      drain: 0.54,
      position: { x: 166, y: 250 },
      shape: { type: 'circle', r: 24 },
      isTutorialTarget: false,
      resetValue: { x: 166, y: 250, angle: -0.1, state: 'inactive', growth: 1, wobble: 0, scanTag: 0 },
    },
  ];

  const POLLUTION_DEFS = [
    { kind: 'bottle', label: 'Plastic Bottle', category: 'plastic', pairId: 'bin-plastic', points: 100, shape: { type: 'capsule', w: 26, h: 36 }, zone: 'any', heal: 2.8, drain: 0.45 },
    { kind: 'can', label: 'Crushed Can', category: 'metal', pairId: 'bin-metal', points: 110, shape: { type: 'capsule', w: 26, h: 32 }, zone: 'land', heal: 2.8, drain: 0.42 },
    { kind: 'bag', label: 'Litter Bag', category: 'plastic', pairId: 'bin-plastic', points: 130, shape: { type: 'circle', r: 24 }, zone: 'land', heal: 3.4, drain: 0.54 },
    { kind: 'battery', label: 'Leaking Battery', category: 'metal', pairId: 'bin-metal', points: 150, shape: { type: 'rect', w: 24, h: 30 }, zone: 'land', heal: 3.6, drain: 0.6 },
    { kind: 'oil', label: 'Oil Slick', category: 'toxin', pairId: 'bin-toxin', points: 160, shape: { type: 'ellipse', rx: 32, ry: 22 }, zone: 'water', heal: 4.2, drain: 0.7 },
    { kind: 'barrel', label: 'Toxic Barrel', category: 'toxin', pairId: 'bin-toxin', points: 180, shape: { type: 'rect', w: 34, h: 42 }, zone: 'land', heal: 4.5, drain: 0.78 },
  ];

  const NATURE_DEFS = [
    { kind: 'lilypad', label: 'Lotus Lily', shape: { type: 'circle', r: 22 }, zone: 'water' },
    { kind: 'pebble', label: 'River Pebble', shape: { type: 'ellipse', rx: 20, ry: 15 }, zone: 'water' },
    { kind: 'butterfly', label: 'Blue Morpho', shape: { type: 'circle', r: 21 }, zone: 'any' },
    { kind: 'mushroom', label: 'Woodland Mushroom', shape: { type: 'circle', r: 20 }, zone: 'land' },
    { kind: 'dragonfly', label: 'Golden Dragonfly', shape: { type: 'circle', r: 20 }, zone: 'water' },
  ];

  // --- Drawn Sprite Visual Scale (shared by renderer AND contact hit-test) ---
  const ENTITY_VISUAL_SCALE = 0.88;

  // --- Shape Geometry Helpers (exact sprite bounds for contact) ---
  function shapeRadius(shape) {
    if (shape.type === 'circle') return shape.r;
    if (shape.type === 'ellipse') return Math.max(shape.rx, shape.ry);
    return Math.hypot(shape.w, shape.h) * 0.48;
  }

  function pointInEntityShape(px, py, entity, extraPad = 0) {
    const s = entity.shape;
    const scale = (entity.growth || 1) * ENTITY_VISUAL_SCALE;
    const dx = px - entity.x;
    const dy = py - entity.y;

    if (s.type === 'circle') {
      const r = s.r * scale + extraPad;
      return dx * dx + dy * dy <= r * r;
    }
    if (s.type === 'ellipse') {
      const rx = s.rx * scale + extraPad;
      const ry = s.ry * scale + extraPad;
      return (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1;
    }
    const hw = s.w * scale * 0.5 + extraPad;
    const hh = s.h * scale * 0.5 + extraPad;
    return Math.abs(dx) <= hw && Math.abs(dy) <= hh;
  }

  function pointInBin(px, py, bin, extraPad = 0) {
    const hw = bin.shape.w * 0.5 + extraPad;
    const hh = bin.shape.h * 0.5 + extraPad;
    return Math.abs(px - bin.position.x) <= hw && Math.abs(py - bin.position.y) <= hh;
  }

  function cloneBinFromBlueprint(bp) {
    return {
      id: bp.id,
      category: bp.category,
      label: bp.label,
      hotkey: bp.hotkey,
      color: bp.color,
      lidColor: bp.lidColor,
      position: { x: bp.position.x, y: bp.position.y },
      shape: { ...bp.shape },
      resetValue: { ...bp.resetValue },
      state: bp.resetValue.state,
      count: bp.resetValue.count,
      flash: bp.resetValue.flash,
      invalidFlash: 0,
    };
  }

  function cloneEntityFromBlueprint(bp, idx) {
    return {
      id: bp.id,
      isPollution: bp.isPollution,
      kind: bp.kind,
      label: bp.label,
      pairId: bp.pairId,
      category: bp.category,
      points: bp.points || 0,
      heal: bp.heal || 0,
      drain: bp.drain || 0,
      x: bp.resetValue.x,
      y: bp.resetValue.y,
      baseX: bp.resetValue.x,
      baseY: bp.resetValue.y,
      position: { x: bp.position.x, y: bp.position.y },
      shape: { ...bp.shape },
      radius: shapeRadius(bp.shape),
      angle: bp.resetValue.angle,
      state: bp.resetValue.state,
      resetValue: { ...bp.resetValue },
      spawnAnim: 1,
      wobble: bp.resetValue.wobble,
      age: 0,
      life: Infinity,
      scanTag: bp.resetValue.scanTag,
      growth: bp.resetValue.growth,
      driftPhase: idx * 1.17,
      inWater: isInWater(bp.resetValue.x, bp.resetValue.y, 6),
      isTutorialTarget: Boolean(bp.isTutorialTarget),
      persistent: Boolean(bp.persistent),
      drift: bp.drift ? { ...bp.drift } : null,
      wakeAnim: bp.resetValue.state === 'inactive' ? 0 : 1,
      completedAt: null,
      selectAnim: 0,
      successPulse: 0,
      completedAnim: 0,
      invalidPulse: 0,
    };
  }

  // --- DOM References ---
  const playfieldStage = document.getElementById('playfield-stage');
  const canvasFrame = document.getElementById('canvas-frame');
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  const overlayLayer = document.getElementById('overlay-layer');
  const startScreen = document.getElementById('start-screen');
  const pauseScreen = document.getElementById('pause-screen');
  const endScreen = document.getElementById('end-screen');

  const startBtn = document.getElementById('start-btn');
  const resumeBtn = document.getElementById('resume-btn');
  const pauseRestartBtn = document.getElementById('pause-restart-btn');
  const restartBtn = document.getElementById('restart-btn');
  const nextLevelBtn = document.getElementById('next-level-btn');
  const playAgainBtn = document.getElementById('play-again-btn');
  const retryBtn = document.getElementById('retry-btn');
  const brandMark = document.getElementById('brand-mark');
  const dualPanel = document.getElementById('dual-panel');
  const dualAEl = document.getElementById('dual-a');
  const dualBEl = document.getElementById('dual-b');
  const overlapFill = document.getElementById('overlap-fill');
  const overlapText = document.getElementById('overlap-text');
  const scanBtn = document.getElementById('scan-btn');
  const scanLabel = document.getElementById('scan-label');
  const scanCooldownEl = document.getElementById('scan-cooldown');
  const pauseBtn = document.getElementById('pause-btn');
  const pauseIcon = document.getElementById('pause-icon');
  const muteBtn = document.getElementById('mute-btn');
  const soundIcon = document.getElementById('sound-icon');

  const purityBar = document.getElementById('purity-bar');
  const purityFill = document.getElementById('purity-fill');
  const purityText = document.getElementById('purity-text');
  const goalBar = document.getElementById('goal-bar');
  const goalFill = document.getElementById('goal-fill');
  const goalText = document.getElementById('goal-text');
  const scoreText = document.getElementById('score-text');
  const comboBadge = document.getElementById('combo-badge');
  const phaseText = document.getElementById('phase-text');
  const elapsedText = document.getElementById('elapsed-text');
  const coordReadout = document.getElementById('coord-readout');
  const ruleFeedbackEl = document.getElementById('rule-feedback');
  const stepIdentifyEl = document.getElementById('step-identify');
  const stepRemoveEl = document.getElementById('step-remove');

  const menuBest = document.getElementById('menu-best');
  const menuBestValue = document.getElementById('menu-best-value');
  const endEyebrow = document.getElementById('end-eyebrow');
  const endTitle = document.getElementById('end-title');
  const endSubtitle = document.getElementById('end-subtitle');
  const endReasonEl = document.getElementById('end-reason');
  const statScore = document.getElementById('stat-score');
  const statCleared = document.getElementById('stat-cleared');
  const statAccuracy = document.getElementById('stat-accuracy');
  const statStreak = document.getElementById('stat-streak');
  const endBestValue = document.getElementById('end-best-value');
  const liveAnnouncer = document.getElementById('live-announcer');

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reducedMotion = reducedMotionQuery.matches;
  reducedMotionQuery.addEventListener?.('change', (e) => {
    reducedMotion = e.matches;
  });

  // --- DPR Backing Scale for the 960 x 540 Logical Canvas ---
  let renderDpr = 1;

  function fitCanvasToStage() {
    const stageStyle = window.getComputedStyle(playfieldStage);
    const padX = parseFloat(stageStyle.paddingLeft) + parseFloat(stageStyle.paddingRight);
    const padY = parseFloat(stageStyle.paddingTop) + parseFloat(stageStyle.paddingBottom);
    const availW = Math.max(160, playfieldStage.clientWidth - padX);
    const availH = Math.max(90, playfieldStage.clientHeight - padY);

    const scale = Math.min(availW / WORLD_W, availH / WORLD_H);
    const cssW = Math.floor(WORLD_W * scale);
    const cssH = Math.floor(WORLD_H * scale);

    canvasFrame.style.width = `${cssW}px`;
    canvasFrame.style.height = `${cssH}px`;

    renderDpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(WORLD_W * renderDpr);
    canvas.height = Math.round(WORLD_H * renderDpr);
  }

  function clientToLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) {
      return { x: 0, y: 0 };
    }
    const x = ((clientX - rect.left) / rect.width) * WORLD_W;
    const y = ((clientY - rect.top) / rect.height) * WORLD_H;
    return {
      x: Math.max(0, Math.min(WORLD_W, x)),
      y: Math.max(0, Math.min(WORLD_H, y)),
    };
  }

  // --- Safe localStorage helpers ---
  function readBestScore() {
    try {
      const raw = window.localStorage.getItem(BEST_STORAGE_KEY);
      const val = Number.parseInt(raw || '0', 10);
      return Number.isFinite(val) && val > 0 ? val : 0;
    } catch {
      return 0;
    }
  }

  function writeBestScore(val) {
    try {
      window.localStorage.setItem(BEST_STORAGE_KEY, String(val));
    } catch {
      // Ignore storage errors
    }
  }

  // --- Sound Engine (Web Audio API, starts strictly after user input) ---
  const audio = {
    ctx: null,
    muted: false,
    unlocked: false,
    cueLog: [],
    record(cue) {
      this.cueLog.push(cue);
      if (this.cueLog.length > 40) this.cueLog.shift();
    },
    unlock() {
      this.unlocked = true;
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        return;
      }
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    },
    playFocus() {
      if (this.muted || !this.unlocked || !this.ctx) return;
      this.record('focus');
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(380, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.05, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.08);
    },
    playSelect() {
      if (this.muted || !this.unlocked || !this.ctx) return;
      this.record('valid-select');
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.12);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.21);
    },
    playClean(streak) {
      if (this.muted || !this.unlocked || !this.ctx) return;
      this.record('valid-remove');
      const now = this.ctx.currentTime;
      const scale = [392, 440, 523.25, 587.33, 659.25, 783.99, 880];
      const baseFreq = scale[Math.min(Math.max(0, streak - 1), scale.length - 1)];
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.26, now + 0.09);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.26);
    },
    playOops() {
      // Distinct short two-note descending caution cue (warning)
      if (this.muted || !this.unlocked || !this.ctx) return;
      this.record('warning');
      const now = this.ctx.currentTime;
      [250, 175].forEach((freq, idx) => {
        const t = now + idx * 0.09;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.06, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.11);
      });
    },
    playScan() {
      if (this.muted || !this.unlocked || !this.ctx) return;
      this.record('scan');
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(640, now + 0.34);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.09, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.4);
    },
    playFinish(won) {
      if (this.muted || !this.unlocked || !this.ctx) return;
      this.record(won ? 'complete-win' : 'complete-fail');
      const now = this.ctx.currentTime;
      const notes = won ? [523.25, 659.25, 783.99, 1046.5] : [349.23, 311.13, 261.63];
      notes.forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const t = now + idx * 0.11;
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.11, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.37);
      });
    },
  };

  // --- Calm Background Props ---
  const trees = [
    { x: 46, y: 84, r: 44, tint: 0 },
    { x: 102, y: 54, r: 36, tint: 1 },
    { x: 298, y: 46, r: 34, tint: 2 },
    { x: 632, y: 52, r: 38, tint: 1 },
    { x: 724, y: 48, r: 42, tint: 0 },
    { x: 826, y: 58, r: 40, tint: 2 },
    { x: 914, y: 88, r: 48, tint: 1 },
    { x: 38, y: 472, r: 42, tint: 1 },
    { x: 112, y: 506, r: 34, tint: 0 },
    { x: 866, y: 498, r: 40, tint: 2 },
    { x: 924, y: 442, r: 38, tint: 0 },
  ];

  const distantPines = Array.from({ length: 18 }, (_, i) => ({
    x: 24 + i * 54 + ((i * 19) % 14),
    h: 34 + (i % 4) * 9,
    w: 22 + (i % 3) * 5,
  }));

  const reeds = [];
  for (let i = 0; i < 22; i++) {
    const x = 44 + i * 41 + ((i * 23) % 14);
    const side = i % 2 === 0 ? -1 : 1;
    if (Math.abs(x - BRIDGE_X) < 58) continue;
    const y = riverCenterY(x) + side * (riverHalfWidth(x) - 5);
    reeds.push({ x, y, phase: i * 0.9, h: 13 + (i % 3) * 4 });
  }

  const flowers = [];
  for (let i = 0; i < 36; i++) {
    const fx = 66 + ((i * 157) % 828);
    const fy = 104 + ((i * 131) % 372);
    if (isInWater(fx, fy, -18) || isOnBridge(fx, fy) || isNearStaticObstacle(fx, fy, 12)) continue;
    const palette = ['#ede9d0', '#ebd1d6', '#d2e4ea', '#eee0b6'];
    flowers.push({
      x: fx,
      y: fy,
      color: palette[i % palette.length],
      size: 3.1 + (i % 3) * 0.9,
      unlockAt: 0.12 + (i / 36) * 0.72,
      sway: i * 0.7,
    });
  }

  const fish = Array.from({ length: 5 }, (_, i) => ({
    x: 92 + i * 185,
    speed: 22 + (i % 3) * 8,
    lane: (i % 2 === 0 ? -1 : 1) * (10 + (i % 3) * 8),
    color: i % 2 === 0 ? '#d89c6a' : '#d5eaef',
    size: 5.5 + (i % 3) * 1.2,
    phase: i * 1.4,
  }));

  const birds = Array.from({ length: 3 }, (_, i) => ({
    x: 160 + i * 310,
    y: 78 + i * 105,
    vx: 25 + i * 5,
    phase: i * 2.1,
  }));

  const fireflies = Array.from({ length: 14 }, (_, i) => ({
    x: 68 + ((i * 151) % 820),
    y: 92 + ((i * 107) % 368),
    phase: i * 1.3,
    drift: 0.4 + (i % 4) * 0.2,
  }));

  // --- Shared Held Input Tracker (cleared reliably on blur / visibilitychange) ---
  const heldKeys = new Set();
  const inputState = {
    pointerDown: false,
    lastInputMode: 'pointer', // 'pointer' | 'keyboard'
  };

  // --- Game State ---
  const state = {
    mode: 'menu', // 'menu' | 'playing' | 'paused' | 'victory' | 'gameover'
    endCallCount: 0, // Guarantees strictly one result triggers per run
    rafStartCount: 0, // Verifies single requestAnimationFrame loop never duplicates
    tutorialStep: 'identify', // 'identify' | 'remove' | 'active'
    hintRemoved: false,
    tutorialTargetId: 'poll-bottle-1',
    selectedEntityId: null,
    focusedId: 'poll-bottle-1', // Shared keyboard/pointer focus target ID (entity or bin)
    rangerCheer: 0,
    time: 0,
    elapsedSeconds: 0, // Level 1 counts elapsed time UP (no unnecessary countdown)
    timeLeft: PATROL_SECONDS,
    level: 1,
    levelTotal: 5,
    pendingAction: null, // Queued move evaluated inside update(dt)
    // Tracks completed entity IDs strictly to prevent double credit
    completedIds: new Set(),
    constraints: null,
    dualBonusWindow: 0,
    // Separate tracked states for Level 2 dual simultaneous targets + overlap window
    dualTargets: {
      active: false,
      aId: 'l2-battery-1',
      bId: 'l2-oil-1',
      aState: 'idle', // 'idle' | 'selected' | 'satisfied' | 'expired'
      bState: 'idle',
      overlapMax: 8.0,
      overlapRemaining: 0,
      pairLocked: false,
    },
    lastResult: { text: 'Ready — select marked bottle', tone: 'neutral', ok: true, reason: 'init' },
    purity: 86,
    score: 0,
    bestScore: readBestScore(),
    cleared: 0,
    mistakes: 0,
    streak: 0,
    bestStreak: 0,
    phase: 'Morning',
    lastPhase: 'Morning',
    spawnTimer: 2.4,
    natureTimer: 3.6,
    scanCooldown: 0,
    scanPulse: null,
    bins: [],
    entities: [],
    particles: [],
    floaters: [],
    orbs: [],
    nextDynamicId: 1,
    hoveredId: null,
    pointer: { x: WORLD_W / 2, y: WORLD_H / 2, inside: false },
    shake: 0,
    flashBad: 0,
    lastAnnounceAt: 0,
  };

  function clearHeldInput() {
    heldKeys.clear();
    inputState.pointerDown = false;
  }

  // --- Deterministic Reset to Exact Opening Arrangement for any Level (1 or 2) ---
  function resetOpeningObjects(levelNum = 1) {
    const cfg = LEVEL_CONFIGS[levelNum] || LEVEL_CONFIGS[1];
    activeConfig = cfg;
    const blueprint = cfg.entities || OPENING_ENTITIES;

    clearHeldInput();
    state.bins = BIN_BLUEPRINT.map(cloneBinFromBlueprint);
    state.entities = blueprint.map(cloneEntityFromBlueprint);
    state.particles = [];
    state.floaters = [];
    state.orbs = [];
    state.selectedEntityId = null;
    state.hoveredId = null;
    state.rangerCheer = 0;
    state.nextDynamicId = 1;
    state.scanCooldown = 0;
    state.scanPulse = null;
    state.shake = 0;
    state.flashBad = 0;
    state.elapsedSeconds = 0;
    state.timeLeft = PATROL_SECONDS;
    state.level = cfg.level;
    state.levelTotal = blueprint.filter((e) => e.isPollution).length;
    state.pendingAction = null;
    state.completedIds.clear();
    state.endCallCount = 0;
    state.purity = cfg.startPurity;
    state.score = 0;
    state.cleared = 0;
    state.mistakes = 0;
    state.streak = 0;
    state.bestStreak = 0;
    state.spawnTimer = 2.4;
    state.natureTimer = 3.6;

    if (cfg.isTutorial) {
      state.constraints = null;
      state.dualBonusWindow = 0;
      state.dualTargets = {
        active: false,
        aId: LEVEL2_CONSTRAINTS.dualTargetAId,
        bId: LEVEL2_CONSTRAINTS.dualTargetBId,
        aState: 'idle',
        bState: 'idle',
        overlapMax: LEVEL2_CONSTRAINTS.overlapWindowSec,
        overlapRemaining: 0,
        pairLocked: false,
      };
      state.tutorialStep = 'identify';
      state.hintRemoved = false;
      state.tutorialTargetId = 'poll-bottle-1';
      state.focusedId = 'poll-bottle-1';
      state.phase = 'Morning';
      state.lastPhase = 'Morning';
      state.lastResult = { text: 'Ready — select marked bottle', tone: 'neutral', ok: true, reason: 'reset' };
    } else {
      const tuning = cfg.tuning || {};
      state.constraints = LEVEL2_CONSTRAINTS;
      state.dualBonusWindow = 0;
      const overlapMax = tuning.overlapWindowSec || LEVEL2_CONSTRAINTS.overlapWindowSec;
      state.dualTargets = {
        active: true,
        aId: LEVEL2_CONSTRAINTS.dualTargetAId,
        bId: LEVEL2_CONSTRAINTS.dualTargetBId,
        aState: 'idle',
        bState: 'idle',
        overlapMax,
        overlapRemaining: 0,
        pairLocked: false,
      };
      state.tutorialStep = 'active';
      state.hintRemoved = true;
      state.tutorialTargetId = null;
      const firstActive = state.entities.find((e) => e.isPollution);
      state.focusedId = firstActive ? firstActive.id : null;
      state.phase = cfg.label;
      state.lastPhase = cfg.label;
      state.lastResult = { text: 'L2: select hazard → sort in matching bin', tone: 'select', ok: true, reason: 'level2-start' };
    }
  }

  function getArrangementSnapshot() {
    return {
      tutorialStep: state.tutorialStep,
      hintRemoved: state.hintRemoved,
      selectedEntityId: state.selectedEntityId,
      focusedId: state.focusedId,
      score: state.score,
      cleared: state.cleared,
      mistakes: state.mistakes,
      streak: state.streak,
      mode: state.mode,
      endCallCount: state.endCallCount,
      rafStartCount: state.rafStartCount,
      purity: Math.round(state.purity),
      level: state.level,
      levelTotal: state.levelTotal,
      elapsedSeconds: state.elapsedSeconds,
      lastResult: { ...state.lastResult },
      completedIds: Array.from(state.completedIds),
      constraints: state.constraints ? { ...state.constraints } : null,
      dualBonusWindow: state.dualBonusWindow,
      dualTargets: { ...state.dualTargets },
      pendingAction: state.pendingAction ? { ...state.pendingAction } : null,
      heldKeys: Array.from(heldKeys),
      pointerDown: inputState.pointerDown,
      audio: { unlocked: audio.unlocked, muted: audio.muted, cueLog: audio.cueLog.slice() },
      bins: state.bins.map((b) => ({
        id: b.id,
        position: { ...b.position },
        shape: { ...b.shape },
        state: b.state,
        count: b.count,
      })),
      entities: state.entities.map((e) => ({
        id: e.id,
        isPollution: e.isPollution,
        kind: e.kind,
        pairId: e.pairId,
        position: { x: e.x, y: e.y },
        angle: e.angle,
        shape: { ...e.shape },
        state: e.state,
        selectAnim: e.selectAnim || 0,
        successPulse: e.successPulse || 0,
        completedAnim: e.completedAnim || 0,
        invalidPulse: e.invalidPulse || 0,
      })),
    };
  }

  window.verdantWatchSnapshot = getArrangementSnapshot;

  function announce(message, force = false) {
    const now = performance.now();
    if (!force && now - state.lastAnnounceAt < 900) return;
    state.lastAnnounceAt = now;
    liveAnnouncer.textContent = '';
    window.setTimeout(() => {
      liveAnnouncer.textContent = message;
    }, 10);
  }

  // --- Shared Focus Navigation List (Spatial Arrows / WASD) ---
  function getFocusableTargets() {
    const list = [];
    for (let i = 0; i < state.bins.length; i++) {
      const b = state.bins[i];
      list.push({ id: b.id, type: 'bin', x: b.position.x, y: b.position.y, label: `${b.label} bin`, ref: b });
    }
    for (let i = 0; i < state.entities.length; i++) {
      const e = state.entities[i];
      list.push({
        id: e.id,
        type: 'entity',
        x: e.x,
        y: e.y,
        label: e.state === 'completed' ? `Cleaned: ${e.label}` : e.isPollution ? e.label : `Untouched nature: ${e.label}`,
        ref: e,
      });
    }
    return list;
  }

  function findFocusTargetById(id) {
    if (!id) return null;
    const bin = state.bins.find((b) => b.id === id);
    if (bin) return { id: bin.id, type: 'bin', x: bin.position.x, y: bin.position.y, ref: bin };
    const entity = state.entities.find((e) => e.id === id);
    if (entity) return { id: entity.id, type: 'entity', x: entity.x, y: entity.y, ref: entity };
    return null;
  }

  // Moves focus to the nearest marker in the chosen cardinal direction (Arrow / WASD)
  function actionMoveFocus(dx, dy) {
    const targets = getFocusableTargets();
    if (targets.length === 0) return;

    const current = findFocusTargetById(state.focusedId) || targets[0];
    let best = null;
    let bestScore = Infinity;

    // Pass 1: prefer targets inside the natural ~55° directional cone
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      if (t.id === current.id) continue;
      const vx = t.x - current.x;
      const vy = t.y - current.y;
      const proj = vx * dx + vy * dy;
      if (proj <= 12) continue;
      const perp = Math.abs(vx * -dy + vy * dx);
      if (perp > proj * 1.25) continue;
      const score = proj + perp * 2.2;
      if (score < bestScore) {
        bestScore = score;
        best = t;
      }
    }

    // Pass 2: wider fallback if nothing sits inside the primary cone
    if (!best) {
      for (let i = 0; i < targets.length; i++) {
        const t = targets[i];
        if (t.id === current.id) continue;
        const vx = t.x - current.x;
        const vy = t.y - current.y;
        const proj = vx * dx + vy * dy;
        if (proj <= 12) continue;
        const perp = Math.abs(vx * -dy + vy * dx);
        const score = proj + perp * 2.4;
        if (score < bestScore) {
          bestScore = score;
          best = t;
        }
      }
    }

    // Wrap smoothly if reaching the edge in that direction
    if (!best) {
      let wrapScore = -Infinity;
      for (let i = 0; i < targets.length; i++) {
        const t = targets[i];
        if (t.id === current.id) continue;
        const proj = (current.x - t.x) * dx + (current.y - t.y) * dy;
        if (proj > wrapScore) {
          wrapScore = proj;
          best = t;
        }
      }
    }

    if (best) {
      state.focusedId = best.id;
      inputState.lastInputMode = 'keyboard';
      audio.playFocus();
      updateCoordReadout();
      announce(best.label);
    }
  }

  // --- Selection & Bin State Sync ---
  function syncDualTargetStates() {
    if (!state.dualTargets.active || state.dualTargets.pairLocked) return;
    const entA = state.entities.find((e) => e.id === state.dualTargets.aId);
    const entB = state.entities.find((e) => e.id === state.dualTargets.bId);
    if (entA) {
      if (entA.state === 'completed') state.dualTargets.aState = 'satisfied';
      else if (entA.state === 'selected') state.dualTargets.aState = 'selected';
      else if (state.dualTargets.aState !== 'expired') state.dualTargets.aState = 'idle';
    }
    if (entB) {
      if (entB.state === 'completed') state.dualTargets.bState = 'satisfied';
      else if (entB.state === 'selected') state.dualTargets.bState = 'selected';
      else if (state.dualTargets.bState !== 'expired') state.dualTargets.bState = 'idle';
    }
    if (state.dualTargets.aState === 'satisfied' && state.dualTargets.bState === 'satisfied') {
      state.dualTargets.pairLocked = true;
      state.dualTargets.overlapRemaining = 0;
    }
  }

  function resetSingleDualTargetOnExpiry(entId) {
    const ent = state.entities.find((e) => e.id === entId);
    if (!ent || ent.state !== 'completed') return;
    ent.state = 'idle';
    ent.completedAt = null;
    state.completedIds.delete(ent.id);
    const bin = state.bins.find((b) => b.id === ent.pairId);
    if (bin && bin.count > 0) bin.count -= 1;
    if (state.cleared > 0) state.cleared -= 1;
    if (ent.lastAwardedScore) {
      state.score = Math.max(0, state.score - ent.lastAwardedScore);
      ent.lastAwardedScore = 0;
    }
    state.streak = 0;
    spawnBurst(ent.x, ent.y, '#ef4444', 10, 80);
    spawnFloater(ent.x, ent.y - 24, 'Overlap expired — re-armed!', '#991b1b');
  }

  function syncBinStates() {
    const selected = state.entities.find((e) => e.id === state.selectedEntityId && e.state === 'selected');
    for (let i = 0; i < state.bins.length; i++) {
      const b = state.bins[i];
      if (selected && selected.pairId === b.id) {
        b.state = 'selected';
      } else if (b.flash > 0) {
        b.state = 'completed';
      } else {
        b.state = 'idle';
      }
    }
    syncDualTargetStates();
  }

  function clearSelection() {
    for (let i = 0; i < state.entities.length; i++) {
      if (state.entities[i].state === 'selected') {
        state.entities[i].state = 'idle';
      }
    }
    state.selectedEntityId = null;
    syncBinStates();
  }

  function selectEntity(target) {
    clearSelection();
    target.state = 'selected';
    target.selectAnim = 1;
    target.wobble = reducedMotion ? 0 : 0.5;
    state.selectedEntityId = target.id;
    state.focusedId = target.id;
    syncBinStates();
  }

  function setRuleFeedback(text, tone = 'neutral', ok = true, reason = '') {
    state.lastResult = { text, tone, ok, reason };
    if (ruleFeedbackEl) {
      ruleFeedbackEl.textContent = text;
      ruleFeedbackEl.className = 'result-pill';
      if (tone === 'ok') ruleFeedbackEl.classList.add('is-ok');
      else if (tone === 'warn') ruleFeedbackEl.classList.add('is-warn');
      else if (tone === 'select') ruleFeedbackEl.classList.add('is-select');
    }
  }

  // =========================================================================
  // --- SHARED ACTION DISPATCHERS (Enqueue for evaluation in update(dt)) ---
  // =========================================================================
  function actionActivateBin(bin) {
    if (state.mode !== 'playing' || !bin || state.pendingAction) return;
    audio.unlock();
    state.focusedId = bin.id;
    state.pendingAction = { type: 'bin', binId: bin.id };
  }

  function actionActivateEntity(target) {
    if (state.mode !== 'playing' || !target || state.pendingAction) return;
    audio.unlock();
    state.focusedId = target.id;
    state.pendingAction = { type: 'entity', entityId: target.id };
  }

  // Evaluates the Level 1 core rules inside update(dt) using ONLY the tutorial constraints:
  // 1) Inactive hazards stay locked until the first marked pair completes.
  // 2) Active pollution marker: idle -> selected -> completed (via re-action or matching bin).
  // 3) Wrong bin or already cleaned site fails safely without scoring.
  // 4) Untouched natural feature fails the protection rule (purity -6, streak reset).
  function processPendingActionInUpdate() {
    const act = state.pendingAction;
    if (!act || state.mode !== 'playing') return;
    state.pendingAction = null;

    if (act.type === 'bin') {
      const bin = state.bins.find((b) => b.id === act.binId);
      if (!bin) return;

      const selected = state.entities.find((e) => e.id === state.selectedEntityId && e.state === 'selected');
      if (!selected) {
        setRuleFeedback(`Select a hazard before ${bin.label}`, 'warn', false, 'no-selection');
        spawnFloater(bin.position.x, bin.position.y - 26, `Select hazard first`, '#173026');
        announce(`${bin.label} bin. Select a pollution hazard first.`);
        return;
      }

      if (selected.pairId === bin.id) {
        completePollutionPair(selected);
      } else {
        bin.flash = 0;
        bin.invalidFlash = 1;
        if (!reducedMotion) state.shake = 0.16;
        audio.playOops();
        const msg = `Wrong bin — use ${selected.category.toUpperCase()}`;
        setRuleFeedback(msg, 'warn', false, 'wrong-bin');
        spawnFloater(bin.position.x, bin.position.y - 28, msg, '#9e2a2b');
        announce(`Wrong bin. Use the ${selected.category} bin for ${selected.label}.`);
      }
      return;
    }

    if (act.type === 'entity') {
      const target = state.entities.find((e) => e.id === act.entityId);
      if (!target) return;

      if (target.state === 'completed' || state.completedIds.has(target.id)) {
        setRuleFeedback(`Cleaned site: ${target.label}`, 'ok', false, 'already-cleaned');
        spawnFloater(target.x, target.y - 20, `Cleaned site: ${target.label}`, '#14532d');
        announce(`Already cleaned: ${target.label}.`);
        return;
      }

      if (target.state === 'inactive') {
        target.invalidPulse = 1;
        target.wobble = reducedMotion ? 0 : 0.65;
        setRuleFeedback('Locked — clear marked bottle first', 'warn', false, 'inactive-hazard');
        spawnFloater(target.x, target.y - 18, 'Wait — clear Step 1 first', '#334155');
        announce('That hazard is inactive until you complete the first marked pair.');
        return;
      }

      if (target.isPollution) {
        if (target.state === 'idle') {
          selectEntity(target);
          audio.playSelect();
          spawnBurst(target.x, target.y, '#fbbf24', 10, 72);
          setRuleFeedback(`Selected ${target.label} → ${target.category.toUpperCase()} bin`, 'select', true, 'selected');
          spawnFloater(target.x, target.y - 28, `Selected: ${target.label}`, '#9a3412');
          if (state.tutorialStep === 'identify' && target.isTutorialTarget) {
            state.tutorialStep = 'remove';
            announce('Selected! Press Enter/Space or click again (or press 1 / blue bin) to recycle.', true);
          } else {
            announce(`Selected ${target.label}. Match ${target.category} bin.`);
          }
          updateHUD();
          return;
        }

        if (target.state === 'selected') {
          // Level 2 constraint ONLY: re-clicking the selected hazard does NOT remove it —
          // the player must sort it into its matching Recycling Bin ([1]/[2]/[3] or bin click)!
          if (state.constraints && state.constraints.requireExplicitBinMatch) {
            target.invalidPulse = 1;
            target.wobble = reducedMotion ? 0 : 0.55;
            audio.playOops();
            const msg = `L2 rule: sort into ${target.category.toUpperCase()} bin`;
            setRuleFeedback(msg, 'warn', false, 'bin-required');
            spawnFloater(target.x, target.y - 26, msg, '#9e2a2b');
            announce(`Level 2 requires matching bin. Sort ${target.label} into the ${target.category} bin.`);
            return;
          }
          completePollutionPair(target);
          return;
        }
      } else {
        const naturePenalty = (activeConfig.tuning && activeConfig.tuning.purityPenaltyOnNature) || 6;
        state.mistakes += 1;
        state.streak = 0;
        state.purity = Math.max(0, state.purity - naturePenalty);
        target.invalidPulse = 1;
        target.wobble = reducedMotion ? 0 : 1;
        if (!reducedMotion) state.shake = 0.22;
        state.flashBad = 0.26;
        clearSelection();

        spawnBurst(target.x, target.y, '#ffbf69', 8, 65);
        setRuleFeedback(`Protected: ${target.label} (-${naturePenalty}%)`, 'warn', false, 'protected-nature');
        spawnFloater(target.x, target.y - 18, `Untouched nature: ${target.label}`, '#9e2a2b');
        audio.playOops();
        updateHUD();
        announce(`Careful, that is an untouched natural feature: ${target.label}.`);
      }
    }
  }

  function actionInteractFocused() {
    const focused = findFocusTargetById(state.focusedId);
    if (!focused) return;
    if (focused.type === 'bin') {
      actionActivateBin(focused.ref);
    } else {
      actionActivateEntity(focused.ref);
    }
  }

  function actionInteractAtPoint(wx, wy) {
    if (state.mode !== 'playing') return;
    inputState.lastInputMode = 'pointer';

    // 1. Bins first
    const clickedBin = pickBinAt(wx, wy);
    if (clickedBin) {
      actionActivateBin(clickedBin);
      return;
    }

    // 2. Any entity (including cleaned sites so pointer gets the same clear feedback!)
    const target = pickEntityAt(wx, wy, true);
    if (!target) {
      audio.unlock();
      if (isNearStaticObstacle(wx, wy, 4)) {
        setRuleFeedback('Static landmark — not pollution', 'neutral', false, 'landmark');
        spawnFloater(wx, wy - 10, 'Reserve landmark', '#355246');
      } else {
        clearSelection();
        setRuleFeedback('Missed marker — click inside ring', 'neutral', false, 'miss');
        spawnBurst(wx, wy, isInWater(wx, wy) ? '#d6f4fa' : '#e2efd0', 5, 34);
      }
      return;
    }

    actionActivateEntity(target);
  }

  // --- Dynamic Spawning ---
  function findOpenSpot(zone, radius) {
    const minX = 68;
    const maxX = WORLD_W - 68;
    const minY = 92;
    const maxY = WORLD_H - 64;

    for (let attempt = 0; attempt < 60; attempt++) {
      const x = minX + Math.random() * (maxX - minX);
      const y = minY + Math.random() * (maxY - minY);

      if (isOnBridge(x, y)) continue;
      if (isNearStaticObstacle(x, y, radius + 14)) continue;
      if (zone === 'water' && !isInWater(x, y, 18)) continue;
      if (zone === 'land' && isInWater(x, y, -22)) continue;

      let overlaps = false;
      for (let i = 0; i < state.entities.length; i++) {
        const other = state.entities[i];
        if (other.state === 'completed') continue;
        const minDist = radius + other.radius + 22;
        const dx = x - other.x;
        const dy = y - other.y;
        if (dx * dx + dy * dy < minDist * minDist) {
          overlaps = true;
          break;
        }
      }
      if (!overlaps) return { x, y };
    }
    return null;
  }

  function spawnDynamicEntity(isPollution) {
    const pool = isPollution ? POLLUTION_DEFS : NATURE_DEFS;
    const def = pool[Math.floor(Math.random() * pool.length)];
    const r = shapeRadius(def.shape);
    const spot = findOpenSpot(def.zone, r);
    if (!spot) return null;

    const id = `dyn-${def.kind}-${state.nextDynamicId++}`;
    const angle = (Math.random() - 0.5) * (def.kind === 'barrel' ? 0.16 : 0.7);
    const entity = {
      id,
      isPollution,
      kind: def.kind,
      label: def.label,
      pairId: def.pairId || null,
      category: def.category || 'nature',
      points: def.points || 0,
      heal: def.heal || 0,
      drain: def.drain || 0,
      x: spot.x,
      y: spot.y,
      baseX: spot.x,
      baseY: spot.y,
      position: { x: spot.x, y: spot.y },
      shape: { ...def.shape },
      radius: r,
      angle,
      state: 'idle',
      resetValue: { x: spot.x, y: spot.y, angle, state: 'idle', growth: 1, wobble: 0, scanTag: 0 },
      spawnAnim: 0,
      wobble: 0,
      age: 0,
      life: isPollution ? Infinity : 18 + Math.random() * 14,
      scanTag: 0,
      growth: 1,
      driftPhase: Math.random() * Math.PI * 2,
      inWater: isInWater(spot.x, spot.y, 6),
      isTutorialTarget: false,
      persistent: false,
      wakeAnim: 1,
      completedAt: null,
    };
    state.entities.push(entity);
    return entity;
  }

  // --- Effects ---
  function spawnBurst(x, y, color, count = 11, speed = 105) {
    const total = reducedMotion ? Math.min(5, count) : count;
    for (let i = 0; i < total; i++) {
      const a = (Math.PI * 2 * i) / total + (Math.random() - 0.5) * 0.4;
      const spd = speed * (0.45 + Math.random() * 0.75);
      state.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 16,
        size: 2.5 + Math.random() * 3.2,
        color,
        life: 0,
        maxLife: 0.42 + Math.random() * 0.25,
      });
    }
  }

  function spawnFloater(x, y, text, color) {
    state.floaters.push({
      x: Math.max(82, Math.min(WORLD_W - 82, x)),
      y: Math.max(24, Math.min(WORLD_H - 18, y)),
      text,
      color,
      life: 0,
      maxLife: 1.05,
    });
  }

  // --- HUD & Stepper ---
  function updateStepperUI() {
    if (state.tutorialStep === 'identify') {
      stepIdentifyEl.className = 'step-pill is-current';
      stepRemoveEl.className = 'step-pill';
    } else if (state.tutorialStep === 'remove') {
      stepIdentifyEl.className = 'step-pill is-done';
      stepRemoveEl.className = 'step-pill is-current';
    } else {
      stepIdentifyEl.className = 'step-pill is-done';
      stepRemoveEl.className = 'step-pill is-done';
    }
  }

  function updateBestDisplays() {
    if (state.bestScore > 0) {
      menuBest.hidden = false;
      menuBestValue.textContent = String(state.bestScore);
    } else {
      menuBest.hidden = true;
    }
    endBestValue.textContent = String(state.bestScore);
  }

  function formatElapsed(sec) {
    const totalSec = Math.max(0, Math.floor(sec));
    const mins = Math.floor(totalSec / 60);
    const rem = totalSec % 60;
    return `${mins}:${String(rem).padStart(2, '0')}`;
  }

  function updateHUD() {
    const purityRounded = Math.max(0, Math.min(100, Math.round(state.purity)));
    purityFill.style.width = `${purityRounded}%`;
    purityFill.classList.toggle('is-warn', purityRounded < 60 && purityRounded >= 32);
    purityFill.classList.toggle('is-low', purityRounded < 32);
    purityBar.setAttribute('aria-valuenow', String(purityRounded));
    purityText.textContent = `${purityRounded}%`;

    const goalPct = state.levelTotal > 0 ? Math.min(100, Math.round((state.cleared / state.levelTotal) * 100)) : 0;
    if (goalFill) goalFill.style.width = `${goalPct}%`;
    if (goalBar) {
      goalBar.setAttribute('aria-valuemax', String(state.levelTotal));
      goalBar.setAttribute('aria-valuenow', String(state.cleared));
    }
    if (goalText) goalText.textContent = `${state.cleared}/${state.levelTotal}`;

    scoreText.textContent = String(state.score);
    if (state.streak >= 2) {
      comboBadge.hidden = false;
      comboBadge.textContent = `×${Math.min(5, state.streak)}`;
    } else {
      comboBadge.hidden = true;
    }

    if (elapsedText) elapsedText.textContent = formatElapsed(state.elapsedSeconds);
    if (brandMark) brandMark.textContent = activeConfig.badge;
    phaseText.textContent = activeConfig.isTutorial
      ? (state.tutorialStep === 'active' ? 'Level 1' : 'Tutorial')
      : activeConfig.label;

    if (dualPanel) {
      dualPanel.hidden = !state.dualTargets.active;
      if (state.dualTargets.active) {
        const dtState = state.dualTargets;
        const setDualBadge = (el, label, st) => {
          if (!el) return;
          el.textContent = `${label}: ${st.toUpperCase()}`;
          el.className = 'dual-tag';
          if (st === 'selected') el.classList.add('is-selected');
          else if (st === 'satisfied') el.classList.add('is-satisfied');
          else if (st === 'expired') el.classList.add('is-expired');
        };
        setDualBadge(dualAEl, 'A', dtState.aState);
        setDualBadge(dualBEl, 'B', dtState.bState);
        if (dtState.pairLocked) {
          if (overlapFill) overlapFill.style.width = '100%';
          if (overlapText) overlapText.textContent = 'SYNCED';
        } else if (dtState.overlapRemaining > 0) {
          const pct = Math.max(0, Math.min(100, (dtState.overlapRemaining / dtState.overlapMax) * 100));
          if (overlapFill) overlapFill.style.width = `${pct}%`;
          if (overlapText) overlapText.textContent = `${dtState.overlapRemaining.toFixed(1)}s`;
        } else {
          if (overlapFill) overlapFill.style.width = '100%';
          if (overlapText) overlapText.textContent = `${dtState.overlapMax.toFixed(1)}s`;
        }
      }
    }

    const cooling = state.scanCooldown > 0;
    scanBtn.setAttribute('aria-disabled', String(cooling));
    scanLabel.textContent = cooling ? `${Math.ceil(state.scanCooldown)}s` : 'Scan';
    scanCooldownEl.style.width = cooling
      ? `${((SCAN_COOLDOWN - state.scanCooldown) / SCAN_COOLDOWN) * 100}%`
      : '0%';

    if (ruleFeedbackEl) {
      ruleFeedbackEl.textContent = state.lastResult.text;
      ruleFeedbackEl.className = 'result-pill';
      if (state.lastResult.tone === 'ok') ruleFeedbackEl.classList.add('is-ok');
      else if (state.lastResult.tone === 'warn') ruleFeedbackEl.classList.add('is-warn');
      else if (state.lastResult.tone === 'select') ruleFeedbackEl.classList.add('is-select');
    }

    updateStepperUI();
  }

  function updateCoordReadout() {
    if (inputState.lastInputMode === 'keyboard') {
      const f = findFocusTargetById(state.focusedId);
      if (f) {
        coordReadout.textContent = `${Math.round(f.x)}, ${Math.round(f.y)}`;
        return;
      }
    }
    if (state.pointer.inside) {
      coordReadout.textContent = `${Math.round(state.pointer.x)}, ${Math.round(state.pointer.y)}`;
    } else {
      coordReadout.textContent = `${WORLD_W}×${WORLD_H}`;
    }
  }

  function setOverlayVisibility() {
    const inOverlay = state.mode !== 'playing';
    overlayLayer.hidden = !inOverlay;

    startScreen.hidden = state.mode !== 'menu';
    pauseScreen.hidden = state.mode !== 'paused';
    endScreen.hidden = state.mode !== 'victory' && state.mode !== 'gameover';

    pauseBtn.setAttribute('aria-pressed', String(state.mode === 'paused'));
    pauseIcon.innerHTML =
      state.mode === 'paused'
        ? '<polygon points="6,4 20,12 6,20"/>'
        : '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>';
  }

  function startGame(levelNum = 1) {
    audio.unlock();
    resetOpeningObjects(levelNum);
    state.mode = 'playing';
    setOverlayVisibility();
    updateHUD();
    updateCoordReadout();
    announce(
      levelNum === 2
        ? 'Level 2 started: dual simultaneous targets and dynamic hazards active.'
        : 'Step 1: Select the marked plastic bottle with Enter/Space or click.',
      true
    );
  }

  function startNextLevel() {
    if (LEVEL_CONFIGS[state.level + 1]) {
      startGame(state.level + 1);
    }
  }

  function togglePause() {
    clearHeldInput();
    if (state.mode === 'playing') {
      state.mode = 'paused';
      setOverlayVisibility();
      resumeBtn.focus();
      announce('Patrol paused.', true);
    } else if (state.mode === 'paused') {
      state.mode = 'playing';
      setOverlayVisibility();
      announce('Patrol resumed.', true);
    }
  }

  function endGame(won, reasonText = '') {
    // Single-result guard: never fire or overwrite a result screen twice in one run
    if (state.mode !== 'playing') return;
    state.endCallCount += 1;
    clearHeldInput();
    state.mode = won ? 'victory' : 'gameover';
    if (state.score > state.bestScore) {
      state.bestScore = state.score;
      writeBestScore(state.bestScore);
    }

    const totalClicks = state.cleared + state.mistakes;
    const accuracy = totalClicks > 0 ? Math.round((state.cleared / totalClicks) * 100) : 100;
    const defaultReason = won
      ? `All ${state.levelTotal} pollution hazards identified, removed, and sorted in ${formatElapsed(state.elapsedSeconds)}.`
      : 'Reserve purity reached 0% after disturbing untouched wildlife and flora.';
    const finalReason = reasonText || defaultReason;
    const hasNextLevel = Boolean(won && LEVEL_CONFIGS[state.level + 1]);

    endEyebrow.textContent = won ? `Level ${state.level} Complete` : 'Reserve Alert';
    endTitle.textContent = won ? (hasNextLevel ? 'Level 1 Cleared!' : 'Reserve Restored!') : 'Reserve Overwhelmed';
    endSubtitle.textContent = won
      ? (hasNextLevel ? 'Ready for dual simultaneous targets and drifting hazards?' : 'Both levels complete — Willowbend Reserve is thriving!')
      : 'Try again to keep native wildlife undisturbed while clearing hazards.';
    if (endReasonEl) {
      endReasonEl.textContent = finalReason;
      endReasonEl.className = won ? 'end-reason' : 'end-reason is-fail';
    }
    if (nextLevelBtn) {
      nextLevelBtn.hidden = !hasNextLevel;
    }
    if (playAgainBtn) {
      // Play Again restores the Level 1 tutorial from Level 2 win/loss
      playAgainBtn.hidden = state.level === 1 && !won ? true : !(state.level === 2 || (won && !hasNextLevel));
    }
    restartBtn.textContent = `Retry Level ${state.level}`;

    statScore.textContent = String(state.score);
    statCleared.textContent = String(state.cleared);
    statAccuracy.textContent = `${accuracy}%`;
    statStreak.textContent = String(state.bestStreak);
    updateBestDisplays();
    setOverlayVisibility();
    updateHUD();
    const focusTarget = hasNextLevel && nextLevelBtn ? nextLevelBtn : (!playAgainBtn?.hidden && playAgainBtn ? playAgainBtn : restartBtn);
    focusTarget.focus();
    audio.playFinish(won);
    announce(`${endTitle.textContent} ${finalReason} Final score ${state.score}.`, true);
  }

  function triggerScan(originX = state.pointer.x, originY = state.pointer.y) {
    if (state.mode !== 'playing' || state.scanCooldown > 0) return;
    audio.unlock();
    audio.playScan();
    state.scanCooldown = SCAN_COOLDOWN;
    state.scanPulse = {
      x: originX,
      y: originY,
      radius: 14,
      maxRadius: Math.hypot(WORLD_W, WORLD_H),
      active: true,
    };
    spawnFloater(originX, originY - 16, 'Scanning…', '#0f766e');
    announce('Ranger scan active.');
  }

  function toggleMute() {
    audio.unlock();
    audio.muted = !audio.muted;
    muteBtn.setAttribute('aria-pressed', String(audio.muted));
    muteBtn.setAttribute('aria-label', audio.muted ? 'Unmute sound effects' : 'Mute sound effects');
    soundIcon.innerHTML = audio.muted
      ? '<path d="M11 5L6 9H2v6h4l5 4V5z"/><line x1="23" y1="9" x2="17" y2="15" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><line x1="17" y1="9" x2="23" y2="15" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
      : '<path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>';
  }

  function pickEntityAt(wx, wy, includeCompleted = false) {
    for (let i = state.entities.length - 1; i >= 0; i--) {
      const e = state.entities[i];
      if (!includeCompleted && e.state === 'completed') continue;
      // Exact sprite bounds (zero extra padding) for honest contact checks
      if (pointInEntityShape(wx, wy, e, 0)) return e;
    }
    return null;
  }

  function pickBinAt(wx, wy) {
    for (let i = 0; i < state.bins.length; i++) {
      // Exact drawn bin bounds (zero extra padding)
      if (pointInBin(wx, wy, state.bins[i], 0)) return state.bins[i];
    }
    return null;
  }

  function activateWaitingHazards() {
    for (let i = 0; i < state.entities.length; i++) {
      const e = state.entities[i];
      if (e.state === 'inactive') {
        e.state = 'idle';
        e.wakeAnim = 0.05;
        spawnBurst(e.x, e.y, '#fcd34d', 6, 52);
      }
    }
  }

  function completePollutionPair(target) {
    // Exact state check: only an active, selected, not-yet-completed pollution item can score!
    if (!target || !target.isPollution || target.state !== 'selected' || state.completedIds.has(target.id)) {
      return false;
    }
    const bin = state.bins.find((b) => b.id === target.pairId && b.category === target.category);
    if (!bin) return false;

    state.completedIds.add(target.id);
    target.state = 'completed';
    target.completedAt = state.time;
    target.successPulse = 1;
    target.completedAnim = reducedMotion ? 1 : 0;
    target.invalidPulse = 0;
    target.scanTag = 0;
    if (state.selectedEntityId === target.id) {
      state.selectedEntityId = null;
    }

    bin.count += 1;
    bin.flash = 0.9;
    syncBinStates();

    state.cleared += 1;
    state.streak += 1;
    if (state.streak > state.bestStreak) state.bestStreak = state.streak;

    const mult = Math.min(5, 1 + Math.floor((state.streak - 1) / 2));
    const dualBonusPts =
      (activeConfig.tuning && activeConfig.tuning.dualPairBonusPoints) ||
      (state.constraints ? state.constraints.dualPairBonusPoints : 0);
    const dualBonus =
      state.constraints && state.dualBonusWindow > 0 ? dualBonusPts : 0;
    const gained = target.points * mult + dualBonus;
    target.lastAwardedScore = gained;
    state.score += gained;
    if (state.constraints) {
      state.dualBonusWindow =
        (activeConfig.tuning && activeConfig.tuning.overlapWindowSec) ||
        state.constraints.dualSimultaneousBonusWindowSec;
    }

    // Track Level 2 dual simultaneous target overlap window
    if (state.dualTargets.active && !state.dualTargets.pairLocked) {
      const isA = target.id === state.dualTargets.aId;
      const isB = target.id === state.dualTargets.bId;
      if (isA || isB) {
        syncDualTargetStates();
        if (state.dualTargets.pairLocked) {
          setRuleFeedback('Dual targets SYNCED inside overlap!', 'ok', true, 'dual-synced');
          announce('Both simultaneous dual targets satisfied within the overlap window.', true);
        } else {
          state.dualTargets.overlapRemaining = state.dualTargets.overlapMax;
          const otherLabel = isA ? 'B (Oil Slick)' : 'A (Battery)';
          setRuleFeedback(`Overlap ${state.dualTargets.overlapMax.toFixed(0)}s — clear ${otherLabel}!`, 'select', true, 'dual-overlap');
          announce(`One dual target cleared. Clear ${otherLabel} within ${state.dualTargets.overlapMax} seconds.`);
        }
      }
    }
    state.purity = Math.min(100, state.purity + target.heal);
    state.rangerCheer = 0.85;

    if (state.streak > 0 && state.streak % 4 === 0 && state.scanCooldown > 0) {
      state.scanCooldown = Math.max(0, state.scanCooldown - 1.5);
    }

    const burstColor =
      target.category === 'toxin' ? '#4ade80' : target.category === 'metal' ? '#fbbf24' : '#60a5fa';
    spawnBurst(target.x, target.y, burstColor, 14, 120);
    spawnFloater(
      target.x,
      target.y - 16,
      mult > 1 ? `+${gained} Recycled ×${mult}` : `+${gained} Recycled`,
      '#144d33'
    );

    state.orbs.push({
      startX: target.x,
      startY: target.y,
      ctrlX: (target.x + bin.position.x) * 0.5,
      ctrlY: Math.min(target.y, bin.position.y) - 62,
      endX: bin.position.x,
      endY: bin.position.y - 6,
      t: 0,
      color: bin.color,
    });

    state.hoveredId = null;
    audio.playClean(state.streak);

    if (state.tutorialStep === 'remove' && target.isTutorialTarget) {
      state.tutorialStep = 'active';
      state.hintRemoved = true;
      state.tutorialTargetId = null;
      activateWaitingHazards();
      setRuleFeedback(`Recycled ${target.label} → 1/${state.levelTotal}`, 'ok', true, 'tutorial-complete');
      announce('Removed and recycled! Level 1 live — clear the remaining hazards.', true);
    } else {
      setRuleFeedback(`Recycled ${target.label} → ${bin.label}`, 'ok', true, 'recycled');
      announce(`Recycled ${target.label} into ${bin.label} bin.`);
    }

    updateHUD();
  }

  // --- Event Wiring (Pointer & Keyboard map to the exact same action* functions!) ---
  startBtn.addEventListener('click', () => startGame(1));
  resumeBtn.addEventListener('click', togglePause);
  pauseRestartBtn.addEventListener('click', () => startGame(state.level));
  // Retry Stage always resets the CURRENT level
  restartBtn.addEventListener('click', () => startGame(state.level));
  if (nextLevelBtn) nextLevelBtn.addEventListener('click', startNextLevel);
  // Play Again always restores the Level 1 tutorial
  if (playAgainBtn) playAgainBtn.addEventListener('click', () => startGame(1));
  retryBtn.addEventListener('click', () => startGame(state.level));
  pauseBtn.addEventListener('click', togglePause);
  muteBtn.addEventListener('click', toggleMute);
  scanBtn.addEventListener('click', () => triggerScan(WORLD_W * 0.5, WORLD_H * 0.5));

  canvas.addEventListener('pointermove', (e) => {
    const pt = clientToLogical(e.clientX, e.clientY);
    state.pointer.x = pt.x;
    state.pointer.y = pt.y;
    state.pointer.inside = true;
    inputState.lastInputMode = 'pointer';
    updateCoordReadout();
    if (state.mode === 'playing') {
      const hitBin = pickBinAt(pt.x, pt.y);
      const hit = hitBin || pickEntityAt(pt.x, pt.y, true);
      state.hoveredId = hit && (!hit.state || hit.state !== 'inactive') ? hit.id : null;
      if (state.hoveredId) {
        state.focusedId = state.hoveredId;
      }
    } else {
      state.hoveredId = null;
    }
  });

  canvas.addEventListener('pointerleave', () => {
    state.pointer.inside = false;
    state.hoveredId = null;
    inputState.pointerDown = false;
    updateCoordReadout();
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button === 2) return;
    // Ignore duplicate pointerdown while already held (prevents double credit)
    if (inputState.pointerDown) return;
    inputState.pointerDown = true;
    const pt = clientToLogical(e.clientX, e.clientY);
    state.pointer.x = pt.x;
    state.pointer.y = pt.y;
    state.pointer.inside = true;
    updateCoordReadout();
    actionInteractAtPoint(pt.x, pt.y);
  });

  window.addEventListener('pointerup', () => {
    inputState.pointerDown = false;
  });

  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const pt = clientToLogical(e.clientX, e.clientY);
    triggerScan(pt.x, pt.y);
  });

  window.addEventListener('keydown', (e) => {
    // Track held keys so blur / visibilitychange can clear them reliably
    if (e.code) heldKeys.add(e.code);

    // One key press strictly equals one action (never fire repeatedly when held)
    if (e.repeat) return;

    if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
      if (state.mode === 'playing' || state.mode === 'paused') {
        e.preventDefault();
        togglePause();
      }
      return;
    }

    if (e.key === 'm' || e.key === 'M') {
      toggleMute();
      return;
    }

    // R cleanly resets the current level from any non-menu state
    if ((e.key === 'r' || e.key === 'R') && state.mode !== 'menu') {
      e.preventDefault();
      startGame(state.level);
      return;
    }

    // N advances to Level 2 from the Level 1 victory screen
    if ((e.key === 'n' || e.key === 'N') && state.mode === 'victory' && LEVEL_CONFIGS[state.level + 1]) {
      e.preventDefault();
      startNextLevel();
      return;
    }

    if (state.mode !== 'playing') return;

    // Don't hijack Enter/Space when focus is on a native HTML button
    const onButton = document.activeElement?.tagName === 'BUTTON';

    // Focus movement (Arrows / WASD)
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      e.preventDefault();
      actionMoveFocus(1, 0);
      return;
    }
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      e.preventDefault();
      actionMoveFocus(-1, 0);
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
      e.preventDefault();
      actionMoveFocus(0, 1);
      return;
    }
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
      e.preventDefault();
      actionMoveFocus(0, -1);
      return;
    }

    // Interact (same exact action as pointer click on focused marker / bin)
    if ((e.key === 'Enter' || e.code === 'Space') && !onButton) {
      e.preventDefault();
      inputState.lastInputMode = 'keyboard';
      actionInteractFocused();
      return;
    }

    // Direct sorting bin hotkeys (1=Plastic, 2=Metal, 3=Toxin — same exact action as clicking that bin!)
    if (Object.prototype.hasOwnProperty.call(BIN_HOTKEYS, e.key)) {
      const bin = state.bins.find((b) => b.id === BIN_HOTKEYS[e.key]);
      if (bin) {
        e.preventDefault();
        inputState.lastInputMode = 'keyboard';
        actionActivateBin(bin);
      }
      return;
    }

    // Scan pulse (F key, mirrors right-click)
    if (e.key === 'f' || e.key === 'F') {
      e.preventDefault();
      const target = findFocusTargetById(state.focusedId);
      triggerScan(target ? target.x : WORLD_W * 0.5, target ? target.y : WORLD_H * 0.5);
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code) heldKeys.delete(e.code);
  });

  window.addEventListener('blur', () => {
    clearHeldInput();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearHeldInput();
    } else {
      lastFrameTime = 0;
    }
  });

  window.addEventListener('resize', fitCanvasToStage);
  if ('ResizeObserver' in window) {
    const stageObserver = new ResizeObserver(fitCanvasToStage);
    stageObserver.observe(playfieldStage);
  }

  // --- Simulation Update ---
  function update(dt) {
    state.time += dt;
    if (state.rangerCheer > 0) state.rangerCheer = Math.max(0, state.rangerCheer - dt);

    for (let i = 0; i < state.bins.length; i++) {
      if (state.bins[i].flash > 0) {
        state.bins[i].flash = Math.max(0, state.bins[i].flash - dt);
      }
      if (state.bins[i].invalidFlash > 0) {
        state.bins[i].invalidFlash = Math.max(0, state.bins[i].invalidFlash - dt * 2.1);
      }
    }
    syncBinStates();

    const vitality = Math.max(0.32, state.purity / 100);
    for (let i = 0; i < fish.length; i++) {
      const f = fish[i];
      f.x += f.speed * (0.55 + vitality * 0.55) * dt;
      if (f.x > WORLD_W + 30) f.x = -30;
    }
    for (let i = 0; i < birds.length; i++) {
      const b = birds[i];
      b.x += b.vx * dt;
      b.y += Math.sin(state.time * 0.8 + b.phase) * 9 * dt;
      if (b.x > WORLD_W + 70) {
        b.x = -70;
        b.y = 78 + ((i * 115) % 300);
      }
    }

    for (let i = 0; i < state.entities.length; i++) {
      const e = state.entities[i];
      e.age += dt;
      e.spawnAnim = Math.min(1, e.spawnAnim + dt * 4.5);
      if (e.wobble > 0) e.wobble = Math.max(0, e.wobble - dt * 3.5);
      if (e.selectAnim > 0) e.selectAnim = Math.max(0, e.selectAnim - dt * 2.8);
      if (e.successPulse > 0) e.successPulse = Math.max(0, e.successPulse - dt * 1.5);
      if (e.invalidPulse > 0) e.invalidPulse = Math.max(0, e.invalidPulse - dt * 2.0);
      if (e.state === 'completed' && e.completedAnim < 1) {
        e.completedAnim = reducedMotion ? 1 : Math.min(1, e.completedAnim + dt * 3.2);
      }
      if (e.state !== 'inactive' && e.wakeAnim < 1) {
        e.wakeAnim = Math.min(1, e.wakeAnim + dt * 2.8);
      }
      if (!e.isPollution && (e.kind === 'butterfly' || e.kind === 'dragonfly')) {
        e.x = e.baseX + Math.sin(e.age * 1.1 + e.driftPhase) * 18;
        e.y = e.baseY + Math.cos(e.age * 1.6 + e.driftPhase) * 10;
      }
      // Level 2 dynamic hazards drift smoothly using active level config tuning
      if (
        state.constraints &&
        state.constraints.dynamicDriftPrecision &&
        e.isPollution &&
        e.drift &&
        e.drift.speed > 0 &&
        e.state !== 'completed'
      ) {
        const spdScale = (activeConfig.tuning && activeConfig.tuning.driftSpeedScale) || 1;
        const ampScale = (activeConfig.tuning && activeConfig.tuning.driftAmpScale) || 1;
        e.x = e.baseX + Math.sin(e.age * e.drift.speed * spdScale + e.driftPhase) * e.drift.ax * ampScale;
        e.y = e.baseY + Math.cos(e.age * e.drift.speed * spdScale * 0.8 + e.driftPhase) * e.drift.ay * ampScale;
      }
    }

    if (state.mode !== 'playing') return;

    // Count actual elapsed play time (no artificial countdown needed for Level 1)
    state.elapsedSeconds += dt;
    if (state.dualBonusWindow > 0) {
      state.dualBonusWindow = Math.max(0, state.dualBonusWindow - dt);
    }

    // Dual simultaneous target overlap countdown (only while exactly ONE of A/B is satisfied)
    if (state.dualTargets.active && !state.dualTargets.pairLocked) {
      const aDone = state.dualTargets.aState === 'satisfied';
      const bDone = state.dualTargets.bState === 'satisfied';
      if (aDone !== bDone) {
        state.dualTargets.overlapRemaining = Math.max(0, state.dualTargets.overlapRemaining - dt);
        if (state.dualTargets.overlapRemaining <= 0) {
          if (aDone) resetSingleDualTargetOnExpiry(state.dualTargets.aId);
          if (bDone) resetSingleDualTargetOnExpiry(state.dualTargets.bId);
          syncDualTargetStates();
          state.dualTargets.aState = aDone ? 'expired' : state.dualTargets.aState;
          state.dualTargets.bState = bDone ? 'expired' : state.dualTargets.bState;
          setRuleFeedback('Overlap expired — clear BOTH targets together!', 'warn', false, 'dual-expired');
          announce('Overlap window expired. First target re-armed; clear both together.');
          updateHUD();
        }
      }
    }

    // Evaluate queued Level 1 core rule action inside the existing update(dt) function
    processPendingActionInUpdate();

    const activePlay = state.tutorialStep === 'active';

    if (state.scanCooldown > 0) {
      state.scanCooldown = Math.max(0, state.scanCooldown - dt);
    }

    if (state.scanPulse && state.scanPulse.active) {
      state.scanPulse.radius += 760 * dt;
      for (let i = 0; i < state.entities.length; i++) {
        const e = state.entities[i];
        if (e.state === 'inactive' || e.state === 'completed') continue;
        const d = Math.hypot(e.x - state.scanPulse.x, e.y - state.scanPulse.y);
        if (d <= state.scanPulse.radius && e.scanTag < SCAN_REVEAL_TIME * 0.8) {
          e.scanTag = SCAN_REVEAL_TIME;
        }
      }
      if (state.scanPulse.radius >= state.scanPulse.maxRadius) {
        state.scanPulse.active = false;
      }
    }

    for (let i = state.entities.length - 1; i >= 0; i--) {
      const e = state.entities[i];
      if (e.scanTag > 0) e.scanTag = Math.max(0, e.scanTag - dt);
    }

    // Level 1 keeps ONLY the tutorial constraints: no surprise extra hazard types or unannounced drain.
    if (activePlay) {
      state.phase = 'Level 1';
    }

    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 130 * dt;
      if (p.life >= p.maxLife) state.particles.splice(i, 1);
    }

    for (let i = state.orbs.length - 1; i >= 0; i--) {
      const o = state.orbs[i];
      o.t += dt * 2.15;
      if (o.t >= 1) state.orbs.splice(i, 1);
    }

    for (let i = state.floaters.length - 1; i >= 0; i--) {
      const f = state.floaters[i];
      f.life += dt;
      f.y -= 28 * dt;
      if (f.life >= f.maxLife) state.floaters.splice(i, 1);
    }

    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);
    if (state.flashBad > 0) state.flashBad = Math.max(0, state.flashBad - dt);

    updateHUD();

  // Evaluates every mandatory condition for the active level's final victory check
  function evaluateFinalOutcome() {
    if (state.mode !== 'playing') return;

    if (state.purity <= 0) {
      endGame(false, 'Reserve purity reached 0% after disturbing untouched wildlife and flora.');
      return;
    }

    const pollutionItems = state.entities.filter((e) => e.isPollution);
    const allHazardsCleaned =
      pollutionItems.length === state.levelTotal &&
      pollutionItems.every((e) => e.state === 'completed');
    const dualTargetsSynced =
      !state.dualTargets.active ||
      (state.dualTargets.aState === 'satisfied' &&
        state.dualTargets.bState === 'satisfied' &&
        state.dualTargets.pairLocked === true);
    const noPendingAction = !state.pendingAction;

    if (allHazardsCleaned && dualTargetsSynced && state.purity > 0 && noPendingAction) {
      endGame(
        true,
        `All ${state.levelTotal} pollution hazards identified, removed, and sorted in ${formatElapsed(state.elapsedSeconds)}.`
      );
    }
  }

  evaluateFinalOutcome();
  }

  // --- Rendering Layers ---
  function traceRiverPath(offsetTop = 0, offsetBottom = 0) {
    ctx.beginPath();
    for (let x = -16; x <= WORLD_W + 16; x += 24) {
      const y = riverCenterY(x) - riverHalfWidth(x) - offsetTop;
      if (x === -16) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    for (let x = WORLD_W + 16; x >= -16; x -= 24) {
      const y = riverCenterY(x) + riverHalfWidth(x) + offsetBottom;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function drawBackgroundLayer() {
    const vitality = Math.max(0, Math.min(1, state.purity / 100));
    const isGolden = activeConfig.palette === 'golden';

    const groundGrad = ctx.createLinearGradient(0, 0, 0, WORLD_H);
    if (isGolden) {
      groundGrad.addColorStop(0, '#c6bd98');
      groundGrad.addColorStop(0.22, '#aab087');
      groundGrad.addColorStop(0.65, '#96a076');
      groundGrad.addColorStop(1, '#7f8c64');
    } else {
      groundGrad.addColorStop(0, '#a8c2a5');
      groundGrad.addColorStop(0.18, vitality > 0.45 ? '#96b58f' : '#8ea386');
      groundGrad.addColorStop(0.6, vitality > 0.45 ? '#88a883' : '#86977f');
      groundGrad.addColorStop(1, vitality > 0.45 ? '#759672' : '#73826d');
    }
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    ctx.fillStyle = 'rgba(84, 118, 92, 0.34)';
    for (let i = 0; i < distantPines.length; i++) {
      const p = distantPines[i];
      ctx.beginPath();
      ctx.moveTo(p.x - p.w * 0.5, 68);
      ctx.lineTo(p.x, 68 - p.h);
      ctx.lineTo(p.x + p.w * 0.5, 68);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(244, 244, 224, 0.14)';
    ctx.beginPath();
    ctx.ellipse(260, 210, 240, 82, -0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(735, 442, 235, 78, 0.06, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.strokeStyle = '#c8be9d';
    ctx.lineWidth = 34;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(185, 178);
    ctx.quadraticCurveTo(320, 186, BRIDGE_X, 200);
    ctx.lineTo(BRIDGE_X, riverCenterY(BRIDGE_X));
    ctx.quadraticCurveTo(476, 434, 514, WORLD_H + 14);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(244, 238, 214, 0.35)';
    ctx.lineWidth = 14;
    ctx.stroke();
    ctx.restore();

    traceRiverPath(10, 10);
    ctx.fillStyle = '#c7be9e';
    ctx.fill();

    traceRiverPath(0, 0);
    const waterGrad = ctx.createLinearGradient(0, 220, 0, 420);
    if (vitality > 0.45) {
      waterGrad.addColorStop(0, '#6aa3b2');
      waterGrad.addColorStop(0.5, '#7db4c2');
      waterGrad.addColorStop(1, '#5e96a6');
    } else {
      waterGrad.addColorStop(0, '#6a8a8e');
      waterGrad.addColorStop(0.5, '#78989b');
      waterGrad.addColorStop(1, '#5e7e82');
    }
    ctx.fillStyle = waterGrad;
    ctx.fill();

    ctx.save();
    traceRiverPath(-3, -3);
    ctx.clip();

    for (let i = 0; i < fish.length; i++) {
      const f = fish[i];
      const fy = riverCenterY(f.x) + f.lane + Math.sin(state.time * 2.2 + f.phase) * 3.5;
      ctx.save();
      ctx.translate(f.x, fy);
      ctx.fillStyle = f.color;
      ctx.globalAlpha = 0.42;
      ctx.beginPath();
      ctx.ellipse(0, 0, f.size * 1.4, f.size * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      const wag = Math.sin(state.time * 8 + f.phase) * 2.6;
      ctx.beginPath();
      ctx.moveTo(-f.size * 1.2, 0);
      ctx.lineTo(-f.size * 2.0, -3.5 + wag);
      ctx.lineTo(-f.size * 2.0, 3.5 + wag);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.strokeStyle = 'rgba(235, 248, 252, 0.34)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    const flow = (state.time * 28) % 92;
    for (let row = -1; row <= 1; row++) {
      for (let x = -92 + flow; x < WORLD_W + 92; x += 92) {
        const y = riverCenterY(x) + row * 22 + Math.sin(state.time * 1.4 + x * 0.025) * 2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 24, y + Math.sin(((x + 12) / WORLD_W) * Math.PI * 1.85 - 0.5) * 3);
        ctx.stroke();
      }
    }
    ctx.restore();

    for (let i = 0; i < flowers.length; i++) {
      const f = flowers[i];
      if (vitality < f.unlockAt) continue;
      const sway = reducedMotion ? 0 : Math.sin(state.time * 1.8 + f.sway) * 1.1;
      ctx.save();
      ctx.translate(f.x + sway, f.y);
      ctx.fillStyle = f.color;
      ctx.globalAlpha = 0.72;
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * f.size * 0.55, Math.sin(a) * f.size * 0.55, f.size * 0.42, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#dec06b';
      ctx.beginPath();
      ctx.arc(0, 0, f.size * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (let i = 0; i < reeds.length; i++) {
      const r = reeds[i];
      const sway = reducedMotion ? 0 : Math.sin(state.time * 1.7 + r.phase) * 2.2;
      ctx.strokeStyle = 'rgba(72, 108, 66, 0.72)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(r.x, r.y);
      ctx.quadraticCurveTo(r.x + sway * 0.5, r.y - r.h * 0.5, r.x + sway, r.y - r.h);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(122, 86, 62, 0.78)';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(r.x + sway * 0.72, r.y - r.h * 0.65);
      ctx.lineTo(r.x + sway * 0.92, r.y - r.h * 0.9);
      ctx.stroke();
    }
  }

  function drawBoulder(x, y, rx, ry, mossOffset = 0.2) {
    ctx.fillStyle = 'rgba(26, 46, 32, 0.2)';
    ctx.beginPath();
    ctx.ellipse(x + 3, y + 6, rx, ry * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7e8680';
    ctx.strokeStyle = '#535b56';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#9aa19b';
    ctx.beginPath();
    ctx.ellipse(x - rx * 0.2, y - ry * 0.24, rx * 0.55, ry * 0.46, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#628a5c';
    ctx.beginPath();
    ctx.ellipse(x + rx * mossOffset, y - ry * 0.34, rx * 0.36, ry * 0.28, 0.15, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawWatchtower() {
    ctx.save();
    ctx.translate(180, 128);
    ctx.fillStyle = 'rgba(24, 42, 30, 0.22)';
    ctx.beginPath();
    ctx.ellipse(6, 36, 70, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#946c49';
    ctx.strokeStyle = '#5b4029';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-52, 16, 104, 18, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ddd7c5';
    ctx.strokeStyle = '#635c4d';
    ctx.beginPath();
    ctx.roundRect(-46, -24, 92, 44, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#6f5037';
    ctx.beginPath();
    ctx.roundRect(-12, -2, 24, 22, 3);
    ctx.fill();
    ctx.fillStyle = '#89b4be';
    ctx.strokeStyle = '#4e5d5d';
    ctx.lineWidth = 1.5;
    ctx.fillRect(-36, -12, 18, 16);
    ctx.strokeRect(-36, -12, 18, 16);
    ctx.fillRect(18, -12, 18, 16);
    ctx.strokeRect(18, -12, 18, 16);
    ctx.fillStyle = '#6e4e35';
    ctx.strokeStyle = '#442e1e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-60, -20);
    ctx.lineTo(0, -64);
    ctx.lineTo(60, -20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#3d6b7d';
    ctx.strokeStyle = '#cdd6d6';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(8, -46);
    ctx.lineTo(30, -32);
    ctx.lineTo(18, -24);
    ctx.lineTo(-4, -38);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#3d7d57';
    ctx.beginPath();
    ctx.arc(0, -36, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ebe6d6';
    ctx.font = '800 8px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ER', 0, -35.5);
    ctx.restore();
  }

  function drawSortingStation() {
    ctx.save();
    ctx.fillStyle = 'rgba(22, 42, 30, 0.2)';
    ctx.beginPath();
    ctx.ellipse(386, 178, 62, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7f5b3c';
    ctx.strokeStyle = '#4a321f';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(326, 124, 120, 22, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f5f0e0';
    ctx.font = '800 8px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SORTING STATION', 386, 134.5);
    ctx.restore();

    const pulse = reducedMotion ? 0 : 0.5 + 0.5 * Math.sin(state.time * 6.4);

    for (let i = 0; i < state.bins.length; i++) {
      const b = state.bins[i];
      const hw = b.shape.w * 0.5;
      const hh = b.shape.h * 0.5;
      const isSelected = b.state === 'selected';
      const isCompleted = b.state === 'completed';
      const isFocused = state.mode === 'playing' && inputState.lastInputMode === 'keyboard' && state.focusedId === b.id;

      ctx.save();
      ctx.translate(b.position.x, b.position.y);

      if (isFocused) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.roundRect(-hw - 8, -hh - 10, b.shape.w + 16, b.shape.h + 18, 9);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      if (isSelected) {
        ctx.scale(1.1 + pulse * 0.04, 1.1 + pulse * 0.04);
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(-hw - 5, -hh - 8, b.shape.w + 10, b.shape.h + 14, 8);
        ctx.stroke();
      } else if (isCompleted) {
        ctx.strokeStyle = '#22c55e';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(-hw - 5, -hh - 6, b.shape.w + 10, b.shape.h + 10, 8);
        ctx.stroke();
      } else if (b.invalidFlash > 0) {
        // Distinct crimson invalid-action cue on wrong sorting bin
        const jx = reducedMotion ? 0 : Math.sin(b.invalidFlash * 34) * 3.5;
        ctx.translate(jx, 0);
        ctx.strokeStyle = `rgba(220, 38, 38, ${Math.min(1, b.invalidFlash + 0.25)})`;
        ctx.lineWidth = 3;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.roundRect(-hw - 6, -hh - 7, b.shape.w + 12, b.shape.h + 12, 8);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.fillStyle = b.color;
      ctx.strokeStyle = isSelected ? '#fef08a' : '#101c16';
      ctx.lineWidth = isSelected ? 2.4 : 2;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh + 3, b.shape.w, b.shape.h - 4, 5);
      ctx.fill();
      ctx.stroke();

      ctx.save();
      if (isSelected) {
        ctx.translate(-hw, -hh + 2);
        ctx.rotate(-0.42);
        ctx.translate(hw, hh - 2);
      }
      ctx.fillStyle = b.lidColor;
      ctx.strokeStyle = '#101c16';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-hw - 2, -hh - 2, b.shape.w + 4, 7, 3);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 6.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.label, 0, 1);
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.font = '800 7px system-ui, sans-serif';
      ctx.fillText(`[${b.hotkey}]`, 0, 10);

      if (b.count > 0) {
        ctx.fillStyle = '#14532d';
        ctx.beginPath();
        ctx.arc(hw - 2, -hh + 2, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 8px system-ui, sans-serif';
        ctx.fillText(String(b.count), hw - 2, -hh + 2.5);
      }

      ctx.restore();
    }
  }

  function drawEcoRanger() {
    const hop = state.rangerCheer > 0 ? Math.abs(Math.sin(state.rangerCheer * Math.PI * 3)) * 10 : 0;
    const breathe = reducedMotion ? 0 : Math.sin(state.time * 2.6) * 1.2;

    ctx.save();
    ctx.translate(RANGER_POS.x, RANGER_POS.y - hop);
    ctx.fillStyle = 'rgba(22, 42, 30, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 18 + hop, 12, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4a3525';
    ctx.fillRect(-6, 10, 5, 8);
    ctx.fillRect(2, 10, 5, 8);
    ctx.fillStyle = '#2d6e4c';
    ctx.strokeStyle = '#163827';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-9, -6 + breathe * 0.4, 18, 19, 6);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#c4975a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-6, -4 + breathe * 0.4);
    ctx.lineTo(6, 10 + breathe * 0.4);
    ctx.stroke();
    ctx.fillStyle = '#f5b642';
    ctx.beginPath();
    ctx.arc(4, 1 + breathe * 0.4, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e7c19c';
    ctx.strokeStyle = '#5c4128';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, -14 + breathe, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#825d3b';
    ctx.strokeStyle = '#3d2a19';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, -18 + breathe, 14, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(-7, -27 + breathe, 14, 10, 4);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawStaticObstacles() {
    drawWatchtower();
    drawSortingStation();
    drawEcoRanger();

    ctx.save();
    ctx.translate(584, 174);
    ctx.fillStyle = 'rgba(22, 42, 30, 0.2)';
    ctx.beginPath();
    ctx.ellipse(2, 16, 16, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6c4d32';
    ctx.fillRect(-3, -12, 6, 28);
    ctx.fillStyle = '#a47c52';
    ctx.strokeStyle = '#543b24';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-22, -22, 44, 18, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f7f4e9';
    ctx.font = '700 7px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('RESERVE', 0, -11);
    ctx.restore();

    drawBoulder(742, 152, 29, 16, 0.22);
    drawBoulder(772, 160, 18, 11, -0.15);
    drawBoulder(248, 454, 28, 15, 0.18);
    drawBoulder(220, 464, 17, 10, -0.12);
    drawBoulder(724, 432, 24, 14, 0.2);

    // Draw bridge(s) from active level config (Level 1: single center bridge; Level 2: twin bridges!)
    for (let bi = 0; bi < activeConfig.bridges.length; bi++) {
      const bx = activeConfig.bridges[bi];
      const by = riverCenterY(bx);
      const bh = riverHalfWidth(bx) + 21;
      ctx.save();
      ctx.translate(bx, by);
      ctx.fillStyle = 'rgba(22, 44, 52, 0.24)';
      ctx.fillRect(-29, -bh + 8, 65, bh * 2 - 8);
      ctx.fillStyle = '#9c7048';
      ctx.fillRect(-32, -bh, 64, bh * 2);
      ctx.strokeStyle = '#68482c';
      ctx.lineWidth = 1.5;
      for (let py = -bh + 9; py < bh; py += 12) {
        ctx.beginPath();
        ctx.moveTo(-32, py);
        ctx.lineTo(32, py);
        ctx.stroke();
      }
      ctx.fillStyle = '#755030';
      ctx.fillRect(-35, -bh, 7, bh * 2);
      ctx.fillRect(28, -bh, 7, bh * 2);
      ctx.fillStyle = '#bd9268';
      ctx.fillRect(-37, -bh, 10, 9);
      ctx.fillRect(27, -bh, 10, 9);
      ctx.fillRect(-37, bh - 9, 10, 9);
      ctx.fillRect(27, bh - 9, 10, 9);
      ctx.restore();
    }

    // Level 2 fallen mossy log obstacle
    if (activeConfig.extraLog) {
      const log = activeConfig.extraLog;
      ctx.save();
      ctx.translate(log.x, log.y);
      ctx.fillStyle = 'rgba(24, 38, 26, 0.24)';
      ctx.beginPath();
      ctx.roundRect(-log.w / 2 + 3, -log.h / 2 + 5, log.w, log.h, 12);
      ctx.fill();
      ctx.fillStyle = '#785134';
      ctx.strokeStyle = '#432b19';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(-log.w / 2, -log.h / 2, log.w, log.h, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#5e8251';
      ctx.beginPath();
      ctx.ellipse(-18, -6, 22, 6, -0.05, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawCanopyAndAtmosphere() {
    const treeColors = [
      ['#567855', '#688c65', '#7da278'],
      ['#4e7054', '#5f8564', '#759c77'],
      ['#5f7f52', '#709261', '#87a875'],
    ];

    for (let i = 0; i < trees.length; i++) {
      const t = trees[i];
      const palette = treeColors[t.tint];
      const sway = reducedMotion ? 0 : Math.sin(state.time * 1.1 + i * 1.7) * 1.5;
      ctx.save();
      ctx.translate(t.x + sway, t.y);
      ctx.fillStyle = 'rgba(24, 42, 30, 0.16)';
      ctx.beginPath();
      ctx.arc(5, 8, t.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = palette[0];
      ctx.beginPath();
      ctx.arc(0, 0, t.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = palette[1];
      ctx.beginPath();
      ctx.arc(-t.r * 0.2, -t.r * 0.18, t.r * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = palette[2];
      ctx.beginPath();
      ctx.arc(-t.r * 0.32, -t.r * 0.3, t.r * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (let i = 0; i < birds.length; i++) {
      const b = birds[i];
      const flap = Math.sin(state.time * 7.5 + b.phase) * 4.5;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.strokeStyle = 'rgba(34, 54, 44, 0.24)';
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-9, flap);
      ctx.quadraticCurveTo(-4, -5, 0, 0);
      ctx.quadraticCurveTo(4, -5, 9, flap);
      ctx.stroke();
      ctx.restore();
    }

    const glowBoost = state.phase === 'Golden Hour' ? 0.8 : 0.38;
    for (let i = 0; i < fireflies.length; i++) {
      const ff = fireflies[i];
      const fx = ff.x + Math.sin(state.time * ff.drift + ff.phase) * 16;
      const fy = ff.y + Math.cos(state.time * ff.drift * 1.3 + ff.phase) * 11;
      const pulse = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(state.time * 2.4 + ff.phase));
      ctx.fillStyle = `rgba(255, 245, 166, ${pulse * glowBoost})`;
      ctx.beginPath();
      ctx.arc(fx, fy, 1.6 + pulse * 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawSelectedPairLink() {
    const selected = state.entities.find((e) => e.id === state.selectedEntityId && e.state === 'selected');
    if (!selected) return;
    const bin = state.bins.find((b) => b.id === selected.pairId);
    if (!bin) return;

    ctx.save();
    ctx.strokeStyle = bin.lidColor;
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.moveTo(selected.x, selected.y - 12);
    ctx.quadraticCurveTo(
      (selected.x + bin.position.x) * 0.5,
      Math.min(selected.y, bin.position.y) - 42,
      bin.position.x,
      bin.position.y + 4
    );
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  function drawTutorialOverlay() {
    if (state.mode !== 'playing' || state.hintRemoved) return;
    const target = state.entities.find((e) => e.id === state.tutorialTargetId);
    if (!target || target.state === 'completed') return;

    const pulse = reducedMotion ? 0 : 0.5 + 0.5 * Math.sin(state.time * 5.2);
    const hintText = target.state === 'selected' ? 'Enter / Click or [1] Blue Bin' : 'Enter / Click to identify';
    const hx = target.x;
    const hy = target.y - 48 - pulse * 3;

    ctx.save();
    ctx.font = '800 11.5px "Segoe UI", system-ui, sans-serif';
    const w = ctx.measureText(hintText).width + 20;

    ctx.fillStyle = target.state === 'selected' ? '#1e40af' : '#173026';
    ctx.strokeStyle = '#f7f4e9';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(hx - w / 2, hy - 12, w, 24, 12);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(hx - 6, hy + 11);
    ctx.lineTo(hx + 6, hy + 11);
    ctx.lineTo(hx, hy + 19);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fffdf5';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(hintText, hx, hy + 0.5);
    ctx.restore();
  }

  // Distinct focus indicator showing status clearly (POLLUTION / CLEAN / NATURE / INACTIVE)
  function drawKeyboardFocusTag(e) {
    if (state.mode !== 'playing' || inputState.lastInputMode !== 'keyboard' || state.focusedId !== e.id) {
      return;
    }
    const r = e.radius + 11;
    const tag = e.state === 'completed'
      ? 'CLEANED SITE'
      : e.state === 'inactive'
        ? 'LOCKED HAZARD'
        : e.isPollution
          ? 'POLLUTION'
          : 'NATURAL';
    const bg = e.state === 'completed'
      ? '#14532d'
      : e.state === 'inactive'
        ? '#334155'
        : e.isPollution
          ? '#991b1b'
          : '#0f766e';

    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.8;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.font = '800 8.5px system-ui, sans-serif';
    const w = ctx.measureText(tag).width + 12;
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -r - 17, w, 15, 7.5);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tag, 0, -r - 9.2);
    ctx.restore();
  }

  function drawBoundaryMarkers() {
    const pad = 6;
    const arm = 22;
    ctx.save();
    ctx.strokeStyle = 'rgba(247, 244, 233, 0.78)';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    ctx.moveTo(pad, pad + arm);
    ctx.lineTo(pad, pad);
    ctx.lineTo(pad + arm, pad);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(WORLD_W - pad - arm, pad);
    ctx.lineTo(WORLD_W - pad, pad);
    ctx.lineTo(WORLD_W - pad, pad + arm);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(pad, WORLD_H - pad - arm);
    ctx.lineTo(pad, WORLD_H - pad);
    ctx.lineTo(pad + arm, WORLD_H - pad);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(WORLD_W - pad - arm, WORLD_H - pad);
    ctx.lineTo(WORLD_W - pad, WORLD_H - pad);
    ctx.lineTo(WORLD_W - pad, WORLD_H - pad - arm);
    ctx.stroke();
    ctx.restore();
  }

  function drawCompletedMarker(e) {
    const bob = e.inWater && !reducedMotion ? Math.sin(state.time * 2.4 + e.driftPhase) * 1.4 : 0;
    const pop = reducedMotion ? 1 : 0.45 + 0.55 * (1 - Math.pow(1 - (e.completedAnim || 1), 3));
    ctx.save();
    ctx.translate(e.x, e.y + bob);

    // Expanding emerald success outline tied directly to state === 'completed' transition
    if (e.successPulse > 0) {
      const expand = reducedMotion ? 0 : (1 - e.successPulse) * 20;
      ctx.strokeStyle = `rgba(34, 197, 94, ${Math.min(1, e.successPulse)})`;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius + 6 + expand, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.scale(pop, pop);
    ctx.strokeStyle = e.inWater ? 'rgba(224, 252, 255, 0.9)' : '#16a34a';
    ctx.fillStyle = e.inWater ? 'rgba(207, 250, 254, 0.25)' : 'rgba(187, 247, 208, 0.35)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (e.inWater) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#16a34a';
      ctx.beginPath();
      ctx.ellipse(-4, 2, 5.5, 3, -0.5, 0, Math.PI * 2);
      ctx.ellipse(4, 2, 5.5, 3, 0.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#14532d';
    ctx.strokeStyle = '#f7f4e9';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(12, -12, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(8.5, -12);
    ctx.lineTo(11, -9.5);
    ctx.lineTo(15.5, -14.5);
    ctx.stroke();

    ctx.fillStyle = 'rgba(20, 83, 45, 0.9)';
    ctx.beginPath();
    ctx.roundRect(-22, 19, 44, 13, 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 7.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CLEAN', 0, 25.5);

    ctx.restore();
    if (e.invalidPulse > 0) {
      // Distinct invalid-action cue (crimson dashed outline + subtle X badge; collision center unchanged!)
      const jx = reducedMotion ? 0 : Math.sin(e.invalidPulse * 36) * 4;
      const r = e.radius + 10;
      ctx.save();
      ctx.translate(e.x + jx, e.y + bob);
      ctx.strokeStyle = `rgba(220, 38, 38, ${Math.min(1, e.invalidPulse + 0.2)})`;
      ctx.lineWidth = 3;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#991b1b';
      ctx.beginPath();
      ctx.arc(r - 4, -r + 4, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(r - 7, -r + 1);
      ctx.lineTo(r - 1, -r + 7);
      ctx.moveTo(r - 1, -r + 1);
      ctx.lineTo(r - 7, -r + 7);
      ctx.stroke();
      ctx.restore();
    }

    drawKeyboardFocusTag(e);
  }

  function drawEntity(e) {
    if (e.state === 'completed') {
      drawCompletedMarker(e);
      return;
    }

    const isInactive = e.state === 'inactive';
    const isSelected = e.state === 'selected';
    const isHovered = e.id === state.hoveredId && state.mode === 'playing' && !isInactive;
    const scalePop = 0.35 + 0.65 * (1 - Math.pow(1 - e.spawnAnim, 3));
    const stateScale = isSelected ? 1.13 : isHovered ? 1.09 : 1;
    const bob = e.inWater && !reducedMotion && !isInactive ? Math.sin(state.time * 2.6 + e.driftPhase) * 1.9 : 0;
    const wobbleAngle = e.wobble > 0 ? Math.sin(e.wobble * 24) * 0.24 : 0;
    const pulse = reducedMotion ? 0 : 0.5 + 0.5 * Math.sin(state.time * 6);

    ctx.save();
    ctx.translate(e.x, e.y + bob);
    ctx.scale(
      scalePop * stateScale * e.growth * ENTITY_VISUAL_SCALE,
      scalePop * stateScale * e.growth * ENTITY_VISUAL_SCALE
    );

    if (isInactive) {
      ctx.globalAlpha = 0.42;
    } else if (e.wakeAnim < 1) {
      ctx.globalAlpha = 0.42 + 0.58 * e.wakeAnim;
    }

    if (!isInactive) {
      ctx.fillStyle = isSelected
        ? 'rgba(254, 240, 138, 0.58)'
        : e.isPollution
          ? 'rgba(255, 248, 224, 0.36)'
          : 'rgba(232, 255, 238, 0.28)';
      ctx.beginPath();
      ctx.arc(0, 0, e.radius * (isSelected ? 1.3 : 1.16), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = e.inWater ? 'rgba(10, 42, 54, 0.28)' : 'rgba(16, 36, 22, 0.32)';
    ctx.beginPath();
    ctx.ellipse(0, e.kind === 'oil' ? 2 : 12, e.radius * 0.96, e.radius * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();

    if (isHovered && !isSelected) {
      ctx.strokeStyle = '#fffdf2';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius * 1.24 + 5, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.rotate(e.angle + wobbleAngle);

    switch (e.kind) {
      case 'bottle': {
        ctx.fillStyle = '#e0f7ff';
        ctx.strokeStyle = '#153447';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.roundRect(-10, -14, 20, 30, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#2563eb';
        ctx.fillRect(-10, -3, 20, 9);
        ctx.fillStyle = '#f2fcff';
        ctx.fillRect(-5, -21, 10, 8);
        ctx.fillStyle = '#1d4ed8';
        ctx.beginPath();
        ctx.roundRect(-6, -26, 12, 6, 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-5, -9);
        ctx.lineTo(-5, 9);
        ctx.stroke();
        break;
      }
      case 'can': {
        ctx.fillStyle = '#f59e0b';
        ctx.strokeStyle = '#291a03';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.roundRect(-11, -15, 22, 30, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e5e7eb';
        ctx.fillRect(-11, -15, 22, 5);
        ctx.fillRect(-11, 10, 22, 5);
        ctx.fillStyle = '#fef3c7';
        ctx.fillRect(-9, -3, 18, 5);
        break;
      }
      case 'bag': {
        ctx.fillStyle = '#1f2937';
        ctx.strokeStyle = '#090d12';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(-10, -14);
        ctx.quadraticCurveTo(-22, 2, -16, 16);
        ctx.quadraticCurveTo(0, 22, 16, 16);
        ctx.quadraticCurveTo(22, 2, 10, -14);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-5, -14);
        ctx.lineTo(-12, -24);
        ctx.lineTo(-1, -18);
        ctx.lineTo(10, -24);
        ctx.lineTo(5, -14);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = 'rgba(96, 165, 250, 0.8)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-8, -2);
        ctx.quadraticCurveTo(-11, 8, -4, 12);
        ctx.stroke();
        break;
      }
      case 'battery': {
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = '#090d12';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.roundRect(-10, -14, 20, 28, 3);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(-9, -13, 18, 10);
        ctx.fillStyle = '#e5e7eb';
        ctx.fillRect(-4, -18, 8, 5);
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.moveTo(2, -1);
        ctx.lineTo(-4, 5);
        ctx.lineTo(0, 5);
        ctx.lineTo(-2, 11);
        ctx.lineTo(4, 4);
        ctx.lineTo(0, 4);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case 'oil': {
        ctx.fillStyle = '#111827';
        ctx.strokeStyle = '#05080d';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-26, -4);
        ctx.bezierCurveTo(-28, -22, -2, -26, 14, -16);
        ctx.bezierCurveTo(32, -8, 30, 14, 12, 18);
        ctx.bezierCurveTo(-6, 26, -26, 16, -26, -4);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = 'rgba(74, 222, 128, 0.8)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(-4, -2, 14, 0.4, 2.3);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(216, 180, 254, 0.68)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(6, 3, 10, 3.3, 5.2);
        ctx.stroke();
        break;
      }
      case 'barrel': {
        ctx.fillStyle = '#4ade80';
        ctx.beginPath();
        ctx.ellipse(10, 16, 18, 7, 0.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#15803d';
        ctx.strokeStyle = '#092e17';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.roundRect(-16, -22, 32, 42, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#14532d';
        ctx.fillRect(-16, -8, 32, 4);
        ctx.fillRect(-16, 6, 32, 4);
        ctx.fillStyle = '#18181b';
        ctx.fillRect(-15, -4, 30, 10);
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(0, 1, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#4ade80';
        ctx.beginPath();
        ctx.ellipse(0, -19, 15, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'lilypad': {
        ctx.fillStyle = '#22c55e';
        ctx.strokeStyle = '#14532d';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, 23, 0.35, Math.PI * 2 - 0.25);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fb7185';
        for (let p = 0; p < 6; p++) {
          const a = (p / 6) * Math.PI * 2;
          ctx.beginPath();
          ctx.ellipse(Math.cos(a) * 7, -3 + Math.sin(a) * 5, 6, 3.2, a, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(0, -3, 3.8, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'pebble': {
        ctx.fillStyle = '#a5d8e0';
        ctx.strokeStyle = '#1e3a42';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(0, 0, 17, 12, -0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#f0fdff';
        ctx.beginPath();
        ctx.ellipse(-5, -4, 7, 3.8, -0.2, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'butterfly': {
        const wing = reducedMotion ? 1 : 0.55 + 0.45 * Math.abs(Math.sin(state.time * 9 + e.driftPhase));
        ctx.fillStyle = '#0ea5e9';
        ctx.strokeStyle = '#082f49';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(-9 * wing, -4, 11 * wing, 9, -0.3, 0, Math.PI * 2);
        ctx.ellipse(-7 * wing, 6, 8 * wing, 6.5, 0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(9 * wing, -4, 11 * wing, 9, 0.3, 0, Math.PI * 2);
        ctx.ellipse(7 * wing, 6, 8 * wing, 6.5, -0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.ellipse(0, 1, 2.5, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'mushroom': {
        ctx.fillStyle = '#fef9e7';
        ctx.strokeStyle = '#3f2e1f';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(-6, -2, 12, 17, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e11d48';
        ctx.strokeStyle = '#4c0519';
        ctx.beginPath();
        ctx.ellipse(0, -3, 17, 11, 0, Math.PI, Math.PI * 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fffdf5';
        ctx.beginPath();
        ctx.arc(-6, -8, 2.8, 0, Math.PI * 2);
        ctx.arc(4, -9, 2.4, 0, Math.PI * 2);
        ctx.arc(10, -5, 2, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'dragonfly': {
        const wingBeat = reducedMotion ? 0 : Math.sin(state.time * 24 + e.driftPhase) * 0.14;
        ctx.fillStyle = 'rgba(240, 253, 255, 0.88)';
        ctx.strokeStyle = '#115e59';
        ctx.lineWidth = 1.6;
        ctx.save();
        ctx.rotate(wingBeat);
        ctx.beginPath();
        ctx.ellipse(-11, -3, 11, 3.6, -0.18, 0, Math.PI * 2);
        ctx.ellipse(11, -3, 11, 3.6, 0.18, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        ctx.beginPath();
        ctx.ellipse(-9, 3, 9, 3, 0.16, 0, Math.PI * 2);
        ctx.ellipse(9, 3, 9, 3, -0.16, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#0f766e';
        ctx.lineWidth = 4.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, -10);
        ctx.lineTo(0, 14);
        ctx.stroke();
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(0, -10, 3.6, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
    }

    ctx.restore();

    if (isInactive) {
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.strokeStyle = 'rgba(51, 65, 85, 0.6)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, e.radius + 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(30, 41, 59, 0.72)';
      ctx.beginPath();
      ctx.roundRect(-24, e.radius + 2, 48, 13, 6);
      ctx.fill();
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 8px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('INACTIVE', 0, e.radius + 8.5);
      ctx.restore();
      if (e.invalidPulse > 0) {
      // Distinct invalid-action cue (crimson dashed outline + subtle X badge; collision center unchanged!)
      const jx = reducedMotion ? 0 : Math.sin(e.invalidPulse * 36) * 4;
      const r = e.radius + 10;
      ctx.save();
      ctx.translate(e.x + jx, e.y + bob);
      ctx.strokeStyle = `rgba(220, 38, 38, ${Math.min(1, e.invalidPulse + 0.2)})`;
      ctx.lineWidth = 3;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#991b1b';
      ctx.beginPath();
      ctx.arc(r - 4, -r + 4, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(r - 7, -r + 1);
      ctx.lineTo(r - 1, -r + 7);
      ctx.moveTo(r - 1, -r + 1);
      ctx.lineTo(r - 7, -r + 7);
      ctx.stroke();
      ctx.restore();
    }

    drawKeyboardFocusTag(e);
      return;
    }

    if (isSelected) {
      const r = e.radius * e.growth + 8 + pulse * 3;
      ctx.save();
      ctx.translate(e.x, e.y + bob);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2.6;
      const b = 8;
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        ctx.beginPath();
        ctx.moveTo(sx * (r - b), sy * r);
        ctx.lineTo(sx * r, sy * r);
        ctx.lineTo(sx * r, sy * (r - b));
        ctx.stroke();
      }
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.roundRect(-29, e.radius + 5, 58, 14, 7);
      ctx.fill();
      ctx.fillStyle = '#fffdf5';
      ctx.font = '800 8px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SELECTED', 0, e.radius + 12);
      ctx.restore();
    } else if (e.isTutorialTarget && state.mode === 'playing' && !state.hintRemoved) {
      ctx.save();
      ctx.translate(e.x, e.y + bob);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius + 8 + pulse * 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (e.scanTag > 0) {
      const alpha = Math.min(1, e.scanTag / 0.8);
      ctx.save();
      ctx.translate(e.x, e.y + bob);
      ctx.globalAlpha = alpha;
      const r = e.radius * e.growth + 10;
      if (e.isPollution) {
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2.6;
        ctx.setLineDash([5, 3]);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#991b1b';
        ctx.beginPath();
        ctx.roundRect(-24, -r - 15, 48, 14, 7);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 9px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(e.category.toUpperCase(), 0, -r - 8);
      } else {
        ctx.strokeStyle = '#16a34a';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#14532d';
        ctx.beginPath();
        ctx.roundRect(-18, -r - 15, 36, 14, 7);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 9px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('SAFE', 0, -r - 8);
      }
      ctx.restore();
    }

    if (e.invalidPulse > 0) {
      // Distinct invalid-action cue (crimson dashed outline + subtle X badge; collision center unchanged!)
      const jx = reducedMotion ? 0 : Math.sin(e.invalidPulse * 36) * 4;
      const r = e.radius + 10;
      ctx.save();
      ctx.translate(e.x + jx, e.y + bob);
      ctx.strokeStyle = `rgba(220, 38, 38, ${Math.min(1, e.invalidPulse + 0.2)})`;
      ctx.lineWidth = 3;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#991b1b';
      ctx.beginPath();
      ctx.arc(r - 4, -r + 4, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(r - 7, -r + 1);
      ctx.lineTo(r - 1, -r + 7);
      ctx.moveTo(r - 1, -r + 1);
      ctx.lineTo(r - 7, -r + 7);
      ctx.stroke();
      ctx.restore();
    }

    drawKeyboardFocusTag(e);
  }

  function render() {
    ctx.setTransform(renderDpr, 0, 0, renderDpr, 0, 0);
    ctx.clearRect(0, 0, WORLD_W, WORLD_H);

    const shakeX = state.shake > 0 ? Math.sin(state.time * 62) * 4 * (state.shake / 0.22) : 0;
    const shakeY = state.shake > 0 ? Math.cos(state.time * 54) * 2.5 * (state.shake / 0.22) : 0;

    ctx.save();
    ctx.translate(shakeX, shakeY);

    drawBackgroundLayer();
    drawStaticObstacles();
    drawSelectedPairLink();

    for (let i = 0; i < state.entities.length; i++) {
      if (state.entities[i].state === 'completed') drawEntity(state.entities[i]);
    }
    for (let i = 0; i < state.entities.length; i++) {
      if (state.entities[i].state !== 'completed' && state.entities[i].kind === 'oil') drawEntity(state.entities[i]);
    }
    for (let i = 0; i < state.entities.length; i++) {
      if (state.entities[i].state !== 'completed' && state.entities[i].kind !== 'oil') drawEntity(state.entities[i]);
    }

    drawCanopyAndAtmosphere();
    drawTutorialOverlay();

    if (state.scanPulse && state.scanPulse.active) {
      const p = state.scanPulse;
      const alpha = Math.max(0, 1 - p.radius / p.maxRadius);
      ctx.save();
      ctx.strokeStyle = `rgba(15, 118, 110, ${0.8 * alpha})`;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = `rgba(94, 234, 212, ${0.1 * alpha})`;
      ctx.fill();
      ctx.restore();
    }

    for (let i = 0; i < state.orbs.length; i++) {
      const o = state.orbs[i];
      const u = 1 - o.t;
      const x = u * u * o.startX + 2 * u * o.t * o.ctrlX + o.t * o.t * o.endX;
      const y = u * u * o.startY + 2 * u * o.t * o.ctrlY + o.t * o.t * o.endY;
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(x, y, 5.5 * (1 - o.t * 0.4), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = o.color;
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }

    for (let i = 0; i < state.particles.length; i++) {
      const p = state.particles[i];
      const alpha = 1 - p.life / p.maxLife;
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.font = '800 12px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < state.floaters.length; i++) {
      const f = state.floaters[i];
      const alpha = Math.max(0, 1 - f.life / f.maxLife);
      ctx.globalAlpha = alpha;
      const w = ctx.measureText(f.text).width + 14;
      ctx.fillStyle = 'rgba(250, 247, 236, 0.95)';
      ctx.beginPath();
      ctx.roundRect(f.x - w / 2, f.y - 10, w, 20, 10);
      ctx.fill();
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y + 0.5);
    }
    ctx.globalAlpha = 1;

    if (state.flashBad > 0) {
      ctx.fillStyle = `rgba(200, 75, 49, ${state.flashBad * 0.42})`;
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    }

    drawBoundaryMarkers();
    ctx.restore();
  }

  // --- Single requestAnimationFrame Loop ---
  let lastFrameTime = 0;
  let loopStarted = false;

  function gameLoop(timestamp) {
    if (!lastFrameTime) lastFrameTime = timestamp;
    const rawDt = (timestamp - lastFrameTime) / 1000;
    lastFrameTime = timestamp;
    const dt = Math.min(Math.max(rawDt, 0), 0.05);

    update(dt);
    render();

    window.requestAnimationFrame(gameLoop);
  }

  // --- Init ---
  function init() {
    fitCanvasToStage();
    updateBestDisplays();
    resetOpeningObjects();
    setOverlayVisibility();
    updateHUD();
    updateCoordReadout();

    if (!loopStarted) {
      loopStarted = true;
      state.rafStartCount += 1;
      window.requestAnimationFrame(gameLoop);
    }
  }

  init();
})();
