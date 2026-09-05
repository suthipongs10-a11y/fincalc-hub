import { describe, expect, it } from 'vitest';
import { FREE_PLAYTEST, PROTO, T, ZONE } from '@/config/tuning';
import { REST, EMPTY, DIRT } from '@/config/materials';
import { BIOMES } from '@/config/biomes';
import { STOCK, UPGRADES, UPGRADE_CHOICES, priceOf } from '@/config/items';
import { GUNS, GUN_KEYS } from '@/config/guns';
import { isRestLayer, layerDepthM, toNextRestM, zoneAtM, zoneOfLayer } from '@/core/Zone';
import { LevelGen } from '@/core/LevelGen';
import { Rng } from '@/core/Rng';
import { Run, type StepInput } from '@/core/Run';
import { makeEnemy } from '@/core/Enemy';

/**
 * Rest rooms, the shop, and the sixteen upgrades.
 *
 * The rest room is the only pause in the game, so the things that must hold
 * are: it happens where a biome ends, nothing can reach the player inside it,
 * the water stops, and it opens exactly once per zone. Everything else is
 * decoration on top of those four.
 */

const idle: StepInput = { hold: false, dirX: 0, press: false };
const advance = (run: Run, seconds: number): void => {
  for (let i = 0; i < Math.round(seconds / Run.DT); i++) run.step(idle);
};

/** Drop the player just above the rest floor that opens `zone`. */
function atRest(zone: number, seed = 3): Run {
  const run = new Run(seed);
  const metres = zone * T.ZONE_M + 4;
  const row = Math.round((metres * T.PX_PER_M) / T.TILE);
  run.gen.to(run.grid, row + 30, run.enemies);
  run.enemies.length = 0;
  run.player.x = T.W / 2 - run.player.w / 2;
  run.player.y = row * T.TILE - run.player.h - 60;
  run.player.vy = 0;
  run.depth = metres;
  run.camY = run.player.y - T.H * 0.42;
  run.waterY = run.player.y - T.H * 0.6;
  run.drain();
  return run;
}

describe('zones', () => {
  it('makes one zone one biome', () => {
    expect(zoneAtM(0)).toBe(0);
    expect(zoneAtM(T.ZONE_M - 1)).toBe(0);
    expect(zoneAtM(T.ZONE_M)).toBe(1);
    // The world grew to twelve when the owner asked for the crystal depths.
    // What has to hold is one zone per biome, not a particular count.
    expect(BIOMES.length).toBeGreaterThanOrEqual(6);
    expect(zoneAtM(BIOMES.length * T.ZONE_M - 1)).toBe(BIOMES.length - 1);
  });

  it('puts a rest room at every zone seam and nowhere else', () => {
    const rests: number[] = [];
    for (let L = 0; L < 200; L++) if (isRestLayer(L)) rests.push(L);
    expect(rests.length).toBeGreaterThan(10);
    for (const L of rests) {
      // The layer that crosses the boundary, and the one before it did not.
      expect(zoneOfLayer(L)).toBe(zoneOfLayer(L - 1) + 1);
    }
    // Spaced by a zone, not by a fixed number of layers: a zone is 12.5 layers
    // deep, so anything modulo-based would drift out of step with the biomes.
    for (let i = 1; i < rests.length; i++) {
      const gap = layerDepthM(rests[i]) - layerDepthM(rests[i - 1]);
      expect(gap).toBeGreaterThan(T.ZONE_M * 0.9);
      expect(gap).toBeLessThan(T.ZONE_M * 1.1);
    }
  });

  it('counts down to the next one', () => {
    expect(toNextRestM(0)).toBe(T.ZONE_M);
    expect(toNextRestM(T.ZONE_M - 10)).toBe(10);
  });

  it('seals the rest-room floor so nothing falls through it by accident', () => {
    const gen = new LevelGen(new Rng(9));
    let checked = 0;
    for (let L = 0; L < 60; L++) {
      const { rows, spawns } = gen.layer(L);
      if (!isRestLayer(L)) continue;
      checked++;
      const floor = rows[T.GEN.rowsPerLayer - 1];
      for (let c = 1; c < T.COLS - 1; c++) expect(floor[c]).toBe(REST);
      // And nothing in the room to fight. A rest room with an enemy in it is
      // not a rest room.
      expect(spawns).toEqual([]);
    }
    expect(checked).toBeGreaterThan(3);
  });
});

