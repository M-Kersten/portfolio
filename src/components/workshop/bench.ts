// The bench (Workshop.tsx): what's on the sheet, which pencil's in the hand and
// whose hand that is, and whether the drawing's to stand up. The page draws on
// it and the scene shows it, so it belongs to neither: there's no React in here
// and no three.
import { curve, lengthOf, LINE, SHEET, simplify, type Line, type Pen, type Sketch, type Stroke } from '../../lib/sketch';

/** The pencils, in the colours of the model's three floors: on paper, where
 *  the ones the screen glows with would be too pale to read. */
export const INKS = ['#0fb2be', '#f2683c', '#6cc02c'] as const;
const PAPER = '#f4f6f5';
const DOT = '#d3dbde';
/** what's left on the paper of a drawing that's got up and gone */
const DENT = '#e2e8e9';

export interface Look {
  /** whose drawing it is: mine, showing how it's done, or yours */
  who: 'show' | 'you';
  /** whether it's to be standing */
  up: boolean;
  /** whether it's got the eyes I put on */
  eyes: boolean;
  pen: Pen;
  lines: number;
}

export class Bench {
  look: Look = { who: 'show', up: false, eyes: false, pen: 0, lines: 0 };
  /** What you've called it. */
  name = '';
  /** What came along in a link, for as long as it's being drawn again. */
  sent: Sketch | null = null;
  /** The lines that are finished. */
  sketch: Sketch = [];
  /** The pencil's point: where on the sheet, whether it's over it at all, and pressed down. */
  tip = { x: SHEET.w * 0.5, y: SHEET.h * 0.5, over: false, down: false };
  /** How far you've turned what's standing since the scene last looked, and whether you've hold of it. */
  turned = 0;
  held = false;
  /** How often you've poked it. */
  poked = 0;
  /** I've written that it's your turn: come near and the pencil's yours. */
  asks = false;
  /** Goes up whenever the paper changes, for whoever has a copy of it. */
  painted = 0;
  /** The paper itself, dots and all. */
  readonly paper = document.createElement('canvas');

  private raw: Stroke | null = null;
  private dented = false;
  private ctx: CanvasRenderingContext2D;
  private grain: CanvasPattern;
  private heard = new Set<() => void>();

  constructor(wide = 1400) {
    this.paper.width = wide;
    this.paper.height = (wide * SHEET.h) / SHEET.w;
    this.ctx = this.paper.getContext('2d')!;
    this.ctx.lineCap = this.ctx.lineJoin = 'round';
    this.grain = this.ctx.createPattern(specks(), 'repeat')!;
    this.repaint();
  }

  on = (fn: () => void) => {
    this.heard.add(fn);
    return () => void this.heard.delete(fn);
  };
  now = () => this.look;
  set(to: Partial<Look>) {
    if (Object.entries(to).every(([k, v]) => this.look[k as keyof Look] === v)) return;
    this.look = { ...this.look, ...to };
    this.heard.forEach((fn) => fn());
  }
  /** Something about it changed that isn't in its look. */
  told() {
    this.look = { ...this.look };
    this.heard.forEach((fn) => fn());
  }

  /** Enough watching: what's being drawn again is there at once. */
  skip() {
    const s = this.sent;
    if (!s) return;
    this.sent = null;
    this.drop();
    this.put(s);
    this.told();
  }
  /** The pencil's yours: whatever I was drawing goes. */
  take() {
    this.skip();
    if (this.look.who === 'you') return;
    this.drop();
    this.put([]);
    this.set({ who: 'you', up: false, eyes: false });
  }
  /** It's nobody's for a moment: it lies by the board till there's a hand over the sheet. */
  private drop() {
    this.tip.over = this.tip.down = false;
  }
  /** A clean sheet, and no hard feelings. */
  clear() {
    this.sent = null;
    this.name = '';
    this.drop();
    this.put([]);
    this.set({ up: false, eyes: false });
  }

  // ---- drawing

  begin(x: number, y: number) {
    this.end();
    this.raw = [x, y];
    Object.assign(this.tip, { x, y, down: true, over: true });
    this.mark([x, y, x, y], this.look.pen);
  }
  to(x: number, y: number) {
    Object.assign(this.tip, { x, y });
    const s = this.raw;
    if (!s) return;
    const n = s.length;
    if (Math.hypot(x - s[n - 2], y - s[n - 1]) < 2.5) return;
    this.mark([s[n - 2], s[n - 1], x, y], this.look.pen);
    s.push(x, y);
  }
  end() {
    this.tip.down = false;
    if (!this.raw) return;
    const line: Line = { pen: this.look.pen, at: simplify(this.raw, 2.4) };
    // (a tap's a dot, however much the finger rolled)
    if (lengthOf(line.at) < 8) line.at = line.at.slice(0, 2);
    this.raw = null;
    this.put([...this.sketch, line]);
  }
  /** Whether a line's being drawn right now. */
  get busy() {
    return this.raw !== null;
  }
  put(sketch: Sketch) {
    this.raw = null;
    this.sketch = sketch;
    this.repaint();
    this.set({ lines: sketch.length });
  }
  undo() {
    this.skip();
    this.put(this.sketch.slice(0, -1));
  }
  /** Whether what's drawn has left the paper, and there's only the dent of it. */
  dent(on: boolean) {
    if (on === this.dented) return;
    this.dented = on;
    this.repaint();
  }

  // ---- the paper

  private repaint() {
    const c = this.ctx;
    const k = this.paper.width / SHEET.w;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = PAPER;
    c.fillRect(0, 0, this.paper.width, this.paper.height);
    c.setTransform(k, 0, 0, k, 0, 0);
    c.fillStyle = DOT;
    for (let y = 50; y < SHEET.h; y += 50) for (let x = 50; x < SHEET.w; x += 50) c.fillRect(x - 1.6, y - 1.6, 3.2, 3.2);
    for (const line of this.sketch) this.mark(curve(line), line.pen);
    this.painted++;
  }
  private mark(s: Stroke, pen: Pen) {
    const c = this.ctx;
    c.lineWidth = LINE;
    c.beginPath();
    c.moveTo(s[0], s[1]);
    if (s.length < 4) c.lineTo(s[0] + 0.01, s[1]);
    for (let i = 2; i < s.length; i += 2) c.lineTo(s[i], s[i + 1]);
    c.strokeStyle = this.dented ? DENT : INKS[pen];
    c.stroke();
    if (!this.dented) {
      c.strokeStyle = this.grain;
      c.stroke();
    }
    this.painted++;
  }
}

/** The tooth of the paper, where the pencil didn't quite reach. */
function specks() {
  const c = document.createElement('canvas');
  c.width = c.height = 160;
  const x = c.getContext('2d')!;
  let seed = 7;
  const any = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 2600; i++) {
    x.fillStyle = `rgba(244, 246, 245, ${(0.1 + 0.4 * any() ** 2).toFixed(2)})`;
    const s = 0.8 + 1.8 * any();
    x.fillRect(any() * 160, any() * 160, s * (1 + any()), s);
  }
  return c;
}
