import breadCatUrl from "../../assets/bread-cat.svg?url&no-inline";
import businessCatUrl from "../../assets/business-cat.svg?url&no-inline";
import catUrl from "../../assets/cat.svg?url&no-inline";
import cucumberCatUrl from "../../assets/cucumber-cat.svg?url&no-inline";
import demonCatUrl from "../../assets/demon-cat.svg?url&no-inline";
import foilCatUrl from "../../assets/foil-cat.svg?url&no-inline";
import keyboardCatUrl from "../../assets/keyboard-cat.svg?url&no-inline";
import spiritCatUrl from "../../assets/spirit-cat.svg?url&no-inline";

export const PROFILE_KEY = "hungry-cat-profile-v1";
const VERSION = 1;
const DEFAULT_SKIN = "cat";

export const SKIN_CATALOG = {
  cat: { texture: "cat", url: catUrl, name: "Обычный кот", price: 0 },
  "demon-cat": { texture: "demon-cat", url: demonCatUrl, name: "Демон-кот", price: 125 },
  "spirit-cat": { texture: "spirit-cat", url: spiritCatUrl, name: "Кот-призрак", price: 250 },
  "bread-cat": { texture: "bread-cat", url: breadCatUrl, name: "Кот-хлебушек", price: 150 },
  "foil-cat": { texture: "foil-cat", url: foilCatUrl, name: "Кот в шапочке из фольги", price: 200 },
  "cucumber-cat": { texture: "cucumber-cat", url: cucumberCatUrl, name: "Кот-огурец", price: 300 },
  "business-cat": { texture: "business-cat", url: businessCatUrl, name: "Бизнес-кот", price: 375 },
  "keyboard-cat": { texture: "keyboard-cat", url: keyboardCatUrl, name: "Кот на клавиатуре", price: 450 },
} as const;

export type SkinId = keyof typeof SKIN_CATALOG;

interface Profile {
  version: typeof VERSION;
  coins: number;
  unlocked: SkinId[];
  equipped: SkinId;
}

let profile: Profile | undefined;
let storage: Storage | undefined;

function isSkinId(value: unknown): value is SkinId {
  return typeof value === "string" && Object.hasOwn(SKIN_CATALOG, value);
}

function normalize(value: unknown): Profile {
  const defaults: Profile = { version: VERSION, coins: 0, unlocked: [DEFAULT_SKIN], equipped: DEFAULT_SKIN };
  if (typeof value !== "object" || value === null) return defaults;

  const { version, coins, unlocked, equipped } = value as Record<string, unknown>;
  if (version !== VERSION) return defaults;
  if (typeof coins === "number" && Number.isSafeInteger(coins) && coins >= 0) defaults.coins = coins;
  if (Array.isArray(unlocked)) defaults.unlocked = [...new Set(defaults.unlocked.concat(unlocked.filter(isSkinId)))];
  if (isSkinId(equipped) && defaults.unlocked.includes(equipped)) defaults.equipped = equipped;
  return defaults;
}

function load(): Profile {
  if (profile) return profile;
  let stored: string | null = null;
  try {
    storage = window.localStorage;
    stored = storage.getItem(PROFILE_KEY);
  } catch {
    storage = undefined;
  }

  let data: unknown;
  if (stored !== null) {
    try { data = JSON.parse(stored); }
    catch { /* Fall back to a fresh profile on invalid JSON. */ }
  }
  return profile = normalize(data);
}

function save(current: Profile): void {
  try { storage?.setItem(PROFILE_KEY, JSON.stringify(current)); }
  catch { storage = undefined; }
}

export function getCoinBalance(): number {
  return load().coins;
}

export function earnCoins(amount: number): number {
  const current = load();
  if (Number.isSafeInteger(amount) && amount > 0) {
    const total = Math.min(Number.MAX_SAFE_INTEGER, current.coins + amount);
    if (total !== current.coins) {
      current.coins = total;
      save(current);
    }
  }
  return current.coins;
}

export function getEquippedTexture(): string {
  return SKIN_CATALOG[load().equipped].texture;
}

export function getShopProfile(): Readonly<Omit<Profile, "version" | "unlocked"> & {
  unlocked: readonly SkinId[];
  persistent: boolean;
}> {
  const { coins, unlocked, equipped } = load();
  return { coins, unlocked: [...unlocked], equipped, persistent: storage !== undefined };
}

export function buySkin(id: SkinId): boolean {
  const current = load();
  if (!isSkinId(id) || current.unlocked.includes(id) || current.coins < SKIN_CATALOG[id].price) return false;
  current.coins -= SKIN_CATALOG[id].price;
  current.unlocked.push(id);
  save(current);
  return true;
}

export function equipSkin(id: SkinId): boolean {
  const current = load();
  if (!current.unlocked.includes(id) || current.equipped === id) return false;
  current.equipped = id;
  save(current);
  return true;
}
