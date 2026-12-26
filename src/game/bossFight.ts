import Phaser from "phaser";
import {
  GAME_CONFIG,
  type AttackPattern,
  type BossProfile,
} from "./gameConfig";
import { FOOD_NAMES, pickReachableSpawnX } from "./items";
import { sfx } from "./sounds";
import type { FoodKey, HazardKind } from "./types";

const rules = GAME_CONFIG.encounters;
const playerRules = GAME_CONFIG.player;
const clamp = Phaser.Math.Clamp;
const lerp = Phaser.Math.Linear;
const DROP_PROBES = 16;

interface Arena {
  width: number;
  height: number;
  playerY: number;
  hudBottom: number;
}
interface PlayerPosition {
  x: number;
  y: number;
}
interface LaneBounds {
  left: number;
  right: number;
}
interface AttackWindow {
  blocked: readonly LaneBounds[];
  fromMs: number;
  toMs: number;
}
interface AttackPath {
  fromLane: number;
  lane: number;
  kind: HazardKind;
}
interface Throw {
  path: AttackPath;
  sprite: Phaser.GameObjects.Image;
}
interface Salvo {
  paths: AttackPath[];
  launchAt: number;
  throws: Throw[] | null;
}
interface Drop {
  lane: number;
  spawnedAt: number;
  sprite: Phaser.GameObjects.Image;
}
interface Shot {
  lane: number;
  firedAt: number;
  sprite: Phaser.GameObjects.Image;
}

type Goal =
  | { kind: "blaster"; hp: number; maxHp: number }
  | { kind: "combo"; count: number; target: number }
  | { kind: "order"; food: FoodKey; count: number; target: number };

export interface FightEvents {
  damage(kind: HazardKind, amount: number): boolean; // true if the player survived
  canAttack(
    blocked: readonly LaneBounds[],
    fromMs: number,
    toMs: number,
  ): boolean;
  canDrop(x: number, travelMs: number): boolean;
}

export class BossFight {
  private clock = 0;
  private goal: Goal;
  private boss: Phaser.GameObjects.Image;
  private signal: Phaser.GameObjects.Graphics;
  private salvo: Salvo | null = null;
  private nextWarningAt: number = rules.introMs;
  private lastPattern: AttackPattern | null = null;
  private edgeLane: number;
  private needsAttackCheck = false;
  private drop: Drop | null = null;
  private nextDropAt: number = rules.firstDropWaitMs;
  private firingUntil = 0;
  private nextShotAt = 0;
  private shots: Shot[] = [];

  constructor(
    private scene: Phaser.Scene,
    private arena: Arena,
    readonly profile: BossProfile,
    private events: FightEvents,
  ) {
    switch (Phaser.Math.Between(0, 2)) {
      case 0: {
        const hp = Phaser.Math.Between(rules.hp[0], rules.hp[1]);
        this.goal = { kind: "blaster", hp, maxHp: hp };
        break;
      }
      case 1:
        this.goal = { kind: "combo", count: 0, target: rules.comboTarget };
        break;
      default: {
        const foods: readonly FoodKey[] = GAME_CONFIG.drops.foodTextures;
        this.goal = {
          kind: "order",
          food: foods[Phaser.Math.Between(0, foods.length - 1)],
          count: 0,
          target: Phaser.Math.Between(
            rules.orderTarget[0],
            rules.orderTarget[1],
          ),
        };
      }
    }
    this.edgeLane = Phaser.Math.Between(0, 1);
    this.boss = scene.add.image(0, 0, profile.texture).setDepth(2);
    this.signal = scene.add.graphics().setDepth(3);
    this.layout(arena);
  }

  get goalLabel(): string {
    const goal = this.goal;
    switch (goal.kind) {
      case "blaster":
        return `Бластер · HP ${goal.hp}/${goal.maxHp}`;
      case "combo":
        return `Комбо: ${goal.count}/${goal.target}`;
      case "order":
        return `${FOOD_NAMES[goal.food]}: ${goal.count}/${goal.target}`;
    }
  }

  get goalKind(): Goal["kind"] {
    return this.goal.kind;
  }

  get goalTarget(): number {
    const goal = this.goal;
    return goal.kind === "blaster" ? goal.maxHp : goal.target;
  }

