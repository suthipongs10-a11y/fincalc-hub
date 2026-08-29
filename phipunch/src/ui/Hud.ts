import { t } from '@/i18n';
import { FIELD, T } from '@/config/tuning';
import type { Run } from '@/core/Run';
import type { GameEvent } from '@/core/types';

/**
 * The heads-up display, as HTML over the canvas.
 *
 * It reads the run rather than being told about it, with one exception: the
 * floating text, which is driven by events because "you hit that" is a moment,
 * not a state.
 *
 * The combo readout pulses on the band's beat. That is not decoration — GDD
 * §6.1 wants the player to feel the tempo, and a number that throbs in time
 * with the music is the cheapest possible way to put the beat on screen where
 * a player watching the lanes can still see it.
 */
export class Hud {
  private root: HTMLElement;
  private score!: HTMLElement;
  private stage!: HTMLElement;
  private hearts!: HTMLElement;
  private weapon!: HTMLElement;
  private combo!: HTMLElement;
  private duel!: HTMLElement;
  private arrows!: HTMLElement;
  private ultFill!: HTMLElement;
  private ultGauge!: HTMLElement;
  private mountFill!: HTMLElement;
  private mountGauge!: HTMLElement;

  /** Taps seen, so the lane hints can retire once they are understood. */
  private taps = 0;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'hud';
    this.root.innerHTML = `
      <div class="hud__top">
        <div>
          <div class="hud__score">0</div>
          <div class="hud__stage"></div>
        </div>
        <div class="hud__right">
          <div class="hud__hearts"></div>
          <div class="hud__weapon"></div>
        </div>
      </div>
      <div class="hud__combo"></div>
      <div class="hud__duel hidden"></div>
      <div class="hud__arrows"><span>&#9664;</span><span>&#9654;</span></div>
      <div class="hud__gauges">
        <div class="gauge gauge--ult"><div class="gauge__fill"></div><div class="gauge__label"></div></div>
        <div class="gauge gauge--mount"><div class="gauge__fill"></div><div class="gauge__label"></div></div>
      </div>`;
    parent.appendChild(this.root);

