import Phaser from 'phaser';
import { T } from '@/config/tuning';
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

/**
 * Portrait, fixed logical resolution, FIT scaling. Everything in the game is
 * authored against 360x640 so layout maths never has to care about the device.
 */
const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game',
  width: T.W,
  height: T.H,
  backgroundColor: '#0b1020',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: T.W,
    height: T.H,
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