  get won(): boolean {
    return this.goal.kind === "blaster"
      ? this.goal.hp === 0
      : this.goal.count === this.goal.target;
  }
  get firingMsLeft(): number {
    return Math.max(0, this.firingUntil - this.clock);
  }
  get orderedFood(): FoodKey | null {
    return this.goal.kind === "order" ? this.goal.food : null;
  }
  get blasterLanding(): { x: number; travelMs: number } | null {
    if (!this.drop) return null;
    const travelMs = this.drop.spawnedAt + rules.dropTravelMs - this.clock;
    const tailMs =
      ((rules.dropRadius + playerRules.halfWidth) * rules.dropTravelMs) /
      (this.arena.playerY - this.dropY);
    return travelMs < -tailMs
      ? null
      : { x: this.fromLane(this.drop.lane), travelMs: Math.max(0, travelMs) };
  }

  /** Projectiles' collision bands for player centers, at offsets from the current frame. */
  get attackWindow(): AttackWindow | null {
    if (!this.salvo) return null;
    const { paths, throws, launchAt } = this.salvo;
    return this.projectAttack(
      throws ? throws.map((hazard) => hazard.path) : paths,
      launchAt,
    );
  }

  catchFood(food: FoodKey): void {
    if (this.won) return;
    if (
      this.goal.kind === "combo" ||
      (this.goal.kind === "order" && this.goal.food === food)
    ) {
      this.goal.count++;
    }
  }

  breakCombo(): void {
    if (this.goal.kind === "combo" && !this.won) this.goal.count = 0;
  }

  update(delta: number, player: PlayerPosition): void {
    const previousClock = this.clock;
    this.clock += delta;
    if (this.needsAttackCheck) {
      this.needsAttackCheck = false;
      const window = this.attackWindow;
      if (window && (!this.isOpen(window) || !this.dropIsClear(window)))
        this.clearAttack();
    }
    // Damage always resolves before any victory can be settled by the scene.
    if (!this.updateAttack(previousClock, player) || this.won) return;
    if (this.goal.kind === "blaster")
      this.updateBlaster(previousClock, player, this.goal);
    // Let an overdue pickup claim a safe lane before starting another salvo.
    const waitingForBlaster =
      this.goal.kind === "blaster" &&
      !this.drop &&
      this.clock >= this.nextDropAt;
    if (
      !this.won &&
      !this.salvo &&
      !waitingForBlaster &&
      this.clock >= this.nextWarningAt
    )
      this.warnAttack(player.x);
  }

  layout(arena: Arena): void {
    this.needsAttackCheck ||=
      this.salvo !== null &&
      (arena.width !== this.arena.width ||
        arena.playerY !== this.arena.playerY ||
        arena.hudBottom !== this.arena.hudBottom);
    this.arena = arena;
    const width = Math.max(
      1,
      Math.min(
        rules.bossMaxWidth,
        arena.width * rules.bossArenaWidthRatio,
        (arena.playerY - arena.hudBottom) * rules.bossRunwayWidthRatio,
      ),
    );
    const height = width / rules.bossAspectRatio;
    this.boss
      .setPosition(arena.width / 2, arena.hudBottom + rules.topGap + height / 2)
      .setDisplaySize(width, height);
    this.drawWarning();
    if (this.salvo?.throws) {
      for (const hazard of this.salvo.throws)
        this.positionThrow(hazard, this.salvo.launchAt);
    }
    for (const shot of this.shots) this.positionShot(shot);
    if (this.drop) this.positionDrop(this.drop);
  }

  destroy(): void {
    this.boss.destroy();
    this.clearAttack();
    this.signal.destroy();
    for (const shot of this.shots) shot.sprite.destroy();
    this.shots.length = 0;
    this.removeDrop();
    this.firingUntil = 0;
  }

  private get minX(): number {
    return Math.min(playerRules.halfWidth, this.arena.width / 2);
  }
  private get maxX(): number {
    return this.arena.width - this.minX;
  }
  private get launchY(): number {
    return Math.min(
      this.arena.playerY - 1,
      this.boss.y + this.boss.displayHeight * 0.22,
    );
  }
  private get dropY(): number {
    return Math.min(
      this.arena.playerY - 1,
      this.arena.hudBottom + rules.topGap,
    );
  }
  private get hitRadius(): number {
    return playerRules.halfWidth + rules.hazardRadius;
  }

