import Phaser from "phaser";
import { GAME_CONFIG } from "./gameConfig";
import type { FoodKey, HazardKind, ItemKind } from "./types";

/** The result of picking the next falling item. */
export type PickedItem = { kind: "food"; food: FoodKey; texture: FoodKey }
  | { kind: Exclude<ItemKind, "food">; texture: string };

export const FOOD_NAMES: Record<FoodKey, string> = {
  apple: "Яблоко", pizza: "Пицца", donut: "Пончик", grapes: "Виноград",
};

const foods = GAME_CONFIG.drops.foodTextures;

export function foodDrop(food: FoodKey = foods[Phaser.Math.Between(0, foods.length - 1)]): PickedItem {
  return { kind: "food", food, texture: food };
}

export function isHazard(kind: ItemKind): kind is HazardKind {
  return kind === "bomb" || kind === "garbage";
}

export type Lane = { left: number; right: number };

/**
 * Decides what kind of item drops next.
 *
 * `roll` selects the item kind from the current phase's `GAME_CONFIG.drops`
 * probabilities. For food, a separate roll chooses the variety.
 *
 * - Phase 1: garbage, then food.
 * - Phase 2: bombs, stars, garbage, power-ups, then food.
 * - Phase 3: harsher mix — more bombs/garbage, more stars, diagonal drops.
 */
export function pickItem(phase: 1 | 2 | 3, roll: number): PickedItem {
  const { drops } = GAME_CONFIG;

  const bombChance =
    phase === 1 ? 0 : phase === 3 ? drops.phase3BombChance : drops.bombChance;
  const starChance =
    phase === 1 ? 0 : phase === 3 ? drops.phase3StarChance : drops.starChance;
  const garbageChance =
    phase === 3 ? drops.phase3GarbageChance : drops.garbageChance;

  let acc = 0;

  acc += bombChance;
  if (roll < acc) return { kind: "bomb", texture: drops.bombTexture };

  acc += starChance;
  if (roll < acc) return { kind: "star", texture: drops.starTexture };

  acc += garbageChance;
  if (roll < acc) return { kind: "garbage", texture: drops.garbageTexture };

  acc += drops.magnetChance;
  if (roll < acc) return { kind: "magnet", texture: drops.magnetTexture };

  acc += drops.shieldChance;
  if (roll < acc) return { kind: "shield", texture: drops.shieldTexture };

  acc += drops.slowdownChance;
  if (roll < acc) return { kind: "slowdown", texture: drops.slowdownTexture };

  return foodDrop();
}

/** Input for `pickReachableSpawnX`. */
export interface SpawnXParams {
  playerX: number;
  playerY: number;
  playerSpeed: number;
  fallSpeed: number;
  width: number;
  margin: number;
  spawnY: number;
  fairness: typeof GAME_CONFIG.item.spawnFairness;
  /** Random number in [0, 1). */
  rng: number;
}

/**
 * Picks a spawn X the cat can actually reach before the item falls past it.
 *
 * The item needs `fallTime` seconds to reach the cat's row, and the cat covers
 * `playerSpeed` px/sec. After a short reaction time that gives a reachable
 * window around the cat; spawning inside it keeps drops fair even when the cat
 * stands at the screen edge. As the fall speed grows the window shrinks, so the
 * difficulty still ramps up.
 */
export function pickReachableSpawnX(params: SpawnXParams): number {
  const {
    playerX,
    playerY,
    playerSpeed,
    fallSpeed,
    width,
    margin,
    spawnY,
    fairness,
    rng,
  } = params;

  const fallTime = Math.max(0, (playerY - spawnY) / Math.max(1, fallSpeed));
  const usableTime = Math.max(0, fallTime - fairness.reactionTimeMs / 1000);
  const reach = Phaser.Math.Clamp(
    playerSpeed * usableTime * fairness.reachFactor,
    fairness.minReachPx,
    fairness.maxReachPx,
  );

  const offset = (rng * 2 - 1) * reach;
  return Phaser.Math.Clamp(playerX + offset, margin, width - margin);
}

/** The same reflection is used by movement and by encounter lane predictions. */
export function reflectX(x: number, width: number, margin: number): { x: number; direction: number } {
  const span = width - 2 * margin;
  if (span <= 0) return { x: width / 2, direction: 1 };
  const period = 2 * span;
  const offset = ((x - margin) % period + period) % period;
  return offset > span ? { x: margin + period - offset, direction: -1 } : { x: margin + offset, direction: 1 };
}