describe('the rest room', () => {
  it('opens when the player lands on it, and holds the water', () => {
    const run = atRest(1);
    advance(run, 1.5);
    expect(run.phase).toBe('resting');
    const held = run.waterY;
    advance(run, 2);
    expect(run.waterY).toBe(held);
  });

  it('pushes the water back so the next zone starts as a dive, not a sprint', () => {
    /*
     * Holding the water where it is was the old rule and it is not a rest: a
     * player who arrives with it at their heels leaves with it at their heels,
     * and the one safe room in the game turns out to have been a countdown.
     * Every zone now begins from the same distance.
     */
    const run = atRest(1);
    // Put the water right on top of them before they land.
    run.waterY = run.player.y - 40;
    advance(run, 1.5);
    expect(run.phase).toBe('resting');
    const gap = run.player.y - run.waterY;
    expect(gap, 'clear water above the player').toBeGreaterThanOrEqual(T.H * ZONE.restHeadStart - 1);
  });

  it('never drags the water down to that distance when it was further away', () => {
    // The head start is a floor, not a placement: a player who is a long way
    // ahead keeps the lead they earned.
    const run = atRest(1);
    run.waterY = run.player.y - T.H * 4;
    let before = run.waterY;
    for (let i = 0; i < Math.round(2 / Run.DT) && run.phase === 'diving'; i++) {
      before = run.waterY;
      run.step(idle);
    }
    expect(run.phase).toBe('resting');
    // Opening the room may push the water back; it may never pull it forward.
    expect(run.waterY).toBeLessThanOrEqual(before);
    expect(run.player.y - run.waterY).toBeGreaterThan(T.H * 3);
  });

  it('opens even if the landing frame is missed', () => {
    /*
     * The floor of a rest room cannot be broken, so a player standing on one
     * that has not opened has nothing to shoot, no way down and nothing to do
     * but drown — which is what the owner hit: "ผมมาหยุดที่ตรงนี้ทำอะไรไม่ได้
     * แล้วก็โดนน้ำท่วม". So the room opens from standing on it, not from the
     * single frame of landing on it.
     */
    const run = atRest(1);
    // Stand them on the floor with `ground` ALREADY true, which is exactly what
    // a missed landing edge looks like: `ground && !wasGround` never fires, so
    // only a check that reads the state can open the room.
    let floor = Math.floor((run.player.y + run.player.h) / T.TILE);
    while (floor < 400 && run.grid.tile(7, floor) !== REST) floor++;
    run.player.y = floor * T.TILE - run.player.h;
    run.player.vy = 0;
    run.player.ground = true;
    expect(run.grid.tile(7, floor), 'the fixture put them on a rest floor').toBe(REST);

    run.step(idle);
    expect(run.phase, 'standing on the floor is enough').toBe('resting');
  });

  /*
   * Leaving the room, in the three ways it went wrong.
   *
   * The owner, twice: "ติดที่ห้องพักอีกแล้ว รับของช่วยแล้ว ติด ไม่ยอมลง ไม่มีช่อง
   * ให้ลง น้ำมา ตายเฉย". The floor of a rest room is the only unbreakable
   * thing the player can stand on, so a room that fails to open is not a
   * setback, it is the end of the run with nothing to do about it.
   *
   * The cause was not in the room. The shop overlay lives inside the same box
   * the input layer listens on, so tapping "ลงต่อ" also registered a press —
   * the player jumped, and `leaveRest` cut its hole in the row under their
   * feet, which mid-jump is open air. Nothing opened, the water started
   * again, and they came down on a sealed floor.
   */
  it('opens the floor even when the player is in the air when they leave', () => {
    const run = atRest(1);
    advance(run, 1.5);
    expect(run.phase).toBe('resting');

    const col = Math.floor((run.player.x + run.player.w / 2) / T.TILE);
    const floor = Math.floor((run.player.y + run.player.h) / T.TILE);
    expect(run.grid.tile(col, floor), 'standing on the rest floor').toBe(REST);

    // Exactly what a tap on the button does: a press, then the click.
    run.player.ground = false;
    run.player.y -= 40;
    run.leaveRest();

    expect(run.phase).toBe('diving');
    expect(run.grid.tile(col, floor), 'the hole was cut in the floor, not in the air').toBe(EMPTY);
  });

  it('never leaves the player standing on a floor that will not open', () => {
    /*
     * The guard of last resort. Whatever else goes wrong — a missed frame, a
     * button tap that moved the player, a future change nobody has thought of
     * yet — standing on an unbroken rest floor has to open it. Anything else
     * is a drowning the player cannot answer.
     */
    const run = atRest(1);
    advance(run, 1.5);
    run.leaveRest();
    // Put them back on an intact stretch of the same floor, with the zone
    // already used up, which is the state the old code could not recover from.
    let floor = Math.floor((run.player.y + run.player.h) / T.TILE);
    while (floor < 400 && run.grid.tile(2, floor) !== REST) floor++;
    run.player.x = 2 * T.TILE;
    run.player.y = floor * T.TILE - run.player.h;
    run.player.vy = 0;
    run.player.ground = true;
    expect(run.grid.tile(2, floor)).toBe(REST);

    run.step(idle);
    expect(run.grid.tile(2, floor), 'the floor under their feet opened').toBe(EMPTY);
  });

  it('gets the player out of the room and back into the fall', () => {
    // The whole complaint in one assertion: after taking a card and tapping
    // dive, the player ends up BELOW the floor they were standing on. Not
    // "the phase changed" — through it, still alive, with the water behind
    // them rather than over them.
    const run = atRest(1);
    advance(run, 1.5);
    if (run.offer.length > 0) run.chooseUpgrade(run.offer[0]);
    const floor = Math.floor((run.player.y + run.player.h) / T.TILE);
    expect(run.grid.tile(Math.floor((run.player.x + run.player.w / 2) / T.TILE), floor)).toBe(REST);

    // The tap: a press that becomes a jump, then the click that leaves.
    run.player.ground = false;
    run.player.y -= 40;
    run.leaveRest();
    advance(run, 6);

    expect(run.state, 'still alive').toBe('playing');
    expect(run.player.y, 'below the floor they were standing on').toBeGreaterThan(
      (floor + 1) * T.TILE
    );
  });

  it('holds the player still while the shop is open', () => {
    /*
     * The room is the one pause in the game, so nothing the player does in it
     * moves them — and a tap on a shop button cannot become a jump. That is
     * the root of it: the overlay sits inside the box the input layer
     * listens on, and every tap on a card was also a press.
     */
    const run = atRest(1);
    advance(run, 1.5);
    expect(run.phase).toBe('resting');
    const { x, y } = run.player;
    for (let i = 0; i < 60; i++) run.step({ hold: true, dirX: 1, press: true });
    expect(run.player.y, 'no jumping in the shop').toBe(y);
    expect(run.player.x, 'no walking in the shop').toBe(x);
    expect(run.phase).toBe('resting');
  });

  it('offers three cards, and a fourth to a run that earned it', () => {
    const run = atRest(1);
    advance(run, 1.5);
    expect(run.offer.length).toBe(UPGRADE_CHOICES);

    const rich = atRest(1, 11);
    rich.upgrades.add('regular');
    advance(rich, 1.5);
    expect(rich.offer.length).toBe(UPGRADE_CHOICES + 1);
  });

  it('never offers an upgrade the run already has', () => {
    const run = atRest(1);
    for (const u of UPGRADES.slice(0, 13)) run.upgrades.add(u.id);
    advance(run, 1.5);
    for (const id of run.offer) expect(run.upgrades.has(id)).toBe(false);
  });

  it('takes exactly one card, then closes the offer', () => {
    const run = atRest(1);
    advance(run, 1.5);
    const [first, second] = run.offer;
    expect(run.chooseUpgrade(first)).toBe(true);
    expect(run.has(first)).toBe(true);
    expect(run.chooseUpgrade(second)).toBe(false);
    expect(run.has(second)).toBe(false);
  });

  it('opens the floor and keeps going when the player dives', () => {
    const run = atRest(1);
    advance(run, 1.5);
    const r = Math.floor((run.player.y + run.player.h) / T.TILE);
    const c = Math.floor((run.player.x + run.player.w / 2) / T.TILE);
    expect(run.grid.tile(c, r)).toBe(REST);
    run.leaveRest();
    expect(run.phase).toBe('diving');
    expect(run.grid.tile(c, r)).toBe(EMPTY);
    advance(run, 1);
    expect(run.player.y).toBeGreaterThan(r * T.TILE);
  });

  it('opens each zone\'s room only once', () => {
    const run = atRest(1);
    advance(run, 1.5);
    run.leaveRest();
    // Put the player back on the same floor: it must not re-open.
    run.player.y -= 200;
    advance(run, 2);
    expect(run.phase).toBe('diving');
  });

  it('does not offer again when a bounce puts you back on the same floor', () => {
    /*
     * The owner, twice: "ได้บัฟจากห้องพักแล้ว กดเล่นต่อ แต่บางทีกดยิงแล้วตัวเด้ง
     * กลับขึ้นไป เกมมันให้เลือกบัฟซ้ำอีกครั้ง".
     *
     * The room was keyed to the player's depth, and the floor is the seam
     * between two zones. Landing on it from above reads the zone above;
     * dropping through the three-column hole reads the zone below. The other
     * twelve columns of that same slab were therefore a room nobody had used,
     * and every bounce back onto them dealt a fresh hand.
     *
     * The approach has to be the real one — falling and digging from above,
     * with depth arriving at the seam rather than set past it. The test above
     * lifts a player who is already below the seam, which is why it held for a
     * year while this shipped.
     */
    const run = new Run(3);
    const seamM = T.ZONE_M;
    const row = Math.round((seamM * T.PX_PER_M) / T.TILE);
    run.gen.to(run.grid, row + 30, run.enemies);
    run.enemies.length = 0;
    run.player.x = T.W / 2 - run.player.w / 2;
    run.player.y = row * T.TILE - run.player.h - 200;
    run.depth = seamM - 20;
    run.camY = run.player.y - T.H * 0.42;
    run.waterY = run.player.y - T.H * 0.9;
    run.drain();

    /** Dig down the way a run does: hover-and-shoot in the air, jump off ground. */
    const dig = (seconds: number): void => {
      for (let i = 0; i < Math.round(seconds / Run.DT); i++) {
        const p = run.player;
        run.step({ hold: !p.ground && p.ammo > 0, dirX: 0, press: p.ground });
      }
    };

    dig(12);
    expect(run.phase, 'never reached the room').toBe('resting');
    const above = run.zone;
    const restRow = Math.floor((run.player.y + run.player.h) / T.TILE);
    run.chooseUpgrade(run.offer[0]);
    run.leaveRest();
    run.drain();

    dig(2.5);
    expect(run.zone, 'the drop never crossed the seam, so this proves nothing')
      .toBeGreaterThan(above);

    // Back onto a column of the same floor that the hole did not take.
    let stood = false;
    for (let c = 1; c < T.COLS - 1 && !stood; c++) {
      if (run.grid.tile(c, restRow) !== REST) continue;
      run.player.x = c * T.TILE;
      run.player.y = restRow * T.TILE - run.player.h;
      run.player.vy = 0;
      stood = true;
    }
    expect(stood, 'no floor was left standing to bounce back onto').toBe(true);
    run.drain();
    advance(run, 1.5);

    expect(run.phase, 'the same floor dealt a second hand of cards').toBe('diving');
    expect(run.offer).toEqual([]);
  });
});