  private toLane(x: number): number {
    return clamp((x - this.minX) / Math.max(1, this.maxX - this.minX), 0, 1);
  }
  private fromLane(lane: number): number {
    return lerp(this.minX, this.maxX, lane);
  }

  private pathsFor(pattern: AttackPattern, playerX: number): AttackPath[] {
    switch (pattern) {
      case "aimed":
        return [{ fromLane: 0.5, lane: this.toLane(playerX), kind: "garbage" }];
      case "edges":
        return [{ fromLane: 0.5, lane: this.edgeLane, kind: "bomb" }];
      case "double":
        return [0, 1].map((lane) => ({ fromLane: 0.5, lane, kind: "garbage" }));
      case "diagonal": {
        const side = playerX < this.boss.x ? -1 : 1;
        return [
          {
            fromLane: (1 - side) / 2,
            lane: 0.5 + side * rules.alternateOffsetRatio,
            kind: "bomb",
          },
        ];
      }
    }
  }

  private warnAttack(playerX: number): void {
    const patterns = [...new Set(this.profile.attacks)].filter(
      (pattern) => pattern !== this.lastPattern,
    );
    const start = Phaser.Math.Between(0, Math.max(0, patterns.length - 1));
    const choices = [...patterns.slice(start), ...patterns.slice(0, start)];
    if (this.lastPattern) choices.push(this.lastPattern);
    for (const pattern of choices) {
      const paths = this.pathsFor(pattern, playerX);
      const launchAt = this.clock + rules.warningMs;
      const window = this.projectAttack(paths, launchAt);
      if (!window || !this.dropIsClear(window) || !this.isOpen(window))
        continue;
      this.salvo = { paths, launchAt, throws: null };
      this.lastPattern = pattern;
      if (pattern === "edges") this.edgeLane = 1 - this.edgeLane;
      this.nextWarningAt = this.clock + rules.attackIntervalMs;
      this.drawWarning();
      return;
    }
  }

  private projectAttack(
    paths: AttackPath[],
    launchAt: number,
  ): AttackWindow | null {
    const hitBandMs =
      (this.hitRadius * rules.throwTravelMs) /
      (this.arena.playerY - this.launchY);
    const impactAt = launchAt + rules.throwTravelMs;
    const fromMs = Math.max(
      0,
      Math.max(launchAt, impactAt - hitBandMs) - this.clock,
    );
    const toMs = impactAt + Math.min(hitBandMs, rules.throwTailMs) - this.clock;
    return paths.length === 0 || toMs < 0
      ? null
      : {
          fromMs,
          toMs,
          blocked: paths.map(({ lane }) => this.unsafeLane(lane)),
        };
  }

  private unsafeLane(lane: number): LaneBounds {
    const x = this.fromLane(lane);
    return { left: x - this.hitRadius, right: x + this.hitRadius };
  }

  private isOpen({ blocked, fromMs, toMs }: AttackWindow): boolean {
    let edge = this.minX;
    let gap = false;
    for (const { left, right } of [...blocked].sort(
      (a, b) => a.left - b.left,
    )) {
      if (left > edge) gap = true;
      edge = Math.max(edge, right);
    }
    return (
      (gap || edge < this.maxX) && this.events.canAttack(blocked, fromMs, toMs)
    );
  }

  private dropIsClear({ blocked }: AttackWindow): boolean {
    if (!this.drop) return true;
    const x = this.fromLane(this.drop.lane);
    return this.isDropXClear(x, blocked);
  }

  private isDropXClear(x: number, blocked: readonly LaneBounds[]): boolean {
    const padding = Math.max(0, rules.laneClearance - this.hitRadius);
    return blocked.every(
      ({ left, right }) => x < left - padding || x > right + padding,
    );
  }

