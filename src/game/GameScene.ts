import Phaser from "phaser";
import { ArcadeHud } from "./arcadeHud";
import {
  backAction,
  dialog,
  keepDialogFocus,
  primaryAction,
  showDialog,
} from "./arcadeScreens";
import { BossFight } from "./bossFight";
import { GAME_CONFIG, sampleInterval } from "./gameConfig";
import {
  foodDrop,
  isHazard,
  pickItem,
  pickReachableSpawnX,
  reflectX,
  type Lane,
} from "./items";
import {
  earnCoins,
  getCoinBalance,
  getEquippedTexture,
  SKIN_CATALOG,
} from "./profile";
import { sfx } from "./sounds";
import {
  beginRun,
  endRun,
  track,
  type DamageSource,
  type RunSource,
} from "./telemetry";
import {
  resetTouchInput,
  setTouchControlsVisible,
  touchInput,
} from "./touchInput";
import type { FallingItem, HazardKind } from "./types";
import appleUrl from "../../assets/apple.svg?url&no-inline";
import backgroundCosmosUrl from "../../assets/background-cosmos.svg?url&no-inline";
import backgroundGardenUrl from "../../assets/background-garden.svg?url&no-inline";
import backgroundVolcanoUrl from "../../assets/background-volcano.svg?url&no-inline";
import blasterUrl from "../../assets/blaster.svg?url&no-inline";
import bombUrl from "../../assets/bomb.svg?url&no-inline";
import bossUrl from "../../assets/boss.svg?url&no-inline";
import gardenBossUrl from "../../assets/boss-garden.svg?url&no-inline";
import volcanoBossUrl from "../../assets/boss-volcano.svg?url&no-inline";
import toasterBossUrl from "../../assets/boss-toaster.svg?url&no-inline";
import jellyfishBossUrl from "../../assets/boss-jellyfish.svg?url&no-inline";
import bulletUrl from "../../assets/bullet.svg?url&no-inline";
import coinUrl from "../../assets/coin.svg?url&no-inline";
import donutUrl from "../../assets/donut.svg?url&no-inline";
import garbageUrl from "../../assets/garbage.svg?url&no-inline";
import grapesUrl from "../../assets/grapes.svg?url&no-inline";
import magnetUrl from "../../assets/magnet.svg?url&no-inline";
import pizzaUrl from "../../assets/pizza.svg?url&no-inline";
import shieldUrl from "../../assets/shield.svg?url&no-inline";
import slowdownUrl from "../../assets/slowdown.svg?url&no-inline";
import starUrl from "../../assets/star.svg?url&no-inline";

const {
  player,
  item,
  scoring,
  ui,
  phases,
  combo,
  difficulty,
  encounters,
  drops,
} = GAME_CONFIG;
const bestKey = "hungry-cat-best";
const itemCollisionRadius = player.halfWidth + item.radius;
type HazardPosition = { x: number; y: number; vx: number };
type AttackWindow = { blocked: readonly Lane[]; fromMs: number; toMs: number };

export class GameScene extends Phaser.Scene {
  private player!: Phaser.GameObjects.Image;
  private background!: Phaser.GameObjects.Image;
  private controlsHint!: Phaser.GameObjects.Text;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: Record<"left" | "right", Phaser.Input.Keyboard.Key>;
  private hud!: ArcadeHud;
  private items: FallingItem[] = [];
  private magnetAura!: Phaser.GameObjects.Ellipse;
  private shieldAura!: Phaser.GameObjects.Ellipse;
  private shieldOutline!: Phaser.GameObjects.Ellipse;
  private score = 0;
  private best = 0;
  private lives: number = scoring.startLives;
  private combo = 0;
  private comboMultiplier = 1;
  private shieldActive = false;
  private magnetMsLeft = 0;
  private slowdownMsLeft = 0;
  private comboLessonShown = false;
  private elapsed = 0;
  private spawnTimer = 0;
  private gameOver = false;
  private gameWon = false;
  private paused = false;
  private transitioning = false;
  private phase: 1 | 2 | 3 = 1;
  private nextEncounterAt = 0;
  private encounterReward = 0;
  private dropsWithoutOrderFood = 0;
  private skipVisibleFrame = false;
  private nextCoinAt = 0;
  private phaseWarning: Phaser.GameObjects.Text | null = null;
  private pointerTargetX: number | null = null;
  private isTouchDevice = false;
  private layoutWidth = 0;
  private fight: BossFight | null = null;
  private fightHudBottom = 0;
  private feedback = new Set<Phaser.GameObjects.GameObject>();
  private encountersStarted = 0;
  private lastDamageSource: DamageSource | null = null;

  constructor() {
    super("GameScene");
  }