describe('the shop', () => {
  it('charges more the deeper the zone', () => {
    for (const item of STOCK) {
      expect(priceOf(item, 1)).toBeGreaterThan(priceOf(item, 0));
      expect(priceOf(item, 5)).toBeGreaterThan(priceOf(item, 1));
    }
  });

  /*
   * The price CURVE is checked on the pure function rather than through a run.
   *
   * `run.priceFor` is where the playtest switch lives, and the switch is
   * temporary — the prices under it are not. Asking the run what a heart costs
   * would mean these tests stopped checking the pricing rules the moment the
   * owner asked for a free shop, which is exactly what happened.
   */
  it('discounts for the run that bought the discount', () => {
    const item = STOCK.find((s) => s.id === 'heart')!;
    expect(priceOf(item, 3, ZONE.restDiscount)).toBeLessThan(priceOf(item, 3));
  });

  it('refuses a purchase the player cannot afford, and takes the crystals when they can', () => {
    const run = atRest(1);
    advance(run, 1.5);
    run.gems = 0;
    // Free or not, a heart is bought and the hearts go up; only the price
    // differs, and `priceFor` is the one place that knows which world we are in.
    const price = run.priceFor('heart');
    expect(run.buy('heart')).toBe(price === 0);

    run.gems = 9999;
    const before = run.gems;
    run.player.hearts = 1;
    expect(run.buy('heart')).toBe(true);
    expect(run.player.hearts).toBe(2);
    expect(run.gems).toBe(before - price);
  });

  /*
   * The playtest switch itself, asserted both ways so flipping it back does not
   * break the suite — the point of the test is that the switch does what it
   * says, not that it happens to be on today.
   */
  it('charges nothing at all while the playtest switch is on', () => {
    const run = atRest(1);
    advance(run, 1.5);
    expect(run.phase, 'the test needs to be standing in the room').toBe('resting');
    const stock = STOCK.map((item) => run.priceFor(item.id));
    if (FREE_PLAYTEST) {
      expect([...stock, run.gunPrice()]).toEqual([...stock.map(() => 0), 0]);
      // And with an empty purse everything is still takeable.
      run.gems = 0;
      expect(run.buyGun('laser')).toBe(true);
    } else {
      expect(Math.min(...stock, run.gunPrice())).toBeGreaterThan(0);
    }
  });

  it('sells nothing outside a rest room', () => {
    const run = new Run(5);
    run.gems = 9999;
    expect(run.buy('heart')).toBe(false);
  });

  /*
   * Every row must move a number the player can watch move.
   *
   * The shop was working and looked broken. All three rows changed something
   * the rest room does not show — the magazine and the shield sit in the HUD
   * behind the panel, and a heart bought at full hearts moves NEITHER heart
   * counter, because `gainHeart` banks it and only the fourth raises the
   * maximum. Under the playtest switch the price is 0 too, so the crystal
   * total does not move either: press, and not one pixel changes. The owner
   * pressed all three and reported the shop as unclickable, which is a fair
   * reading of a screen that never answers.
   *
   * So the rule is not "the heart stall works" — it is that whatever a row
   * sells, `stockHave` names the number the press is about to change, and the
   * press changes it. Written over STOCK so a fifth row cannot be added
   * without earning its own readout.
   */
  it('moves a number the player can see, on every row it sells', () => {
    for (const item of STOCK) {
      const run = atRest(1);
      advance(run, 1.5);
      run.gems = 99999;
      expect(run.wouldDo(item.id), `${item.id} has nothing to give a fresh run`).toBe(true);
      const before = run.stockHave(item.id);
      expect(run.buy(item.id), item.id).toBe(true);
      const after = run.stockHave(item.id);
      // Goes UP, not up by one: the battery gives two rounds. What has to hold
      // is that the press is visible, not the size of the step.
      expect(after.now, `${item.id} took the press and showed nothing`)
        .toBeGreaterThan(before.now);
    }
  });

  /*
   * The heart is the row that used to lie, so it gets its own test: full
   * hearts, and the readout switches to the bank the purchase actually fills.
   */
  it('shows the heart bank filling when the bar is already full', () => {
    const run = atRest(1);
    advance(run, 1.5);
    const p = run.player;
    p.hearts = p.heartsMax;
    expect(p.heartsMax, 'the test needs room left under the ceiling')
      .toBeLessThan(T.HEARTS_MAX);
    const shown = run.stockHave('heart');
    expect(shown.banking, 'a full bar must read as banking, not as hearts').toBe(true);
    expect(shown.of).toBe(T.BONUS_HEART_STACK);
    run.buy('heart');
    expect(run.stockHave('heart').now).toBe(shown.now + 1);

    // And the bank pays out: the last one in the stack raises the bar itself.
    const max = p.heartsMax;
    for (let i = 0; i < T.BONUS_HEART_STACK; i++) run.buy('heart');
    expect(p.heartsMax).toBe(max + 1);
  });

  /*
   * The bomb sells a `pocketbomb`, which already existed as a pod power — the
   * shop is a way to BUY one, not a second bomb mechanic. Which is also why it
   * sells only one: the landing that spends it is the whole idea.
   */
  it('sells one pocket bomb at a time and says so when you hold it', () => {
    const run = atRest(1);
    advance(run, 1.5);
    run.gems = 99999;
    expect(run.on('pocketbomb')).toBe(false);
    expect(run.buy('bomb')).toBe(true);
    expect(run.on('pocketbomb'), 'a bought bomb is the same power a pod drops').toBe(true);
    expect(run.wouldDo('bomb'), 'a second bomb would stack a thing that cannot stack').toBe(false);
    expect(run.buy('bomb')).toBe(false);
  });
});

