import Phaser from 'phaser';
import { installKit } from '@/config/meta';
import { CANVAS_H, CANVAS_W } from '@/render/resolution';
import { BootScene } from '@/scenes/BootScene';
import { TitleScene } from '@/scenes/TitleScene';
import { GameScene } from '@/scenes/GameScene';
import { GameOverScene } from '@/scenes/GameOverScene';
import { StagesScene } from '@/scenes/StagesScene';
import { RewardsScene } from '@/scenes/RewardsScene';
import { RankScene } from '@/scenes/RankScene';
import { ShopScene } from '@/scenes/ShopScene';
import { PassScene } from '@/scenes/PassScene';
import { SettingsScene } from '@/scenes/SettingsScene';

// Hand the shared arcade kit this game's tables before any scene reads them.
// First statement in the file on purpose: a kit system called before this
// would see the placeholder tables, not Sky Climber's.
installKit();

/**
 * Portrait, FIT scaling. Everything in the game is authored against a logical
 * 360x640 so layout maths never has to care about the device; the CANVAS is
 * that times RENDER_SCALE so the panel gets real pixels rather than an upscale.
 * See `@/render/resolution` — every scene zooms its camera to match.
 */
const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game',
  width: CANVAS_W,
  height: CANVAS_H,
  // Transparent at the game level so the 3D renderer can put its own WebGL
  // canvas behind this one. Each scene paints its own background through
  // `fitCamera`, so 2D scenes look exactly as they did.
  transparent: true,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: CANVAS_W,
    height: CANVAS_H,
  },
  render: {
    antialias: true,
    roundPixels: false,
  },
  scene: [
    BootScene,
    TitleScene,
    GameScene,
    GameOverScene,
    StagesScene,
    RewardsScene,
    RankScene,
    ShopScene,
    PassScene,
    SettingsScene,
  ],
};

const game = new Phaser.Game(config);

// Dev-only handle so browser automation and manual debugging can inspect scene
// state. Stripped from production builds by the bundler's dead-code pass.
if (import.meta.env.DEV) {
  (globalThis as unknown as { game: Phaser.Game }).game = game;
}
