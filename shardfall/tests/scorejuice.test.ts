import { describe, expect, it } from 'vitest';
import { T } from '@/config/tuning';
import { comboColour } from '@/ui/ComboBanner';
import { COMBO_TOP, PENTATONIC, rung } from '@/audio/Sfx';
import { luminance } from '@/config/colour';

/**
 * The chain, as colour and as pitch.
 *
 * The owner asked for the numbers to be loud — "ตัวเลขต้องมีสีเด่นชัด … สีออร่า
 * นีออน … มีบอก Hit Combo x2 x3 … ด้วย … พร้อมเสียง" — and loud is easy to write
 * and easy to get subtly wrong. Two things can go wrong that nobody would
 * notice by playing:
 *
 *   the colour stops meaning anything, because the rungs drifted off the
 *   payout thresholds in `T.COMBO` and now just look nice
 *
 *   the pitch stops being music, because someone put the straight line back
 *   and a long chain became a whistle again
 *
 * Neither is visible in a screenshot, so both are here.
 *
 * The banner itself is not tested: it is `document`, and CLAUDE.md section 4
 * keeps this suite DOM-free. What is testable is what it is built out of, and
 * that is the part that carries the meaning.
 */

const hex = (s: string): number => Number.parseInt(s.slice(1), 16);

describe('the combo colour ladder', () => {
  it('changes at every payout, so the colour is news and not decoration', () => {
    for (const at of [T.COMBO.gems, T.COMBO.ammo, T.COMBO.heart]) {
      expect(comboColour(at), `crossing ${at} should change the banner`).not.toBe(comboColour(at - 1));
    }
  });

  it('holds between payouts, so a colour change is never a false alarm', () => {
    // Between `gems` and `ammo` there is no reward, so there must be no change.
    for (let c = T.COMBO.gems; c < T.COMBO.ammo; c++) {
      expect(comboColour(c), `combo ${c}`).toBe(comboColour(T.COMBO.gems));
    }
  });

  it('starts climbing long before the first payout', () => {
    // A ladder whose first rung is eight would show one colour for most of a
    // run: chains of two and three are the common case and still worth seeing.
    expect(comboColour(2)).not.toBe(comboColour(4));
  });

  it('never goes back down a colour it has already been', () => {
    const seen: string[] = [];
    for (let c = 2; c <= T.COMBO.heart * 3; c++) {
      const col = comboColour(c);
      if (col === seen[seen.length - 1]) continue;
      expect(seen, `combo ${c} returned to ${col}`).not.toContain(col);
      seen.push(col);
    }
    expect(seen.length).toBe(6);
  });

  it('is neon all the way up: every rung glows against the dark', () => {
    // The aura is drawn in the tier's own colour on a nearly-black shaft. A
    // rung that is merely a colour rather than a light would arrive as a smudge.
    for (let c = 2; c <= T.COMBO.heart * 3; c++) {
      const col = comboColour(c);
      expect(luminance(hex(col)), `${col} at combo ${c} is too dim to glow`).toBeGreaterThan(0.28);
    }
  });

  it('does not dim at the climax', () => {
    // Going warm costs brightness — saturated orange and red cannot be as
    // luminous as yellow — so the middle of the ladder gets darker and that is
    // fine. What is not fine is the last step doing it: the first version ended
    // on a deep red that measured dimmer than the magenta below it, so the
    // loudest moment in the game arrived as the quietest colour in it.
    const climax = T.COMBO.heart * 2;
    expect(luminance(hex(comboColour(climax))), 'the top rung is a step down').toBeGreaterThan(
      luminance(hex(comboColour(climax - 1)))
    );
  });
});

describe('the combo sound', () => {
  it('climbs: a longer chain is never a lower note', () => {
    for (let step = 1; step <= COMBO_TOP + 6; step++) {
      expect(rung(step), `step ${step}`).toBeGreaterThanOrEqual(rung(step - 1));
    }
  });

  it('stops climbing, so twenty in a row is loud and not shrill', () => {
    // The straight-line version reached 2.1 kHz by a chain of twenty. Whatever
    // the ladder is, it may not get there.
    for (let step = 0; step <= 200; step++) {
      expect(rung(step), `step ${step}`).toBeLessThan(1500);
    }
    expect(rung(COMBO_TOP + 40)).toBe(rung(COMBO_TOP));
  });

  it('lands on the scale, never between two notes', () => {
    // Every rung must be a whole number of semitones above the root, and one
    // the pentatonic actually contains — that is what makes a chain sound like
    // a phrase rather than a dial being turned.
    const root = rung(0);
    for (let step = 0; step <= COMBO_TOP; step++) {
      const semitones = Math.round(12 * Math.log2(rung(step) / root));
      expect(Math.abs(12 * Math.log2(rung(step) / root) - semitones)).toBeLessThan(1e-9);
      expect(PENTATONIC, `step ${step} is ${semitones} semitones up`).toContain(semitones % 12);
    }
  });

  it('is a different note at every step of the chain that matters', () => {
    const notes = new Set<number>();
    for (let step = 0; step <= COMBO_TOP; step++) notes.add(Math.round(rung(step)));
    expect(notes.size).toBe(COMBO_TOP + 1);
  });
});