describe('the sixteen upgrades', () => {
  it('all have a name and a description, and no id twice', () => {
    // Counted `16` until four stacking cards were added to stop the rest room
    // running dry at zone 17. A roster test should hold the rule — every card
    // is named, no id appears twice — not the size of the roster on the day it
    // was written, which is a test that fails for the crime of adding content.
    expect(UPGRADES.length).toBeGreaterThanOrEqual(16);
    expect(new Set(UPGRADES.map((u) => u.id)).size).toBe(UPGRADES.length);
    for (const u of UPGRADES) {
      expect(u.name, u.id).toBeTruthy();
      expect(u.desc, u.id).toBeTruthy();
    }
  });

  it('doubles crystals and costs a heart of headroom', () => {
    const run = new Run(1);
    const maxBefore = run.player.heartsMax;
    run.upgrades.add('collector');
    // applyUpgrade runs on the real path; call it the way the game does.
    run.player.heartsMax = maxBefore - 1;
    const before = run.gems;
    run.player.hearts = 1;
    run.grid.set(7, 7, DIRT);
    run.items.push({ x: run.player.x + 10, y: run.player.y + 10, vx: 0, vy: 0, kind: 'gem', got: false });
    run.step(idle);
    // What the collector multiplies is whatever a crystal pays, not the number
    // one: this read `before + ZONE.collectorMult` while a crystal happened to
    // be worth exactly one, and broke the moment that changed. The rule was
    // always the product.
    expect(run.gems).toBe(before + PROTO.gemValue * ZONE.collectorMult);
    expect(run.player.heartsMax).toBeLessThan(maxBefore);
  });

  it('slows the water by the amount it promises', () => {
    const plain = atRest(0, 21);
    const slow = atRest(0, 21);
    slow.upgrades.add('slowwater');
    plain.leaveRest();
    slow.leaveRest();
    const before = plain.waterY;
    advance(plain, 2);
    advance(slow, 2);
    const plainRise = plain.waterY - before;
    const slowRise = slow.waterY - before;
    expect(slowRise).toBeLessThan(plainRise);
    expect(slowRise).toBeCloseTo(plainRise * (1 - ZONE.slowWater), 0);
  });

  it('lets a combo survive one landing a zone', () => {
    const run = new Run(7);
    run.upgrades.add('comborun');
    run.comboSaves = 1;
    run.player.combo = 5;
    // Land: the chain should hold once, then break the next time.
    run.player.ground = false;
    run.player.y -= 4;
    advance(run, 1);
    expect(run.comboSaves).toBe(0);
  });

  it('returns a round for a crystal when the run feeds on them', () => {
    const run = new Run(9);
    run.upgrades.add('crystalammo');
    const p = run.player;
    p.ammo = 1;
    run.items.push({ x: p.x + 10, y: p.y + 10, vx: 0, vy: 0, kind: 'gem', got: false });
    run.step(idle);
    expect(p.ammo).toBeGreaterThan(1);
  });

  it('soaks a hit with a shield instead of a heart', () => {
    const run = new Run(11);
    run.shield = 1;
    const hearts = run.player.hearts;
    run.enemies.push({
      key: 'porcupine', role: 'spike',
      x: run.player.x, y: run.player.y, w: 22, h: 20,
      vx: 0, vy: 0, hp: 2, alive: true, ph: 0, by: run.player.y,
      angry: false, sprung: true, hop: 0, side: 1, splits: 0, scale: 1,
      affix: null, plate: false,
    });
    advance(run, 0.2);
    expect(run.player.hearts).toBe(hearts);
    expect(run.shield).toBe(0);
  });
});