  preload(): void {
    const textures = {
      apple: appleUrl,
      pizza: pizzaUrl,
      donut: donutUrl,
      grapes: grapesUrl,
      garbage: garbageUrl,
      bomb: bombUrl,
      star: starUrl,
      magnet: magnetUrl,
      shield: shieldUrl,
      slowdown: slowdownUrl,
      boss: bossUrl,
      blaster: blasterUrl,
      bullet: bulletUrl,
      "boss-garden": gardenBossUrl,
      "boss-volcano": volcanoBossUrl,
      coin: coinUrl,
      "boss-toaster": toasterBossUrl,
      "boss-jellyfish": jellyfishBossUrl,
      "background-garden": backgroundGardenUrl,
      "background-volcano": backgroundVolcanoUrl,
      "background-cosmos": backgroundCosmosUrl,
    };
    const skinTextures = Object.values(SKIN_CATALOG).map(
      ({ texture, url }) => [texture, url] as const,
    );
    for (const [key, url] of [...Object.entries(textures), ...skinTextures]) {
      if (this.textures.exists(key)) continue;
      const size = key.startsWith("background-")
        ? { width: 600, height: 500 }
        : key.startsWith("boss")
          ? { width: 320, height: 200 }
          : { width: 128, height: 128 };
      this.load.svg(key, url, size);
    }
  }

