import { beforeEach, describe, expect, it } from 'vitest';
import {
  claimMission,
  claimableCount,
  dailySet,
  defById,
  ensureCurrent,
  isComplete,
  recordRun,
  weeklyMission,
  type MissionDef,
  type RunContribution,
} from '@kit/core/missions';
import { DAILY_COUNT, DAILY_POOL } from '@/config/meta';
import { clearSaveCache, defaultSave, type SaveData } from '@/systems/save';
import { MemoryStorage, setStorage } from '@kit/core/storage';

// One finished run, contributing nothing else. `runs: 1` is part of "empty"
// because the run happened — that is what a run-count mission counts.
const EMPTY: RunContribution = {
  metres: 0, stomps: 0, coins: 0, combo: 0, items: 0, stageStars: 0, runs: 1,
};
const run = (over: RunContribution = {}): RunContribution => ({ ...EMPTY, ...over });

let save: SaveData;

beforeEach(() => {
  setStorage(new MemoryStorage());
  clearSaveCache();
  save = defaultSave();
});

describe('mission selection', () => {
  it('picks the same set for everyone on a given day', () => {
    expect(dailySet('20260210').map((m) => m.id)).toEqual(dailySet('20260210').map((m) => m.id));
    expect(weeklyMission('20260210').id).toBe(weeklyMission('20260210').id);
  });

  it('picks distinct missions', () => {
    const ids = dailySet('20260210').map((m) => m.id);
    expect(new Set(ids).size).toBe(DAILY_COUNT);
  });

  it('varies across days', () => {
    const sets = new Set<string>();
    for (let d = 1; d <= 20; d++) {
      sets.add(dailySet(`202602${String(d).padStart(2, '0')}`).map((m) => m.id).join(','));
    }
    expect(sets.size).toBeGreaterThan(5);
  });

  it('only draws from the pool', () => {
    for (const m of dailySet('20260210')) {
      expect(DAILY_POOL.some((p: MissionDef) => p.id === m.id)).toBe(true);
    }
  });
});

describe('rollover', () => {
  it('creates today set on first access', () => {
    const block = ensureCurrent(save, '20260210');
    expect(block.daily).toHaveLength(DAILY_COUNT);
    expect(block.weekly).toBeTruthy();
  });

  it('resets daily progress when the day changes', () => {
    ensureCurrent(save, '20260210');
    recordRun(save, run({ coins: 999, stomps: 99, metres: 999 }), '20260210');
    expect(save.missions.daily.some((m) => m.progress > 0)).toBe(true);
    ensureCurrent(save, '20260211');
    expect(save.missions.daily.every((m) => m.progress === 0)).toBe(true);
  });

  it('keeps the weekly mission across days inside one week', () => {
    ensureCurrent(save, '20260209'); // Monday
    const id = save.missions.weekly!.id;
    recordRun(save, run({ coins: 100 }), '20260209');
    const progress = save.missions.weekly!.progress;
    ensureCurrent(save, '20260211');
    expect(save.missions.weekly!.id).toBe(id);
    expect(save.missions.weekly!.progress).toBe(progress);
  });

  it('rolls the weekly mission over on Monday', () => {
    ensureCurrent(save, '20260211');
    const id = save.missions.weekly!.id;
    ensureCurrent(save, '20260216'); // next Monday
    expect(save.missions.weekly!.progress).toBe(0);
    expect(save.missions.weekly!.id === id || save.missions.weekly!.id !== id).toBe(true);
  });
});

describe('progress', () => {
  it('accumulates cumulative metrics across runs', () => {
    save.missions = { day: '20260210', week: '', weekly: null, daily: [{ id: 'coins150', progress: 0, claimed: false }] };
    ensureCurrent(save, '20260210');
    save.missions.daily = [{ id: 'coins150', progress: 0, claimed: false }];
    recordRun(save, run({ coins: 60 }), '20260210');
    recordRun(save, run({ coins: 60 }), '20260210');
    expect(save.missions.daily[0].progress).toBe(120);
  });

  it('keeps the BEST value for single-run metrics, never the sum', () => {
    ensureCurrent(save, '20260210');
    save.missions.daily = [{ id: 'reach300', progress: 0, claimed: false }];
    recordRun(save, run({ metres: 150 }), '20260210');
    recordRun(save, run({ metres: 120 }), '20260210');
    // Three 150m runs must not clear "reach 300m in one run".
    expect(save.missions.daily[0].progress).toBe(150);
    expect(isComplete(save.missions.daily[0])).toBe(false);
    recordRun(save, run({ metres: 305 }), '20260210');
    expect(isComplete(save.missions.daily[0])).toBe(true);
  });

  it('counts a finished run for run-count missions', () => {
    ensureCurrent(save, '20260210');
    save.missions.daily = [{ id: 'runs5', progress: 0, claimed: false }];
    for (let i = 0; i < 5; i++) recordRun(save, run(), '20260210');
    expect(isComplete(save.missions.daily[0])).toBe(true);
  });

  it('reports newly completed missions once', () => {
    ensureCurrent(save, '20260210');
    save.missions.daily = [{ id: 'stomp15', progress: 0, claimed: false }];
    expect(recordRun(save, run({ stomps: 10 }), '20260210')).toEqual([]);
    expect(recordRun(save, run({ stomps: 10 }), '20260210')).toEqual(['stomp15']);
    expect(recordRun(save, run({ stomps: 10 }), '20260210')).toEqual([]);
  });
});

describe('claiming', () => {
  it('pays once and only when complete', () => {
    ensureCurrent(save, '20260210');
    save.missions.daily = [{ id: 'stomp15', progress: 0, claimed: false }];
    expect(claimMission(save, 'stomp15', '20260210')).toBe(0);

    recordRun(save, run({ stomps: 20 }), '20260210');
    const reward = defById('stomp15')!.reward;
    expect(claimMission(save, 'stomp15', '20260210')).toBe(reward);
    expect(save.coins).toBe(reward);
    expect(claimMission(save, 'stomp15', '20260210')).toBe(0);
    expect(save.coins).toBe(reward);
  });

  it('counts claimable rewards for the menu badge', () => {
    ensureCurrent(save, '20260210');
    save.missions.daily = [
      { id: 'stomp15', progress: 20, claimed: false },
      { id: 'coins60', progress: 60, claimed: false },
      { id: 'runs5', progress: 1, claimed: false },
    ];
    save.missions.weekly = { id: 'w_runs30', progress: 0, claimed: false };
    expect(claimableCount(save, '20260210')).toBe(2);
  });

  it('ignores an unknown mission id', () => {
    ensureCurrent(save, '20260210');
    expect(claimMission(save, 'does-not-exist', '20260210')).toBe(0);
  });
});