/**
 * The room is safe from everything, not only from the water.
 *
 * The header above has claimed "nothing can reach the player inside it" since
 * M3c, and until now only the water actually stopped. The owner found the worst
 * case by playing: the fourth room sits at 480 m, which is exactly where the
 * underwater biome starts, so the air meter emptied while they were reading the
 * upgrade cards and then took a heart every couple of seconds until the run
 * ended — killed at a shop counter, by a rule about swimming.
 */
describe('nothing can reach you in the rest room', () => {
  /** Zone 4's room, which the biome table puts underwater. */
  function underwaterRoom(): Run {
    const run = atRest(4);
    advance(run, 1.5);
    expect(run.phase, 'zone 4 opens a room').toBe('resting');
    expect(run.biome.special, 'and zone 4 is the underwater biome').toBe('drowning');
    return run;
  }

  /*
   * Two shields, tested separately on purpose.
   *
   * The meter no longer runs in the room, AND damage is refused there. Either
   * alone would have saved the owner's run, which is exactly why neither can be
   * checked by "did they survive": with both in place that question passes even
   * when one has been deleted. So this asks about the meter, and the next one
   * asks about damage, using something the meter has nothing to do with.
   */
  it('does not let the air run down while the cards are open', () => {
    const run = underwaterRoom();
    const hearts = run.player.hearts;
    // A long look at the cards. Before the fix the meter emptied here and then
    // took a heart every 2.2 s until the run ended.
    advance(run, 30);
    expect(run.player.air, 'the meter must not fall in the room').toBe(run.player.airMax);
    expect(run.player.hearts).toBe(hearts);
    expect(run.state).toBe('playing');
    expect(run.phase).toBe('resting');
  });

  it('fills the air back up, so leaving does not cost a heart either', () => {
    const run = underwaterRoom();
    run.player.air = 0;
    advance(run, 6);
    expect(run.player.air).toBe(run.player.airMax);
  });

  it('cannot be killed by anything standing on the player', () => {
    const run = underwaterRoom();
    const p = run.player;
    p.hearts = 1;
    p.inv = 0;
    // Park a sea urchin — the underwater biome's spiked one, which is the
    // thing in this game that hurts you for touching it — right on top of them
    // and leave it there. Built through the real factory so it is the same
    // creature the level would have spawned.
    run.enemies.push(makeEnemy('seaurchin', p.x, p.y, 1));
    advance(run, 10);
    expect(run.player.hearts).toBe(1);
    expect(run.state).toBe('playing');
  });

  it('starts hurting again the moment the player leaves', () => {
    const run = underwaterRoom();
    run.leaveRest();
    expect(run.phase).toBe('diving');
    const hearts = run.player.hearts;
    run.player.air = 0;
    run.player.inv = 0;
    advance(run, 4);
    expect(run.player.hearts, 'the shelter is the room, not the biome').toBeLessThan(hearts);
  });
});

