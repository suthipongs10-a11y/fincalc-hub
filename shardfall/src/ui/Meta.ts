import { KIT } from '@kit/core/config';
import { buy, restoreAll } from '@kit/core/iap';
import {
  claimMission,
  claimableCount,
  defById,
  ensureCurrent,
  isComplete,
  type MissionState,
} from '@kit/core/missions';
import {
  claimTier,
  claimablePass,
  daysLeft,
  ensureSeason,
  hasPremium,
  tierCount,
  tierFromXp,
  tierTable,
  xpForTier,
  type PassReward,
} from '@kit/core/pass';
import { claimDaily, dailyTable, getStatus } from '@kit/core/rewards';
import { getLeaderboard, type Board, type RankEntry } from '@kit/core/leaderboard';
import { PRODUCTS, type Product } from '@/config/products';
import { BUYABLE_SKINS, skinById } from '@/config/skins';
import { FREE_PLAYTEST } from '@/config/tuning';
import { loadSave, updateSave } from '@/systems/save';
import { t } from '@/i18n';

/**
 * Everything between runs: the shop, what you are owed, and where you stand.
 *
 * Three tabs rather than three screens. The owner's note after the last build
 * was that they could not tell what was what, and answering that with five new
 * places to navigate would be answering it with more of the problem — so this
 * is one door, and what is behind it is grouped by the question a player is
 * asking: "what can I get", "what am I owed", "how am I doing".
 *
 * The machinery is all `@kit/core/*` — streaks, rollovers, XP curves, purchase
 * reconciliation. This file only decides what those systems look like here.
 * Every mutation goes through `updateSave` so it is persisted at the moment it
 * happens: a reward that is granted in memory and written later is a reward
 * that a force-quit takes back.
 */

export type Tab = 'shop' | 'rewards' | 'rank';

const TABS: Tab[] = ['shop', 'rewards', 'rank'];
const BOARDS: Board[] = ['allTime', 'daily', 'dive', 'country'];

const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;
const num = (n: number): string => Math.round(n).toLocaleString('en-US');

export interface MetaOptions {
  /** Called after anything that changes the wallet or the equipped skin. */
  onChange?: () => void;
}

export class Meta {
  private readonly root: HTMLElement;
  private readonly wallet: HTMLElement;
  private readonly body: HTMLElement;
  private readonly close: HTMLButtonElement;
  private readonly tabs = new Map<Tab, HTMLButtonElement>();
  private tab: Tab = 'shop';
  private board: Board = 'allTime';

  constructor(parent: HTMLElement, private readonly opts: MetaOptions = {}) {
    this.root = document.createElement('section');
    this.root.className = 'meta';
    this.root.hidden = true;

    const bar = document.createElement('header');
    bar.className = 'meta__bar';

    this.wallet = document.createElement('span');
    this.wallet.className = 'meta__wallet';

    const nav = document.createElement('nav');
    nav.className = 'meta__tabs';
    for (const tab of TABS) {
      const btn = document.createElement('button');
      btn.className = 'meta__tab';
      btn.type = 'button';
      btn.addEventListener('click', () => this.open(tab));
      nav.append(btn);
      this.tabs.set(tab, btn);
    }
    bar.append(this.wallet, nav);

    this.body = document.createElement('div');
    this.body.className = 'meta__body';

    this.close = document.createElement('button');
    this.close.className = 'meta__close';
    this.close.type = 'button';
    this.close.addEventListener('click', () => this.hide());

    this.root.append(bar, this.body, this.close);
    parent.append(this.root);
  }

  get visible(): boolean {
    return !this.root.hidden;
  }

  show(tab: Tab = 'shop'): void {
    this.tab = tab;
    this.root.hidden = false;
    this.refresh();
  }

  hide(): void {
    this.root.hidden = true;
  }

  private open(tab: Tab): void {
    this.tab = tab;
    this.refresh();
  }

  /**
   * How many things are sitting unclaimed, for the badge on the menu button.
   *
   * A meta screen nobody opens pays out nothing, and the only honest way to ask
   * a player to open one is to tell them there is something in it.
   */
  static owed(): number {
    const save = loadSave();
    const daily = getStatus(save).canClaimDaily ? 1 : 0;
    return daily + claimableCount(save) + claimablePass(save);
  }

