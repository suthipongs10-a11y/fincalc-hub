import { KIT } from '@kit/core/config';
import { loadSave, updateSave, type KitSave } from '@kit/core/save';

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

/**
 * Hook so a game can count its own shares.
 *
 * The counters live in the game's save, not the kit's — a game that does not
 * show "invites sent" anywhere should not be made to store it.
 */
let onShared: ((kind: 'score' | 'invite') => void) | undefined;

export function configureSocial(opts: { onShared?: (kind: 'score' | 'invite') => void }): void {
  onShared = opts.onShared;
}

function baseUrl(): string {
  if (KIT.shareBaseUrl) return KIT.shareBaseUrl;
  try {
    const l = globalThis.location;
    return l ? `${l.origin}${l.pathname}` : '';
  } catch {
    return '';
  }
}

export function inviteLink(save: KitSave): string {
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

/** Share a finished run. `{n}` in the text is replaced with `score`. */
export async function shareScore(score: number, text: string): Promise<ShareResult> {
  onShared?.('score');
  const save = loadSave();
  return push(KIT.appName, text.replace('{n}', String(Math.floor(score))), inviteLink(save));
}

/** Share an invite link. `{n}` is replaced with `score`, usually the best. */
export async function inviteFriends(text: string, score = 0): Promise<ShareResult> {
  onShared?.('invite');
  const save = loadSave();
  return push(KIT.appName, text.replace('{n}', String(Math.floor(score))), inviteLink(save));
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
