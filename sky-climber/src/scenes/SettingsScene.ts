import Phaser from 'phaser';
import { fitCamera } from '@/render/resolution';
import { T } from '@/config/tuning';
import { COUNTRIES, flagOf } from '@/config/countries';
import { getLang, setLang, t } from '@/i18n';
import { loadSave, resetSave, updateSave } from '@/systems/save';
import { music } from '@/systems/music';
import { FONT, UI } from '@kit/ui/theme';
import { button, panel, text } from '@kit/ui/widgets';

/** Settings: the four switches CLAUDE.md §5 allows, plus name and country. */
export class SettingsScene extends Phaser.Scene {
  private confirming = false;

  constructor() {
    super('Settings');
  }

  create(): void {
    fitCamera(this);
    const save = loadSave();
    const cx = T.W / 2;
    this.cameras.main.setBackgroundColor('#0b1020');
    text(this, cx, 40, t('settings.title'), FONT.h2);

    const toggle = (y: number, label: string, value: boolean, onSet: (v: boolean) => void) => {
      panel(this, cx, y, 316, 44);
      text(this, 34, y, label, FONT.body).setOrigin(0, 0.5);
      button(this, T.W - 62, y, value ? t('common.on') : t('common.off'), () => {
        updateSave(() => onSet(!value));
        this.scene.restart();
      }, { width: 76, height: 30, fontSize: '13px', color: value ? UI.accent : 0x2c3860,
           textColor: value ? UI.accentInk : UI.ink });
    };

    toggle(88, t('settings.sfx'), save.settings.sfx, (v) => {
      save.settings.sfx = v;
    });
    toggle(136, t('settings.bgm'), save.settings.bgm, (v) => {
      save.settings.bgm = v;
      music.applyVolume();
    });
    toggle(184, t('settings.haptics'), save.settings.haptics, (v) => {
      save.settings.haptics = v;
    });
    // Graphics mode. The renderer is picked when a run starts, so this takes
    // effect on the next run with no reload — which is the point of having kept
    // the simulation free of any drawing code.
    toggle(232, t('settings.render3d'), save.flags.render3d, (v) => {
      save.flags.render3d = v;
    });

    panel(this, cx, 280, 316, 44);
    text(this, 34, 280, t('settings.lang'), FONT.body).setOrigin(0, 0.5);
    button(this, T.W - 62, 280, getLang() === 'th' ? 'ไทย' : 'EN', () => {
      setLang(getLang() === 'th' ? 'en' : 'th');
      this.scene.restart();
    }, { width: 76, height: 30, fontSize: '13px', color: 0x2c3860, textColor: UI.ink });

    // Country drives the flag on the ranking board.
    panel(this, cx, 328, 316, 44);
    text(this, 34, 328, t('settings.country'), FONT.body).setOrigin(0, 0.5);
    button(this, T.W - 62, 328, `${flagOf(save.profile.country)} ${save.profile.country}`, () => {
      const i = COUNTRIES.findIndex((c) => c.code === save.profile.country);
      const next = COUNTRIES[(i + 1) % COUNTRIES.length];
      updateSave((s) => {
        s.profile.country = next.code;
      });
      this.scene.restart();
    }, { width: 76, height: 30, fontSize: '13px', color: 0x2c3860, textColor: UI.ink });

    panel(this, cx, 376, 316, 44);
    text(this, 34, 376, t('settings.name'), FONT.body).setOrigin(0, 0.5);
    button(this, T.W - 62, 376, save.profile.name || '···', () => this.editName(), {
      width: 76, height: 30, fontSize: '13px', color: 0x2c3860, textColor: UI.ink,
    });

    text(this, cx, 416, `${t('social.inviteCode')}: ${save.profile.inviteCode}`, FONT.small);

    button(this, cx, 452, t('settings.reset'), () => this.reset(), {
      width: 280, height: 44, color: UI.warn, textColor: '#ffffff',
    });
    if (this.confirming) text(this, cx, 486, t('settings.resetConfirm'), FONT.small);

    button(this, cx, T.H - 34, t('common.back'), () => this.scene.start('Title'), {
      width: 160, height: 40, color: 0x2c3860, textColor: UI.ink,
    });
  }

  /** Canvas has no text input, so the name comes from a prompt for now. */
  private editName(): void {
    const current = loadSave().profile.name;
    const next = globalThis.prompt?.(t('settings.name'), current);
    if (next === null || next === undefined) return;
    updateSave((s) => {
      s.profile.name = next.trim().slice(0, 12);
    });
    this.scene.restart();
  }

  private reset(): void {
    if (!this.confirming) {
      this.confirming = true;
      this.scene.restart();
      // `confirming` is instance state and restart() keeps the instance, so the
      // second tap lands on the confirmed branch.
      this.confirming = true;
      return;
    }
    resetSave();
    this.scene.start('Boot');
  }
}