  private updateAttack(previousClock: number, player: PlayerPosition): boolean {
    const salvo = this.salvo;
    if (!salvo) return true;
    if (!salvo.throws) {
      if (this.clock < salvo.launchAt) return true;
      salvo.throws = salvo.paths.map((path) => {
        const texture =
          path.kind === "bomb"
            ? GAME_CONFIG.drops.bombTexture
            : GAME_CONFIG.drops.garbageTexture;
        return {
          path,
          sprite: this.scene.add
            .image(0, 0, texture)
            .setDisplaySize(rules.hazardSize, rules.hazardSize)
            .setDepth(4),
        };
      });
      this.drawWarning();
    }
    const from = Math.max(previousClock, salvo.launchAt);
    const end = salvo.launchAt + rules.throwTravelMs + rules.throwTailMs;
    for (let i = salvo.throws.length - 1; i >= 0; i--) {
      const hazard = salvo.throws[i];
      this.positionThrow(hazard, salvo.launchAt);
      const hit =
        from <= end &&
        this.crossesPlayer(
          hazard.path.lane,
          this.throwY(from, salvo.launchAt),
          this.throwY(Math.min(this.clock, end), salvo.launchAt),
          player,
          this.hitRadius,
        );
      if (hit || this.clock >= end) {
        hazard.sprite.destroy();
        salvo.throws.splice(i, 1);
        if (hit) {
          const { kind } = hazard.path;
          this.drawWarning();
          if (
            !this.events.damage(
              kind,
              kind === "bomb" ? rules.bombDamage : rules.garbageDamage,
            )
          )
            return false;
        }
      }
    }
    if (salvo.throws.length === 0) this.clearAttack();
    return true;
  }

  private clearAttack(): void {
    if (this.salvo?.throws)
      for (const hazard of this.salvo.throws) hazard.sprite.destroy();
    this.salvo = null;
    this.drawWarning();
  }

  private updateBlaster(
    previousClock: number,
    player: PlayerPosition,
    goal: Extract<Goal, { kind: "blaster" }>,
  ): void {
    if (this.drop) {
      this.positionDrop(this.drop);
      if (
        this.crossesPlayer(
          this.drop.lane,
          this.blasterY(previousClock, this.drop.spawnedAt),
          this.drop.sprite.y,
          player,
          rules.dropRadius + playerRules.halfWidth,
        )
      ) {
        this.removeDrop();
        this.nextShotAt = this.clock;
        this.firingUntil = this.clock + rules.firingMs;
        this.nextDropAt = this.firingUntil + rules.firedDropWaitMs;
        sfx.powerUp();
      } else if (this.drop.sprite.y > this.arena.height + rules.dropSize / 2) {
        this.removeDrop();
        this.nextDropAt = this.clock + rules.missedDropWaitMs;
      }
    }
    if (!this.drop && this.clock >= this.nextDropAt) this.tryDrop(player);

    while (
      this.nextShotAt < this.firingUntil &&
      this.nextShotAt <= this.clock
    ) {
      const sprite = this.scene.add
        .image(0, 0, "bullet")
        .setDisplaySize(rules.shotSize, rules.shotSize)
        .setDepth(4);
      this.shots.push({
        lane: this.toLane(player.x),
        firedAt: this.nextShotAt,
        sprite,
      });
      this.nextShotAt += rules.shotIntervalMs;
      sfx.arcadeShot();
    }
    for (let i = 0; i < this.shots.length; i++) {
      const shot = this.shots[i];
      if (this.clock - shot.firedAt < rules.shotTravelMs) {
        this.positionShot(shot);
        continue;
      }
      shot.sprite.destroy();
      this.shots.splice(i--, 1);
      goal.hp = Math.max(0, goal.hp - rules.shotDamage);
      if (this.won) break;
    }
  }

  private tryDrop(player: PlayerPosition): void {
    const spawnY = this.dropY;
    const params = {
      playerX: player.x,
      playerY: player.y,
      playerSpeed: playerRules.speed,
      fallSpeed: (player.y - spawnY) / (rules.dropTravelMs / 1000),
      width: this.arena.width,
      spawnY,
      margin: this.minX,
      fairness: GAME_CONFIG.item.spawnFairness,
    };
    const min = pickReachableSpawnX({ ...params, rng: 0 });
    const max = pickReachableSpawnX({ ...params, rng: 1 });
    const blocked = this.attackWindow?.blocked ?? [];
    const offset = Math.random();
    const candidates = [];
    for (let i = 0; i < DROP_PROBES; i++)
      candidates.push(lerp(min, max, (offset + i / DROP_PROBES) % 1));
    candidates.push(clamp(player.x, min, max), min, max);
    const x = candidates.find(
      (x) =>
        this.isDropXClear(x, blocked) &&
        this.events.canDrop(x, rules.dropTravelMs),
    );
    if (x === undefined) return;
    const sprite = this.scene.add
      .image(x, spawnY, "blaster")
      .setDisplaySize(rules.dropSize, rules.dropSize)
      .setDepth(5);
    this.drop = { sprite, lane: this.toLane(x), spawnedAt: this.clock };
  }