  create(data?: object): void {
    const { width, height } = this.scale;
    const runSource =
      (data as { runSource?: RunSource } | undefined)?.runSource ?? "menu_play";
    const run = beginRun();
    track("run_started", {
      source: runSource,
      previous_run_id: run.previousRunId ?? "",
    });
    this.items = [];
    this.score = 0;
    this.best = this.loadBest();
    this.lives = scoring.startLives;
    this.combo = 0;
    this.comboMultiplier = 1;
    this.shieldActive = false;
    this.magnetMsLeft = 0;
    this.slowdownMsLeft = 0;
    this.comboLessonShown = false;
    this.elapsed = 0;
    this.spawnTimer = 0;
    this.gameOver = false;
    this.gameWon = false;
    this.paused = false;
    this.transitioning = false;
    this.phase = 1;
    this.encountersStarted = 0;
    this.lastDamageSource = null;
    this.nextEncounterAt = sampleInterval(
      encounters.firstWaitSeconds,
      Math.random(),
    );
    this.nextCoinAt = drops.coin.firstAtSeconds;
    this.encounterReward = 0;
    this.dropsWithoutOrderFood = 0;
    this.skipVisibleFrame = false;
    this.phaseWarning = null;
    this.pointerTargetX = null;
    this.layoutWidth = width;
    this.isTouchDevice =
      window.matchMedia("(pointer: coarse)").matches ||
      navigator.maxTouchPoints > 0;

    this.background = this.add
      .image(width / 2, height / 2, phases.phase1BackgroundTexture)
      .setDepth(-10);
    this.player = this.add
      .image(width / 2, height - player.yFromBottom, getEquippedTexture())
      .setDisplaySize(player.displaySize, player.displaySize)
      .setDepth(1);
    const { magnetAura, shieldAura } = ui.powerUps;
    this.magnetAura = this.add
      .ellipse(
        0,
        0,
        magnetAura.radius * 2,
        magnetAura.radius * 2,
        magnetAura.color,
        magnetAura.alpha,
      )
      .setDepth(-1)
      .setVisible(false);
    this.shieldOutline = this.add
      .ellipse(0, 0, shieldAura.radius * 2 + 8, shieldAura.radius * 2 + 8)
      .setStrokeStyle(4, 0x231b2c)
      .setDepth(2)
      .setVisible(false);
    this.shieldAura = this.add
      .ellipse(0, 0, shieldAura.radius * 2, shieldAura.radius * 2)
      .setStrokeStyle(3, 0xfff0ce)
      .setDepth(2)
      .setVisible(false);
    this.controlsHint = this.add
      .text(0, 0, "", {
        fontFamily: ui.fontFamily,
        color: "#fff0ce",
        backgroundColor: "#231b2c",
        padding: { x: 6, y: 2 },
      })
      .setOrigin(0.5, 1);

    const keyboard = this.input.keyboard;
    if (!keyboard) throw new Error("Keyboard input is unavailable.");
    this.cursors = keyboard.createCursorKeys();
    // Space is reserved for native button activation, not a Phaser shortcut.
    keyboard.removeCapture(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.wasd = keyboard.addKeys({
      left: Phaser.Input.Keyboard.KeyCodes.A,
      right: Phaser.Input.Keyboard.KeyCodes.D,
    }) as typeof this.wasd;

    this.hud = new ArcadeHud();
    this.hud.setMuted(sfx.isMuted());
    this.hud.setCoins(getCoinBalance());
    this.updateHud();
    this.layoutScene();
    this.resumeInput();

    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    this.hud.pause.addEventListener("click", () => this.togglePause(), options);
    this.hud.sound.addEventListener("click", () => this.toggleMute(), options);
    primaryAction.addEventListener(
      "click",
      () => this.primaryAction(),
      options,
    );
    backAction.addEventListener("click", () => this.leaveRound(false), options);
    window.addEventListener("keydown", this.handleShortcut, options);
    document.addEventListener(
      "visibilitychange",
      () => {
        this.resetMovement();
        this.skipVisibleFrame = !document.hidden;
      },
      options,
    );
    this.input.on("pointermove", this.handlePointerMove, this);
    this.scale.on("resize", this.layoutScene, this);
    this.events.once("shutdown", () => {
      listeners.abort();
      this.input.off("pointermove", this.handlePointerMove, this);
      this.scale.off("resize", this.layoutScene, this);
      this.clearEncounter();
      this.clearItems();
      this.feedback.clear();
      this.hud.root.hidden = true;
      dialog.hidden = true;
      setTouchControlsVisible(false);
    });
  }

  update(_time: number, delta: number): void {
    if (this.gameOver || this.paused || this.transitioning || document.hidden)
      return;
    // The first frame after tab restoration can include time from before it was visible.
    if (this.skipVisibleFrame) {
      this.skipVisibleFrame = false;
      return;
    }
    const seconds = delta / 1000;
    this.elapsed += seconds;
    if (this.magnetMsLeft > 0) {
      this.magnetMsLeft = Math.max(0, this.magnetMsLeft - delta);
      this.hud.setBuff("magnet", this.magnetMsLeft);
    }
    if (this.slowdownMsLeft > 0) {
      this.slowdownMsLeft = Math.max(0, this.slowdownMsLeft - delta);
      this.hud.setBuff("slowdown", this.slowdownMsLeft);
    }
    this.movePlayer(seconds);
    this.updatePowerUpAuras();
    this.moveItems(this.effectiveFallSpeed(this.fallSpeed), seconds);
    if (this.gameOver) return;
    const fight = this.fight;
    if (fight) {
      this.layoutFight();
      fight.update(delta, this.player);
    }
    if (this.gameOver) return;
    if (fight?.won) this.winEncounter();
    else if (fight) {
      this.hud.setBoss(fight.profile.name, fight.goalLabel);
      this.hud.setBuff("blaster", fight.firingMsLeft);
      this.layoutFight();
    }
    this.updatePhase();
    this.checkVictory();
    if (!this.fight && this.elapsed >= this.nextEncounterAt)
      this.startEncounter();

    const spawnInterval = Math.max(
      difficulty.baseSpawnIntervalMs -
        this.elapsed * difficulty.spawnIntervalRampPerSecond,
      difficulty.minSpawnIntervalMs,
    );
    this.spawnTimer += delta;
    if (this.spawnTimer >= spawnInterval) {
      this.spawnTimer -= spawnInterval;
      this.spawnItem();
    }
  }

  private get fallSpeed(): number {
    return Math.min(
      difficulty.baseFallSpeed + this.elapsed * difficulty.speedRampPerSecond,
      difficulty.maxFallSpeed,
    );
  }

  private effectiveFallSpeed(speed: number): number {
    return speed * (this.slowdownMsLeft > 0 ? item.slowdownSpeedFactor : 1);
  }

  private handleShortcut = (event: KeyboardEvent): void => {
    keepDialogFocus(event);
    if (
      event.repeat ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      this.transitioning
    )
      return;
    const key = event.key.toLowerCase();
    if (key === "escape" && !this.gameOver) {
      event.preventDefault();
      this.togglePause();
    } else if (key === "m") {
      this.toggleMute();
    } else if (key === "r" && this.gameOver) {
      this.leaveRound(true, "restart_key");
    }
  };

  private togglePause(): void {
    if (this.gameOver || this.transitioning) return;
    this.paused = !this.paused;
    if (this.paused) {
      this.tweens.pauseAll();
      this.hud.root.inert = true;
      this.pointerTargetX = null;
      showDialog(
        "Hungry Cat",
        "Пауза",
        "Чтобы продолжить, нажми кнопку или Esc.",
        "Продолжить",
      );
    } else {
      this.tweens.resumeAll();
      this.resumeInput();
    }
  }

  private resumeInput(): void {
    dialog.hidden = true;
    this.hud.root.inert = false;
    this.resetMovement();
    setTouchControlsVisible(true);
    this.game.canvas.tabIndex = -1;
    this.game.canvas.focus({ preventScroll: true });
  }

  private resetMovement(): void {
    this.pointerTargetX = null;
    this.cursors.left.reset();
    this.cursors.right.reset();
    this.wasd.left.reset();
    this.wasd.right.reset();
    resetTouchInput();
  }

  private primaryAction(): void {
    if (this.transitioning) return;
    if (this.gameOver) this.leaveRound(true, "restart_button");
    else if (this.paused) this.togglePause();
  }

  private leaveRound(
    restart: boolean,
    source: RunSource = "restart_button",
  ): void {
    if (this.transitioning || (!this.gameOver && !this.paused)) return;
    this.transitioning = true;
    dialog.inert = true;
    if (restart) {
      this.scene.restart({ runSource: source });
    } else {
      endRun();
      this.scene.start("MenuScene");
    }
  }

  private toggleMute(): void {
    if (this.transitioning) return;
    const muted = sfx.toggleMute();
    if (!muted) sfx.unlock();
    this.hud.setMuted(muted);
  }

  private updatePhase(): void {
    if (this.phase === 3) return;
    const threshold =
      this.phase === 1
        ? phases.phase2ScoreThreshold
        : phases.phase3ScoreThreshold;
    const warning =
      this.phase === 1 ? phases.phase2WarningScore : phases.phase3WarningScore;
    if (this.score >= threshold) this.startPhase(this.phase === 1 ? 2 : 3);
    else if (this.score >= threshold - warning && !this.phaseWarning)
      this.showPhaseWarning();
  }

  private showPhaseWarning(): void {
    this.phaseWarning = this.banner(
      this.phase === 1 ? "Фаза 2 приближается" : "Фаза 3 приближается",
      ui.phaseWarningFontSize,
      ui.phaseWarningColor,
      ui.phaseWarningYOffset,
    );
    this.tweens.add({
      targets: this.phaseWarning,
      alpha: ui.phaseWarningMinAlpha,
      duration: ui.phaseWarningPulseMs,
      yoyo: true,
      repeat: -1,
    });
  }

  private startPhase(next: 2 | 3): void {
    this.phase = next;
    track(next === 2 ? "phase_2_reached" : "phase_3_reached", {
      phase: next,
      score: this.score,
      elapsed_seconds: Math.round(this.elapsed),
    });
    if (this.phaseWarning) {
      this.tweens.killTweensOf(this.phaseWarning);
      this.phaseWarning.destroy();
      this.phaseWarning = null;
    }
    this.background
      .setTexture(
        next === 2
          ? phases.phase2BackgroundTexture
          : phases.phase3BackgroundTexture,
      )
      .setDisplaySize(this.scale.width, this.scale.height);
    sfx.phaseUp();
    const banner = this.banner(
      next === 2 ? "Фаза 2 · Вулкан" : "Фаза 3 · Космос",
      next === 2 ? ui.phase2BannerFontSize : ui.phase3BannerFontSize,
      next === 2 ? ui.phase2BannerColor : ui.phase3BannerColor,
      ui.phase2BannerYOffset,
    );
    this.tweens.add({
      targets: banner,
      alpha: 0,
      y: this.scale.height / 2 + ui.phase2BannerEndYOffset,
      duration: ui.phase2BannerDurationMs,
      ease: "Cubic.easeOut",
      onComplete: () => banner.destroy(),
    });
  }

  /** Victory = phase 3 reached and a large score; the run keeps going. */
  private checkVictory(): void {
    if (this.gameWon) return;
    if (this.phase < 3 || this.score < phases.victoryScoreThreshold) return;
    this.gameWon = true;
    track("game_won", {
      phase: this.phase,
      score: this.score,
      elapsed_seconds: Math.round(this.elapsed),
    });
  }

  private startEncounter(): void {
    const index = Phaser.Math.Between(
      0,
      encounters.poolSizes[this.phase - 1] - 1,
    );
    const profile = encounters.enemies[index];
    const arena = this.bossArena();
    this.encounterReward = encounters.rewards[this.phase - 1];
    this.dropsWithoutOrderFood = 0;
    this.encountersStarted += 1;
    const fight = new BossFight(this, arena, profile, {
      damage: (kind, amount) =>
        this.takeHit(
          kind,
          amount,
          kind === "bomb" ? "boss_bomb" : "boss_garbage",
        ),
      canAttack: (blocked, fromMs, toMs) =>
        this.hasEscapeLane(blocked, fromMs, toMs),
      canDrop: (x, travelMs) => {
        const window = this.fight?.attackWindow;
        return this.hasClearRoute(x, travelMs, window);
      },
    });
    this.fight = fight;
    track("encounter_started", {
      encounter_index: this.encountersStarted,
      boss_id: profile.texture,
      phase: this.phase,
      goal_kind: fight.goalKind,
      goal_target: fight.goalTarget,
    });
    this.fightHudBottom = arena.hudBottom;
    this.hud.setBoss(profile.name, this.fight.goalLabel);
    this.layoutFight();
    sfx.phaseUp();
  }

  private clearEncounter(): void {
    this.fight?.destroy();
    this.fight = null;
    this.hud.setBuff("blaster", 0);
    this.hud.hideBoss();
  }

  private winEncounter(): void {
    const reward = this.encounterReward;
    const fight = this.fight;
    if (fight) {
      track("encounter_finished", {
        encounter_index: this.encountersStarted,
        boss_id: fight.profile.texture,
        goal_kind: fight.goalKind,
        result: "won",
      });
    }
    this.clearEncounter();
    this.nextEncounterAt =
      this.elapsed +
      sampleInterval(encounters.repeatWaitSeconds, Math.random());
    this.hud.setCoins(earnCoins(reward));
    this.floatMessage(
      `+${reward} монет`,
      this.player.x,
      this.player.y + ui.floatMessageYOffset * 2,
      ui.catchStarColor,
    );
    sfx.victory();
  }

  private movePlayer(seconds: number): void {
    const left =
      this.cursors.left.isDown || this.wasd.left.isDown || touchInput.left;
    const right =
      this.cursors.right.isDown || this.wasd.right.isDown || touchInput.right;
    const direction = Number(right) - Number(left);
    if (direction !== 0) {
      this.pointerTargetX = null;
      this.player.x += direction * player.speed * seconds;
    } else if (this.pointerTargetX !== null) {
      const t = Math.min(1, player.mouseLerpSpeed * seconds);
      this.player.x += (this.pointerTargetX - this.player.x) * t;
    }
    this.player.x = this.clampPlayer(this.player.x);
  }

  private moveItems(fallSpeed: number, seconds: number): void {
    const magnetActive = this.magnetMsLeft > 0;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const fallingItem = this.items[i];
      const { sprite, kind } = fallingItem;
      sprite.y += fallSpeed * seconds;
      if (fallingItem.vx !== 0) {
        const next = reflectX(
          sprite.x + fallingItem.vx * seconds,
          this.scale.width,
          this.spawnMargin,
        );
        sprite.x = next.x;
        fallingItem.vx *= next.direction;
      }
      if (magnetActive && kind === "food") {
        const step = item.magnetPullSpeed * seconds;
        sprite.x += Phaser.Math.Clamp(this.player.x - sprite.x, -step, step);
      }
      const { x, y } = sprite;
      if (
        Phaser.Math.Distance.Between(this.player.x, this.player.y, x, y) <=
        itemCollisionRadius
      ) {
        this.removeItem(i);
        this.onCatch(fallingItem);
        if (this.gameOver) return;
      } else if (y > this.scale.height + item.despawnYOffset) {
        this.removeItem(i);
        if (kind === "food") {
          this.missFood();
          // endGame() clears the item list, so stop iterating the old array.
          if (this.gameOver) return;
        }
      }
    }
  }

