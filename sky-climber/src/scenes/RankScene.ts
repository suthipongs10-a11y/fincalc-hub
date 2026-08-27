import Phaser from 'phaser';
import { fitCamera } from '@/render/resolution';
import { T } from '@/config/tuning';
import { flagOf } from '@/config/countries';
import { skinById } from '@/config/skins';
import { t } from '@/i18n';
import { friendsOnly, getLeaderboard, type Board, type RankEntry } from '@kit/core/leaderboard';
import { addFriend, isFriend } from '@kit/core/friends';
import { loadSave } from '@/systems/save';
import { inviteFriends } from '@kit/core/social';
import { FONT, UI } from '@kit/ui/theme';
import { button, row, text, toast } from '@kit/ui/widgets';

/**
 * Ranking board. Each row shows the player's character chip, country flag and
 * height — the "who am I racing" information a leaderboard needs to feel social
 * rather than like a spreadsheet.
 */
export class RankScene extends Phaser.Scene {
  private board: Board = 'allTime';
  private rows: Phaser.GameObjects.GameObject[] = [];

  constructor() {
    super('Rank');
  }

  create(): void {
    fitCamera(this);
    this.cameras.main.setBackgroundColor('#0b1020');
    const cx = T.W / 2;
    text(this, cx, 36, t('rank.title'), FONT.h2);

    const tabs: Array<[Board, string]> = [
      ['allTime', t('rank.allTime')],
      ['weekly', t('rank.weekly')],
      ['daily', t('rank.daily')],
      ['country', t('rank.country')],
      ['friends', t('rank.friends')],
    ];
    tabs.forEach(([id, label], i) => {
      button(this, 39 + i * 71, 72, label, () => this.select(id), {
        width: 67, height: 34, fontSize: '11px',
        color: this.board === id ? UI.accent : 0x2c3860,
        textColor: this.board === id ? UI.accentInk : UI.ink,
      });
    });

    button(this, cx - 78, T.H - 34, t('common.back'), () => this.scene.start('Title'), {
      width: 150, height: 40, color: 0x2c3860, textColor: UI.ink,
    });
    button(
      this,
      cx + 78,
      T.H - 34,
      this.board === 'friends' ? t('friends.add') : t('social.invite'),
      () => (this.board === 'friends' ? this.addFriend() : this.invite()),
      { width: 150, height: 40, color: UI.accent }
    );

    void this.refresh();
  }

  private select(board: Board): void {
    this.board = board;
    this.scene.restart();
  }

  private async refresh(): Promise<void> {
    for (const r of this.rows) r.destroy();
    this.rows = [];

    const save = loadSave();
    const lb = getLeaderboard();
    const country = save.profile.country;
    // The friends board is the all-time board narrowed to people the player
    // added, so a friend's best still shows even on a quiet day.
    const raw = await lb.top(this.board === 'friends' ? 'allTime' : this.board, 200, country);
    const entries = (this.board === 'friends'
      ? friendsOnly(raw, save.profile.id, isFriend)
      : raw
    ).slice(0, 12);
    const myRank =
      this.board === 'friends'
        ? entries.findIndex((r) => r.playerId === save.profile.id) + 1
        : await lb.rankOf(save.profile.id, this.board, country);

    // Say plainly where these numbers come from rather than implying a server.
    text(this, T.W / 2, 100, lb.online ? '' : t('rank.local'), FONT.small);

    if (entries.length === 0) {
      const msg = this.board === 'friends' ? t('friends.empty') : t('rank.empty');
      this.rows.push(
        text(this, T.W / 2, 200, msg, { ...FONT.body, align: 'center', wordWrap: { width: 300 } })
      );
      return;
    }

    entries.forEach((e, i) => this.drawRow(e, i + 1, 132 + i * 34, e.playerId === save.profile.id));

    // Always show the player's own row, even when they are off the visible page.
    if (myRank > 12) {
      const mine = (await lb.top(this.board, 500, country)).find(
        (r) => r.playerId === save.profile.id
      );
      if (mine) this.drawRow(mine, myRank, T.H - 82, true);
    }
  }

  private drawRow(e: RankEntry, rank: number, y: number, isMe: boolean): void {
    const cx = T.W / 2;
    this.rows.push(row(this, cx, y, 320, 30, isMe));
    this.rows.push(
      text(this, 26, y, String(rank), { ...FONT.body, color: rank <= 3 ? '#ffd166' : UI.ink })
    );

    // Character chip: the skin colour the player actually wears.
    const chip = this.add.graphics();
    chip.fillStyle(skinById(e.skin).color, 1);
    chip.fillCircle(52, y, 9);
    chip.lineStyle(1, 0xffffff, 0.35);
    chip.strokeCircle(52, y, 9);
    this.rows.push(chip);

    this.rows.push(text(this, 74, y, flagOf(e.country), { ...FONT.body, fontSize: '16px' }).setOrigin(0, 0.5));
    const name = isMe ? t('rank.you') : e.name;
    this.rows.push(
      text(this, 100, y, name, {
        ...FONT.body,
        color: isMe ? '#8ef0c8' : UI.ink,
      }).setOrigin(0, 0.5)
    );
    this.rows.push(
      text(this, T.W - 26, y, `${Math.floor(e.score)} m`, FONT.body).setOrigin(1, 0.5)
    );
  }

  /** Canvas has no text input, so a friend code comes from a prompt for now. */
  private addFriend(): void {
    const raw = globalThis.prompt?.(t('friends.prompt'), '');
    if (!raw) return;
    const res = addFriend(raw);
    toast(
      this,
      res === 'ok' ? t('friends.added')
        : res === 'self' ? t('friends.self')
          : res === 'dupe' ? t('friends.dupe')
            : t('friends.bad')
    );
    if (res === 'ok') this.time.delayedCall(500, () => this.scene.restart());
  }

  private async invite(): Promise<void> {
    const res = await inviteFriends(t('social.inviteBody'));
    if (res.copied) toast(this, t('social.copied'));
  }
}