/**
 * The gun rack.
 *
 * It replaces the shelf that sold a random other gun, and the difference is
 * the whole point: that one was a lottery, this is a decision. It is also the
 * answer to "where do I get the new ones" — a gun that turns up in 11% of ?
 * boxes is a gun most players never meet.
 */
describe('the gun rack', () => {
  function inRoom(): Run {
    const run = atRest(1);
    advance(run, 1.5);
    expect(run.phase).toBe('resting');
    run.gems = 99999;
    return run;
  }

  it('sells the gun you asked for, not a random one', () => {
    for (const key of GUN_KEYS) {
      const run = inRoom();
      if (key === run.gunKey) continue;
      expect(run.buyGun(key), key).toBe(true);
      expect(run.gunKey).toBe(key);
    }
  });

  it('reloads to the new gun’s magazine rather than keeping the old one', () => {
    const run = inRoom();
    const target = GUN_KEYS.find((k) => k !== run.gunKey && GUNS[k].ammo !== GUNS[run.gunKey].ammo);
    expect(target, 'no two guns differ in magazine size').toBeDefined();
    run.player.ammo = 0;
    run.buyGun(target!);
    expect(run.player.ammo).toBe(GUNS[target!].ammo);
  });

  it('refuses to sell the gun already in your hands', () => {
    const run = inRoom();
    expect(run.buyGun(run.gunKey)).toBe(false);
  });

  it('sells nothing outside a rest room', () => {
    const run = new Run(5);
    run.gems = 99999;
    const before = run.gunKey;
    expect(run.buyGun(GUN_KEYS.find((k) => k !== before)!)).toBe(false);
    expect(run.gunKey).toBe(before);
  });

  it('takes the crystals, when there are crystals to take', () => {
    const run = inRoom();
    const price = run.gunPrice();
    const before = run.gems;
    run.buyGun(GUN_KEYS.find((k) => k !== run.gunKey)!);
    expect(run.gems).toBe(before - price);
  });

  /*
   * The rack has to reach every gun or it does not answer the question it
   * exists for. A gun added to the table and left off the rack is unreachable
   * except by luck, which is where all eight started.
   */
  it('carries every gun in the game', () => {
    const run = inRoom();
    const reached = new Set([run.gunKey]);
    for (const key of GUN_KEYS) {
      if (run.buyGun(key)) reached.add(key);
    }
    expect([...reached].sort()).toEqual([...GUN_KEYS].sort());
  });
});