  private removeItem(index: number): void {
    const [entry] = this.items.splice(index, 1);
    entry.sprite.destroy();
  }

  private clearItems(): void {
    for (const entry of this.items) entry.sprite.destroy();
    this.items.length = 0;
  }

  private get spawnMargin(): number {
    return Math.min(item.spawnXMargin, this.scale.width / 2);
  }

  private fallTimeMs(distance: number): number {
    const speed = this.effectiveFallSpeed(this.fallSpeed);
    const slowDistance = (speed * this.slowdownMsLeft) / 1000;
    return distance <= slowDistance
      ? (distance / speed) * 1000
      : this.slowdownMsLeft +
          ((distance - slowDistance) / this.fallSpeed) * 1000;
  }

  private laneCandidates(min: number, max: number): number[] {
    // Include the player's position and the edges, then try evenly spaced lanes.
    return [
      Phaser.Math.Clamp(this.player.x, min, max),
      ...Array.from({ length: 17 }, (_, i) =>
        Phaser.Math.Linear(min, max, i / 16),
      ),
    ];
  }

  private hasEscapeLane(
    blocked: readonly Lane[],
    fromMs: number,
    toMs: number,
    extra?: HazardPosition,
  ): boolean {
    const reach =
      (player.speed * Math.max(0, fromMs - item.spawnFairness.reactionTimeMs)) /
      1000;
    const min = this.clampPlayer(this.player.x - reach);
    const max = this.clampPlayer(this.player.x + reach);
    const window = { blocked, fromMs, toMs };
    return this.laneCandidates(min, max).some((x) =>
      this.hasClearRoute(x, fromMs, window, extra, toMs),
    );
  }

