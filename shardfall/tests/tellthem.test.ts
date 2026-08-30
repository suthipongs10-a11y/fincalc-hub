import { describe, expect, it } from 'vitest';
import { PROTO, T, setFreePlaytest } from '@/config/tuning';
import { BIOMES } from '@/config/biomes';
import { DIRT } from '@/config/materials';
import { Run, type StepInput } from '@/core/Run';
import thRaw from '@/i18n/th.json';
import enRaw from '@/i18n/en.json';

/**
 * Two rules about the game telling the player what just happened.
 *
 * Both come from one sentence: "ช่วงแรกๆคะแนนไม่ขึ้น … เวลาเปลี่ยนพื้นที่ ได้รับ
 * บัฟอะไร ให้มีตัวหนังสือลอยมาหรือขึ้นมาบอกด้วยให้ชัดเจน". Measured before the
 * fix, a beginner's run raised a floating number 0.02 times — once in fifty
 * runs — and twelve biomes had gone in without one of them ever saying its own
 * name.
 *
 * Both failures were invisible from inside the code, because in both cases the
 * thing itself worked: crystals really were being added, biomes really were
 * changing. What was missing was the event, and an event nobody emits is not a
 * bug any assertion about the state will ever catch. So these tests watch the
 * event list.
 */

const idle: StepInput = { hold: false, dirX: 0, press: false };
const TABLES: Record<string, Record<string, string>> = {
  th: thRaw as Record<string, string>,
  en: enRaw as Record<string, string>,
};

describe('every crystal says so', () => {
  it('raises a number for a crystal picked up off the floor', () => {
    const run = new Run(1);
    run.grid.set(7, 7, DIRT);
    run.items.push({
      x: run.player.x + 6, y: run.player.y + 6, vx: 0, vy: 0, kind: 'gem', got: false,
    });
    run.drain();
    run.step(idle);
    const score = run.drain().filter((e) => e.t === 'score');
    expect(score.length, 'a crystal collected with no number shown').toBe(1);
    expect(score[0].t === 'score' && score[0].n).toBe(PROTO.gemValue);
  });

  it('raises a number for a kill, which used to be silent', () => {
    // Three of the six paying sites never emitted. This is one of them, and it
    // is the one a beginner meets most: the first crystals most runs ever earn
    // come from shooting something, not from a seam.
    const run = new Run(5);
    const before = run.gems;
    run.enemies.push({
      ...run.enemies[0] ?? {},
      key: 'sprout', x: run.player.x, y: run.player.y - 60, w: 20, h: 20,
      vx: 0, vy: 0, hp: 1, alive: true, dir: 1, t: 0, ground: false, hit: 0,
    } as (typeof run.enemies)[number]);
    run.drain();
    // Kill it the way the game does, through the same funnel.
    (run as unknown as { kill: (e: (typeof run.enemies)[number]) => void }).kill(
      run.enemies[run.enemies.length - 1]
    );
    const events = run.drain();
    expect(run.gems).toBeGreaterThan(before);
    expect(
      events.some((e) => e.t === 'score'),
      'crystals appeared in the counter with nothing on screen'
    ).toBe(true);
  });

  it('never raises a number for nothing', () => {
    // A zero-crystal payout would put a "+0" over the player's head, which is
    // worse than silence: it reads as a reward that was taken away.
    const run = new Run(2);
    run.drain();
    for (let i = 0; i < 60; i++) run.step(idle);
    for (const e of run.drain()) {
      if (e.t === 'score') expect(e.n, 'a +0 floated up').toBeGreaterThan(0);
    }
  });
});

describe('every world says its own name', () => {
  it('announces a crossing once, and not the one you started in', () => {
    setFreePlaytest(false);
    const run = new Run(11);
    run.drain();
    // Straight to the second biome, the way falling gets you there.
    run.depth = T.ZONE_M + 5;
    run.step(idle);
    const said = run.drain().filter((e) => e.t === 'biome');
    expect(said.length, 'exactly one announcement for one crossing').toBe(1);
    expect(said[0].t === 'biome' && said[0].key).toBe(BIOMES[1].key);

    // And it does not repeat itself for every frame spent in the same world.
    for (let i = 0; i < 30; i++) run.step(idle);
    expect(run.drain().filter((e) => e.t === 'biome').length).toBe(0);
  });

  it('says nothing about the world the run opens in', () => {
    // The title has only just left the screen. "FARMLAND" over the top of it
    // announces something nobody could have missed.
    const run = new Run(12);
    for (let i = 0; i < 20; i++) run.step(idle);
    expect(run.drain().filter((e) => e.t === 'biome')).toEqual([]);
  });

  it('announces again when the world loops back round', () => {
    // The shaft runs past the twelfth biome and starts again. Comparing the
    // metre a biome started at would announce the loop as if nothing changed,
    // or never announce it again; comparing what you are IN gets both right.
    const run = new Run(13);
    run.depth = T.ZONE_M + 5;
    run.step(idle);
    run.drain();
    run.depth = BIOMES.length * T.ZONE_M + T.ZONE_M + 5;
    run.step(idle);
    expect(run.drain().filter((e) => e.t === 'biome').length).toBe(1);
  });

  it('has a name and a rule line for every world, in both languages', () => {
    // The announcement shows the name in English and the rule in the player's
    // own language, so a gap in either file is a blank line on screen at the
    // exact moment the game is trying to explain itself.
    const missing: string[] = [];
    for (const [lang, table] of Object.entries(TABLES)) {
      for (const b of BIOMES) {
        if (!table[b.key]) missing.push(`${lang}: ${b.key}`);
        if (!table[`rule.${b.special}`]) missing.push(`${lang}: rule.${b.special}`);
      }
    }
    expect(missing, missing.join(', ')).toEqual([]);
  });
});
