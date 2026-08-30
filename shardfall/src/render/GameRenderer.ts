import * as THREE from 'three';
import { T } from '@/config/tuning';
import { materialOf } from '@/config/materials';
import { powerOf, type PowerId } from '@/config/powers';
import { mountOf, type MountId } from '@/config/mounts';
import { GUNS, type GunKey } from '@/config/guns';
import { t } from '@/i18n';
import type { Run } from '@/core/Run';
import type { RunEvent } from '@/core/events';
import { ActorRenderer } from './ActorRenderer';
import { BlockRenderer } from './BlockRenderer';
import { DebrisRenderer } from './DebrisRenderer';
import { FxRenderer } from './FxRenderer';
import { Juice } from './Juice';
import { Scene } from './Scene';
import { WaterRenderer } from './WaterRenderer';
import { paletteAtM, paletteAtRow } from './palette';
import type { FloatText } from '@/ui/FloatText';

/** `#rrggbb` for the float text, which is CSS rather than three.js. */
const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;

/**
 * Draws one run. Reads the core, never writes to it — ARCH.md section 1.
 *
 * It also turns the core's event list into everything the player feels:
 * debris, shake, freeze, flash, rings, floating numbers. That translation
 * lives here rather than in the core because none of it may affect the rules —
 * a phone that drops half the debris to hold 60 fps must still play out the
 * same run (ARCH.md section 4).
 */

const BACKDROP_Z = -1200;

/** How far above the player's top edge a number is born, in px. */
const HEAD_GAP = 16;

export class GameRenderer {
  private readonly root = new THREE.Group();
  private readonly blocks: BlockRenderer;
  private readonly actors: ActorRenderer;

  /** The player put on a different outfit; re-bake the sprite sheet. */
  repaintSprites(): void {
    this.actors.repaintSprites();
  }
  private readonly water: WaterRenderer;
  private readonly debris: DebrisRenderer;
  private readonly fx: FxRenderer;
  readonly juice: Juice;
  private readonly backdrop: THREE.Mesh;
  private readonly skyTop = new THREE.Color();
  private readonly skyBottom = new THREE.Color();
  private readonly scratch = new THREE.Color();
  /**
   * Where the player's head was last frame, in world px.
   *
   * The owner asked for the numbers to pop "บนหัวตัวละคร" — over the character's
   * head — and the events do not carry that: a stomp knows where the creature
   * was, a payout knows where the chain was paid. So the renderer keeps it,
   * refreshed in `draw()`. That is one frame stale when `consume()` reads it,
   * which at 60 fps is sixteen milliseconds of a number's spawn point: less
   * than the width of the glyph, and never wrong in a way anyone can see.
   */
  private readonly head = { x: T.W / 2, y: 0 };

  constructor(private readonly stage: Scene, private readonly floats?: FloatText) {
    stage.scene.add(this.root);
    this.backdrop = this.makeBackdrop();
    this.root.add(this.backdrop);
    this.blocks = new BlockRenderer(this.root);
    this.actors = new ActorRenderer(this.root);
    this.debris = new DebrisRenderer(this.root);
    this.fx = new FxRenderer(this.root);
    this.water = new WaterRenderer(this.root);
    this.juice = new Juice(stage, this.root);
  }

  /**
   * A single unlit gradient quad far behind the play plane.
   *
   * Unlit on purpose: the first game let its backdrop take the key light and
   * the sky ended up brighter than the platforms, so the eye kept landing on
   * the part of the screen that could not be stood on.
   */
  private makeBackdrop(): THREE.Mesh {
    // Sized to just cover the view at its own depth, so the full sky-to-deep
    // gradient maps onto the screen.
    const dist = Scene.DIST - BACKDROP_Z;
    const height = 2 * dist * Math.tan((40 * Math.PI) / 360) * 1.04;
    const geo = new THREE.PlaneGeometry((height * T.W) / T.H, height);
    const colours = new Float32Array(geo.attributes.position.count * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, depthWrite: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = -10;
    return mesh;
  }

  private paintBackdrop(metres: number): void {
    const pal = paletteAtM(Math.max(0, metres));
    this.skyTop.setHex(pal.sky);
    this.skyBottom.setHex(pal.deep);
    const geo = this.backdrop.geometry as THREE.PlaneGeometry;
    const pos = geo.attributes.position;
    const col = geo.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const c = pos.getY(i) > 0 ? this.skyTop : this.skyBottom;
      col.setXYZ(i, c.r, c.g, c.b);
    }
    col.needsUpdate = true;
  }

  /** The colour a broken block should throw. */
  private debrisColour(tile: number, row: number): number {
    const mat = materialOf(tile);
    const paint = mat?.paint ?? 'dirt';
    if (typeof paint === 'number') return paint;
    return paletteAtRow(row)[paint];
  }

