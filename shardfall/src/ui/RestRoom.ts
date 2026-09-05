import { STOCK, pairOf, upgradeOf, type StockId, type UpgradeId } from '@/config/items';
import { GUNS, GUN_KEYS, type GunKey } from '@/config/guns';
import { FREE_PLAYTEST } from '@/config/tuning';
import type { Run } from '@/core/Run';
import { t } from '@/i18n';

/**
 * The only pause in the game.
 *
 * GDD section 2: between biomes the water stops, nothing can reach the player,
 * and they get a shop and a choice of upgrade. The screen is built around that
 * choice — one card of three, taken once — because a menu with a dozen equal
 * options is a spreadsheet, and picking between three things that each change
 * the run is a decision worth stopping for.
 *
 * Shown when the core says so and closed when the player dives. It never
 * decides anything itself: every button calls into `Run`, which owns the
 * rules, and then re-reads the state (ARCH.md section 1).
 */

export class RestRoom {
  private readonly root: HTMLElement;
  private readonly title: HTMLElement;
  private readonly sub: HTMLElement;
  private readonly what: HTMLElement;
  private readonly gems: HTMLElement;
  private readonly cards: HTMLElement;
  private readonly shop: HTMLElement;
  private readonly rackTitle: HTMLElement;
  private readonly rack: HTMLElement;
  private readonly dive: HTMLButtonElement;
  private run: Run | null = null;

  constructor(parent: HTMLElement, private readonly onDive: () => void) {
    this.root = document.createElement('section');
    this.root.className = 'rest';
    this.root.hidden = true;
    this.root.innerHTML =
      '<h2 class="rest__title"></h2><p class="rest__sub"></p>' +
      // What this screen is for. The owner reached one and asked "ห้องพัก
      // คืออะไรครับ" — a room that has to be explained outside the game is a
      // room that does not explain itself.
      '<p class="rest__what"></p>' +
      '<p class="rest__gems"></p>' +
      '<div class="rest__cards"></div>' +
      '<h3 class="rest__shoptitle"></h3><div class="rest__shop"></div>' +
      /*
       * The gun rack.
       *
       * It replaces the shelf that sold a RANDOM other gun, which was the same
       * lottery the pods used to be before they started saying which gun they
       * were. It is also the answer to "where do I get the new ones": a gun
       * that appears in 11% of ? boxes is a gun most players never meet.
       */
      '<h3 class="rest__racktitle"></h3><div class="rest__rack"></div>' +
      /*
       * The way out sits in a bar rather than floating on its own.
       *
       * It is sticky so it is never below the fold on a short screen — the one
       * control a player must always be able to reach. But a bare sticky button
       * lets the shop rows scroll THROUGH it: the shield's description came out
       * sliced in half by the orange plate. The bar carries the panel's own
       * background, so what passes behind it is hidden instead.
       */
      '<div class="rest__foot"><button class="rest__dive" type="button"></button></div>';

    this.title = this.root.querySelector('.rest__title') as HTMLElement;
    this.sub = this.root.querySelector('.rest__sub') as HTMLElement;
    this.what = this.root.querySelector('.rest__what') as HTMLElement;
    this.gems = this.root.querySelector('.rest__gems') as HTMLElement;
    this.cards = this.root.querySelector('.rest__cards') as HTMLElement;
    this.shop = this.root.querySelector('.rest__shop') as HTMLElement;
    this.rackTitle = this.root.querySelector('.rest__racktitle') as HTMLElement;
    this.rack = this.root.querySelector('.rest__rack') as HTMLElement;
    this.dive = this.root.querySelector('.rest__dive') as HTMLButtonElement;
    this.dive.addEventListener('click', () => this.leave());
    parent.append(this.root);
  }

  private leave(): void {
    this.root.hidden = true;
    this.run = null;
    this.onDive();
  }

  open(run: Run, zone: number): void {
    this.run = run;
    this.title.textContent = t('rest.title');
    this.sub.textContent = t('rest.zone', { n: zone + 1 });
    this.what.textContent = t('rest.what');
    (this.root.querySelector('.rest__shoptitle') as HTMLElement).textContent = t('rest.shop');
    this.dive.textContent = t('rest.dive');
    this.root.hidden = false;
    this.refresh();
  }

  get visible(): boolean {
    return !this.root.hidden;
  }

  /** Rebuild from the run's state. Called after every purchase and choice. */
  private refresh(): void {
    const run = this.run;
    if (!run) return;
    this.gems.textContent = t('rest.gems', { n: run.gems });

    this.cards.replaceChildren();
    if (run.offer.length > 0) {
      const pick = document.createElement('p');
      pick.className = 'rest__pick';
      pick.textContent = t('rest.pick');
      this.cards.append(pick);
      for (const id of run.offer) this.cards.append(this.card(id));
    } else {
      const done = document.createElement('p');
      done.className = 'rest__pick is-done';
      done.textContent = t('rest.taken');
      this.cards.append(done);
    }

    this.shop.replaceChildren(...STOCK.map((item) => this.stall(item.id)));

    this.rackTitle.textContent = FREE_PLAYTEST
      ? t('rest.rackFree')
      : t('rest.rack', { n: run.gunPrice() });
    this.rack.replaceChildren(...GUN_KEYS.map((key) => this.gunStall(key)));
  }

