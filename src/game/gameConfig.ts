/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  GLOBAL GAME CONFIG
 * ─────────────────────────────────────────────────────────────────────────────
 *  This is the ONLY file a game designer needs to open to tune the game.
 *  Every gameplay number, emoji, color, on-screen text and layout offset
 *  lives here. Change a value, save — the dev server hot-reloads the game.
 *
 *  Sections:
 *    canvas      – window / canvas size and base background
 *    player      – the cat: emoji, speed, collision size, position
 *    item        – falling items: collision size, spawn position
 *    difficulty  – how fast the game ramps up over time
 *    scoring     – lives, points, damage
 *    combo       – consecutive-catch multiplier (step, cap, look)
 *    drops       – what falls from the sky and with what probability
 *    phases      – phase 1 → 2 (hell) → 3 (void) thresholds and look
 *    ui          – all texts, colors, font sizes and layout offsets
 * ─────────────────────────────────────────────────────────────────────────────
 */
export type AttackPattern = "aimed" | "edges" | "double" | "diagonal";
export interface BossProfile {
  name: string;
  texture: string;
  attacks: readonly AttackPattern[];
}

export const GAME_CONFIG = {
  canvas: {
    width: 600, // px
    height: 500, // px
    backgroundColor: "#87ceeb", // light blue sky
  },

  player: {
    speed: 440, // px/sec horizontal movement
    mouseLerpSpeed: 14, // how quickly the cat follows the mouse (per second)
    halfWidth: 26, // collision radius (px)
    yFromBottom: 52, // distance from the bottom edge (px)
    displaySize: 76,
  },

  item: {
    radius: 17, // collision radius (px)
    fontSize: "36px",
    spawnXMargin: 40, // min distance from left/right edges at spawn (px)
    spawnY: -20, // spawn point above the screen (px)
    despawnYOffset: 24, // how far below the screen before removal (px)
    magnetDurationMs: 5000, // how long the magnet power-up pulls food
    magnetPullSpeed: 300, // px/sec food drifts toward the cat while magnetic
    phase3DriftSpeed: 70, // max horizontal drift of phase 3 diagonal drops
    slowdownDurationMs: 5000,
    slowdownSpeedFactor: 0.5,
    displaySize: 42,

    // Fair spawns: catchable items appear inside the distance the cat can
    // actually cover before the item reaches the cat's row.
    spawnFairness: {
      reactionTimeMs: 150, // player reaction before they start moving (ms)
      reachFactor: 0.6, // share of the reachable distance used for randomness
      minReachPx: 70, // smallest random window around the cat (px)
      maxReachPx: 260, // largest random window around the cat (px)
    },
  },

  difficulty: {
    baseFallSpeed: 150, // px/sec at game start
    maxFallSpeed: 420, // px/sec cap
    speedRampPerSecond: 0.8, // px/sec added to fall speed every second
    baseSpawnIntervalMs: 1000, // ms between drops at game start
    minSpawnIntervalMs: 650, // ms cap
    spawnIntervalRampPerSecond: 0.65, // ms removed from interval every second
  },

  scoring: {
    startLives: 10,
    foodScore: 1, // points for catching food
    starScore: 3, // points for catching a star (phase 2)
    bombDamage: 2, // lives lost when catching a bomb (phase 2)
    garbageDamage: 1, // lives lost when catching garbage
    missedFoodDamage: 1, // lives lost when food falls (the combo also breaks)
  },

  // Combo: consecutive food catches multiply the score; any damage or
  // missed food resets the streak.
  combo: {
    catchesPerStep: 3, // streak length needed for +1 multiplier
    maxMultiplier: 5,
    comboTextOffsetX: 160, // px to the right of the score text
    comboTextOffsetXNarrow: 118, // same, but on a narrow phone screen
    comboFontSize: "20px",
    comboColor: "#fdba74", // light orange: readable on the dark HUD plate
    comboPulseScale: 1.35, // scale pulse when the multiplier grows
    comboPulseMs: 150,
    lessonText: "3 catches = score multiplier!",
    levelUpText: "COMBO UP!",
    effectColor: 0xffdf5d,
    particleCount: 8,
    particleSpeed: 110,
    effectDurationMs: 460,
    lessonYRatio: 0.4,
    upgradeYRatio: 0.32,
    popScale: 1.2,
    popLiftPx: 32,
    particleRadius: 4,
  },

  drops: {
    garbageChance: 0.15, // phase 1: fraction of drops that are garbage
    bombChance: 0.1, // phase 2: fraction of drops that are bombs
    starChance: 0.1, // phase 2: fraction of drops that are bonus stars
    phase3BombChance: 0.15, // phase 3: bombs get more frequent
    phase3StarChance: 0.15, // phase 3: stars too — high risk, high reward
    phase3GarbageChance: 0.18, // phase 3: garbage rate
    magnetChance: 0.04, // power-up: pulls food toward the cat for a while
    shieldChance: 0.04, // power-up: absorbs one garbage/bomb hit
    slowdownChance: 0.025,
    foodTextures: ["apple", "pizza", "donut", "grapes"],
    garbageTexture: "garbage",
    bombTexture: "bomb",
    starTexture: "star",
    magnetTexture: "magnet",
    shieldTexture: "shield",
    slowdownTexture: "slowdown",
    coin: { chance: 0.01, firstAtSeconds: 25, cooldownSeconds: 30, reward: 1 },
  },

  phases: {
    phase2ScoreThreshold: 20, // score needed to reach phase 2
    phase2WarningScore: 5, // warning shown this many points before the threshold
    phase3ScoreThreshold: 60, // score needed to reach phase 3
    phase3WarningScore: 5, // warning shown this many points before the threshold
    victoryScoreThreshold: 100, // phase 3 + this score = victory (run continues)
    phase1Background: "#87ceeb", // light blue sky
    phase2Background: "#8b0000", // hell-red background
    phase3Background: "#1a0b2e", // deep void purple
    phase1BackgroundTexture: "background-garden",
    phase2BackgroundTexture: "background-volcano",
    phase3BackgroundTexture: "background-cosmos",
    phase2Heart: "💖", // bright hearts stay readable on the hell-red background
    phase3Heart: "💜", // and on the void-purple background
  },

  encounters: {
    firstWaitSeconds: [20, 30],
    repeatWaitSeconds: [30, 50],
    rewards: [8, 10, 12],
    poolSizes: [2, 4, 5],
    enemies: [
      {
        name: "Садовый дозорный",
        texture: "boss-garden",
        attacks: ["aimed", "edges"],
      },
      {
        name: "Тостер-бунтарь",
        texture: "boss-toaster",
        attacks: ["edges", "aimed"],
      },
      {
        name: "Вулканический страж",
        texture: "boss-volcano",
        attacks: ["edges", "double", "aimed"],
      },
      {
        name: "Медуза-пират",
        texture: "boss-jellyfish",
        attacks: ["diagonal", "double", "edges"],
      },
      {
        name: "Король свалки",
        texture: "boss",
        attacks: ["aimed", "double", "diagonal"],
      },
    ] satisfies readonly BossProfile[],
    hp: [8, 12],
    comboTarget: 6,
    orderTarget: [3, 6],
    orderDropLimit: 4,
    warningMs: 900,
    attackIntervalMs: 2_800,
    introMs: 2_000,
    throwTravelMs: 1_000,
    throwTailMs: 360,
    hazardSize: 42,
    hazardRadius: 15,
    bombDamage: 2,
    garbageDamage: 1,
    laneClearance: 50,
    alternateOffsetRatio: 0.32,
    alignByProgress: 0.65, // near the cat row the projectile stays in its target lane
    firstDropWaitMs: 1_000,
    missedDropWaitMs: 700,
    firedDropWaitMs: 1_000,
    dropTravelMs: 1_150,
    dropSize: 46,
    dropRadius: 17,
    firingMs: 4_000,
    shotIntervalMs: 500,
    shotTravelMs: 300,
    shotSize: 32,
    shotDamage: 1,
    bossMaxWidth: 154,
    bossArenaWidthRatio: 0.34,
    bossRunwayWidthRatio: 0.72,
    bossAspectRatio: 1.6,
    topGap: 8,
  },

  ui: {
    fontFamily: "system-ui, sans-serif",
    comboLessonDurationMs: 1800,

    // HUD (top of the screen)
    scoreLabel: "Score: ",
    bestLabel: "🏆 Best: ", // the record stays visible during the whole run
    livesLabel: "Lives: ",
    heartEmoji: "❤️",
    deadEmoji: "💀",
    hudFontSize: "22px",
    hudY: 14, // top offset (px)
    scoreX: 20, // left offset (px)
    scoreColor: "#f8fafc", // light text on the dark HUD plate
    bestFontSize: "18px",
    bestColor: "#fde047", // yellow record line, readable in every phase
    bestYOffset: 28, // second HUD line below the score (px)
    hudDepth: 5, // HUD renders above falling items
    livesFontSize: "18px", // smaller than the score so 10 hearts fit the plate
    livesColor: "#f8fafc", // readable on the dark lives plate

    // Dark plate behind the score / best / combo block. Same idea as the lives
    // plate: the HUD stays readable on the light-blue sky, the hell-red phase 2
    // and the void-purple phase 3 backgrounds.
    hudPlate: {
      fillColor: 0x0f172a,
      fillAlpha: 0.55,
      strokeColor: 0xffffff,
      strokeAlpha: 0.35,
      strokeWidth: 1,
      paddingX: 10, // inner spacing left/right (px)
      paddingY: 5, // inner spacing top/bottom (px)
      minWidth: 210, // keeps the plate from jumping while the score grows
    },

    // Dark plate behind the hearts: keeps lives visible on the light blue sky,
    // the hell-red phase 2 and the void-purple phase 3 backgrounds.
    // Colors are Phaser numbers (0xRRGGBB) because the plate is a shape, not text.
    livesPlate: {
      fillColor: 0x0f172a,
      fillAlpha: 0.55,
      strokeColor: 0xffffff,
      strokeAlpha: 0.35,
      strokeWidth: 1,
      paddingX: 10, // inner spacing left/right (px)
      paddingY: 5, // inner spacing top/bottom (px)
      marginRight: 20, // distance from the right edge (px)
      lowLivesThreshold: 3, // lives at or below this make the plate pulse
      lowLivesPulseMs: 450,
      lowLivesMinAlpha: 0.45,
    },

    // Power-up feedback: a persistent badge under the lives plate (the floating
    // pickup message disappears too fast) and an aura around the cat.
    powerUps: {
      fontSize: "18px",
      color: "#f8fafc",
      magnetBadge: "🧲",
      shieldBadge: "🛡️",
      slowdownBadge: "🐢",
      slowdownMessage: "🐢 time slowed!",
      separator: " · ",
      gapY: 6, // distance below the lives plate (px)
      plate: {
        fillColor: 0x0f172a,
        fillAlpha: 0.55,
        strokeColor: 0xffffff,
        strokeAlpha: 0.35,
        strokeWidth: 1,
        paddingX: 8,
        paddingY: 4,
      },
      magnetAura: {
        radius: 36, // px
        color: 0x22d3ee, // cyan glow
        alpha: 0.28,
        pulseAlpha: 0.16,
        pulseScale: 0.08,
        pulseMs: 420, // sine period (ms)
      },
      shieldAura: {
        radius: 40, // px
        color: 0x93c5fd, // light blue ring
        strokeWidth: 3,
        alpha: 0.9,
        minAlpha: 0.55,
        pulseAlpha: 0.35,
        pulseScale: 0.05,
        pulseMs: 520, // sine period (ms)
      },
    },

    // Controls hint (bottom of the screen)
    controlsHint: "← → / A D or mouse — move · Esc — pause · M — sound",
    controlsHintCompact: "← → / A D · mouse · Esc · M", // narrow window, no touch
    controlsFontSize: "16px",
    controlsColor: "#64748b",
    controlsYFromBottom: 8, // distance from the bottom edge (px)

    // Phone-only HUD adjustments.
    mobile: {
      breakpointWidth: 620, // narrower than this = compact HUD layout (also landscape)
      livesGapY: 6, // gap between the score plate and the lives plate (px)
      controlsFontSize: "13px",
      controlsHintTouch: "◀ ▶ move · ⏸ pause · 🔊 sound",
    },

    // On-screen buttons for touch devices (desktop keeps the keyboard).
    mobileButtons: {
      fontSize: "22px",
      paddingX: 8,
      paddingY: 4,
      gap: 8, // space between the pause and sound buttons (px)
      marginRight: 12, // distance from the right edge (px)
      marginTop: 10, // distance from the top edge (px)
      depth: 22, // above the pause overlay so the game can be resumed
      pauseIcon: "⏸",
      playIcon: "▶",
      soundOnIcon: "🔊",
      soundOffIcon: "🔇",
      backgroundColor: "rgba(15, 23, 42, 0.55)",
      color: "#f8fafc",
    },

    // Pause overlay
    pauseOverlayAlpha: 0.6, // dimming of the pause overlay
    pauseTitle: "PAUSED",
    pauseTitleFontSize: "48px",
    pauseTitleColor: "#ffffff",
    pauseTitleYOffset: -40, // relative to screen center (px)
    pauseHint: "Press Esc to continue",
    pauseHintTouch: "Tap ▶ to continue",
    pauseHintFontSize: "20px",
    pauseHintColor: "#94a3b8",
    pauseHintYOffset: 20, // relative to screen center (px)

    // Phase 2 warning
    phaseWarningText: "⚠️ PHASE 2 INCOMING ⚠️",
    phaseWarningFontSize: "34px",
    phaseWarningColor: "#fde047",
    phaseWarningYOffset: -60, // relative to screen center (px)
    phaseWarningMinAlpha: 0.3, // pulsing lower bound
    phaseWarningPulseMs: 450, // pulse duration

    // Phase 2 banner
    phase2BannerText: "🔥 PHASE 2 🔥",
    phase2BannerFontSize: "46px",
    phase2BannerColor: "#fde047",
    phase2BannerYOffset: -60, // start position relative to screen center (px)
    phase2BannerEndYOffset: -110, // end position relative to screen center (px)
    phase2BannerDurationMs: 1400, // fade-out duration

    // Phase 3 banner
    phase3BannerText: "👻 PHASE 3 👻",
    phase3BannerFontSize: "46px",
    phase3BannerColor: "#c4b5fd",

    // Game over screen
    overlayAlpha: 0.6, // dimming behind the game-over text
    gameOverTitle: "GAME OVER",
    gameOverRecordTitle: "🏆 NEW RECORD!", // shown instead when the best score is beaten
    gameOverTitleFontSize: "48px",
    gameOverTitleColor: "#f87171",
    gameOverRecordTitleColor: "#fde047", // gold title when the record is beaten
    gameOverTitleYOffset: -70, // relative to screen center (px)
    gameOverReasonFontSize: "22px",
    gameOverReasonColor: "#e2e8f0",
    gameOverScoreFontSize: "30px",
    gameOverScoreColor: "#ffffff",
    gameOverScoreYOffset: 56, // relative to screen center (px)
    gameOverBestYOffset: 88, // relative to screen center (px)
    gameOverBestColor: "#fde047",
    gameOverBestFontSize: "26px",
    gameOverBestFontStyle: "bold",
    gameOverRecordPulseScale: 1.08, // record line pulse when a new record is set
    gameOverRecordPulseMs: 520,
    restartHint: "Press R or click to restart",
    restartHintFontSize: "20px",
    restartHintColor: "#94a3b8",
    restartHintYOffset: 128, // relative to screen center (px)
    gameOverReason: "The cat ran out of lives!",

    // Floating messages (above the cat)
    floatMessageFontSize: "20px",
    floatMessageYOffset: -40, // above the cat (px)
    floatMessageLift: 36, // how far the message floats up (px)
    floatMessageDurationMs: 700,
    floatPowerUpDurationMs: 1100, // power-up pickups stay on screen longer
    catchFoodMessage: "+1",
    catchFoodColor: "#4ade80",
    catchStarMessage: "+3 ⭐",
    catchStarColor: "#facc15",
    bombMessage: "💥 bomb!",
    garbageMessage: "💔 garbage!",
    missedMessage: "💔 missed!",
    comboBreakMessage: "combo lost 💔",
    magnetMessage: "🧲 magnet!",
    shieldMessage: "🛡️ shield ready!",
    shieldBlockMessage: "🛡️ blocked!",
    soundOnMessage: "🔊 sound on",
    soundOffMessage: "🔇 muted",
    damageColor: "#f87171",

    // Effects
    comboLevelFontSize: "42px",
    comboLessonColor: "#fff4bf",
    bounceScale: 1.25, // cat scale when catching food/star
    bounceDurationMs: 130,
    flashColor: 0xff3333, // red screen flash on damage
    flashAlpha: 0.4,
    flashDurationMs: 240,
  },
} as const;

export function sampleInterval(
  [min, max]: readonly [number, number],
  rng: number,
): number {
  return min + (max - min) * rng;
}