  private hasClearRoute(
    x: number,
    arrivalMs: number,
    window?: AttackWindow | null,
    extra?: HazardPosition,
    untilMs = arrivalMs,
  ): boolean {
    const reaction = item.spawnFairness.reactionTimeMs;
    const startX = this.player.x;
    const position = (time: number) =>
      Phaser.Math.Linear(
        startX,
        x,
        Phaser.Math.Clamp(
          (time - reaction) / Math.max(1, arrivalMs - reaction),
          0,
          1,
        ),
      );
    const overlapsRoute = (lane: Lane, from: number, to: number) => {
      const a = position(from);
      const b = position(to);
      return Math.min(a, b) <= lane.right && Math.max(a, b) >= lane.left;
    };
    if (
      window &&
      window.fromMs <= untilMs &&
      window.blocked.some((lane) =>
        overlapsRoute(lane, window.fromMs, Math.min(untilMs, window.toMs)),
      )
    )
      return false;

    const avoids = (hazard: HazardPosition) => {
      const distance = this.player.y - hazard.y;
      const from = Math.max(0, this.fallTimeMs(distance - itemCollisionRadius));
      const to = Math.min(
        untilMs,
        this.fallTimeMs(distance + itemCollisionRadius),
      );
      if (from > to) return true;
      const middle = hazard.x + (hazard.vx * (from + to)) / 2000;
      const center =
        hazard.vx === 0
          ? middle
          : reflectX(middle, this.scale.width, this.spawnMargin).x;
      const radius =
        itemCollisionRadius + (Math.abs(hazard.vx) * (to - from)) / 2000;
      return !overlapsRoute(
        { left: center - radius, right: center + radius },
        from,
        to,
      );
    };
    return (
      (!extra || avoids(extra)) &&
      this.items.every(
        ({ kind, sprite, vx }) =>
          !isHazard(kind) || avoids({ x: sprite.x, y: sprite.y, vx }),
      )
    );
  }

