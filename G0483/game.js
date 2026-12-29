(() => {
  'use strict';

  // --- Logical Playfield Constants (16:9 exact 960 x 540) ---
  const WORLD_W = 960;
  const WORLD_H = 540;
  const PATROL_SECONDS = 75;
  const SCAN_COOLDOWN = 7;
  const SCAN_REVEAL_TIME = 3.2;
  const BEST_STORAGE_KEY = 'g0483_verdant_watch_best_v1';

  // Key Eco Ranger landmark anchor (removed pollution orbs fly into these bins)
  const RECYCLE_BIN = { x: 378, y: 158 };
  const RANGER_POS = { x: 326, y: 170 };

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
  const retryBtn = document.getElementById('retry-btn');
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
  const scoreText = document.getElementById('score-text');
  const comboBadge = document.getElementById('combo-badge');
  const phaseText = document.getElementById('phase-text');
  const timerText = document.getElementById('timer-text');
  const coordReadout = document.getElementById('coord-readout');
  const stepIdentifyEl = document.getElementById('step-identify');
  const stepRemoveEl = document.getElementById('step-remove');

  const menuBest = document.getElementById('menu-best');
  const menuBestValue = document.getElementById('menu-best-value');
  const endEyebrow = document.getElementById('end-eyebrow');
  const endTitle = document.getElementById('end-title');
  const endSubtitle = document.getElementById('end-subtitle');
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

  // Exact pointer mapping from viewport coordinates through the canvas bounding rectangle
  function clientToLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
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

  // --- Sound Engine (Web Audio API, zero external assets) ---
  const audio = {
    ctx: null,
    muted: false,
    unlock() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return;
      }
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    },
    playIdentify() {
      if (this.muted || !this.ctx) return;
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
      if (this.muted || !this.ctx) return;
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
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.exponentialRampToValueAtTime(118, now + 0.19);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.16, now + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.24);
    },
    playScan() {
      if (this.muted || !this.ctx) return;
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
      if (this.muted || !this.ctx) return;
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

  // --- River Curve Geometry (960 x 540 logical units) ---
  const BRIDGE_X = 486;

  function riverCenterY(x) {
    return (
      324 +
      Math.sin((x / WORLD_W) * Math.PI * 1.85 - 0.5) * 44 +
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
    return Math.abs(x - BRIDGE_X) < 48 && Math.abs(y - riverCenterY(BRIDGE_X)) < 88;
  }

  // --- Static Reserve Obstacles (solid collision / spawn-exclusion footprints) ---
  const staticObstacles = [
    // Eco Ranger Watchtower Cabin (upper-left clearing)
    { id: 'watchtower', x: 185, y: 122, rx: 72, ry: 54 },
    // Ranger + Twin Recycling Station beside the bridge trailhead
    { id: 'station', x: 356, y: 158, rx: 64, ry: 34 },
    // Trail Signpost (east of bridge)
    { id: 'signpost', x: 582, y: 174, rx: 28, ry: 22 },
    // Mossy Boulder Cluster A (upper-right meadow)
    { id: 'boulderA', x: 742, y: 152, rx: 46, ry: 26 },
    // Mossy Boulder Cluster B (lower-left meadow)
    { id: 'boulderB', x: 248, y: 454, rx: 42, ry: 24 },
    // Mossy Boulder Cluster C (lower-right bank)
    { id: 'boulderC', x: 724, y: 432, rx: 38, ry: 22 },
  ];

  function isNearStaticObstacle(x, y, pad = 0) {
    for (let i = 0; i < staticObstacles.length; i++) {
      const o = staticObstacles[i];
      const dx = (x - o.x) / (o.rx + pad);
      const dy = (y - o.y) / (o.ry + pad);
      if (dx * dx + dy * dy <= 1) return true;
    }
    return false;
  }

  // --- Calm Background Props (low contrast, non-interactive) ---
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

  // --- Item Catalog (high-contrast foreground objects) ---
  const POLLUTION_DEFS = [
    { kind: 'bottle', label: 'Plastic Bottle', points: 100, radius: 20, zone: 'any', heal: 2.8, drain: 0.45 },
    { kind: 'can', label: 'Crushed Can', points: 110, radius: 19, zone: 'land', heal: 2.8, drain: 0.42 },
    { kind: 'bag', label: 'Litter Bag', points: 130, radius: 22, zone: 'land', heal: 3.4, drain: 0.54 },
    { kind: 'battery', label: 'Leaking Battery', points: 150, radius: 19, zone: 'land', heal: 3.6, drain: 0.6 },
    { kind: 'oil', label: 'Oil Slick', points: 160, radius: 27, zone: 'water', heal: 4.2, drain: 0.7 },
    { kind: 'barrel', label: 'Toxic Barrel', points: 180, radius: 25, zone: 'land', heal: 4.5, drain: 0.78 },
  ];

  const NATURE_DEFS = [
    { kind: 'lilypad', label: 'Lotus Lily', radius: 21, zone: 'water' },
    { kind: 'pebble', label: 'River Pebble', radius: 16, zone: 'water' },
    { kind: 'butterfly', label: 'Blue Morpho', radius: 19, zone: 'any' },
    { kind: 'mushroom', label: 'Woodland Mushroom', radius: 18, zone: 'land' },
    { kind: 'dragonfly', label: 'Golden Dragonfly', radius: 18, zone: 'water' },
  ];

  // --- Game State ---
  const state = {
    mode: 'menu', // 'menu' | 'playing' | 'paused' | 'victory' | 'gameover'
    // Two-step teaching sequence: 'identify' -> 'remove' -> 'active'
    tutorialStep: 'identify',
    hintRemoved: false,
    tutorialTargetId: null,
    rangerCheer: 0,
    time: 0,
    timeLeft: PATROL_SECONDS,
    purity: 86,
    score: 0,
    bestScore: readBestScore(),
    cleared: 0,
    mistakes: 0,
    streak: 0,
    bestStreak: 0,
    phase: 'Morning',
    lastPhase: 'Morning',
    spawnTimer: 0,
    natureTimer: 0,
    scanCooldown: 0,
    scanPulse: null,
    entities: [],
    particles: [],
    floaters: [],
    orbs: [],
    nextId: 1,
    hoveredId: null,
    pointer: { x: WORLD_W / 2, y: WORLD_H / 2, inside: false },
    shake: 0,
    flashBad: 0,
    lastAnnounceAt: 0,
  };

  function announce(message, force = false) {
    const now = performance.now();
    if (!force && now - state.lastAnnounceAt < 900) return;
    state.lastAnnounceAt = now;
    liveAnnouncer.textContent = '';
    window.setTimeout(() => {
      liveAnnouncer.textContent = message;
    }, 10);
  }

  // --- Spawning (avoids river/bridge/static obstacles) ---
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

  function makeEntity(isPollution, def, x, y, opts = {}) {
    return {
      id: state.nextId++,
      isPollution,
      kind: def.kind,
      label: def.label,
      points: def.points || 0,
      heal: def.heal || 0,
      drain: def.drain || 0,
      x,
      y,
      baseX: x,
      baseY: y,
      radius: def.radius,
      hitRadius: def.radius + 11,
      angle: opts.angle !== undefined ? opts.angle : (Math.random() - 0.5) * (def.kind === 'barrel' ? 0.16 : 0.75),
      spawnAnim: opts.instant ? 1 : 0,
      wobble: 0,
      age: 0,
      life: isPollution ? Infinity : opts.persistent ? Infinity : 18 + Math.random() * 14,
      scanTag: 0,
      growth: 1,
      driftPhase: Math.random() * Math.PI * 2,
      inWater: isInWater(x, y, 6),
      // Onboarding control: later hazards stay inactive until first two-step removal succeeds
      inactive: Boolean(opts.inactive),
      identified: Boolean(opts.identified),
      isTutorialTarget: Boolean(opts.isTutorialTarget),
      wakeAnim: opts.inactive ? 0 : 1,
    };
  }

  function spawnEntity(isPollution, forcedKind = null) {
    const pool = isPollution ? POLLUTION_DEFS : NATURE_DEFS;
    const def = forcedKind
      ? pool.find((d) => d.kind === forcedKind) || pool[0]
      : pool[Math.floor(Math.random() * pool.length)];

    const spot = findOpenSpot(def.zone, def.radius);
    if (!spot) return null;

    const entity = makeEntity(isPollution, def, spot.x, spot.y);
    state.entities.push(entity);
    return entity;
  }

  function defByKind(list, kind) {
    return list.find((d) => d.kind === kind) || list[0];
  }

  // Curated Eco Ranger diorama composition:
  // - One clear first target (Plastic Bottle) in the foreground clearing near the Ranger & Recycling Station
  // - Later hazards (Oil Slick, Toxic Barrel, Crushed Can, Litter Bag) visible on the map but INACTIVE
  // - Protected native species positioned naturally nearby so the player learns contrast + identification
  function seedCuratedScene(forPlay) {
    state.entities = [];
    state.particles = [];
    state.floaters = [];
    state.orbs = [];

    // Protected nature elements (active & lively from frame 1)
    state.entities.push(
      makeEntity(false, defByKind(NATURE_DEFS, 'butterfly'), 268, 224, { instant: true, persistent: true }),
      makeEntity(false, defByKind(NATURE_DEFS, 'lilypad'), 356, riverCenterY(356) + 4, { instant: true, persistent: true }),
      makeEntity(false, defByKind(NATURE_DEFS, 'pebble'), 614, riverCenterY(614) + 12, { instant: true, persistent: true }),
      makeEntity(false, defByKind(NATURE_DEFS, 'mushroom'), 190, 424, { instant: true, persistent: true }),
      makeEntity(false, defByKind(NATURE_DEFS, 'dragonfly'), 772, riverCenterY(772) - 8, { instant: true, persistent: true })
    );

    // Step 1/2 featured pollution target — high contrast, open space, clear sightline to Recycling Station
    const firstBottle = makeEntity(true, defByKind(POLLUTION_DEFS, 'bottle'), 404, 252, {
      instant: true,
      angle: -0.28,
      isTutorialTarget: true,
      inactive: false,
      identified: false,
    });
    state.entities.push(firstBottle);
    state.tutorialTargetId = firstBottle.id;

    // Later hazards stay strictly INACTIVE until the player finishes Step 1 (Identify) -> Step 2 (Remove)
    state.entities.push(
      makeEntity(true, defByKind(POLLUTION_DEFS, 'oil'), 704, riverCenterY(704) + 6, {
        instant: true,
        angle: 0,
        inactive: true,
      }),
      makeEntity(true, defByKind(POLLUTION_DEFS, 'barrel'), 784, 214, {
        instant: true,
        angle: 0.06,
        inactive: true,
      }),
      makeEntity(true, defByKind(POLLUTION_DEFS, 'can'), 640, 446, {
        instant: true,
        angle: 0.42,
        inactive: true,
      }),
      makeEntity(true, defByKind(POLLUTION_DEFS, 'bag'), 166, 250, {
        instant: true,
        angle: -0.1,
        inactive: true,
      })
    );

    if (!forPlay) {
      state.tutorialStep = 'identify';
      state.hintRemoved = false;
    }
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
      x: Math.max(76, Math.min(WORLD_W - 76, x)),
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

  function updateHUD() {
    const purityRounded = Math.max(0, Math.min(100, Math.round(state.purity)));
    purityFill.style.width = `${purityRounded}%`;
    purityFill.classList.toggle('is-warn', purityRounded < 60 && purityRounded >= 32);
    purityFill.classList.toggle('is-low', purityRounded < 32);
    purityBar.setAttribute('aria-valuenow', String(purityRounded));
    purityText.textContent = `${purityRounded}%`;

    scoreText.textContent = String(state.score);
    if (state.streak >= 2) {
      comboBadge.hidden = false;
      comboBadge.textContent = `×${Math.min(5, state.streak)}`;
    } else {
      comboBadge.hidden = true;
    }

    const totalSec = Math.max(0, Math.ceil(state.timeLeft));
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    timerText.textContent = `${mins}:${String(secs).padStart(2, '0')}`;
    phaseText.textContent = state.tutorialStep === 'active' ? state.phase : 'Training';

    const cooling = state.scanCooldown > 0;
    scanBtn.setAttribute('aria-disabled', String(cooling));
    scanLabel.textContent = cooling ? `${Math.ceil(state.scanCooldown)}s` : 'Scan';
    scanCooldownEl.style.width = cooling
      ? `${((SCAN_COOLDOWN - state.scanCooldown) / SCAN_COOLDOWN) * 100}%`
      : '0%';

    updateStepperUI();
  }

  function updateCoordReadout() {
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

  function startGame() {
    audio.unlock();
    state.mode = 'playing';
    state.tutorialStep = 'identify';
    state.hintRemoved = false;
    state.rangerCheer = 0;
    state.timeLeft = PATROL_SECONDS;
    state.purity = 86;
    state.score = 0;
    state.cleared = 0;
    state.mistakes = 0;
    state.streak = 0;
    state.bestStreak = 0;
    state.phase = 'Morning';
    state.lastPhase = 'Morning';
    state.spawnTimer = 2.4;
    state.natureTimer = 3.6;
    state.scanCooldown = 0;
    state.scanPulse = null;
    state.hoveredId = null;
    state.shake = 0;
    state.flashBad = 0;

    seedCuratedScene(true);
    setOverlayVisibility();
    updateHUD();
    announce('Step 1: Identify and click the marked plastic bottle. Later hazards stay inactive until you recycle it.', true);
  }

  function togglePause() {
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

  function endGame(won) {
    state.mode = won ? 'victory' : 'gameover';
    if (state.score > state.bestScore) {
      state.bestScore = state.score;
      writeBestScore(state.bestScore);
    }

    const totalClicks = state.cleared + state.mistakes;
    const accuracy = totalClicks > 0 ? Math.round((state.cleared / totalClicks) * 100) : 100;

    endEyebrow.textContent = won ? 'Patrol Complete' : 'Reserve Alert';
    endTitle.textContent = won ? 'Reserve Restored!' : 'Reserve Overwhelmed';
    endSubtitle.textContent = won
      ? 'Willowbend Reserve is thriving again. Great eye, Eco Ranger!'
      : 'Pollution spread faster than expected. Use Ranger Scan to spot hazards early.';

    statScore.textContent = String(state.score);
    statCleared.textContent = String(state.cleared);
    statAccuracy.textContent = `${accuracy}%`;
    statStreak.textContent = String(state.bestStreak);
    updateBestDisplays();
    setOverlayVisibility();
    updateHUD();
    restartBtn.focus();
    audio.playFinish(won);
    announce(`${endTitle.textContent} Final score ${state.score}, removed ${state.cleared} hazards.`, true);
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

  function pickEntityAt(wx, wy) {
    let best = null;
    let bestDist = Infinity;
    for (let i = state.entities.length - 1; i >= 0; i--) {
      const e = state.entities[i];
      const d = Math.hypot(wx - e.x, wy - e.y);
      if (d <= e.hitRadius * (e.growth || 1) && d < bestDist) {
        best = e;
        bestDist = d;
      }
    }
    return best;
  }

  function activateWaitingHazards() {
    for (let i = 0; i < state.entities.length; i++) {
      const e = state.entities[i];
      if (e.inactive) {
        e.inactive = false;
        e.wakeAnim = 0.05;
        spawnBurst(e.x, e.y, '#fcd34d', 6, 52);
      }
    }
  }

  function removePollutionEntity(target) {
    state.cleared += 1;
    state.streak += 1;
    if (state.streak > state.bestStreak) state.bestStreak = state.streak;

    const mult = Math.min(5, 1 + Math.floor((state.streak - 1) / 2));
    const gained = target.points * mult;
    state.score += gained;
    state.purity = Math.min(100, state.purity + target.heal);
    state.rangerCheer = 0.85;

    if (state.streak > 0 && state.streak % 4 === 0 && state.scanCooldown > 0) {
      state.scanCooldown = Math.max(0, state.scanCooldown - 1.5);
    }

    const burstColor =
      target.kind === 'oil' ? '#5ecad1' : target.kind === 'barrel' ? '#9be54b' : '#fef08a';
    spawnBurst(target.x, target.y, burstColor, 14, 122);
    spawnFloater(
      target.x,
      target.y - 14,
      mult > 1 ? `+${gained} ${target.label} ×${mult}` : `+${gained} ${target.label}`,
      '#144d33'
    );

    // Send recycling orb directly into the Eco Ranger Recycling Station!
    state.orbs.push({
      startX: target.x,
      startY: target.y,
      ctrlX: (target.x + RECYCLE_BIN.x) * 0.5,
      ctrlY: Math.min(target.y, RECYCLE_BIN.y) - 62,
      endX: RECYCLE_BIN.x,
      endY: RECYCLE_BIN.y,
      t: 0,
      color: '#1f6b47',
    });

    state.entities = state.entities.filter((e) => e.id !== target.id);
    state.hoveredId = null;
    audio.playClean(state.streak);
  }

  function handleWorldClick(wx, wy) {
    if (state.mode !== 'playing') return;
    audio.unlock();

    const target = pickEntityAt(wx, wy);
    if (!target) {
      if (isNearStaticObstacle(wx, wy, 4)) {
        spawnFloater(wx, wy - 10, 'Reserve landmark', '#355246');
      } else {
        spawnBurst(wx, wy, isInWater(wx, wy) ? '#d6f4fa' : '#e2efd0', 5, 34);
      }
      return;
    }

    // Keep later hazards strictly inactive during the two-step onboarding flow
    if (target.inactive) {
      target.wobble = 0.65;
      spawnFloater(target.x, target.y - 18, 'Wait — clear Step 1 first', '#334155');
      announce('That hazard is inactive until you finish the first marked pollution item.');
      return;
    }

    if (target.isPollution) {
      // Step 1: Identify first hazard
      if (state.tutorialStep === 'identify' && target.isTutorialTarget) {
        target.identified = true;
        target.wobble = 0.55;
        state.tutorialStep = 'remove';
        audio.playIdentify();
        spawnBurst(target.x, target.y, '#fbbf24', 10, 72);
        spawnFloater(target.x, target.y - 26, 'Identified!', '#9a3412');
        updateHUD();
        announce('Identified! Step 2: Click it again to remove and recycle it.', true);
        return;
      }

      // Step 2: Remove first hazard -> permanently remove hint & activate later hazards!
      if (state.tutorialStep === 'remove' && target.isTutorialTarget) {
        removePollutionEntity(target);
        state.tutorialStep = 'active';
        state.hintRemoved = true;
        state.tutorialTargetId = null;
        activateWaitingHazards();
        updateHUD();
        announce('Removed and recycled! Patrol is now live — clear pollution across the reserve.', true);
        return;
      }

      // Normal active patrol removal
      removePollutionEntity(target);
      updateHUD();
    } else {
      state.mistakes += 1;
      state.streak = 0;
      state.purity = Math.max(0, state.purity - 6);
      target.wobble = 1;
      if (!reducedMotion) state.shake = 0.22;
      state.flashBad = 0.26;

      spawnBurst(target.x, target.y, '#ffbf69', 8, 65);
      spawnFloater(target.x, target.y - 18, `Protected: ${target.label}`, '#9e2a2b');
      audio.playOops();
      updateHUD();
      announce(`Careful, that is a protected ${target.label}.`);
    }
  }

  // --- Event Wiring ---
  startBtn.addEventListener('click', startGame);
  resumeBtn.addEventListener('click', togglePause);
  pauseRestartBtn.addEventListener('click', startGame);
  restartBtn.addEventListener('click', startGame);
  retryBtn.addEventListener('click', startGame);
  pauseBtn.addEventListener('click', togglePause);
  muteBtn.addEventListener('click', toggleMute);
  scanBtn.addEventListener('click', () => triggerScan(WORLD_W * 0.5, WORLD_H * 0.5));

  canvas.addEventListener('pointermove', (e) => {
    const pt = clientToLogical(e.clientX, e.clientY);
    state.pointer.x = pt.x;
    state.pointer.y = pt.y;
    state.pointer.inside = true;
    updateCoordReadout();
    if (state.mode === 'playing') {
      const hit = pickEntityAt(pt.x, pt.y);
      state.hoveredId = hit && !hit.inactive ? hit.id : null;
    } else {
      state.hoveredId = null;
    }
  });

  canvas.addEventListener('pointerleave', () => {
    state.pointer.inside = false;
    state.hoveredId = null;
    updateCoordReadout();
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button === 2) return;
    const pt = clientToLogical(e.clientX, e.clientY);
    state.pointer.x = pt.x;
    state.pointer.y = pt.y;
    state.pointer.inside = true;
    updateCoordReadout();
    handleWorldClick(pt.x, pt.y);
  });

  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const pt = clientToLogical(e.clientX, e.clientY);
    triggerScan(pt.x, pt.y);
  });

  window.addEventListener('keydown', (e) => {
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
    if (e.code === 'Space' && state.mode === 'playing') {
      if (document.activeElement?.tagName === 'BUTTON') return;
      e.preventDefault();
      triggerScan(state.pointer.x, state.pointer.y);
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
      if (!e.inactive && e.wakeAnim < 1) {
        e.wakeAnim = Math.min(1, e.wakeAnim + dt * 2.8);
      }
      if (!e.isPollution && (e.kind === 'butterfly' || e.kind === 'dragonfly')) {
        e.x = e.baseX + Math.sin(e.age * 1.1 + e.driftPhase) * 18;
        e.y = e.baseY + Math.cos(e.age * 1.6 + e.driftPhase) * 10;
      }
    }

    if (state.mode !== 'playing') return;

    // Timer and spawning only begin once the two-step onboarding completes
    const activePlay = state.tutorialStep === 'active';

    if (state.scanCooldown > 0) {
      state.scanCooldown = Math.max(0, state.scanCooldown - dt);
    }

    if (state.scanPulse && state.scanPulse.active) {
      state.scanPulse.radius += 760 * dt;
      for (let i = 0; i < state.entities.length; i++) {
        const e = state.entities[i];
        if (e.inactive) continue;
        const d = Math.hypot(e.x - state.scanPulse.x, e.y - state.scanPulse.y);
        if (d <= state.scanPulse.radius && e.scanTag < SCAN_REVEAL_TIME * 0.8) {
          e.scanTag = SCAN_REVEAL_TIME;
        }
      }
      if (state.scanPulse.radius >= state.scanPulse.maxRadius) {
        state.scanPulse.active = false;
      }
    }

    let drainPerSec = 0;
    for (let i = state.entities.length - 1; i >= 0; i--) {
      const e = state.entities[i];
      if (e.scanTag > 0) e.scanTag = Math.max(0, e.scanTag - dt);

      if (e.isPollution) {
        if (!e.inactive && activePlay) {
          if (e.kind === 'oil') {
            e.growth = Math.min(1.38, e.growth + dt * 0.024);
          }
          drainPerSec += e.drain * (e.kind === 'oil' ? e.growth : 1);
        }
      } else if (activePlay && e.age > e.life) {
        state.entities.splice(i, 1);
      }
    }

    if (activePlay) {
      state.timeLeft -= dt;
      const elapsed = PATROL_SECONDS - state.timeLeft;
      if (elapsed < 25) state.phase = 'Morning';
      else if (elapsed < 50) state.phase = 'Midday';
      else state.phase = 'Golden Hour';

      if (state.phase !== state.lastPhase) {
        state.lastPhase = state.phase;
        announce(`Phase shift: ${state.phase}`);
        spawnFloater(WORLD_W * 0.5, 92, state.phase, '#1f6b47');
      }

      const pollutionCount = state.entities.reduce((n, e) => n + (e.isPollution ? 1 : 0), 0);
      const natureCount = state.entities.length - pollutionCount;
      const difficulty = 1 + (elapsed / PATROL_SECONDS) * 0.65;

      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0 && pollutionCount < 10) {
        spawnEntity(true);
        state.spawnTimer = Math.max(1.25, 2.85 / difficulty);
      }

      state.natureTimer -= dt;
      if (state.natureTimer <= 0 && natureCount < 8) {
        spawnEntity(false);
        state.natureTimer = 3.2 + Math.random() * 1.4;
      }

      const netDrain = Math.max(0, drainPerSec - 1.15);
      state.purity = Math.max(0, Math.min(100, state.purity - netDrain * dt));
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

    if (activePlay) {
      if (state.purity <= 0) {
        endGame(false);
      } else if (state.timeLeft <= 0) {
        endGame(true);
      }
    }
  }

  // --- Rendering Layers (Low-Contrast Background -> Solid Static Obstacles -> High-Contrast Usables) ---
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

    // Soft misty horizon strip behind pine ridge
    const groundGrad = ctx.createLinearGradient(0, 0, 0, WORLD_H);
    groundGrad.addColorStop(0, '#a8c2a5');
    groundGrad.addColorStop(0.18, vitality > 0.45 ? '#96b58f' : '#8ea386');
    groundGrad.addColorStop(0.6, vitality > 0.45 ? '#88a883' : '#86977f');
    groundGrad.addColorStop(1, vitality > 0.45 ? '#759672' : '#73826d');
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // Distant pine ridge (very soft contrast — atmospheric depth)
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

    // Gentle sunlit contour bands (no sharp edges)
    ctx.fillStyle = 'rgba(244, 244, 224, 0.14)';
    ctx.beginPath();
    ctx.ellipse(260, 210, 240, 82, -0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(735, 442, 235, 78, 0.06, 0, Math.PI * 2);
    ctx.fill();

    // Subtle dirt ranger trail connecting watchtower -> recycling station -> bridge
    ctx.save();
    ctx.strokeStyle = '#c8be9d';
    ctx.lineWidth = 34;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(190, 178);
    ctx.quadraticCurveTo(320, 186, BRIDGE_X, 200);
    ctx.lineTo(BRIDGE_X, riverCenterY(BRIDGE_X));
    ctx.quadraticCurveTo(476, 434, 514, WORLD_H + 14);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(244, 238, 214, 0.35)';
    ctx.lineWidth = 14;
    ctx.stroke();
    ctx.restore();

    // Sandy river bank (soft earthy tone)
    traceRiverPath(10, 10);
    ctx.fillStyle = '#c7be9e';
    ctx.fill();

    // Desaturated slate-aqua stream so bright bottles/oil/lilies stand out immediately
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

    // Fish & calm current clipped inside stream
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

    // Soft muted wildflowers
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

    // Muted reeds along bank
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

  // --- Static Reserve Landmarks & Obstacles (Eco Ranger Outpost) ---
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
    ctx.translate(185, 128);

    // Shadow
    ctx.fillStyle = 'rgba(24, 42, 30, 0.22)';
    ctx.beginPath();
    ctx.ellipse(6, 36, 70, 20, 0, 0, Math.PI * 2);
    ctx.fill();

    // Wooden porch & steps
    ctx.fillStyle = '#946c49';
    ctx.strokeStyle = '#5b4029';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-52, 16, 104, 18, 4);
    ctx.fill();
    ctx.stroke();

    // Cabin walls (warm cream-sage ranger station siding)
    ctx.fillStyle = '#ddd7c5';
    ctx.strokeStyle = '#635c4d';
    ctx.beginPath();
    ctx.roundRect(-46, -24, 92, 44, 4);
    ctx.fill();
    ctx.stroke();

    // Door & observation window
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

    // Cedar pitched roof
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

    // Small eco solar panel on roof slope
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

    // Little leaf crest on gable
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

  function drawEcoRangerAndStation() {
    // Twin Recycling Station (goal where orbs fly)
    ctx.save();
    ctx.translate(RECYCLE_BIN.x, RECYCLE_BIN.y);
    ctx.fillStyle = 'rgba(22, 42, 30, 0.2)';
    ctx.beginPath();
    ctx.ellipse(2, 18, 34, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Backboard wooden frame
    ctx.fillStyle = '#8b6442';
    ctx.fillRect(-30, -24, 60, 22);
    ctx.fillStyle = '#ede8d6';
    ctx.font = '800 7.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('RECYCLE', 0, -10);

    // Blue & Green sorting bins
    ctx.fillStyle = '#3a7c99';
    ctx.strokeStyle = '#1f4454';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-24, -6, 20, 24, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#3b8259';
    ctx.strokeStyle = '#1d442e';
    ctx.beginPath();
    ctx.roundRect(4, -6, 20, 24, 4);
    ctx.fill();
    ctx.stroke();

    // Lids
    ctx.fillStyle = '#5da4c4';
    ctx.fillRect(-26, -9, 24, 5);
    ctx.fillStyle = '#5db280';
    ctx.fillRect(2, -9, 24, 5);

    // Subtle pulse halo when removing in Step 2
    if (state.tutorialStep === 'remove') {
      const pulse = 0.5 + 0.5 * Math.sin(state.time * 6);
      ctx.strokeStyle = `rgba(56, 161, 105, ${0.4 + pulse * 0.5})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 2, 34 + pulse * 4, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // Eco Ranger Character (idle breathe + happy hop on cleanup!)
    const hop = state.rangerCheer > 0 ? Math.abs(Math.sin(state.rangerCheer * Math.PI * 3)) * 10 : 0;
    const breathe = reducedMotion ? 0 : Math.sin(state.time * 2.6) * 1.2;

    ctx.save();
    ctx.translate(RANGER_POS.x, RANGER_POS.y - hop);
    ctx.fillStyle = 'rgba(22, 42, 30, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 18 + hop, 12, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Boots
    ctx.fillStyle = '#4a3525';
    ctx.fillRect(-6, 10, 5, 8);
    ctx.fillRect(2, 10, 5, 8);

    // Ranger tunic
    ctx.fillStyle = '#2d6e4c';
    ctx.strokeStyle = '#163827';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-9, -6 + breathe * 0.4, 18, 19, 6);
    ctx.fill();
    ctx.stroke();

    // Cross-body strap & gold badge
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

    // Head
    ctx.fillStyle = '#e7c19c';
    ctx.strokeStyle = '#5c4128';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, -14 + breathe, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Iconic wide-brim ranger hat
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
    drawEcoRangerAndStation();

    // Wooden Trail Signpost
    ctx.save();
    ctx.translate(582, 174);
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

    // Mossy boulder clusters (clear solid obstacles)
    drawBoulder(742, 152, 29, 16, 0.22);
    drawBoulder(772, 160, 18, 11, -0.15);
    drawBoulder(248, 454, 28, 15, 0.18);
    drawBoulder(220, 464, 17, 10, -0.12);
    drawBoulder(724, 432, 24, 14, 0.2);

    // Cedar Wooden Footbridge
    const by = riverCenterY(BRIDGE_X);
    const bh = riverHalfWidth(BRIDGE_X) + 21;
    ctx.save();
    ctx.translate(BRIDGE_X, by);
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

  // First-interaction visual hint (drawn cleanly over the target, REMOVED permanently after Step 2 success!)
  function drawTutorialOverlay() {
    if (state.mode !== 'playing' || state.hintRemoved) return;
    const target = state.entities.find((e) => e.id === state.tutorialTargetId);
    if (!target) return;

    const pulse = reducedMotion ? 0 : 0.5 + 0.5 * Math.sin(state.time * 5.2);

    ctx.save();

    if (state.tutorialStep === 'remove') {
      // Curved dashed guide arrow from the identified bottle into the Recycling Station
      ctx.strokeStyle = 'rgba(22, 101, 52, 0.85)';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(target.x, target.y - 16);
      ctx.quadraticCurveTo(
        (target.x + RECYCLE_BIN.x) * 0.5 + 16,
        Math.min(target.y, RECYCLE_BIN.y) - 34,
        RECYCLE_BIN.x,
        RECYCLE_BIN.y - 6
      );
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Pulsing target ring around the active first hazard
    ctx.strokeStyle = state.tutorialStep === 'identify' ? '#f59e0b' : '#dc2626';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(target.x, target.y, target.radius + 9 + pulse * 5, 0, Math.PI * 2);
    ctx.stroke();

    // Compact short hint pill right above the target
    const hintText =
      state.tutorialStep === 'identify'
        ? 'Click to identify'
        : 'Click to recycle';
    const hx = target.x;
    const hy = target.y - 48 - pulse * 3;
    ctx.font = '800 12px "Segoe UI", system-ui, sans-serif';
    const w = ctx.measureText(hintText).width + 20;

    ctx.fillStyle = state.tutorialStep === 'identify' ? '#173026' : '#991b1b';
    ctx.strokeStyle = '#f7f4e9';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(hx - w / 2, hy - 12, w, 24, 12);
    ctx.fill();
    ctx.stroke();

    // Little pointer triangle centered above the target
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

  // --- High-Contrast Foreground Entity Renderer ---
  function drawEntity(e) {
    const isHovered = e.id === state.hoveredId && state.mode === 'playing' && !e.inactive;
    const scalePop = 0.35 + 0.65 * (1 - Math.pow(1 - e.spawnAnim, 3));
    const hoverScale = isHovered ? 1.13 : 1;
    const bob = e.inWater && !reducedMotion && !e.inactive ? Math.sin(state.time * 2.6 + e.driftPhase) * 1.9 : 0;
    const wobbleAngle = e.wobble > 0 ? Math.sin(e.wobble * 24) * 0.24 : 0;

    ctx.save();
    ctx.translate(e.x, e.y + bob);
    ctx.scale(scalePop * hoverScale * e.growth * 0.88, scalePop * hoverScale * e.growth * 0.88);

    // Inactive later hazards are visually muted & locked so player focuses on Step 1/2 first
    if (e.inactive) {
      ctx.globalAlpha = 0.42;
    } else if (e.wakeAnim < 1) {
      ctx.globalAlpha = 0.42 + 0.58 * e.wakeAnim;
    }

    // Crisp rim separation backdrop for ACTIVE usable objects (high figure-ground contrast!)
    if (!e.inactive) {
      ctx.fillStyle = e.isPollution ? 'rgba(255, 248, 224, 0.36)' : 'rgba(232, 255, 238, 0.28)';
      ctx.beginPath();
      ctx.arc(0, 0, e.radius * 1.16, 0, Math.PI * 2);
      ctx.fill();
    }

    // Grounded contact shadow
    ctx.fillStyle = e.inWater ? 'rgba(10, 42, 54, 0.28)' : 'rgba(16, 36, 22, 0.32)';
    ctx.beginPath();
    ctx.ellipse(0, e.kind === 'oil' ? 2 : 12, e.radius * 0.96, e.radius * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();

    if (isHovered) {
      ctx.strokeStyle = '#fffdf2';
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius * 1.24 + 6, 0, Math.PI * 2);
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
        ctx.fillStyle = '#e6392e';
        ctx.fillRect(-10, -3, 20, 9);
        ctx.fillStyle = '#f2fcff';
        ctx.fillRect(-5, -21, 10, 8);
        ctx.fillStyle = '#b91c1c';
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
        ctx.fillStyle = '#dc2626';
        ctx.strokeStyle = '#1f1111';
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
        ctx.strokeStyle = 'rgba(229, 237, 245, 0.65)';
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
        ctx.fillStyle = '#a3e635';
        ctx.beginPath();
        ctx.arc(8, 12, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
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
        ctx.strokeStyle = 'rgba(103, 232, 249, 0.72)';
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
        ctx.fillStyle = '#84cc16';
        ctx.beginPath();
        ctx.ellipse(10, 16, 18, 7, 0.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f59e0b';
        ctx.strokeStyle = '#2e1a05';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.roundRect(-16, -22, 32, 42, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#92400e';
        ctx.fillRect(-16, -8, 32, 4);
        ctx.fillRect(-16, 6, 32, 4);
        ctx.fillStyle = '#18181b';
        ctx.fillRect(-15, -4, 30, 10);
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(0, 1, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fbbf24';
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

    // Subtle standby badge for INACTIVE later hazards during Steps 1 & 2
    if (e.inactive) {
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
      return;
    }

    // Identified Step 2 badge on first hazard before removal
    if (e.identified && e.isTutorialTarget) {
      ctx.save();
      ctx.translate(e.x, e.y + bob);
      ctx.fillStyle = '#991b1b';
      ctx.beginPath();
      ctx.roundRect(-26, e.radius + 4, 52, 14, 7);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 8.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('POLLUTION', 0, e.radius + 11);
      ctx.restore();
    }

    // Scan reveal overlay
    if (e.scanTag > 0) {
      const alpha = Math.min(1, e.scanTag / 0.8);
      ctx.save();
      ctx.translate(e.x, e.y + bob);
      ctx.globalAlpha = alpha;
      const r = e.radius * e.growth + 9;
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
        ctx.fillText('REMOVE', 0, -r - 8);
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
  }

  function render() {
    ctx.setTransform(renderDpr, 0, 0, renderDpr, 0, 0);
    ctx.clearRect(0, 0, WORLD_W, WORLD_H);

    const shakeX = state.shake > 0 ? Math.sin(state.time * 62) * 4 * (state.shake / 0.22) : 0;
    const shakeY = state.shake > 0 ? Math.cos(state.time * 54) * 2.5 * (state.shake / 0.22) : 0;

    ctx.save();
    ctx.translate(shakeX, shakeY);

    // Layer 1: Soft muted background
    drawBackgroundLayer();

    // Layer 2: Grounded static Eco Ranger landmarks & obstacles
    drawStaticObstacles();

    // Layer 3: High-contrast foreground objects (oil slicks underneath upright objects)
    for (let i = 0; i < state.entities.length; i++) {
      if (state.entities[i].kind === 'oil') drawEntity(state.entities[i]);
    }
    for (let i = 0; i < state.entities.length; i++) {
      if (state.entities[i].kind !== 'oil') drawEntity(state.entities[i]);
    }

    // Layer 4: Edge canopy & subtle atmosphere
    drawCanopyAndAtmosphere();

    // Layer 5: Short first-interaction hint (removed permanently after Step 2 success!)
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
      ctx.lineWidth = 1.6;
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

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      lastFrameTime = 0;
    }
  });

  // --- Init ---
  function init() {
    fitCanvasToStage();
    updateBestDisplays();
    seedCuratedScene(false);
    setOverlayVisibility();
    updateHUD();
    updateCoordReadout();

    if (!loopStarted) {
      loopStarted = true;
      window.requestAnimationFrame(gameLoop);
    }
  }

  init();
})();
