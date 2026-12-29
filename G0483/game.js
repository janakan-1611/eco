(() => {
  'use strict';

  // --- Logical Playfield Constants (16:9 exact 960 x 540) ---
  const WORLD_W = 960;
  const WORLD_H = 540;
  const PATROL_SECONDS = 75;
  const SCAN_COOLDOWN = 7;
  const SCAN_REVEAL_TIME = 3.2;
  const BEST_STORAGE_KEY = 'g0483_verdant_watch_best_v1';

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

  // Fits the 960x540 (16:9) logical frame cleanly inside playfield-stage
  // so all 4 corners remain visible between the top HUD and bottom instructions/retry bar.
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

    // Crisp backing store in exact logical 960x540 coordinate units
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
      // Ignore storage errors (private mode / blocked storage)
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
  const BRIDGE_X = 476;

  function riverCenterY(x) {
    return (
      302 +
      Math.sin((x / WORLD_W) * Math.PI * 1.9 - 0.55) * 51 +
      Math.cos((x / WORLD_W) * Math.PI * 3.1 + 0.6) * 15
    );
  }

  function riverHalfWidth(x) {
    return 58 + Math.sin((x / WORLD_W) * Math.PI * 2.4 + 0.8) * 11;
  }

  function isInWater(x, y, margin = 0) {
    const cy = riverCenterY(x);
    return Math.abs(y - cy) <= riverHalfWidth(x) - margin;
  }

  function isOnBridge(x, y) {
    return Math.abs(x - BRIDGE_X) < 46 && Math.abs(y - riverCenterY(BRIDGE_X)) < 90;
  }

  // --- Deterministic Environment Props (scaled natively for 960 x 540) ---
  const trees = [
    { x: 48, y: 74, r: 44, tint: 0 },
    { x: 122, y: 54, r: 38, tint: 1 },
    { x: 204, y: 66, r: 34, tint: 2 },
    { x: 326, y: 48, r: 33, tint: 0 },
    { x: 646, y: 50, r: 38, tint: 1 },
    { x: 740, y: 60, r: 43, tint: 0 },
    { x: 834, y: 52, r: 42, tint: 2 },
    { x: 916, y: 80, r: 48, tint: 1 },
    { x: 42, y: 472, r: 42, tint: 1 },
    { x: 112, y: 502, r: 34, tint: 0 },
    { x: 874, y: 492, r: 40, tint: 2 },
    { x: 928, y: 444, r: 38, tint: 0 },
  ];

  const rocks = [
    { x: 166, y: 178, rx: 17, ry: 10 },
    { x: 268, y: 438, rx: 21, ry: 12 },
    { x: 594, y: 152, rx: 15, ry: 9 },
    { x: 708, y: 412, rx: 20, ry: 11 },
    { x: 806, y: 200, rx: 16, ry: 9 },
  ];

  const reeds = [];
  for (let i = 0; i < 24; i++) {
    const x = 44 + i * 37 + ((i * 29) % 15);
    const side = i % 2 === 0 ? -1 : 1;
    if (Math.abs(x - BRIDGE_X) < 58) continue;
    const y = riverCenterY(x) + side * (riverHalfWidth(x) - 5);
    reeds.push({ x, y, phase: i * 0.9, h: 14 + (i % 4) * 4 });
  }

  const flowers = [];
  for (let i = 0; i < 40; i++) {
    const fx = 68 + ((i * 157) % 824);
    const fy = 96 + ((i * 131) % 380);
    if (isInWater(fx, fy, -20) || isOnBridge(fx, fy)) continue;
    const palette = ['#fff6cc', '#ffd1dc', '#d8f3ff', '#ffe29a', '#f2d5ff'];
    flowers.push({
      x: fx,
      y: fy,
      color: palette[i % palette.length],
      size: 3.6 + (i % 3) * 1.1,
      unlockAt: 0.15 + (i / 40) * 0.72,
      sway: i * 0.7,
    });
  }

  const fish = Array.from({ length: 6 }, (_, i) => ({
    x: 82 + i * 160,
    speed: 24 + (i % 3) * 9,
    lane: (i % 2 === 0 ? -1 : 1) * (10 + (i % 3) * 9),
    color: i % 2 === 0 ? '#f59f45' : '#e8f7fa',
    size: 6 + (i % 3) * 1.4,
    phase: i * 1.4,
  }));

  const birds = Array.from({ length: 3 }, (_, i) => ({
    x: 150 + i * 315,
    y: 86 + i * 112,
    vx: 28 + i * 5,
    phase: i * 2.1,
  }));

  const fireflies = Array.from({ length: 16 }, (_, i) => ({
    x: 60 + ((i * 149) % 840),
    y: 84 + ((i * 107) % 380),
    phase: i * 1.3,
    drift: 0.4 + (i % 4) * 0.2,
  }));

  // --- Item Catalog (sized crisply for 960 x 540) ---
  const POLLUTION_DEFS = [
    { kind: 'bottle', label: 'Plastic Bottle', points: 100, radius: 19, zone: 'any', heal: 2.8, drain: 0.46 },
    { kind: 'can', label: 'Crushed Can', points: 110, radius: 18, zone: 'land', heal: 2.8, drain: 0.42 },
    { kind: 'bag', label: 'Litter Bag', points: 130, radius: 22, zone: 'land', heal: 3.4, drain: 0.56 },
    { kind: 'battery', label: 'Leaking Battery', points: 150, radius: 18, zone: 'land', heal: 3.6, drain: 0.62 },
    { kind: 'oil', label: 'Oil Slick', points: 160, radius: 26, zone: 'water', heal: 4.2, drain: 0.72 },
    { kind: 'barrel', label: 'Toxic Barrel', points: 180, radius: 24, zone: 'land', heal: 4.5, drain: 0.8 },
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
    time: 0,
    timeLeft: PATROL_SECONDS,
    purity: 84,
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

  // --- Spawning ---
  function findOpenSpot(zone, radius) {
    // Full 960x540 playfield is open now because HUD/instructions/retry are outside the canvas!
    const minX = 64;
    const maxX = WORLD_W - 64;
    const minY = 66;
    const maxY = WORLD_H - 64;

    for (let attempt = 0; attempt < 52; attempt++) {
      const x = minX + Math.random() * (maxX - minX);
      const y = minY + Math.random() * (maxY - minY);

      if (isOnBridge(x, y)) continue;
      if (zone === 'water' && !isInWater(x, y, 18)) continue;
      if (zone === 'land' && isInWater(x, y, -22)) continue;

      let overlaps = false;
      for (let i = 0; i < state.entities.length; i++) {
        const other = state.entities[i];
        const minDist = radius + other.radius + 20;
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

  function spawnEntity(isPollution, forcedKind = null) {
    const pool = isPollution ? POLLUTION_DEFS : NATURE_DEFS;
    const def = forcedKind
      ? pool.find((d) => d.kind === forcedKind) || pool[0]
      : pool[Math.floor(Math.random() * pool.length)];

    const spot = findOpenSpot(def.zone, def.radius);
    if (!spot) return false;

    state.entities.push({
      id: state.nextId++,
      isPollution,
      kind: def.kind,
      label: def.label,
      points: def.points || 0,
      heal: def.heal || 0,
      drain: def.drain || 0,
      x: spot.x,
      y: spot.y,
      baseX: spot.x,
      baseY: spot.y,
      radius: def.radius,
      hitRadius: def.radius + 9,
      angle: (Math.random() - 0.5) * (def.kind === 'barrel' ? 0.2 : 1.05),
      spawnAnim: 0,
      wobble: 0,
      age: 0,
      life: isPollution ? Infinity : 16 + Math.random() * 14,
      scanTag: 0,
      growth: 1,
      driftPhase: Math.random() * Math.PI * 2,
      inWater: isInWater(spot.x, spot.y, 8),
    });
    return true;
  }

  function seedLivingScene(withPollution = true) {
    state.entities = [];
    state.particles = [];
    state.floaters = [];
    state.orbs = [];

    spawnEntity(false, 'lilypad');
    spawnEntity(false, 'lilypad');
    spawnEntity(false, 'pebble');
    spawnEntity(false, 'butterfly');
    spawnEntity(false, 'mushroom');
    spawnEntity(false, 'dragonfly');

    if (withPollution) {
      spawnEntity(true, 'bottle');
      spawnEntity(true, 'oil');
      spawnEntity(true, 'can');
      spawnEntity(true, 'bag');
    } else {
      spawnEntity(true, 'bottle');
      spawnEntity(true, 'oil');
      spawnEntity(true, 'barrel');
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
      x: Math.max(66, Math.min(WORLD_W - 66, x)),
      y: Math.max(24, Math.min(WORLD_H - 18, y)),
      text,
      color,
      life: 0,
      maxLife: 1.0,
    });
  }

  // --- HUD & Overlays ---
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
    phaseText.textContent = state.phase;

    const cooling = state.scanCooldown > 0;
    scanBtn.setAttribute('aria-disabled', String(cooling));
    scanLabel.textContent = cooling ? `${Math.ceil(state.scanCooldown)}s` : 'Scan';
    scanCooldownEl.style.width = cooling
      ? `${((SCAN_COOLDOWN - state.scanCooldown) / SCAN_COOLDOWN) * 100}%`
      : '0%';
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
    state.timeLeft = PATROL_SECONDS;
    state.purity = 84;
    state.score = 0;
    state.cleared = 0;
    state.mistakes = 0;
    state.streak = 0;
    state.bestStreak = 0;
    state.phase = 'Morning';
    state.lastPhase = 'Morning';
    state.spawnTimer = 1.6;
    state.natureTimer = 3.2;
    state.scanCooldown = 0;
    state.scanPulse = null;
    state.hoveredId = null;
    state.shake = 0;
    state.flashBad = 0;

    seedLivingScene(true);
    setOverlayVisibility();
    updateHUD();
    announce('Patrol started. Identify and remove pollution while protecting native wildlife.', true);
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
      ? 'Willowbend Reserve is thriving again. Great eye, ranger!'
      : 'Pollution spread faster than expected. Try Ranger Scan to spot hazards early.';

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

  function handleWorldClick(wx, wy) {
    if (state.mode !== 'playing') return;
    audio.unlock();

    const target = pickEntityAt(wx, wy);
    if (!target) {
      spawnBurst(wx, wy, isInWater(wx, wy) ? '#c8f2f9' : '#d7ebbf', 5, 38);
      return;
    }

    if (target.isPollution) {
      state.cleared += 1;
      state.streak += 1;
      if (state.streak > state.bestStreak) state.bestStreak = state.streak;

      const mult = Math.min(5, 1 + Math.floor((state.streak - 1) / 2));
      const gained = target.points * mult;
      state.score += gained;
      state.purity = Math.min(100, state.purity + target.heal);

      if (state.streak > 0 && state.streak % 4 === 0 && state.scanCooldown > 0) {
        state.scanCooldown = Math.max(0, state.scanCooldown - 1.5);
      }

      const burstColor =
        target.kind === 'oil' ? '#63d2d6' : target.kind === 'barrel' ? '#a6e068' : '#fef08a';
      spawnBurst(target.x, target.y, burstColor, 13, 120);
      spawnFloater(
        target.x,
        target.y - 12,
        mult > 1 ? `+${gained} ${target.label} ×${mult}` : `+${gained} ${target.label}`,
        '#144d33'
      );

      state.orbs.push({
        startX: target.x,
        startY: target.y,
        ctrlX: (target.x + 210) * 0.5,
        ctrlY: Math.max(20, Math.min(target.y, 90) - 55),
        endX: 195,
        endY: 12,
        t: 0,
        color: '#2e8b57',
      });

      state.entities = state.entities.filter((e) => e.id !== target.id);
      state.hoveredId = null;
      audio.playClean(state.streak);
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
      state.hoveredId = hit ? hit.id : null;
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

  // Re-fit logical 960x540 playfield whenever the window or stage container changes size
  window.addEventListener('resize', fitCanvasToStage);
  if ('ResizeObserver' in window) {
    const stageObserver = new ResizeObserver(fitCanvasToStage);
    stageObserver.observe(playfieldStage);
  }

  // --- Simulation Update ---
  function update(dt) {
    state.time += dt;

    const vitality = Math.max(0.28, state.purity / 100);
    for (let i = 0; i < fish.length; i++) {
      const f = fish[i];
      f.x += f.speed * (0.55 + vitality * 0.6) * dt;
      if (f.x > WORLD_W + 30) f.x = -30;
    }
    for (let i = 0; i < birds.length; i++) {
      const b = birds[i];
      b.x += b.vx * dt;
      b.y += Math.sin(state.time * 0.8 + b.phase) * 10 * dt;
      if (b.x > WORLD_W + 70) {
        b.x = -70;
        b.y = 80 + ((i * 120) % 320);
      }
    }

    if (state.mode !== 'playing') {
      for (let i = 0; i < state.entities.length; i++) {
        const e = state.entities[i];
        e.spawnAnim = Math.min(1, e.spawnAnim + dt * 3);
        e.age += dt;
      }
      return;
    }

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

    if (state.scanCooldown > 0) {
      state.scanCooldown = Math.max(0, state.scanCooldown - dt);
    }

    if (state.scanPulse && state.scanPulse.active) {
      state.scanPulse.radius += 760 * dt;
      for (let i = 0; i < state.entities.length; i++) {
        const e = state.entities[i];
        const d = Math.hypot(e.x - state.scanPulse.x, e.y - state.scanPulse.y);
        if (d <= state.scanPulse.radius && e.scanTag < SCAN_REVEAL_TIME * 0.8) {
          e.scanTag = SCAN_REVEAL_TIME;
        }
      }
      if (state.scanPulse.radius >= state.scanPulse.maxRadius) {
        state.scanPulse.active = false;
      }
    }

    const pollutionCount = state.entities.reduce((n, e) => n + (e.isPollution ? 1 : 0), 0);
    const natureCount = state.entities.length - pollutionCount;

    const difficulty = 1 + (elapsed / PATROL_SECONDS) * 0.65;
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0 && pollutionCount < 11) {
      spawnEntity(true);
      state.spawnTimer = Math.max(1.2, 2.75 / difficulty);
    }

    state.natureTimer -= dt;
    if (state.natureTimer <= 0 && natureCount < 8) {
      spawnEntity(false);
      state.natureTimer = 3.2 + Math.random() * 1.4;
    }

    let drainPerSec = 0;
    for (let i = state.entities.length - 1; i >= 0; i--) {
      const e = state.entities[i];
      e.age += dt;
      e.spawnAnim = Math.min(1, e.spawnAnim + dt * 4.5);
      if (e.wobble > 0) e.wobble = Math.max(0, e.wobble - dt * 3.5);
      if (e.scanTag > 0) e.scanTag = Math.max(0, e.scanTag - dt);

      if (e.isPollution) {
        if (e.kind === 'oil') {
          e.growth = Math.min(1.4, e.growth + dt * 0.024);
        }
        drainPerSec += e.drain * (e.kind === 'oil' ? e.growth : 1);
      } else {
        if (e.kind === 'butterfly' || e.kind === 'dragonfly') {
          e.x = e.baseX + Math.sin(e.age * 1.1 + e.driftPhase) * 20;
          e.y = e.baseY + Math.cos(e.age * 1.6 + e.driftPhase) * 11;
        }
        if (e.age > e.life) {
          state.entities.splice(i, 1);
        }
      }
    }

    const netDrain = Math.max(0, drainPerSec - 1.15);
    state.purity = Math.max(0, Math.min(100, state.purity - netDrain * dt));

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
      o.t += dt * 2.2;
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

    if (state.purity <= 0) {
      endGame(false);
    } else if (state.timeLeft <= 0) {
      endGame(true);
    }
  }

  // --- Rendering Helpers (exact 960 x 540 logical units) ---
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

  function drawEnvironment() {
    const vitality = Math.max(0, Math.min(1, state.purity / 100));
    const golden = state.phase === 'Golden Hour' && state.mode === 'playing' ? 1 : 0;

    // 1. Meadow Ground
    const meadowGrad = ctx.createLinearGradient(0, 0, 0, WORLD_H);
    meadowGrad.addColorStop(0, vitality > 0.45 ? '#66a95b' : '#6c8d55');
    meadowGrad.addColorStop(0.55, vitality > 0.45 ? '#7bc066' : '#7a9659');
    meadowGrad.addColorStop(1, vitality > 0.45 ? '#55964e' : '#58754a');
    ctx.fillStyle = meadowGrad;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // Subtle sunlit meadow contours
    ctx.fillStyle = 'rgba(255, 250, 210, 0.08)';
    ctx.beginPath();
    ctx.ellipse(200, 112, 240, 86, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(744, 456, 255, 92, 0.08, 0, Math.PI * 2);
    ctx.fill();

    // Footpath across bridge
    ctx.save();
    ctx.strokeStyle = '#d3c297';
    ctx.lineWidth = 35;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(454, -12);
    ctx.quadraticCurveTo(480, 142, BRIDGE_X, riverCenterY(BRIDGE_X));
    ctx.quadraticCurveTo(471, 420, 498, WORLD_H + 12);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 249, 225, 0.35)';
    ctx.lineWidth = 16;
    ctx.stroke();
    ctx.restore();

    // 2. Sandy River Bank
    traceRiverPath(11, 11);
    ctx.fillStyle = '#d9cb9e';
    ctx.fill();

    // 3. Stream Water
    traceRiverPath(0, 0);
    const waterGrad = ctx.createLinearGradient(0, 205, 0, 405);
    if (vitality > 0.45) {
      waterGrad.addColorStop(0, '#2c9cb8');
      waterGrad.addColorStop(0.5, '#3eb9d1');
      waterGrad.addColorStop(1, '#2587a3');
    } else {
      waterGrad.addColorStop(0, '#3e777d');
      waterGrad.addColorStop(0.5, '#4c8c8b');
      waterGrad.addColorStop(1, '#36656c');
    }
    ctx.fillStyle = waterGrad;
    ctx.fill();

    // Fish & shimmer clipped inside stream
    ctx.save();
    traceRiverPath(-3, -3);
    ctx.clip();

    for (let i = 0; i < fish.length; i++) {
      const f = fish[i];
      const fy = riverCenterY(f.x) + f.lane + Math.sin(state.time * 2.2 + f.phase) * 3.8;
      ctx.save();
      ctx.translate(f.x, fy);
      ctx.fillStyle = f.color;
      ctx.globalAlpha = 0.55 + vitality * 0.25;
      ctx.beginPath();
      ctx.ellipse(0, 0, f.size * 1.4, f.size * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      const wag = Math.sin(state.time * 9 + f.phase) * 2.8;
      ctx.beginPath();
      ctx.moveTo(-f.size * 1.2, 0);
      ctx.lineTo(-f.size * 2.1, -4 + wag);
      ctx.lineTo(-f.size * 2.1, 4 + wag);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.strokeStyle = 'rgba(222, 250, 255, 0.36)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    const flow = (state.time * 32) % 90;
    for (let row = -1; row <= 1; row++) {
      for (let x = -90 + flow; x < WORLD_W + 90; x += 90) {
        const y = riverCenterY(x) + row * 24 + Math.sin(state.time * 1.5 + x * 0.025) * 2.2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 26, y + Math.sin(((x + 13) / WORLD_W) * Math.PI * 1.9 - 0.55) * 3);
        ctx.stroke();
      }
    }
    ctx.restore();

    // 4. Static mossy boulders
    for (let i = 0; i < rocks.length; i++) {
      const r = rocks[i];
      ctx.fillStyle = 'rgba(20, 44, 28, 0.22)';
      ctx.beginPath();
      ctx.ellipse(r.x + 2, r.y + 4, r.rx, r.ry * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8e968f';
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, r.rx, r.ry, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#aeb6ae';
      ctx.beginPath();
      ctx.ellipse(r.x - r.rx * 0.22, r.y - r.ry * 0.25, r.rx * 0.55, r.ry * 0.48, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4e964b';
      ctx.beginPath();
      ctx.ellipse(r.x + r.rx * 0.2, r.y - r.ry * 0.35, r.rx * 0.35, r.ry * 0.3, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Wildflowers (bloom more as Purity increases)
    for (let i = 0; i < flowers.length; i++) {
      const f = flowers[i];
      if (vitality < f.unlockAt) continue;
      const sway = reducedMotion ? 0 : Math.sin(state.time * 2 + f.sway) * 1.4;
      ctx.save();
      ctx.translate(f.x + sway, f.y);
      ctx.fillStyle = f.color;
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * f.size * 0.58, Math.sin(a) * f.size * 0.58, f.size * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#f2b705';
      ctx.beginPath();
      ctx.arc(0, 0, f.size * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 6. Wooden Footbridge
    const by = riverCenterY(BRIDGE_X);
    const bh = riverHalfWidth(BRIDGE_X) + 21;
    ctx.save();
    ctx.translate(BRIDGE_X, by);
    ctx.fillStyle = 'rgba(13, 40, 48, 0.28)';
    ctx.fillRect(-29, -bh + 9, 65, bh * 2 - 9);
    ctx.fillStyle = '#a46f43';
    ctx.fillRect(-32, -bh, 64, bh * 2);
    ctx.strokeStyle = '#6f4726';
    ctx.lineWidth = 1.6;
    for (let py = -bh + 9; py < bh; py += 12) {
      ctx.beginPath();
      ctx.moveTo(-32, py);
      ctx.lineTo(32, py);
      ctx.stroke();
    }
    ctx.fillStyle = '#7f522e';
    ctx.fillRect(-35, -bh, 7, bh * 2);
    ctx.fillRect(28, -bh, 7, bh * 2);
    ctx.fillStyle = '#c58f5c';
    ctx.fillRect(-37, -bh, 10, 9);
    ctx.fillRect(27, -bh, 10, 9);
    ctx.fillRect(-37, bh - 9, 10, 9);
    ctx.fillRect(27, bh - 9, 10, 9);
    ctx.restore();

    // 7. Cattail reeds
    for (let i = 0; i < reeds.length; i++) {
      const r = reeds[i];
      const sway = reducedMotion ? 0 : Math.sin(state.time * 1.9 + r.phase) * 2.6;
      ctx.strokeStyle = '#3d7236';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(r.x, r.y);
      ctx.quadraticCurveTo(r.x + sway * 0.5, r.y - r.h * 0.5, r.x + sway, r.y - r.h);
      ctx.stroke();
      ctx.strokeStyle = '#6f4123';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(r.x + sway * 0.72, r.y - r.h * 0.65);
      ctx.lineTo(r.x + sway * 0.92, r.y - r.h * 0.9);
      ctx.stroke();
    }

    if (golden > 0) {
      ctx.fillStyle = 'rgba(255, 194, 102, 0.13)';
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    }
  }

  function drawCanopyAndAtmosphere() {
    const treeColors = [
      ['#2c6639', '#3f8449', '#61a95c'],
      ['#275d3b', '#387d4b', '#579e5e'],
      ['#366d34', '#4e9143', '#73b358'],
    ];

    for (let i = 0; i < trees.length; i++) {
      const t = trees[i];
      const palette = treeColors[t.tint];
      const sway = reducedMotion ? 0 : Math.sin(state.time * 1.2 + i * 1.7) * 1.8;
      ctx.save();
      ctx.translate(t.x + sway, t.y);
      ctx.fillStyle = 'rgba(18, 42, 24, 0.24)';
      ctx.beginPath();
      ctx.arc(6, 9, t.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = palette[0];
      ctx.beginPath();
      ctx.arc(0, 0, t.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = palette[1];
      ctx.beginPath();
      ctx.arc(-t.r * 0.22, -t.r * 0.18, t.r * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = palette[2];
      ctx.beginPath();
      ctx.arc(-t.r * 0.34, -t.r * 0.32, t.r * 0.38, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (let i = 0; i < birds.length; i++) {
      const b = birds[i];
      const flap = Math.sin(state.time * 8 + b.phase) * 5.2;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.strokeStyle = 'rgba(22, 48, 38, 0.28)';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-10, flap);
      ctx.quadraticCurveTo(-4, -6, 0, 0);
      ctx.quadraticCurveTo(4, -6, 10, flap);
      ctx.stroke();
      ctx.restore();
    }

    const glowBoost = state.phase === 'Golden Hour' ? 0.9 : 0.45;
    for (let i = 0; i < fireflies.length; i++) {
      const ff = fireflies[i];
      const fx = ff.x + Math.sin(state.time * ff.drift + ff.phase) * 18;
      const fy = ff.y + Math.cos(state.time * ff.drift * 1.3 + ff.phase) * 12;
      const pulse = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(state.time * 2.5 + ff.phase));
      ctx.fillStyle = `rgba(255, 245, 166, ${pulse * glowBoost})`;
      ctx.beginPath();
      ctx.arc(fx, fy, 1.8 + pulse * 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Subtle carved wooden boundary brackets right at the 4 corners of 960x540
  // so full playfield framing is immediately visible at any viewport aspect ratio.
  function drawBoundaryMarkers() {
    const pad = 6;
    const arm = 22;
    ctx.save();
    ctx.strokeStyle = 'rgba(247, 244, 233, 0.72)';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Top-left (0, 0)
    ctx.beginPath();
    ctx.moveTo(pad, pad + arm);
    ctx.lineTo(pad, pad);
    ctx.lineTo(pad + arm, pad);
    ctx.stroke();

    // Top-right (960, 0)
    ctx.beginPath();
    ctx.moveTo(WORLD_W - pad - arm, pad);
    ctx.lineTo(WORLD_W - pad, pad);
    ctx.lineTo(WORLD_W - pad, pad + arm);
    ctx.stroke();

    // Bottom-left (0, 540)
    ctx.beginPath();
    ctx.moveTo(pad, WORLD_H - pad - arm);
    ctx.lineTo(pad, WORLD_H - pad);
    ctx.lineTo(pad + arm, WORLD_H - pad);
    ctx.stroke();

    // Bottom-right (960, 540)
    ctx.beginPath();
    ctx.moveTo(WORLD_W - pad - arm, WORLD_H - pad);
    ctx.lineTo(WORLD_W - pad, WORLD_H - pad);
    ctx.lineTo(WORLD_W - pad, WORLD_H - pad - arm);
    ctx.stroke();
    ctx.restore();
  }

  // --- Sprite Renderers ---
  function drawEntity(e) {
    const isHovered = e.id === state.hoveredId && state.mode === 'playing';
    const scalePop = 0.35 + 0.65 * (1 - Math.pow(1 - e.spawnAnim, 3));
    const hoverScale = isHovered ? 1.12 : 1;
    const bob = e.inWater && !reducedMotion ? Math.sin(state.time * 2.6 + e.driftPhase) * 1.9 : 0;
    const wobbleAngle = e.wobble > 0 ? Math.sin(e.wobble * 24) * 0.24 : 0;

    ctx.save();
    ctx.translate(e.x, e.y + bob);
    ctx.scale(scalePop * hoverScale * e.growth * 0.82, scalePop * hoverScale * e.growth * 0.82);

    ctx.fillStyle = e.inWater ? 'rgba(10, 50, 62, 0.22)' : 'rgba(18, 42, 24, 0.24)';
    ctx.beginPath();
    ctx.ellipse(0, e.kind === 'oil' ? 2 : 12, e.radius * 1.02, e.radius * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();

    if (isHovered) {
      ctx.strokeStyle = 'rgba(255, 250, 224, 0.94)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius * 1.25 + 8, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.rotate(e.angle + wobbleAngle);

    switch (e.kind) {
      case 'bottle': {
        ctx.fillStyle = 'rgba(205, 240, 252, 0.9)';
        ctx.strokeStyle = '#3b738f';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-10, -14, 20, 30, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e05a47';
        ctx.fillRect(-10, -3, 20, 9);
        ctx.fillStyle = 'rgba(218, 244, 255, 0.95)';
        ctx.fillRect(-5, -21, 10, 8);
        ctx.fillStyle = '#c83e2b';
        ctx.beginPath();
        ctx.roundRect(-6, -26, 12, 6, 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-5, -9);
        ctx.lineTo(-5, 9);
        ctx.stroke();
        break;
      }
      case 'can': {
        ctx.fillStyle = '#c73e3a';
        ctx.strokeStyle = '#5c1a18';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-11, -15, 22, 30, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#d9dee0';
        ctx.fillRect(-11, -15, 22, 5);
        ctx.fillRect(-11, 10, 22, 5);
        ctx.fillStyle = '#f8f0dc';
        ctx.fillRect(-9, -3, 18, 5);
        break;
      }
      case 'bag': {
        ctx.fillStyle = '#2d3740';
        ctx.strokeStyle = '#14191e';
        ctx.lineWidth = 2;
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
        ctx.strokeStyle = 'rgba(200, 215, 225, 0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-8, -2);
        ctx.quadraticCurveTo(-11, 8, -4, 12);
        ctx.stroke();
        break;
      }
      case 'battery': {
        ctx.fillStyle = '#283036';
        ctx.strokeStyle = '#101417';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-10, -14, 20, 28, 3);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#d48136';
        ctx.fillRect(-9, -13, 18, 10);
        ctx.fillStyle = '#d9dee0';
        ctx.fillRect(-4, -18, 8, 5);
        ctx.fillStyle = '#9be54b';
        ctx.beginPath();
        ctx.arc(8, 12, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#facc15';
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
        ctx.fillStyle = 'rgba(22, 27, 34, 0.88)';
        ctx.beginPath();
        ctx.moveTo(-26, -4);
        ctx.bezierCurveTo(-28, -22, -2, -26, 14, -16);
        ctx.bezierCurveTo(32, -8, 30, 14, 12, 18);
        ctx.bezierCurveTo(-6, 26, -26, 16, -26, -4);
        ctx.fill();
        ctx.strokeStyle = 'rgba(130, 210, 225, 0.55)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(-4, -2, 14, 0.4, 2.3);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(195, 115, 220, 0.5)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(6, 3, 10, 3.3, 5.2);
        ctx.stroke();
        break;
      }
      case 'barrel': {
        ctx.fillStyle = 'rgba(150, 226, 70, 0.65)';
        ctx.beginPath();
        ctx.ellipse(10, 16, 18, 7, 0.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#d98a1c';
        ctx.strokeStyle = '#5c3409';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(-16, -22, 32, 42, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#8b4e10';
        ctx.fillRect(-16, -8, 32, 4);
        ctx.fillRect(-16, 6, 32, 4);
        ctx.fillStyle = '#262b2c';
        ctx.fillRect(-15, -4, 30, 10);
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(0, 1, 3.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e7a944';
        ctx.beginPath();
        ctx.ellipse(0, -19, 15, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'lilypad': {
        ctx.fillStyle = '#389956';
        ctx.strokeStyle = '#1d5c31';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, 23, 0.35, Math.PI * 2 - 0.25);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#f9a8c9';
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
        ctx.fillStyle = '#8cb1b8';
        ctx.strokeStyle = '#4e6f76';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, 17, 12, -0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#d3eef2';
        ctx.beginPath();
        ctx.ellipse(-5, -4, 7, 3.8, -0.2, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'butterfly': {
        const wing = reducedMotion ? 1 : 0.55 + 0.45 * Math.abs(Math.sin(state.time * 9 + e.driftPhase));
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#0c4a6e';
        ctx.lineWidth = 1.6;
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
        ctx.fillStyle = '#172b36';
        ctx.beginPath();
        ctx.ellipse(0, 1, 2.5, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'mushroom': {
        ctx.fillStyle = '#f5eedc';
        ctx.strokeStyle = '#8d7d63';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(-6, -2, 12, 17, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#d14949';
        ctx.strokeStyle = '#732121';
        ctx.beginPath();
        ctx.ellipse(0, -3, 17, 11, 0, Math.PI, Math.PI * 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fff9ec';
        ctx.beginPath();
        ctx.arc(-6, -8, 2.8, 0, Math.PI * 2);
        ctx.arc(4, -9, 2.4, 0, Math.PI * 2);
        ctx.arc(10, -5, 2, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'dragonfly': {
        const wingBeat = reducedMotion ? 0 : Math.sin(state.time * 24 + e.driftPhase) * 0.14;
        ctx.fillStyle = 'rgba(224, 252, 255, 0.78)';
        ctx.strokeStyle = '#0f766e';
        ctx.lineWidth = 1.2;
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
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, -10);
        ctx.lineTo(0, 14);
        ctx.stroke();
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(0, -10, 3.4, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
    }

    ctx.restore();

    if (e.scanTag > 0) {
      const alpha = Math.min(1, e.scanTag / 0.8);
      ctx.save();
      ctx.translate(e.x, e.y + bob);
      ctx.globalAlpha = alpha;
      const r = e.radius * e.growth + 8;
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
        ctx.strokeStyle = '#22c55e';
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

    drawEnvironment();

    for (let i = 0; i < state.entities.length; i++) {
      if (state.entities[i].kind === 'oil') drawEntity(state.entities[i]);
    }
    for (let i = 0; i < state.entities.length; i++) {
      if (state.entities[i].kind !== 'oil') drawEntity(state.entities[i]);
    }

    drawCanopyAndAtmosphere();

    if (state.scanPulse && state.scanPulse.active) {
      const p = state.scanPulse;
      const alpha = Math.max(0, 1 - p.radius / p.maxRadius);
      ctx.save();
      ctx.strokeStyle = `rgba(20, 184, 166, ${0.8 * alpha})`;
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
      ctx.fillStyle = 'rgba(250, 247, 236, 0.94)';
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
    seedLivingScene(false);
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