  private spawnItem(): void {
    const { width } = this.scale;
    const margin = this.spawnMargin;
    const order = this.fight?.orderedFood;
    const guaranteed =
      !!order && this.dropsWithoutOrderFood >= encounters.orderDropLimit - 1;
    const coin =
      !guaranteed &&
      this.elapsed >= this.nextCoinAt &&
      !this.items.some((entry) => entry.kind === "coin") &&
      Math.random() < drops.coin.chance;
    let drop = guaranteed
      ? foodDrop(order)
      : coin
        ? { kind: "coin" as const, texture: "coin" }
        : pickItem(this.phase, Math.random());
    const vx =
      this.phase === 3 && !guaranteed
        ? Phaser.Math.Between(-item.phase3DriftSpeed, item.phase3DriftSpeed)
        : 0;
    const reachableX = (rng: number) =>
      pickReachableSpawnX({
        playerX: this.player.x,
        playerY: this.player.y,
        playerSpeed: player.speed,
        fallSpeed: this.fallSpeed,
        width,
        margin,
        spawnY: item.spawnY,
        fairness: item.spawnFairness,
        rng,
      });
    const window = this.fight?.attackWindow;
    let x: number;
    if (guaranteed) {
      const arrivalMs = this.fallTimeMs(this.player.y - item.spawnY);
      const min = reachableX(0);
      const max = reachableX(1);
      const candidates = this.laneCandidates(min, max);
      x =
        candidates.find((target) =>
          this.hasClearRoute(target, arrivalMs, window),
        ) ?? reachableX(0.5);
    } else if (isHazard(drop.kind)) {
      x = Phaser.Math.FloatBetween(margin, width - margin);
      const hazard = { x, y: item.spawnY, vx };
      const blaster = this.fight?.blasterLanding;
      if (
        (window &&
          !this.hasEscapeLane(
            window.blocked,
            window.fromMs,
            window.toMs,
            hazard,
          )) ||
        (blaster &&
          !this.hasClearRoute(blaster.x, blaster.travelMs, window, hazard))
      ) {
        drop = foodDrop();
        x = reachableX(Math.random());
      }
    } else {
      x = reachableX(Math.random());
    }

    if (drop.kind === "coin")
      this.nextCoinAt = this.elapsed + drops.coin.cooldownSeconds;
    if (order)
      this.dropsWithoutOrderFood =
        drop.kind === "food" && drop.food === order
          ? 0
          : this.dropsWithoutOrderFood + 1;
    const sprite = this.add
      .image(x, item.spawnY, drop.texture)
      .setDisplaySize(item.displaySize, item.displaySize);
    this.items.push({ ...drop, sprite, vx });
  }

  private onCatch(caught: FallingItem): void {
    const { kind } = caught;
    const messageY = this.player.y + ui.floatMessageYOffset;
    if (kind === "coin") {
      this.hud.setCoins(earnCoins(drops.coin.reward));
      this.floatMessage(
        `+${drops.coin.reward} монета`,
        this.player.x,
        messageY,
        ui.catchStarColor,
      );
      sfx.star();
      return;
    }
    if (kind === "food" || kind === "star") {
      if (kind === "food") {
        this.fight?.catchFood(caught.food);
        const previous = this.comboMultiplier;
        this.combo += 1;
        this.comboMultiplier = Math.min(
          1 + Math.floor(this.combo / combo.catchesPerStep),
          combo.maxMultiplier,
        );
        if (this.comboMultiplier > previous) {
          if (!this.comboLessonShown) {
            this.comboLessonShown = true;
            this.floatMessage(
              combo.lessonText,
              this.scale.width / 2,
              this.scale.height * combo.lessonYRatio,
              ui.comboLessonColor,
              ui.comboLessonDurationMs,
            );
          }
          this.showComboUpgrade();
        }
      }
      const gained =
        kind === "food"
          ? scoring.foodScore * this.comboMultiplier
          : scoring.starScore;
      this.score += gained;
      this.updateScoreHud();
      this.floatMessage(
        kind === "food" ? `+${gained}` : ui.catchStarMessage,
        this.player.x,
        messageY,
        kind === "food" ? ui.catchFoodColor : ui.catchStarColor,
      );
      this.bouncePlayer();
      if (kind === "food") sfx.catch(this.comboMultiplier);
      else sfx.star();
      return;
    }
    if (kind === "bomb" || kind === "garbage") {
      this.takeHit(
        kind,
        kind === "bomb" ? scoring.bombDamage : scoring.garbageDamage,
        kind === "bomb" ? "falling_bomb" : "falling_garbage",
      );
      return;
    }

    let message: string;
    if (kind === "magnet") {
      this.magnetMsLeft = item.magnetDurationMs;
      message = ui.magnetMessage;
    } else if (kind === "slowdown") {
      this.slowdownMsLeft = item.slowdownDurationMs;
      message = ui.powerUps.slowdownMessage;
    } else {
      this.shieldActive = true;
      message = ui.shieldMessage;
    }
    this.updateBuffHud();
    this.updatePowerUpAuras();
    this.floatMessage(
      message,
      this.player.x,
      messageY,
      ui.catchStarColor,
      ui.floatPowerUpDurationMs,
    );
    sfx.powerUp();
  }

  private takeHit(
    kind: HazardKind,
    amount: number,
    source: DamageSource,
  ): boolean {
    if (this.shieldActive) {
      this.shieldActive = false;
      this.updateBuffHud();
      this.updatePowerUpAuras();
      this.floatMessage(
        ui.shieldBlockMessage,
        this.player.x,
        this.player.y + ui.floatMessageYOffset,
        ui.catchStarColor,
        ui.floatPowerUpDurationMs,
      );
    } else {
      const livesBefore = this.lives;
      this.breakCombo();
      this.lives = Math.max(0, this.lives - amount);
      this.lastDamageSource = source;
      track("damage_taken", {
        source,
        amount,
        lives_before: livesBefore,
        lives_after: this.lives,
        phase: this.phase,
        encounter_active: this.fight !== null,
      });
      this.hud.setLives(this.lives);
      this.flashRed();
      this.floatMessage(
        kind === "bomb" ? ui.bombMessage : ui.garbageMessage,
        this.player.x,
        this.player.y + ui.floatMessageYOffset,
        ui.damageColor,
      );
    }
    sfx.damage();
    if (this.lives === 0) this.endGame();
    return !this.gameOver;
  }