    const q = <T extends HTMLElement>(sel: string): T => this.root.querySelector(sel) as T;
    this.score = q('.hud__score');
    this.stage = q('.hud__stage');
    this.hearts = q('.hud__hearts');
    this.weapon = q('.hud__weapon');
    this.combo = q('.hud__combo');
    this.duel = q('.hud__duel');
    this.arrows = q('.hud__arrows');
    this.ultGauge = q('.gauge--ult');
    this.mountGauge = q('.gauge--mount');
    this.ultFill = this.ultGauge.querySelector('.gauge__fill') as HTMLElement;
    this.mountFill = this.mountGauge.querySelector('.gauge__fill') as HTMLElement;
  }

  show(on: boolean): void {
    this.root.classList.toggle('hidden', !on);
  }

  /** `beatPhase` is 0..1 through the current beat, from the band. */
  sync(run: Run, beatPhase: number): void {
    const a = run.arena;
    this.score.textContent = String(Math.floor(run.totalScore + a.score));
    this.stage.textContent =
      run.mode === 'survival'
        ? t('scene.' + run.scene.key)
        : `${t('hud.stage', { n: run.stage })} · ${t('scene.' + run.scene.key)} · ${t('hud.left', {
            n: Math.max(0, run.spawner.done() ? 0 : Math.ceil((1 - run.spawner.progress()) * 100)),
          })}%`;

    const full = Math.max(0, a.hearts);
    this.hearts.textContent = '♥'.repeat(full) + '♡'.repeat(Math.max(0, T.HEARTS - full));
    this.weapon.textContent = a.weapon ? t('hud.weapon', { n: a.weapon.uses }) : '';

    // Combo: size grows with the chain, and the whole thing breathes on the
    // beat so the tempo is visible as well as audible.
    const on = a.combo > 1;
    this.combo.classList.toggle('hud__combo--on', on);
    if (on) {
      const mult = a.multiplier();
      this.combo.innerHTML =
        `${t('hud.combo')} ${a.combo}` + (mult > 1 ? ` <span class="hud__mult">&times;${mult}</span>` : '');
      const size = Math.min(40, 20 + a.combo * 0.45);
      const punch = 1 + Math.pow(1 - beatPhase, 3) * 0.16;
      this.combo.style.fontSize = `${size * punch}px`;
    }

    if (a.duel) {
      this.duel.classList.remove('hidden');
      this.duel.innerHTML = a.duel.seq
        .map((s, i) => `<span class="${i === a.duel!.at ? 'on' : ''}">${s < 0 ? '◀' : '▶'}</span>`)
        .join('');
    } else {
      this.duel.classList.add('hidden');
    }

    this.ultFill.style.width = `${a.ult * 100}%`;
    this.ultGauge.classList.toggle('gauge--ready', a.ult >= 1);
    (this.ultGauge.querySelector('.gauge__label') as HTMLElement).textContent =
      a.ult >= 1 ? t('hud.ultReady') : t('hud.ult');

    this.mountFill.style.width = `${(a.mounted ? a.mountCharge : a.mountCharge) * 100}%`;
    this.mountGauge.classList.toggle('gauge--ready', a.mounted);
    (this.mountGauge.querySelector('.gauge__label') as HTMLElement).textContent = a.mounted
      ? t('mount.' + a.mountKind.key)
      : t('hud.mountReady');

    if (this.taps > 6) this.arrows.style.opacity = '0';
  }

  /** Events the player should see a word about, as floating text. */
  feed(events: readonly GameEvent[]): void {
    for (const e of events) {
      switch (e.kind) {
        case 'whiff':
          this.float(t('msg.whiff'), e.side ?? 1, 0.35, '#ff8a80');
          break;
        case 'friendly':
          this.float(t('msg.friendly'), e.side ?? 1, 0.4, '#ff5252');
          break;
        case 'heal':
          this.float(t('msg.heal'), e.side ?? 1, 0.4, '#86efac');
          break;
        case 'parry':
          this.float(t('msg.parry'), e.side ?? 1, 0.45, '#ffffff');
          break;
        case 'gong':
          this.float(t('msg.gong'), e.side ?? 1, 0.4, '#fbbf24');
          break;
        case 'hit':
          if ((e.n ?? 0) > 0) this.float(t('msg.hitsLeft', { n: e.n ?? 0 }), e.side ?? 1, 0.32, '#ffd23f');
          break;
        case 'boon':
          this.float(t('boon.' + (e.key ?? '')), 0, 0.58, '#ffe066');
          break;
        case 'mount':
          this.float(t('msg.mount', { name: t('mount.' + (e.key ?? '')) }), 0, 0.5, '#a7f3d0');
          break;
        case 'duelStart':
          this.float(t('msg.duel'), 0, 0.5, '#ffd23f');
          break;
        case 'duelWin':
          this.float(t('msg.duelWin'), 0, 0.5, '#ffd23f');
          break;
        case 'duelFail':
          this.float(t('msg.duelFail'), 0, 0.5, '#ff5252');
          break;
        default:
          break;
      }
    }
  }

  countTap(): void {
    this.taps++;
  }

  /**
   * A word at a place on screen.
   *
   * Positions are given in the same logical space the simulation uses and
   * converted here, so a message about something on the left lane appears over
   * the left lane at any window size.
   */
  private float(text: string, side: number, height: number, colour: string): void {
    const el = document.createElement('div');
    el.className = 'float';
    el.textContent = text;
    el.style.color = colour;
    const scale = window.innerHeight / FIELD.H;
    el.style.left = `${window.innerWidth / 2 + side * 62 * scale}px`;
    el.style.top = `${window.innerHeight * (1 - height)}px`;
    this.root.appendChild(el);
    setTimeout(() => el.remove(), 800);
  }
}