  /** One gun on the rack: its letter in its own colour, its name, its line. */
  private gunStall(key: GunKey): HTMLElement {
    const run = this.run;
    const gun = GUNS[key];
    const el = document.createElement('button');
    el.className = 'gunstall';
    el.type = 'button';
    if (!run) return el;
    const held = run.gunKey === key;
    const price = run.gunPrice();
    const afford = run.gems >= price;
    el.classList.toggle('is-held', held);
    el.classList.toggle('is-poor', !held && !afford);
    el.innerHTML =
      '<span class="gunstall__mark"></span><b class="gunstall__name"></b>' +
      '<span class="gunstall__desc"></span><span class="gunstall__price"></span>';
    const mark = el.querySelector('.gunstall__mark') as HTMLElement;
    mark.textContent = gun.mark;
    mark.style.background = gun.col;
    (el.querySelector('.gunstall__name') as HTMLElement).textContent = t(gun.key);
    (el.querySelector('.gunstall__desc') as HTMLElement).textContent = t(`${gun.key}.blurb`);
    (el.querySelector('.gunstall__price') as HTMLElement).textContent = held
      ? t('rest.inUse')
      : `◆ ${price}`;
    el.addEventListener('click', () => {
      this.run?.buyGun(key);
      this.refresh();
    });
    return el;
  }

  private card(id: UpgradeId): HTMLElement {
    const u = upgradeOf(id);
    const el = document.createElement('button');
    el.className = 'card';
    el.type = 'button';
    const pair = pairOf(id);
    el.innerHTML =
      `<b class="card__name"></b><span class="card__desc"></span>` +
      (u.tradeoff ? `<span class="card__cost"></span>` : '') +
      (pair ? `<span class="card__evo"></span>` : '');
    (el.querySelector('.card__name') as HTMLElement).textContent = t(u.name);
    (el.querySelector('.card__desc') as HTMLElement).textContent = t(u.desc);
    if (u.tradeoff) {
      (el.querySelector('.card__cost') as HTMLElement).textContent = t(u.tradeoff);
    }
    /*
     * What this card pairs with, and whether taking it completes the pair.
     *
     * Shown on every card that is half of something, not only when the other
     * half is held: the goal has to be visible before it is reachable or it is
     * not a goal, it is a surprise — and a rest room at zone 15 with no new
     * cards left needs a goal more than it needs a surprise.
     */
    if (pair) {
      const ready = this.run?.has(pair.partner) === true;
      el.classList.toggle('is-evolving', ready);
      const partner = t(upgradeOf(pair.partner).name);
      (el.querySelector('.card__evo') as HTMLElement).textContent = ready
        ? t('rest.evoMake', { a: partner, b: t(pair.evo.name) })
        : t('rest.evoWith', { a: partner });
    }
    el.addEventListener('click', () => {
      this.run?.chooseUpgrade(id);
      this.refresh();
    });
    return el;
  }

  private stall(id: StockId): HTMLElement {
    const run = this.run;
    const item = STOCK.find((s) => s.id === id);
    const el = document.createElement('button');
    el.className = 'stall';
    el.type = 'button';
    if (!run || !item) return el;
    const price = run.priceFor(id);
    // Two different reasons a stall is dead, and the player has to be able to
    // tell them apart: no crystals yet, or nothing left for it to give.
    const useful = run.wouldDo(id);
    const afford = run.gems >= price;
    el.classList.toggle('is-poor', !afford && useful);
    el.classList.toggle('is-full', !useful);
    el.disabled = !useful;
    el.innerHTML =
      '<b class="stall__name"></b><span class="stall__desc"></span>' +
      '<span class="stall__have"></span><span class="stall__price"></span>';
    (el.querySelector('.stall__name') as HTMLElement).textContent = t(item.name);
    (el.querySelector('.stall__desc') as HTMLElement).textContent = t(item.desc);
    /*
     * What the row owns right now.
     *
     * Without it the shop is a set of buttons that do nothing you can see: the
     * magazine and the shield are HUD numbers behind this panel, a heart at
     * full hearts moves neither counter, and under the playtest switch even
     * the crystal total stays put because everything costs 0. The owner
     * pressed the rows, nothing moved, and he reported the shop as broken.
     * `stockHave` returns the number the press is about to change, so pressing
     * a row now visibly changes the row.
     */
    const have = run.stockHave(id);
    (el.querySelector('.stall__have') as HTMLElement).textContent = t(
      have.banking ? 'shop.have.bank' : `shop.have.${id}`,
      { n: have.now, of: have.of }
    );
    (el.querySelector('.stall__price') as HTMLElement).textContent = useful
      ? `◆ ${price}`
      : t('shop.full');
    el.addEventListener('click', () => {
      this.run?.buy(id);
      this.refresh();
    });
    return el;
  }

  hide(): void {
    this.root.hidden = true;
    this.run = null;
  }
}