  private breakCombo(): void {
    this.fight?.breakCombo();
    if (this.combo === 0) return;
    this.combo = 0;
    this.comboMultiplier = 1;
    this.updateScoreHud();
    this.floatMessage(
      ui.comboBreakMessage,
      this.player.x,
      this.player.y + ui.floatMessageYOffset,
      ui.damageColor,
    );
    sfx.comboLost();
  }

  private missFood(): void {
    this.breakCombo();
    const damage = scoring.missedFoodDamage;
    if (damage <= 0) return;
    const livesBefore = this.lives;
    this.lives = Math.max(0, this.lives - damage);
    this.lastDamageSource = "missed_food";
    track("damage_taken", {
      source: "missed_food",
      amount: damage,
      lives_before: livesBefore,
      lives_after: this.lives,
      phase: this.phase,
      encounter_active: this.fight !== null,
    });
    this.hud.setLives(this.lives);
    this.flashRed();
    this.floatMessage(
      ui.missedMessage,
      this.player.x,
      this.player.y + ui.floatMessageYOffset,
      ui.damageColor,
    );
    sfx.damage();
    if (this.lives === 0) this.endGame();
  }

  private endGame(): void {
    if (this.gameOver) return;
    this.gameOver = true;
    this.pointerTargetX = null;
    const fight = this.fight;
    if (fight) {
      track("encounter_finished", {
        encounter_index: this.encountersStarted,
        boss_id: fight.profile.texture,
        goal_kind: fight.goalKind,
        result: "player_died",
      });
    }
    this.clearItems();
    this.clearEncounter();
    this.clearFeedback();
    this.hud.root.inert = true;
    sfx.gameOver();

    const isRecord = this.score > this.best;
    if (isRecord) {
      this.best = this.score;
      this.saveBest();
      this.updateScoreHud();
    }
    const outcome = this.gameWon
      ? "victory"
      : this.phase < 3
        ? "defeat"
        : "unfinished";
    track("run_ended", {
      phase: this.phase,
      score: this.score,
      elapsed_seconds: Math.round(this.elapsed),
      cause: this.lastDamageSource ?? "unknown",
      outcome,
    });
    endRun();
    showDialog(
      "Hungry Cat",
      isRecord ? "Новый рекорд!" : "Поражение",
      `Очки: ${this.score} · Рекорд: ${this.best}. Клавиша R: заново.`,
      "Заново",
    );
  }

  private updateScoreHud(): void {
    this.hud.setScore(this.score, this.best, this.comboMultiplier);
  }

  private updateHud(): void {
    this.updateScoreHud();
    this.hud.setLives(this.lives);
    this.updateBuffHud();
  }

  private updateBuffHud(): void {
    this.hud.setBuff("shield", this.shieldActive ? 1000 : 0);
    this.hud.setBuff("magnet", this.magnetMsLeft);
    this.hud.setBuff("slowdown", this.slowdownMsLeft);
  }

  private updatePowerUpAuras(): void {
    const { magnetAura } = ui.powerUps;
    const { x, y } = this.player;
    this.magnetAura.setVisible(this.magnetMsLeft > 0);
    if (this.magnetMsLeft > 0) {
      const pulse =
        (Math.sin((this.elapsed * 1000) / magnetAura.pulseMs) + 1) / 2;
      this.magnetAura
        .setPosition(x, y)
        .setScale(1 + pulse * magnetAura.pulseScale)
        .setAlpha(magnetAura.alpha + pulse * magnetAura.pulseAlpha);
    }
    this.shieldAura.setPosition(x, y).setVisible(this.shieldActive);
    this.shieldOutline.setPosition(x, y).setVisible(this.shieldActive);
  }

  private bossArena() {
    return {
      width: this.scale.width,
      height: this.scale.height,
      playerY: this.player.y,
      hudBottom: this.hud.bottom,
    };
  }

  private layoutFight(force = false): void {
    if (!this.fight) return;
    const arena = this.bossArena();
    if (force || arena.hudBottom !== this.fightHudBottom) {
      this.fightHudBottom = arena.hudBottom;
      this.fight.layout(arena);
    }
  }

  private clampPlayer(x: number): number {
    return Phaser.Math.Clamp(
      x,
      player.halfWidth,
      Math.max(player.halfWidth, this.scale.width - player.halfWidth),
    );
  }

