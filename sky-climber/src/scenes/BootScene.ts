import Phaser from 'phaser';
import { initI18n } from '@/i18n';
import { LocalLeaderboard, getLeaderboard } from '@/systems/leaderboard';
import { captureReferral } from '@/systems/social';
import { loadSave } from '@/systems/save';

/** One-time startup: language, referral capture, ranking seed. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  async create(): Promise<void> {
    loadSave();
    initI18n();
    captureReferral();
    const lb = getLeaderboard();
    if (lb instanceof LocalLeaderboard) await lb.seedDemo();
    this.scene.start('Title');
  }
}
