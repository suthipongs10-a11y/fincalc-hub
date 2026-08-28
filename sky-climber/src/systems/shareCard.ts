import { flagOf } from '@/config/countries';
import { skinById } from '@/config/skins';
import { inviteLink } from '@kit/core/social';
import { loadSave, updateSave } from '@/systems/save';

/**
 * Rendered score card for sharing — RESEARCH.md §Phase 5.
 *
 * A screenshot of a number travels much better than a line of text: it survives
 * the crop on every social platform and it carries the character and flag, which
 * is what makes someone want to answer it. Drawn on an offscreen canvas so no
 * asset pipeline is involved.
 */

const W = 1080;
const H = 1080;

export async function buildScoreCard(metres: number): Promise<Blob | null> {
  const save = loadSave();
  const canvas = globalThis.document?.createElement('canvas');
  if (!canvas) return null;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#16305c');
  grad.addColorStop(1, '#0b1020');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Loose starfield so the card is not a flat rectangle. Deterministic, so the
  // same score always produces the same card.
  let seed = Math.floor(metres) * 2654435761;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  for (let i = 0; i < 90; i++) {
    ctx.beginPath();
    ctx.arc(rnd() * W, rnd() * H, rnd() * 5 + 1, 0, Math.PI * 2);
    ctx.fill();
  }

  const font = '"Noto Sans Thai", system-ui, sans-serif';
  ctx.textAlign = 'center';

  ctx.fillStyle = '#f5f7fb';
  ctx.font = `700 76px ${font}`;
  ctx.fillText('ปีนฟ้า', W / 2, 190);
  ctx.fillStyle = '#a9b4c6';
  ctx.font = `400 38px ${font}`;
  ctx.fillText('SKY CLIMBER', W / 2, 248);

  // The character the player actually wears, so the card is recognisably theirs.
  ctx.fillStyle = `#${skinById(save.skins.equipped).color.toString(16).padStart(6, '0')}`;
  ctx.beginPath();
  ctx.arc(W / 2, 400, 70, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = '#ffd166';
  ctx.font = `700 220px ${font}`;
  ctx.fillText(String(Math.floor(metres)), W / 2, 640);
  ctx.fillStyle = '#f5f7fb';
  ctx.font = `500 56px ${font}`;
  ctx.fillText('เมตร', W / 2, 710);

  const name = save.profile.name || 'ผู้เล่น';
  ctx.font = `500 46px ${font}`;
  ctx.fillStyle = '#a9b4c6';
  ctx.fillText(`${flagOf(save.profile.country)}  ${name}`, W / 2, 800);

  ctx.fillStyle = '#4ecdc4';
  ctx.font = `600 40px ${font}`;
  ctx.fillText(`ท้าสู้กัน · รหัส ${save.profile.inviteCode}`, W / 2, 920);

  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
}

export interface CardShareResult {
  ok: boolean;
  /** True when the image itself was shared rather than a text fallback. */
  image: boolean;
}

/**
 * Share the card. Falls back to text + link when the platform cannot share
 * files, which is most desktop browsers.
 */
export async function shareScoreCard(metres: number, text: string): Promise<CardShareResult> {
  // This path builds and shares the image itself rather than going through the
  // kit's `shareScore`, so it counts the share here — otherwise a card share
  // would not be counted at all.
  const save = updateSave((s) => {
    s.stats.sharesSent++;
  });
  const body = text.replace('{n}', String(Math.floor(metres)));
  const url = inviteLink(save);
  const nav = globalThis.navigator as Navigator & {
    share?: (d: { title?: string; text?: string; url?: string; files?: File[] }) => Promise<void>;
    canShare?: (d: { files?: File[] }) => boolean;
  };

  try {
    const blob = await buildScoreCard(metres);
    if (blob && nav?.share) {
      const file = new File([blob], 'sky-climber.png', { type: 'image/png' });
      if (!nav.canShare || nav.canShare({ files: [file] })) {
        await nav.share({ title: 'Sky Climber', text: body, files: [file] });
        return { ok: true, image: true };
      }
    }
  } catch {
    // Cancelled sheet or an unsupported file share: fall through to text.
  }

  try {
    if (nav?.share) {
      await nav.share({ title: 'Sky Climber', text: body, url });
      return { ok: true, image: false };
    }
    await nav?.clipboard?.writeText(`${body} ${url}`);
    return { ok: true, image: false };
  } catch {
    return { ok: false, image: false };
  }
}
