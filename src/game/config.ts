import Phaser from "phaser";
import { GameScene } from "./GameScene";
import { MenuScene } from "./MenuScene";
import { GAME_CONFIG } from "./gameConfig";

export function createGame(parent: string): Phaser.Game {
  const config: Phaser.Types.Core.GameConfig = {
    type: Phaser.AUTO,
    parent,
    width: GAME_CONFIG.canvas.width,
    height: GAME_CONFIG.canvas.height,
    backgroundColor: GAME_CONFIG.canvas.backgroundColor,
    scene: [MenuScene, GameScene],
    scale: {
      // The canvas matches its parent element, so the playfield fills the
      // whole phone screen in portrait and landscape. The scene relayouts
      // itself on the RESIZE event.
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.NO_CENTER,
      expandParent: false,
    },
    input: {
      // A dragging finger plus a second tap (pause / sound button).
      activePointers: 2,
    },
  };

  return new Phaser.Game(config);
}