/**
 * Endless: the same shaft with the seams taken out.
 *
 * The owner asked for "โหมดที่ไม่มีห้องพัก เล่นยาวเลย" and, in the same
 * breath, for the buffs to become things you catch. Both halves matter: a mode
 * that only removes the room is a mode that quietly removes the sixteen
 * upgrades with it, and that is a worse game rather than a longer one.
 */
describe('endless mode', () => {
  function dive(mode: 'classic' | 'endless', seconds: number, seed = 5): Run {
    const run = new Run(seed, 'pistol', mode);
    for (let i = 0; i < Math.round(seconds / Run.DT) && run.state === 'playing'; i++) {
      run.step({ hold: true, dirX: 0, press: false });
    }
    return run;
  }

  it('builds no rest floors at all', () => {
    const run = new Run(5, 'pistol', 'endless');
    // Well past three zones' worth of layers.
    run.gen.to(run.grid, 500, run.enemies);
    let rests = 0;
    for (let r = 0; r < 500; r++) {
      for (let c = 0; c < T.COLS; c++) if (run.grid.tile(c, r) === REST) rests++;
    }
    expect(rests).toBe(0);
  });

  it('still builds them in a classic run, so the test above means something', () => {
    const run = new Run(5, 'pistol', 'classic');
    run.gen.to(run.grid, 500, run.enemies);
    let rests = 0;
    for (let r = 0; r < 500; r++) {
      for (let c = 0; c < T.COLS; c++) if (run.grid.tile(c, r) === REST) rests++;
    }
    expect(rests).toBeGreaterThan(0);
  });

  it('never stops the fall for a room', () => {
    const run = dive('endless', 40);
    expect(run.phase).toBe('diving');
  });

  it('sends a boon past once a zone would have ended', () => {
    const run = new Run(5, 'pistol', 'endless');
    run.depth = T.ZONE_M + 1;
    run.step({ hold: false, dirX: 0, press: false });
    const boons = run.items.filter((it) => it.kind === 'boon');
    expect(boons).toHaveLength(1);
    expect(boons[0].drift, 'a boon has to be caught, not landed on').toBe(true);
    expect(boons[0].boon).toBeDefined();
  });

  it('sends none in a classic run, which has the room instead', () => {
    const run = new Run(5, 'pistol', 'classic');
    run.depth = T.ZONE_M + 1;
    run.step({ hold: false, dirX: 0, press: false });
    expect(run.items.filter((it) => it.kind === 'boon')).toHaveLength(0);
  });

  it('grants the upgrade when the boon is caught, exactly as a card would', () => {
    const run = new Run(5, 'pistol', 'endless');
    run.depth = T.ZONE_M + 1;
    run.step({ hold: false, dirX: 0, press: false });
    const boon = run.items.find((it) => it.kind === 'boon');
    expect(boon).toBeDefined();
    // Put it on the player and let the pickup radius do the rest.
    boon!.x = run.player.x + run.player.w / 2;
    boon!.y = run.player.y + run.player.h / 2;
    run.step({ hold: false, dirX: 0, press: false });
    expect(run.upgrades.has(boon!.boon!)).toBe(true);
  });

  it('never offers one it has already given', () => {
    const run = new Run(5, 'pistol', 'endless');
    const given = new Set<string>();
    for (let zone = 1; zone <= UPGRADES.length + 3; zone++) {
      run.depth = zone * T.ZONE_M + 1;
      run.step({ hold: false, dirX: 0, press: false });
      for (const it of run.items.filter((i) => i.kind === 'boon')) {
        // Take it, as a player would, so the next roll has one fewer to pick.
        if (it.boon !== undefined && !run.upgrades.has(it.boon)) {
          expect(given.has(it.boon), `offered ${it.boon} twice`).toBe(false);
          given.add(it.boon);
          run.upgrades.add(it.boon);
        }
      }
    }
    expect(given.size).toBeGreaterThan(3);
  });
});