  private changed(): void {
    this.refresh();
    this.opts.onChange?.();
  }

  refresh(): void {
    const save = loadSave();
    this.wallet.textContent = `◆ ${num(save.coins)}`;
    for (const [tab, btn] of this.tabs) {
      btn.textContent = t(`meta.${tab}`);
      btn.setAttribute('aria-pressed', String(tab === this.tab));
    }
    this.close.textContent = t('guide.close');
    this.body.replaceChildren();
    this.body.scrollTop = 0;
    if (this.tab === 'shop') this.shopTab();
    else if (this.tab === 'rewards') this.rewardsTab();
    else this.rankTab();
  }

  // ---------------------------------------------------------------- helpers --

  private heading(key: string): void {
    const h = document.createElement('h3');
    h.className = 'meta__section';
    h.textContent = t(key);
    this.body.append(h);
  }

  private note(text: string): void {
    const p = document.createElement('p');
    p.className = 'meta__note';
    p.textContent = text;
    this.body.append(p);
  }

  /** One row: a colour chip, a name, a line under it, and one control. */
  private row(opts: {
    colour?: string;
    name: string;
    blurb: string;
    action?: { label: string; kind: 'go' | 'take' | 'nav'; enabled: boolean; onPick: () => void };
    tag?: string;
  }): void {
    const el = document.createElement('div');
    el.className = 'meta__row';

    if (opts.colour !== undefined) {
      const chip = document.createElement('span');
      chip.className = 'meta__chip';
      chip.style.background = opts.colour;
      el.append(chip);
    }

    const text = document.createElement('div');
    text.className = 'meta__text';
    const name = document.createElement('div');
    name.className = 'meta__name';
    name.textContent = opts.name;
    if (opts.tag) {
      const tag = document.createElement('span');
      tag.className = 'meta__tag';
      tag.textContent = opts.tag;
      name.append(tag);
    }
    const blurb = document.createElement('div');
    blurb.className = 'meta__blurb';
    blurb.textContent = opts.blurb;
    text.append(name, blurb);
    el.append(text);

    if (opts.action) {
      const btn = document.createElement('button');
      btn.className = `meta__act meta__act--${opts.action.kind}`;
      btn.type = 'button';
      btn.textContent = opts.action.label;
      btn.disabled = !opts.action.enabled;
      btn.addEventListener('click', opts.action.onPick);
      el.append(btn);
    }
    this.body.append(el);
  }

  // ------------------------------------------------------------------- shop --

  private shopTab(): void {
    const save = loadSave();

    // Loud on purpose: a free shop must not be mistaken for the priced one.
    if (FREE_PLAYTEST) this.note(t('meta.freeNote'));

    this.heading('meta.skins');
    for (const skin of BUYABLE_SKINS) {
      const owned = save.skins.includes(skin.id);
      const worn = save.skin === skin.id;
      const cost = FREE_PLAYTEST ? 0 : skin.price;
      this.row({
        // Both colours, split down the middle. An accent-only chip described
        // the coal outfit as gold, because gold is exactly what its scarf is.
        colour: `linear-gradient(135deg, ${hex(skin.base)} 0 50%, ${hex(skin.accent)} 50% 100%)`,
        name: t(skin.name),
        blurb: t(skin.blurb),
        tag: worn ? t('meta.worn') : undefined,
        action: {
          label: worn
            ? t('meta.worn')
            : owned
              ? t('meta.wear')
              : cost === 0
                ? t('meta.freePrice')
                : `◆ ${num(cost)}`,
          kind: owned ? 'nav' : 'take',
          enabled: !worn && (owned || save.coins >= cost),
          onPick: () => {
            updateSave((s) => {
              if (!s.skins.includes(skin.id)) {
                if (s.coins < cost) return;
                s.coins -= cost;
                s.skins.push(skin.id);
              }
              s.skin = skin.id;
            });
            this.changed();
          },
        },
      });
    }

    this.heading('meta.crystals');
    this.note(t('meta.iapNote'));
    // Packs first under their own heading, then the one-off purchases: an
    // ad-removal filed under "buy crystals" is a heading that lies.
    const ordered = [
      ...PRODUCTS.filter((p) => p.kind === 'crystals'),
      ...PRODUCTS.filter((p) => p.kind !== 'crystals'),
    ];
    let onceHeading = false;
    for (const product of ordered) {
      if (product.kind !== 'crystals' && !onceHeading) {
        onceHeading = true;
        this.heading('meta.oneOff');
      }
      const bought = product.once === true && save.purchases.includes(product.id);
      this.row({
        name: t(product.name),
        blurb: t(product.blurb),
        tag: product.bonus ? `+${product.bonus}%` : undefined,
        action: {
          label: bought ? t('meta.owned') : product.price,
          kind: 'go',
          enabled: !bought,
          onPick: () => void this.purchase(product),
        },
      });
    }

    const restore = document.createElement('button');
    restore.className = 'meta__restore';
    restore.type = 'button';
    restore.textContent = t('meta.restore');
    restore.addEventListener('click', () => {
      void restoreAll().then(() => this.changed());
    });
    this.body.append(restore);
  }