  /**
   * Turn one frame of core events into pieces, shake, freeze and light.
   *
   * The order here follows GDD section 3.2's checklist rather than the order
   * the events happen to arrive in, so every breakable thing gets the same
   * treatment and none of them can quietly be missing one.
   */
  consume(events: readonly RunEvent[]): void {
    for (const e of events) {
      switch (e.t) {
        case 'break': {
          const mat = materialOf(e.tile);
          const col = this.debrisColour(e.tile, e.r);
          this.debris.spawn(e.x, e.y, e.pieces, col, mat?.debrisSize ?? [1.6, 3.2]);
          // Powder, always: a block that turns entirely into tidy cubes looks
          // deleted rather than broken. How much of it, and whether the strike
          // throws sparks, is the material's own business.
          this.fx.puff(e.x, e.y, Math.round(e.pieces * 0.7), col, 60 + (mat?.shake ?? 0) * 30);
          if ((mat?.shake ?? 0) > 0) {
            this.fx.spark(e.x, e.y, 4 + (mat?.shake ?? 0) * 3, mat?.flash ?? 0xffd9a0);
          }
          // And the wall it was part of feels it. The four neighbours flare for
          // a moment, which is what turns one cell going away into a shock
          // running through the rock.
          this.blocks.pulse(e.c, e.r, 0.55);
          this.juice.shake(mat?.shake ?? 0);
          this.juice.hitStop(mat?.hitStop ?? 'soft');
          if (mat?.flash !== undefined) {
            this.juice.burst(mat.flash);
            this.juice.ring(e.x, e.y, mat.flash);
          }
          break;
        }
        case 'crack':
          // A held block still sheds a little, so "it took the hit" is visible.
          this.debris.spawn(e.x, e.y, 3, this.debrisColour(e.tile, e.r), [1.2, 2.2]);
          this.fx.puff(e.x, e.y, 3, this.debrisColour(e.tile, e.r), 40, 5);
          this.fx.spark(e.x, e.y, 2, 0xffe0a8, 170);
          this.blocks.pulse(e.c, e.r, 0.3);
          break;
        case 'spark':
          this.debris.spawn(e.x, e.y, 3, 0xd8d8d8, [1, 1.8]);
          this.fx.spark(e.x, e.y, 5, 0xfff0c0, 300);
          break;
        case 'pickup':
          // A gun says which gun, with the letter off its pod. Everything
          // else the player already knows by its shape.
          if (e.gun) {
            const gun = GUNS[e.gun as GunKey];
            this.floats?.add(`${gun.mark} ${t(gun.key)}`, e.x, e.y - 14, 'name', gun.col);
            this.juice.ring(e.x, e.y, Number.parseInt(gun.col.slice(1), 16));
          }
          break;
        case 'power':
          /*
           * Say what it was.
           *
           * The owner, playing the built game: "ยัง งงๆ ว่าอะไรคืออะไร" —
           * still not sure what anything is. A power-up is met once, in the
           * middle of a fall, and if the game does not name it at that moment
           * it never does. So the name goes up where it was taken, in its own
           * colour, and the line saying what it does goes to the HUD.
           */
          this.floats?.add(t(`power.${e.id}`), e.x, e.y - 14, 'name', hex(powerOf(e.id as PowerId).colour));
          this.juice.ring(e.x, e.y, powerOf(e.id as PowerId).colour);
          this.juice.burst(powerOf(e.id as PowerId).colour);
          this.fx.spark(e.x, e.y, 14, powerOf(e.id as PowerId).colour, 320);
          break;
        case 'hazard':
          // A puff where the player went in, so entering one is visible even
          // when the tile itself is behind them.
          this.fx.puff(e.x, e.y, 8, e.kind === 'jet' ? 0x9fe8ff : 0xd8d4ea, 160, 9);
          break;
        case 'mount':
          // Named for the same reason the power-ups are: it is met once,
          // mid-fall, and the HUD line is easy to miss on the way past.
          this.floats?.add(t(mountOf(e.id as MountId).name), e.x, e.y - 14, 'name', hex(mountOf(e.id as MountId).colour));
          this.juice.ring(e.x, e.y, mountOf(e.id as MountId).colour);
          this.fx.spark(e.x, e.y, 10, 0xd8ffcf, 260);
          break;
        case 'dismount':
          // A hit is the loud one: the creature bolts and the screen knows it.
          this.juice.shake(e.hit ? 2 : 1);
          this.fx.puff(e.x, e.y, 10, 0xd9d0ff, 180, 10);
          break;
        case 'reveal':
          this.juice.burst(0xffd23f);
          this.juice.ring(e.x, e.y, 0xffd23f);
          this.floats?.add('!', e.x, e.y, 1, '#ffd23f');
          break;
        case 'explode':
          this.debris.spawn(e.x, e.y, 16, 0xff8a3d, [2, 5]);
          this.fx.puff(e.x, e.y, 18, 0xffa04a, 200, 12);
          this.fx.spark(e.x, e.y, 18, 0xffd070, 420);
          this.juice.shake(2);
          this.juice.hitStop('crystal');
          this.juice.burst(0xffb038);
          this.juice.ring(e.x, e.y, 0xffb038);
          break;
        case 'chunk':
          this.fx.puff(e.x, e.y, 5, 0x9a9086, 70);
          this.juice.shake(1);
          break;
        case 'crush':
          this.debris.spawn(e.x, e.y, 8, 0x8d8d8d, [2, 4]);
          this.fx.puff(e.x, e.y, 8, 0x9a9086, 120, 9);
          this.juice.shake(1);
          this.juice.hitStop('hard');
          break;
        case 'kill':
          this.debris.spawn(e.x, e.y, 9, 0xffd23f, [1.8, 3.4]);
          break;
        case 'stomp':
          this.juice.shake(1);
          this.juice.hitStop('hard');
          this.debris.spawn(e.x, e.y, 10, 0xffd23f, [1.8, 3.6]);
          // No number here. The chain used to put a small `×3` where the
          // creature was; the combo banner now says the same thing bigger, in
          // one place, and holds it for the whole chain. Two things announcing
          // one event is how a screen gets noisy — the owner asked for the
          // banner "ด้วย", as well as the score numbers, not as a duplicate
          // of something already on screen.
          break;
        case 'hurt':
          this.juice.shake(2);
          this.juice.burst(0xff2d55);
          this.juice.hitStop('hard');
          break;
        case 'bossHit':
          this.juice.shake(1);
          this.juice.hitStop('hard');
          this.debris.spawn(e.x, e.y, 8, 0xffffff, [1.6, 3]);
          this.fx.spark(e.x, e.y, 10, 0xffffff, 330);
          break;
        case 'clang':
          this.debris.spawn(e.x, e.y, 4, 0xd8d8d8, [1, 2]);
          // Bullets ringing off armour is the tell that this is the wrong
          // place to shoot, so it gets sparks and no powder at all.
          this.fx.spark(e.x, e.y, 7, 0xffe9b0, 300);
          break;
        case 'bossDown':
          // GDD calls this the moment people record. It gets everything.
          this.juice.shake(2);
          this.juice.hitStop('boss');
          this.juice.slowMo(0.6);
          this.juice.burst(0xfff0a0);
          this.juice.ring(e.x, e.y, 0xfff0a0);
          this.debris.spawn(e.x, e.y, 40, 0xffd23f, [2, 5]);
          this.floats?.add('!', e.x, e.y, 2, '#ffd23f');
          break;
        case 'shielded':
          this.juice.burst(0x7ff6ff);
          this.juice.shake(1);
          break;
        case 'reward':
          // GDD section 3.2: the combo tiers are the moments worth slowing for.
          this.juice.slowMo();
          this.juice.burst(0x7ff6ff);
          this.juice.ring(e.x, e.y, 0x7ff6ff);
          break;
        case 'score':
          // The one float that has somewhere to be: it is crystals, and the
          // crystal counter is in the corner. Popping over the head and flying
          // there is what makes the total worth glancing at.
          this.floats?.add(`+${e.n}`, this.head.x, this.head.y, e.n >= 40 ? 2 : 1, '#7ff6ff', true);
          break;
        default:
          break;
      }
    }
  }

