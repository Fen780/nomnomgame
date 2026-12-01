import { element } from "./arcadeScreens";
import { GAME_CONFIG } from "./gameConfig";
import magnetUrl from "../../assets/magnet.svg?url&no-inline";
import shieldUrl from "../../assets/shield.svg?url&no-inline";
import slowdownUrl from "../../assets/slowdown.svg?url&no-inline";
import blasterUrl from "../../assets/blaster.svg?url&no-inline";

const { scoring } = GAME_CONFIG;
const icons = { shield: shieldUrl, magnet: magnetUrl, slowdown: slowdownUrl, blaster: blasterUrl };
type Buff = keyof typeof icons;

function text(node: HTMLElement, value: string): void {
  if (node.textContent !== value) node.textContent = value;
}

export class ArcadeHud {
  readonly root = element("game-hud");
  readonly pause = element<HTMLButtonElement>("hud-pause");
  readonly sound = element<HTMLButtonElement>("hud-sound");
  private score = element("hud-score");
  private best = element("hud-best");
  private combo = element("hud-combo");
  private lives = element("hud-lives");
  private segments: HTMLElement[];
  private boss = element("hud-boss");
  private bossLabel = element("hud-boss-label");
  private coins = element("hud-coins");
  private bossName = element("hud-boss-name");
  private buffs = new Map<Buff, { node: HTMLElement; value: HTMLElement; remaining: number }>();

  constructor() {
    this.hideBoss();
    this.root.inert = false;
    this.root.hidden = false;
    const bar = element("hud-life-bar");
    this.segments = Array.from({ length: scoring.startLives }, () => document.createElement("i"));
    bar.replaceChildren(...this.segments);
    for (const buff of Object.keys(icons) as Buff[]) {
      const node = element(`hud-${buff}`);
      const icon = document.createElement("img");
      const value = document.createElement("span");
      icon.src = icons[buff];
      icon.alt = node.title;
      node.replaceChildren(icon, value);
      node.hidden = true;
      this.buffs.set(buff, { node, value, remaining: 0 });
    }
  }

  get bottom(): number { return this.root.offsetTop + this.root.offsetHeight; }

  setScore(score: number, best: number, multiplier: number): void {
    text(this.score, String(score));
    text(this.best, `Рекорд ${best}`);
    this.combo.hidden = multiplier <= 1;
    if (!this.combo.hidden) text(this.combo, `×${multiplier}`);
  }

  setLives(count: number): void {
    text(this.lives, `${count}/${scoring.startLives}`);
    const low = String(count > 0 && count <= GAME_CONFIG.ui.livesPlate.lowLivesThreshold);
    const panel = this.lives.closest<HTMLElement>(".hud-lives")!;
    if (panel.dataset.low !== low) panel.dataset.low = low;
    this.segments.forEach((segment, i) => segment.classList.toggle("filled", i < count));
  }

  setBuff(buff: Buff, ms: number): void {
    const status = this.buffs.get(buff)!;
    const remaining = Math.ceil(ms / 100) / 10;
    if (status.remaining === remaining) return;
    status.remaining = remaining;
    status.node.hidden = remaining === 0;
    if (buff !== "shield" && remaining > 0) text(status.value, `${remaining.toFixed(1)} с`);
  }

  setCoins(balance: number): void { text(this.coins, `Монеты: ${balance}`); }

  hideBoss(): void {
    this.boss.hidden = true;
  }

  setBoss(name: string, label: string): void {
    text(this.bossName, name);
    text(this.bossLabel, label);
    if (this.boss.hidden) this.boss.hidden = false;
  }

  setMuted(muted: boolean): void {
    text(this.sound, muted ? "♪̸" : "♪");
    this.sound.setAttribute("aria-pressed", String(!muted));
  }
}