  private async purchase(product: Product): Promise<void> {
    const res = await buy(product.id);
    // A failed or cancelled purchase must say so rather than silently doing
    // nothing, which reads as a broken button.
    this.note(t(res.ok ? 'meta.bought' : 'meta.buyFailed', { name: t(product.name) }));
    this.changed();
  }

  // ---------------------------------------------------------------- rewards --

  private rewardsTab(): void {
    const save = loadSave();
    const status = getStatus(save);

    this.heading('meta.daily');
    const strip = document.createElement('div');
    strip.className = 'meta__strip';
    /*
     * `nextCycleDay` means two things depending on whether today's reward is
     * still there: the day that claiming NOW would pay, or the day already
     * taken. Reading it as the first in both cases left the day you had just
     * claimed marked as neither done nor next — a blank cell where the tick
     * belonged, which is the one cell a player looks at.
     */
    const doneThrough = status.canClaimDaily ? status.nextCycleDay - 1 : status.nextCycleDay;
    dailyTable().forEach((reward, i) => {
      const day = i + 1;
      const cell = document.createElement('div');
      cell.className = 'meta__day';
      if (day <= doneThrough) cell.classList.add('is-done');
      if (day === status.nextCycleDay && status.canClaimDaily) cell.classList.add('is-next');
      const n = document.createElement('span');
      n.className = 'meta__dayNo';
      n.textContent = String(day);
      const what = document.createElement('span');
      what.className = 'meta__dayWhat';
      what.textContent =
        reward.kind === 'coins' ? `◆${reward.amount}` : t(`reward.${reward.kind}`);
      cell.append(n, what);
      strip.append(cell);
    });
    this.body.append(strip);

    this.row({
      name: t('meta.streak', { n: status.streak }),
      blurb: t('meta.monthProgress', { n: status.monthDays, of: status.monthNeeded }),
      action: {
        label: t(status.canClaimDaily ? 'meta.claim' : 'meta.claimed'),
        kind: 'take',
        enabled: status.canClaimDaily,
        onPick: () => {
          updateSave((s) => void claimDaily(s));
          this.changed();
        },
      },
    });

    this.heading('meta.missions');
    const block = updateSave((s) => void ensureCurrent(s)).missions;
    const all: MissionState[] = [...block.daily, ...(block.weekly ? [block.weekly] : [])];
    for (const state of all) {
      const def = defById(state.id);
      if (!def) continue;
      const done = isComplete(state);
      const shown = Math.min(state.progress, def.target);
      this.row({
        name: t(`mission.${state.id}`),
        blurb: `${num(shown)} / ${num(def.target)}  ·  ◆${def.reward}`,
        action: {
          label: t(state.claimed ? 'meta.claimed' : done ? 'meta.claim' : 'meta.inProgress'),
          kind: 'take',
          enabled: done && !state.claimed,
          onPick: () => {
            updateSave((s) => void claimMission(s, state.id));
            this.changed();
          },
        },
      });
    }

    this.heading('meta.pass');
    const passSave = updateSave((s) => ensureSeason(s));
    const tier = tierFromXp(passSave.pass.xp);
    const premium = hasPremium(passSave);
    this.note(
      t('meta.passState', { tier, of: tierCount(), days: daysLeft() }) +
        (premium ? '' : `  ·  ${t('meta.passFree')}`)
    );
    // The tier you are on, the one before it if it is still unclaimed, and the
    // next two — a thirty-row ladder is a scroll, not a reward.
    const from = Math.max(1, tier - 1);
    for (const row of tierTable().slice(from - 1, from + 3)) {
      const reached = tier >= row.tier;
      const need = xpForTier(row.tier);
      this.passRow(row.tier, 'free', row.free, reached, passSave.pass.claimedFree, need);
      if (row.premium) {
        this.passRow(row.tier, 'premium', row.premium, reached && premium, passSave.pass.claimedPremium, need);
      }
    }
  }