  private layoutScene(): void {
    const { width, height } = this.scale;
    this.background
      .setDisplaySize(width, height)
      .setPosition(width / 2, height / 2);
    const lane =
      (this.player.x - player.halfWidth) /
      Math.max(1, this.layoutWidth - player.halfWidth * 2);
    const x = this.fight
      ? player.halfWidth + lane * (width - player.halfWidth * 2)
      : this.player.x;
    this.player.setPosition(this.clampPlayer(x), height - player.yFromBottom);
    this.layoutWidth = width;
    this.pointerTargetX = null;
    this.updatePowerUpAuras();
    const touch =
      this.isTouchDevice || (width <= 768 && window.innerWidth <= 768);
    const hint = touch
      ? "Стрелки: движение · Ⅱ: пауза · ♪: звук"
      : width < 520
        ? "← → / A D · мышь · Esc · M"
        : "← → / A D или мышь: движение · Esc: пауза · M: звук";
    this.controlsHint
      .setText(hint)
      .setFontSize(touch || width < 520 ? 12 : 14)
      .setPosition(width / 2, height - ui.controlsYFromBottom);
    this.fitTextToWidth(this.controlsHint);
    if (this.phaseWarning) {
      this.phaseWarning.setPosition(
        width / 2,
        height / 2 + ui.phaseWarningYOffset,
      );
      this.fitTextToWidth(this.phaseWarning);
    }
    for (const { sprite } of this.items)
      sprite.x = Phaser.Math.Clamp(
        sprite.x,
        this.spawnMargin,
        width - this.spawnMargin,
      );
    this.layoutFight(true);
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.gameOver || this.paused || this.transitioning || document.hidden)
      return;
    if (!pointer.wasTouch) this.pointerTargetX = pointer.x;
  }

  private loadBest(): number {
    try {
      return Number(window.localStorage.getItem(bestKey)) || 0;
    } catch {
      return 0;
    }
  }

  private saveBest(): void {
    try {
      window.localStorage.setItem(bestKey, String(this.best));
    } catch {
      /* Storage can be disabled. */
    }
  }

  private banner(
    text: string,
    fontSize: string,
    color: string,
    offset: number,
  ): Phaser.GameObjects.Text {
    const label = this.add
      .text(this.scale.width / 2, this.scale.height / 2 + offset, text, {
        fontFamily: ui.fontFamily,
        fontStyle: "bold",
        fontSize,
        color,
        stroke: "#231b2c",
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setDepth(15);
    this.fitTextToWidth(label);
    return this.trackFeedback(label);
  }

  private trackFeedback<T extends Phaser.GameObjects.GameObject>(object: T): T {
    this.feedback.add(object);
    object.once("destroy", () => this.feedback.delete(object));
    return object;
  }

  private clearFeedback(): void {
    for (const object of this.feedback) {
      this.tweens.killTweensOf(object);
      object.destroy();
    }
    this.phaseWarning = null;
    this.cameras.main.flashEffect.reset();
    this.tweens.killTweensOf(this.player);
    this.player.setDisplaySize(player.displaySize, player.displaySize);
  }

  private fitTextToWidth(text: Phaser.GameObjects.Text): void {
    text.setScale(
      Math.min(1, Math.max(1, this.scale.width - 24) / Math.max(1, text.width)),
    );
  }

  private bouncePlayer(): void {
    const base = player.displaySize / this.player.width;
    this.tweens.killTweensOf(this.player);
    this.player.setScale(base * ui.bounceScale);
    this.tweens.add({
      targets: this.player,
      scale: base,
      duration: ui.bounceDurationMs,
      ease: "Back.out",
    });
  }

  private showComboUpgrade(): void {
    const { width, height } = this.scale;
    const centerY = height * combo.upgradeYRatio;
    const label = this.banner(
      `${combo.levelUpText} x${this.comboMultiplier}`,
      ui.comboLevelFontSize,
      ui.comboLessonColor,
      centerY - height / 2,
    );
    const flashColor = Phaser.Display.Color.IntegerToRGB(combo.effectColor);
    this.cameras.main.flash(
      combo.effectDurationMs,
      flashColor.r,
      flashColor.g,
      flashColor.b,
    );
    this.tweens.add({
      targets: label,
      scale: label.scale * combo.popScale,
      alpha: 0,
      y: label.y - combo.popLiftPx,
      duration: combo.effectDurationMs,
      ease: "Cubic.easeOut",
      onComplete: () => label.destroy(),
    });
    for (let i = 0; i < combo.particleCount; i++) {
      const angle = (Math.PI * 2 * i) / combo.particleCount;
      const particle = this.trackFeedback(
        this.add
          .circle(width / 2, centerY, combo.particleRadius, combo.effectColor)
          .setDepth(11),
      );
      this.tweens.add({
        targets: particle,
        x: particle.x + Math.cos(angle) * combo.particleSpeed,
        y: particle.y + Math.sin(angle) * combo.particleSpeed,
        alpha: 0,
        scale: 0.2,
        duration: combo.effectDurationMs,
        onComplete: () => particle.destroy(),
      });
    }
  }

  private flashRed(): void {
    const flash = this.trackFeedback(
      this.add
        .rectangle(
          0,
          0,
          this.scale.width,
          this.scale.height,
          ui.flashColor,
          ui.flashAlpha,
        )
        .setOrigin(0)
        .setDepth(10),
    );
    this.tweens.add({
      targets: flash,
      alpha: 0,
      duration: ui.flashDurationMs,
      onComplete: () => flash.destroy(),
    });
  }

  private floatMessage(
    text: string,
    x: number,
    y: number,
    color: string,
    durationMs: number = ui.floatMessageDurationMs,
  ): void {
    const label = this.trackFeedback(
      this.add
        .text(x, y, text, {
          fontFamily: ui.fontFamily,
          fontSize: ui.floatMessageFontSize,
          color,
          stroke: "#231b2c",
          strokeThickness: 4,
        })
        .setOrigin(0.5)
        .setDepth(6),
    );
    this.tweens.add({
      targets: label,
      y: y - ui.floatMessageLift,
      alpha: 0,
      duration: durationMs,
      onComplete: () => label.destroy(),
    });
  }
}
