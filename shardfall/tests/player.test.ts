import { describe, expect, it } from 'vitest';
import { T } from '@/config/tuning';
import { GUNS } from '@/config/guns';
import { createPlayer, gainHeart, jump, refill, steer, tryShootKick } from '@/core/Player';

const fresh = () => createPlayer(GUNS.pistol.ammo);

describe('Player', () => {
  it('cannot turn the shoot-kick into flight', () => {
    // The one rule that keeps a falling game a falling game: one kick per
    // airtime, and only landing or a stomp gives it back.
    const p = fresh();
    p.ground = false;
    p.vy = 400;
    expect(tryShootKick(p)).toBe(true);
    expect(p.vy).toBe(T.SHOOT_KICK);
    expect(tryShootKick(p)).toBe(false);
    refill(p);
    p.vy = 400;
    expect(tryShootKick(p)).toBe(true);
  });

  it('refuses the kick on the ground, out of ammo, or already rising fast', () => {
    const onGround = fresh();
    onGround.ground = true;
    expect(tryShootKick(onGround)).toBe(false);

    const dry = fresh();
    dry.ground = false;
    dry.ammo = 0;
    expect(tryShootKick(dry)).toBe(false);

    const rising = fresh();
    rising.ground = false;
    rising.vy = T.SHOOT_KICK - 100; // already going up harder than the kick
    expect(tryShootKick(rising)).toBe(false);
  });

  it('cannot jump high enough to climb back out of a layer', () => {
    // Apex = v^2 / 2g. One layer is rowsPerLayer tiles. If a jump cleared a
    // layer the game would stop being a descent.
    const apex = (T.JUMP_VY * T.JUMP_VY) / (2 * T.G);
    const layer = T.GEN.rowsPerLayer * T.TILE;
    expect(apex).toBeLessThan(layer);
    expect(apex).toBeGreaterThan(T.TILE * 2); // but still worth doing
  });

  it('sets face from the steering direction and leaves it alone at rest', () => {
    const p = fresh();
    steer(p, -1, 1 / 60);
    expect(p.face).toBe(-1);
    steer(p, 0, 1 / 60);
    expect(p.face).toBe(-1);
    expect(p.vx).toBeGreaterThan(-T.MOVE_SPD);
  });

  it('approaches move speed without overshooting it', () => {
    const p = fresh();
    p.ground = true;
    for (let i = 0; i < 600; i++) steer(p, 1, 1 / 120);
    expect(p.vx).toBeGreaterThan(T.MOVE_SPD * 0.99);
    expect(p.vx).toBeLessThanOrEqual(T.MOVE_SPD);
  });

  it('banks surplus hearts into a higher cap, four at a time', () => {
    const p = fresh();
    expect(p.hearts).toBe(T.HEARTS_START);
    for (let i = 0; i < T.BONUS_HEART_STACK; i++) gainHeart(p);
    expect(p.heartsMax).toBe(T.HEARTS_START + 1);
    expect(p.hearts).toBe(T.HEARTS_START + 1);
  });

  it('stops growing the cap at HEARTS_MAX', () => {
    const p = fresh();
    for (let i = 0; i < 200; i++) gainHeart(p);
    expect(p.heartsMax).toBe(T.HEARTS_MAX);
    expect(p.hearts).toBe(T.HEARTS_MAX);
  });

  it('heals before it banks', () => {
    const p = fresh();
    p.hearts = 1;
    gainHeart(p);
    expect(p.hearts).toBe(2);
    expect(p.heartsMax).toBe(T.HEARTS_START);
  });

  it('takes the player off the ground when jumping', () => {
    const p = fresh();
    p.ground = true;
    jump(p);
    expect(p.ground).toBe(false);
    expect(p.vy).toBe(T.JUMP_VY);
  });
});