  private passRow(
    tier: number,
    track: 'free' | 'premium',
    reward: PassReward | null,
    reached: boolean,
    claimedList: number[],
    need: number
  ): void {
    if (!reward) return;
    const claimed = claimedList.includes(tier);
    const what =
      reward.kind === 'coins'
        ? `◆${num(reward.amount)}`
        : reward.id
          ? t(skinById(reward.id).name)
          : t(`reward.${reward.kind}`);
    this.row({
      name: t('meta.tier', { n: tier }),
      blurb: `${t(`meta.${track}`)}  ·  ${what}  ·  ${num(need)} XP`,
      action: {
        label: t(claimed ? 'meta.claimed' : reached ? 'meta.claim' : 'meta.locked'),
        kind: track === 'premium' ? 'go' : 'take',
        enabled: reached && !claimed,
        onPick: () => {
          updateSave((s) => void claimTier(s, tier, track));
          this.changed();
        },
      },
    });
  }

  // ------------------------------------------------------------------- rank --

  private rankTab(): void {
    const save = loadSave();

    const picker = document.createElement('div');
    picker.className = 'meta__boards';
    for (const board of BOARDS) {
      const btn = document.createElement('button');
      btn.className = 'meta__board';
      btn.type = 'button';
      btn.textContent = t(`board.${board}`);
      btn.setAttribute('aria-pressed', String(board === this.board));
      btn.addEventListener('click', () => {
        this.board = board;
        this.refresh();
      });
      picker.append(btn);
    }
    this.body.append(picker);

    const list = document.createElement('div');
    list.className = 'meta__ranks';
    list.textContent = t('meta.loading');
    this.body.append(list);

    const provider = getLeaderboard();
    if (!provider.online) this.note(t('meta.offlineBoard'));

    void provider.top(this.board, KIT.rankPageSize, save.profile.country).then((rows) => {
      // The tab may have changed while the promise was in flight.
      if (!list.isConnected) return;
      list.replaceChildren();
      if (rows.length === 0) {
        list.textContent = t('meta.noScores');
        return;
      }
      rows.slice(0, 20).forEach((entry, i) => list.append(this.rankRow(entry, i + 1, save.profile.id)));
    });
  }

  private rankRow(entry: RankEntry, place: number, selfId: string): HTMLElement {
    const el = document.createElement('div');
    el.className = 'meta__rank';
    if (entry.playerId === selfId) el.classList.add('is-self');
    const n = document.createElement('span');
    n.className = 'meta__place';
    n.textContent = String(place);
    const name = document.createElement('span');
    name.className = 'meta__who';
    // Demo rows are labelled rather than hidden: an empty board reads as broken,
    // and a board padded with invented players that do not say so is a lie.
    name.textContent = entry.demo ? `${entry.name} ${t('meta.demo')}` : entry.name;
    // The rules the run was played under, when they were not the standard
    // ones: a floater's depth means something different and the row says so.
    if (entry.style && entry.style !== 'standard') {
      const style = document.createElement('span');
      style.className = 'meta__style';
      style.textContent = t(`style.${entry.style}.name`);
      name.append(' ', style);
    }
    const score = document.createElement('span');
    score.className = 'meta__score';
    score.textContent = `${num(entry.score)} m`;
    el.append(n, name, score);
    return el;
  }
}
