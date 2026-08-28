import Phaser from 'phaser';
import { fitCamera } from '@/render/resolution';
import { initI18n } from '@/i18n';
import { LocalLeaderboard, getLeaderboard, setLeaderboard } from '@kit/core/leaderboard';
import { SupabaseLeaderboard, supabaseConfigFromEnv } from '@kit/core/leaderboardSupabase';
import { captureReferral } from '@kit/core/social';
import { clearSaveCache, loadSave } from '@/systems/save';
import { initNativeStorage } from '@kit/core/storage';
import { runMigrations } from '@/systems/migrate';
import { load3d } from '@/render/lazy3d';

/** One-time startup: language, referral capture, ranking seed. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  async create(): Promise<void> {
    fitCamera(this);
    // Native storage has to win before anything reads the save.
    if (await initNativeStorage()) clearSaveCache();
    // Convert data written by older builds before anything reads it — the
    // leaderboard provider below is constructed with whatever is on disk.
    runMigrations();
    loadSave();
    initI18n();
    captureReferral();

    // Fetch the 3D renderer here, where there is already a loading screen, so
    // that turning the setting on never shows up as a stutter at the start of
    // a run. A failure is not fatal: the run falls back to 2.5D.
    if (loadSave().flags.render3d) await load3d().catch(() => {});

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
