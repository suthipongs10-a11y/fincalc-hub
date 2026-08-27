import { inviteCodeFrom } from '@/systems/save';
import { loadSave, updateSave } from '@/systems/save';

/**
 * Friends by invite code — RESEARCH.md §2.2 ("อันดับเฉพาะเพื่อน").
 *
 * A friend is just a code the player typed in. There is no server to validate
 * it yet, so the list is local and the friends board filters whatever the
 * leaderboard provider returns. When Phase 5 adds a backend, the same list
 * becomes the query and no screen changes.
 */

export type AddResult = 'ok' | 'bad' | 'self' | 'dupe';

const CODE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;

export function normaliseCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function addFriend(raw: string): AddResult {
  const code = normaliseCode(raw);
  if (!CODE.test(code)) return 'bad';
  const save = loadSave();
  if (code === save.profile.inviteCode) return 'self';
  if (save.friends.includes(code)) return 'dupe';
  updateSave((s) => s.friends.push(code));
  return 'ok';
}

export function removeFriend(code: string): void {
  updateSave((s) => {
    s.friends = s.friends.filter((f) => f !== code);
  });
}

export function friendCodes(): string[] {
  return loadSave().friends;
}

/**
 * Whether a ranking row belongs to a friend. Rows carry a player id, so the
 * code is derived the same way it was generated.
 */
export function isFriend(playerId: string): boolean {
  const codes = loadSave().friends;
  if (codes.length === 0) return false;
  return codes.includes(inviteCodeFrom(playerId));
}
