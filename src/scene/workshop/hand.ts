// The pencil, drawing by itself: my own doodles while nobody's at the bench,
// and a sketch that came in a link, drawn again the way it was.
import type { Bench } from '../../components/workshop/bench';
import { DOODLES, DRAW_HERE } from '../../components/workshop/doodles';
import { curve, lengthOf, type Sketch } from '../../lib/sketch';
import type { Act } from './act';
import { UP } from './plan';

/** Sheet units a second, on the paper and over it. */
const PACE = { draw: 1150, move: 2300 };

export class Hand {
  private todo: Generator<void, void, number> | null = null;
  private nth = 0;
  /** what it's at: my own show, or drawing again what came in a link */
  private showing = false;
  private sending = false;

  /** Something that came in a link: drawn again, and up it gets. */
  replay(bench: Bench, act: Act, sketch: Sketch) {
    this.sending = true;
    this.todo = this.again(bench, act, sketch);
    this.todo.next(0);
  }
  step(dt: number, bench: Bench, act: Act) {
    const mine = bench.look.who === 'show';
    if ((this.showing && !mine) || (this.sending && !bench.sent)) {
      this.todo = null; // you've taken the pencil
      this.sending = bench.asks = false;
    }
    if (!this.todo && mine) {
      this.todo = this.show(bench, act);
      this.todo.next(0);
    }
    this.showing = mine;
    if (this.todo?.next(dt).done) this.todo = null;
  }

  private *wait(s: number): Generator<void, void, number> {
    let t = 0;
    while (t < s) t += yield;
  }
  private *draw(bench: Bench, sketch: Sketch, pace = 1): Generator<void, void, number> {
    const { tip } = bench;
    tip.over = true;
    for (const line of sketch) {
      const s = curve(line);
      bench.set({ pen: line.pen });
      // over to where it starts, in an arc
      const from = { x: tip.x, y: tip.y };
      const gap = Math.hypot(s[0] - from.x, s[1] - from.y);
      const over = Math.max(0.12, gap / (PACE.move * pace));
      for (let t = 0; t < over; ) {
        t += yield;
        const k = Math.min(1, t / over);
        const e = k * k * (3 - 2 * k);
        bench.to(from.x + (s[0] - from.x) * e, from.y + (s[1] - from.y) * e);
      }
      // and along it, faster where it's straight
      bench.begin(s[0], s[1]);
      const long = Math.max(60, lengthOf(s));
      const takes = Math.max(0.1, long / (PACE.draw * pace));
      let i = 2;
      let gone = 0;
      for (let t = 0; t < takes && i < s.length; ) {
        t += yield;
        const k = Math.min(1, t / takes);
        const goal = lengthOf(s) * (k * k * (3 - 2 * k) * 0.6 + k * 0.4);
        while (i < s.length) {
          const d = Math.hypot(s[i] - s[i - 2], s[i + 1] - s[i - 1]);
          if (gone + d > goal + 0.5) break;
          gone += d;
          bench.to(s[i], s[i + 1]);
          i += 2;
        }
      }
      for (; i < s.length; i += 2) bench.to(s[i], s[i + 1]);
      yield* this.wait(s.length < 4 ? 0.09 : 0.02);
      bench.end();
    }
  }
  private *show(bench: Bench, act: Act): Generator<void, void, number> {
    const { sketch, eyes } = DOODLES[this.nth++ % DOODLES.length];
    bench.put([]);
    yield* this.wait(0.5);
    yield* this.draw(bench, sketch);
    yield* this.wait(0.35);
    bench.set({ up: true });
    while (act.t < UP) yield;
    yield* this.wait(eyes ? 0.9 : 5.6);
    if (eyes) {
      bench.set({ eyes: true });
      yield* this.wait(6.5);
    }
    while (bench.held || Math.abs(act.spin) > 1) yield; // (you're turning it)
    bench.set({ up: false, eyes: false });
    while (act.t > 0) yield;
    yield* this.wait(0.35);
    bench.put([]);
    yield* this.wait(0.3);
    bench.asks = true;
    yield* this.draw(bench, DRAW_HERE, 0.9);
    yield* this.wait(3);
    bench.asks = false;
  }
  private *again(bench: Bench, act: Act, sketch: Sketch): Generator<void, void, number> {
    bench.set({ up: false });
    while (act.t > 0) yield;
    bench.put([]);
    yield* this.wait(0.9); // (the scene's still fading in)
    // however long it took, it doesn't take longer than this again
    const long = sketch.reduce((sum, l) => sum + lengthOf(curve(l)), 0);
    yield* this.draw(bench, sketch, Math.max(1, long / (PACE.draw * 5)));
    bench.put(sketch);
    bench.tip.over = false;
    yield* this.wait(0.3);
    bench.sent = null;
    bench.set({ up: true });
  }
}
