import { updateSave, type SaveData } from '@/systems/save';

/**
 * Share and invite.
 *
 * Uses the Web Share sheet where the platform has one (which is every phone
 * this ships to) and falls back to the clipboard. Under Capacitor the same two
 * calls become the Share plugin; the callers never change.
 */

export interface ShareResult {
  ok: boolean;
  /** True when the text went to the clipboard rather than a share sheet. */
  copied: boolean;
}

function baseUrl(): string {
  try {
    const l = globalThis.location;
    return l ? `${l.origin}${l.pathname}` : 'https://sky-climber.app/';
  } catch {
    return 'https://sky-climber.app/';
  }
}

export function inviteLink(save: SaveData): string {
  return `${baseUrl()}?ref=${encodeURIComponent(save.profile.inviteCode)}`;
}

async function push(title: string, text: string, url: string): Promise<ShareResult> {
  const nav = globalThis.navigator as Navigator & {
    share?: (d: { title?: string; text?: string; url?: string }) => Promise<void>;
  };
  try {
    if (nav?.share) {
      await nav.share({ title, text, url });
      return { ok: true, copied: false };
    }
  } catch {
    // A cancelled share sheet throws; fall through to the clipboard so the
    // player still ends up with something they can paste.
  }
  try {
    await nav?.clipboard?.writeText(`${text} ${url}`);
    return { ok: true, copied: true };
  } catch {
    return { ok: false, copied: false };
  }
}

export async function shareScore(metres: number, text: string): Promise<ShareResult> {
  const save = updateSave((s) => {
    s.stats.sharesSent++;
  });
  return push('Sky Climber', text.replace('{n}', String(Math.floor(metres))), inviteLink(save));
}

export async function inviteFriends(text: string): Promise<ShareResult> {
  const save = updateSave((s) => {
    s.stats.invitesSent++;
  });
  return push('Sky Climber', text.replace('{n}', String(Math.floor(save.best.infinity))), inviteLink(save));
}

/**
 * Record who invited this player, once. Phase 5 pays both sides a bonus once
 * there is a server to verify it; storing the referrer now means early players
 * are not lost when that lands.
 */
export function captureReferral(): string | null {
  try {
    const params = new URLSearchParams(globalThis.location?.search ?? '');
    const ref = params.get('ref');
    if (!ref) return null;
    let stored: string | null = null;
    updateSave((s) => {
      if (!s.profile.invitedBy && ref !== s.profile.inviteCode) {
        s.profile.invitedBy = ref.toUpperCase().slice(0, 12);
        stored = s.profile.invitedBy;
      }
    });
    return stored;
  } catch {
    return null;
  }
}
