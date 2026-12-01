import type Phaser from "phaser";

export type HazardKind = "bomb" | "garbage";
export type FoodKey = "apple" | "pizza" | "donut" | "grapes";

/** What kind of object is falling from the sky. */
export type ItemKind =
  | "food"
  | "coin"
  | "garbage"
  | "bomb"
  | "star"
  | "magnet"
  | "shield"
  | "slowdown";

/** A falling item: its on-screen sprite, its kind and horizontal drift. */
export type FallingItem = ({ kind: "food"; food: FoodKey } | { kind: Exclude<ItemKind, "food"> }) & {
  sprite: Phaser.GameObjects.Image;
  /** Horizontal drift (px/sec); non-zero for phase 3 diagonal drops. */
  vx: number;
};