  /**
   * `alpha` is how far the frame sits between the last two simulation steps.
   * Only the camera is interpolated: it is what every other pixel is measured
   * against, so smoothing it smooths the whole picture, and the actors stay on
   * exactly the coordinates the rules put them at.
   */
  draw(run: Run, dt: number, alpha = 1): void {
    const camY = run.prev.camY + (run.camY - run.prev.camY) * alpha;
    this.head.x = run.player.x + run.player.w / 2;
    this.head.y = run.player.y - HEAD_GAP;
    this.stage.follow(camY);
    this.backdrop.position.set(0, -(camY + T.H / 2), BACKDROP_Z);
    this.paintBackdrop(run.depth);
    this.blocks.sync(run, camY, dt);
    this.actors.sync(run);
    this.debris.update(dt, run.grid, camY);
    this.fx.update(dt);
    this.water.sync(run.waterY, run.time);
    this.juice.update(dt);
    this.juice.applyTo(camY);
    this.floats?.update(dt, camY);
    void this.scratch;
  }

  /** Instance usage, for the `?debug=1` overlay. */
  pool(): { used: number; size: number } {
    return {
      used: this.debris.used,
      size: this.debris.capacity,
    };
  }

  /** Dust and sparks alive, against the section 3 particle budget. */
  particles(): { used: number; size: number } {
    return { used: this.fx.used, size: T.BUDGET.particles };
  }

  /** Blocks and actors drawn, for the debug overlay's second line. */
  counts(): { blocks: number; actors: number } {
    return { blocks: this.blocks.used, actors: this.actors.used };
  }

  destroy(): void {
    this.stage.scene.remove(this.root);
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else mat?.dispose();
    });
  }
}
