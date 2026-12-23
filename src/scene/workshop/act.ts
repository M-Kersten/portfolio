// What's going on on the bench from one frame to the next: how far up the
// drawing is, how it's turned, and the bounce that's still in it. One of these,
// stepped once a frame, that the pieces of the scene all read.
import { createRef } from 'react';
import type { Mesh } from 'three';
import type { Bench } from '../../components/workshop/bench';
import { play } from '../../lib/sound';
import { spring } from '../../lib/spring';
import { FLAT, LANDS, UP } from './plan';

/** How fast it turns by itself (a turn takes about sixteen seconds). */
const IDLE = 0.4;
const TAU = Math.PI * 2;

export class Act {
  toy = createRef<Mesh>();
  /** its geometry's here */
  ready = false;
  /** how far into standing up it is (plan.ts) */
  t = 0;
  yaw = 0;
  spin = 0;
  /** which way whatever its eyes are on is, from straight ahead (Extras.tsx) */
  glance = 0;
  private turn = { v: 0 };
  private unwind = { v: 0 };
  /** since it landed, for the squash */
  landed = 9;
  /** off the ground (u), and pressed (0 → 1) */
  hop = 0;
  poke = 0;
  private lift = 0;
  private pokes = 0;
  /** It was standing there already when you came. */
  constructor(private there: boolean) {}

  /** It jumps. */
  jump() {
    if (this.hop > 0 || this.t < UP) return;
    this.lift = 6.4;
    this.spin += 3.2;
  }

  step(dt: number, bench: Bench, still: boolean) {
    const up = bench.look.up && this.ready;
    const was = this.t;
    if (!bench.look.up) this.there = false;
    const cut = still || (up && this.there);
    if (cut) {
      this.t = up ? UP : 0;
      this.there = false;
    } else if (up) this.t = Math.min(UP, this.t + dt);
    else if (this.t > 0) {
      // to lie down it has to face the way it was drawn first
      const home = Math.round(this.yaw / TAU) * TAU;
      this.yaw = spring(this.yaw, home, this.unwind, dt, 0.16);
      this.spin = 0;
      if (this.t > LANDS + 0.02 || Math.abs(this.yaw - home) < 0.03) this.t = Math.max(0, this.t - dt * 1.7);
      if (this.t < 0.7) this.yaw = home;
    }
    if (was < LANDS && this.t >= LANDS) this.landed = 0;
    this.landed += dt;
    // (only yours is heard: mine goes on and on, and nobody asked it to)
    const heard = bench.look.who === 'you' && !cut;
    if (heard) {
      if (was === 0 && this.t > 0) play('page-turn', { volume: 0.35, rate: 0.95 });
      if (was < FLAT && this.t >= FLAT) play('book-close', { volume: 0.45, rate: 0.85 });
      if (was < LANDS && this.t >= LANDS) play('ball-bounce', { volume: 0.4, rate: 0.7 });
      if (was >= FLAT && this.t < FLAT) play('page-turn', { volume: 0.3, rate: 1.15 });
    }

    if (up && this.t >= UP) {
      if (bench.turned) {
        this.yaw += bench.turned;
        this.spin = bench.turned / Math.max(dt, 1 / 120);
      } else if (bench.look.eyes && !bench.held && Math.abs(this.spin) < 3) {
        // with eyes in its head it'd rather face whoever's there
        this.turn.v = this.spin;
        this.yaw = spring(this.yaw, Math.round(this.yaw / TAU) * TAU + this.glance * 0.5, this.turn, dt, still ? 0.01 : 0.7);
        this.spin = this.turn.v;
      } else if (!bench.held) {
        const calm = Math.exp(-dt * 1.6);
        this.spin = this.spin * calm + (still ? 0 : IDLE * (this.spin < -0.05 ? -1 : 1)) * (1 - calm);
        this.yaw += Math.max(-14, Math.min(14, this.spin)) * dt;
      }
    } else if (!up && this.t === 0) this.yaw = 0;
    bench.turned = 0;

    if (bench.poked !== this.pokes) {
      this.pokes = bench.poked;
      if (this.hop === 0 && heard) play('ball-flick', { volume: 0.35, rate: 0.8 });
      this.jump();
    }
    if (this.lift || this.hop > 0) {
      this.hop += this.lift * dt;
      this.lift -= 22 * dt;
      if (this.hop <= 0) {
        this.hop = 0;
        this.lift = 0;
        this.landed = 0;
        if (heard) play('ball-bounce', { volume: 0.35, rate: 0.75 });
      }
    }
    // the paper has the drawing on it as long as that's lying down
    bench.dent(this.t > 0);
  }
}