  private get alignmentProgress(): number {
    return clamp(
      1 - this.hitRadius / (this.arena.playerY - this.launchY),
      0,
      rules.alignByProgress,
    );
  }

  private drawWarning(): void {
    this.signal.clear();
    if (!this.salvo) return;
    const paths =
      this.salvo.throws?.map((hazard) => hazard.path) ?? this.salvo.paths;
    const y = this.arena.playerY;
    for (const path of paths) {
      const x = this.fromLane(path.lane);
      const { left, right } = this.unsafeLane(path.lane);
      const bandY = y - this.hitRadius;
      const bandHeight = Math.min(
        this.arena.height - bandY,
        this.hitRadius * 2,
      );
      this.signal
        .fillStyle(0xc34136, 0.35)
        .fillRect(left, bandY, right - left, bandHeight);
      this.signal
        .lineStyle(2, 0xffdf87, 0.9)
        .strokeRect(left, bandY, right - left, bandHeight);
      if (this.salvo.throws) continue;
      const corner = lerp(this.launchY, y, this.alignmentProgress);
      const points = [
        new Phaser.Math.Vector2(this.fromLane(path.fromLane), this.launchY),
        new Phaser.Math.Vector2(x, corner),
        new Phaser.Math.Vector2(x, y),
      ];
      this.signal.lineStyle(6, 0x231b2c, 0.9).strokePoints(points);
      this.signal.lineStyle(3, 0xffdf87, 0.95).strokePoints(points);
      this.signal.lineStyle(2, 0xffdf87).strokeCircle(x, y, rules.hazardRadius);
    }
  }

  private crossesPlayer(
    lane: number,
    yBefore: number,
    yAfter: number,
    player: PlayerPosition,
    radius: number,
  ): boolean {
    const dx = this.fromLane(lane) - player.x;
    const dy = clamp(player.y, yBefore, yAfter) - player.y;
    return dx * dx + dy * dy <= radius * radius;
  }

  private throwY(time: number, launchAt: number): number {
    return lerp(
      this.launchY,
      this.arena.playerY,
      (time - launchAt) / rules.throwTravelMs,
    );
  }

  private positionThrow({ path, sprite }: Throw, launchAt: number): void {
    const progress = (this.clock - launchAt) / rules.throwTravelMs;
    const alignment = this.alignmentProgress;
    const x =
      alignment === 0
        ? this.fromLane(path.lane)
        : lerp(
            this.fromLane(path.fromLane),
            this.fromLane(path.lane),
            clamp(progress / alignment, 0, 1),
          );
    sprite.setPosition(x, this.throwY(this.clock, launchAt));
  }

  private blasterY(time: number, spawnedAt: number): number {
    return lerp(
      this.dropY,
      this.arena.playerY,
      (time - spawnedAt) / rules.dropTravelMs,
    );
  }

  private positionDrop(drop: Drop): void {
    drop.sprite.setPosition(
      this.fromLane(drop.lane),
      this.blasterY(this.clock, drop.spawnedAt),
    );
  }

  private positionShot(shot: Shot): void {
    const fromX = this.fromLane(shot.lane);
    const fromY = this.arena.playerY - playerRules.halfWidth;
    const t = clamp((this.clock - shot.firedAt) / rules.shotTravelMs, 0, 1);
    shot.sprite
      .setPosition(lerp(fromX, this.boss.x, t), lerp(fromY, this.boss.y, t))
      .setRotation(Math.atan2(this.boss.y - fromY, this.boss.x - fromX));
  }

  private removeDrop(): void {
    this.drop?.sprite.destroy();
    this.drop = null;
  }
}
