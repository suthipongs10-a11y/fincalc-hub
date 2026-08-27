import Phaser from 'phaser';
import { fitCamera } from '@/render/resolution';
import { initI18n } from '@/i18n';
import { LocalLeaderboard, getLeaderboard, setLeaderboard } from '@kit/core/leaderboard';
import { SupabaseLeaderboard, supabaseConfigFromEnv } from '@kit/core/leaderboardSupabase';
import { captureReferral } from '@kit/core/social';
import { clearSaveCache, loadSave } from '@/systems/save';
import { initNativeStorage } from '@kit/core/storage';

/** One-time startup: language, referral capture, ranking seed. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  async create(): Promise<void> {
    fitCamera(this);
    // Native storage has to win before anything reads the save.
    if (await initNativeStorage()) clearSaveCache();
    loadSave();
    initI18n();
    captureReferral();

    // Online ranking activates purely from configuration: set the two Supabase
    // env vars and the same screens start talking to the server instead.
    const cfg = supabaseConfigFromEnv();
    if (cfg) {
      const remote = new SupabaseLeaderboard(cfg);
      setLeaderboard(remote);
      // Push anything earned while offline; failures stay queued.
      void remote.flush();
    } else {
      const lb = getLeaderboard();
      if (lb instanceof LocalLeaderboard) await lb.seedDemo();
    }
    this.scene.start('Title');
  }
}
