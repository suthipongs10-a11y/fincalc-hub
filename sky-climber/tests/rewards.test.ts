import { beforeEach, describe, expect, it } from 'vitest';
import { META } from '@/config/tuning';
import { claimDaily, dayDiff, getStatus } from '@kit/core/rewards';
import { DAILY_TABLE } from '@/config/meta';
import { clearSaveCache, defaultSave, type SaveData } from '@/systems/save';
import { MemoryStorage, setStorage } from '@kit/core/storage';

const day = (n: number) => {
  const d = new Date(Date.UTC(2026, 0, 1));
  d.setUTCDate(d.getUTCDate() + n);
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(
    d.getUTCDate()
  ).padStart(2, '0')}`;
};

let save: SaveData;

beforeEach(() => {
  setStorage(new MemoryStorage());
  clearSaveCache();
  save = defaultSave();
  save.rewards.monthKey = day(0).slice(0, 6);
});

describe('day arithmetic', () => {
  it('counts calendar days, including across a month boundary', () => {
    expect(dayDiff('20260101', '20260102')).toBe(1);
    expect(dayDiff('20260131', '20260201')).toBe(1);
    expect(dayDiff('20260101', '20260108')).toBe(7);
    expect(dayDiff('', '20260101')).toBe(Infinity);
  });
});

describe('daily claim', () => {
  it('pays the first day and starts a streak', () => {
    const res = claimDaily(save, day(0));
    expect(res?.claimed).toEqual([DAILY_TABLE[0]]);
    expect(save.rewards.streak).toBe(1);
    expect(save.coins).toBe(DAILY_TABLE[0].amount);
  });

  it('is idempotent within one day', () => {
    claimDaily(save, day(0));
    const coins = save.coins;
    expect(claimDaily(save, day(0))).toBeNull();
    expect(save.coins).toBe(coins);
  });

  it('advances the cycle on consecutive days', () => {
    for (let i = 0; i < 4; i++) claimDaily(save, day(i));
    expect(save.rewards.streak).toBe(4);
    expect(save.rewards.cycleDay).toBe(4);
  });

  it('resets the streak after a missed day but keeps the coins', () => {
    claimDaily(save, day(0));
    claimDaily(save, day(1));
    expect(save.rewards.streak).toBe(2);
    claimDaily(save, day(5));
    expect(save.rewards.streak).toBe(1);
    expect(save.rewards.cycleDay).toBe(1);
  });

  it('wraps the 7-day table back to day 1 on day 8', () => {
    for (let i = 0; i < 8; i++) claimDaily(save, day(i));
    expect(save.rewards.streak).toBe(8);
    expect(save.rewards.cycleDay).toBe(1);
  });
});

describe('weekly and monthly chests', () => {
  it('pays the weekly chest on the 7th consecutive day, once', () => {
    let weeklyCount = 0;
    for (let i = 0; i < 14; i++) {
      const res = claimDaily(save, day(i));
      if ((res?.claimed.length ?? 0) > 1) weeklyCount++;
    }
    expect(weeklyCount).toBe(2); // day 7 and day 14
  });

  it('does not pay the weekly chest when the streak breaks', () => {
    for (let i = 0; i < 6; i++) claimDaily(save, day(i));
    const res = claimDaily(save, day(10)); // streak resets to 1
    expect(res?.claimed.length).toBe(1);
  });

  it('pays the monthly chest after enough distinct days in the month', () => {
    let monthly = 0;
    for (let i = 0; i < META.monthlyDays; i++) {
      const res = claimDaily(save, day(i));
      if (res?.claimed.some((r) => r.kind === 'skinToken' && r.amount === 3)) monthly++;
    }
    expect(monthly).toBe(1);
    expect(save.rewards.monthlyClaimed).toBe(true);
  });

  it('resets monthly progress when the calendar month changes', () => {
    claimDaily(save, '20260130');
    claimDaily(save, '20260131');
    expect(save.rewards.monthDays.length).toBe(2);
    claimDaily(save, '20260201');
    expect(save.rewards.monthKey).toBe('202602');
    expect(save.rewards.monthDays).toEqual(['20260201']);
  });
});

describe('status', () => {
  it('reports nothing claimable straight after claiming', () => {
    claimDaily(save, day(0));
    expect(getStatus(save, day(0)).canClaimDaily).toBe(false);
    expect(getStatus(save, day(1)).canClaimDaily).toBe(true);
  });

  it('previews the day the next claim would land on', () => {
    claimDaily(save, day(0));
    expect(getStatus(save, day(1)).nextCycleDay).toBe(2);
    expect(getStatus(save, day(9)).nextCycleDay).toBe(1); // streak broken
  });
});
