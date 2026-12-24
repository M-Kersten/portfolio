// What's going on at the mailbox from one frame to the next: where the letters
// are, how far the door's open, whether the flag's up. One of these, stepped
// once a frame, that the pieces of the scene all read.
import type { CatmullRomCurve3 } from 'three';
import { easeIn, easeInOut } from '../../lib/ease';
import { play } from '../../lib/sound';
import { spring, wobble } from '../../lib/spring';

/** How long a letter takes that you send off yourself. */
const FLIGHT = 1.35;
/** And one that comes out, to you: gathering speed, as it's got somewhere to be. */
const DELIVERY = 1.7;
/** No letter goes faster than this (its whole way, per second): however far you
 *  jump down the page, you see it come. */
const TOP = 1.05;
/** How soon after yours went in there's a reply being typed, and for how long. */
const REPLY = [1.1, 9];

export interface Letter {
  way: CatmullRomCurve3;
  /** how far along it is, 0 → 1 (it's in the tin) */
  t: number;
  age: number;
}

export class Act {
  /** The letter that comes down the page with you: as far along as you've scrolled. */
  p = 0;
  goal = 0;
  private pace = { v: 0 };
  /** the ones that left the email address when you pressed it */
  sent: Letter[] = [];
  /** the one that comes out, with my CV in it */
  out: Letter | null = null;
  /** There's nothing in it for the postman: it's just been. (So the flag's down,
   *  until something goes in again.) */
  private fetched = false;
  /** since the last of those went in */
  private since = Infinity;
  /** You're at the email address, or at the mailbox itself. */
  near = false;

  /** the door, 0 shut → 1 hanging open */
  door = 0;
  private swing = { v: 0 };
  private ajar = 0;
  /** since it last fell shut */
  shut = 9;
  /** the flag, 0 down → 1 up */
  flag = 0;
  private lift = { v: 0 };
  /** the bubble over it, 0 → 1 */
  reply = 0;
  private pop = { v: 0 };
  time = 0;

  post(way: CatmullRomCurve3) {
    if (this.sent.length > 3) return;
    this.sent.push({ way, t: 0, age: 0 });
    play('page-turn', { volume: 0.35, rate: 1.1 });
  }

  /** One the other way. The door's opened for it first. */
  deliver(way: CatmullRomCurve3) {
    if (this.out) return;
    this.out = { way, t: 0, age: 0 };
    this.since = Infinity;
    this.fetched = true;
  }

  /** Everything where it ends up: the letter in, the door shut, the flag up. */
  rest() {
    this.p = this.goal = this.flag = 1;
    this.door = this.reply = 0;
  }

  step(dt: number) {
    this.time += dt;
    const next = spring(this.p, this.goal, this.pace, dt, 0.42) - this.p;
    if (Math.abs(next) > dt * TOP) this.pace.v = Math.sign(next) * TOP;
    this.p = Math.max(0, Math.min(1, this.p + Math.max(-dt * TOP, Math.min(dt * TOP, next))));
    if (this.goal === 1 && this.p > 0.998) this.p = 1;

    this.since += dt;
    for (const l of this.sent) {
      l.age += dt;
      l.t = easeInOut(l.age / FLIGHT);
    }
    const flying = this.sent.filter((l) => l.t < 1);
    if (flying.length < this.sent.length) this.since = 0;
    this.sent = flying;

    if (this.out && (this.out.age > 0 || this.door > 0.6)) {
      if (!this.out.age) play('page-turn', { volume: 0.35, rate: 1.25 });
      this.out.age += dt;
      this.out.t = easeIn(this.out.age / DELIVERY, 2.1);
      if (this.out.t >= 1) this.out = null;
    }

    // the door: open for whatever's on its way in, and for you
    const coming = (this.p > 0.4 && this.p < 0.985) || flying.length > 0;
    if (coming) this.fetched = false;
    const going = !!this.out && this.out.age < DELIVERY * 0.75;
    this.ajar = coming || going || this.near ? 0.12 : this.ajar - dt;
    const open = this.ajar > 0;
    this.door = wobble(this.door, open ? 1 : 0, this.swing, dt, open ? 1.7 : 2.6, open ? 0.36 : 0.75);
    if (this.door < 0) {
      this.door = 0;
      if (this.swing.v < -1.2 && this.shut > 0.25) {
        this.shut = 0;
        if (this.since < 9 || this.fetched) play('book-close', { volume: 0.4, rate: 0.8 });
      }
      this.swing.v *= -0.24;
    }
    this.shut += dt;

    // and once that's shut, the flag: there's post
    const up = (this.p >= 0.985 || this.since < Infinity) && !coming && !this.fetched && this.door < 0.3;
    this.flag = wobble(this.flag, up ? 1 : 0, this.lift, dt, up ? 1.9 : 1.4, up ? 0.3 : 0.7);
    const typing = this.since > REPLY[0] && this.since < REPLY[1] && !coming;
    this.reply = Math.max(0, wobble(this.reply, typing ? 1 : 0, this.pop, dt, typing ? 2.4 : 3.2, typing ? 0.45 : 1));
  }
}
