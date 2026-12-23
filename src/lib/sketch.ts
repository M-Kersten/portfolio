// What you draw in the workshop (the footer: components/workshop): lines on a
// sheet of paper, each kept as the few points it bends at and the pencil it was
// drawn with. Small enough to fit in a link, which is how a sketch gets to me:
// the mail it goes out with has a link that puts it back on the bench (encode,
// decode).

/** The sheet, in units of its own, whatever size it is on your screen. */
export const SHEET = { w: 1000, h: 700 };
/** How thick the pencils draw, in those. */
export const LINE = 20;

/** A run of points: x0, y0, x1, y1 … */
export type Stroke = number[];
/** One pencil for each floor of the model: City, Room, Chip. */
export type Pen = 0 | 1 | 2;
export interface Line {
  pen: Pen;
  /** where it bends; `smooth` makes it a line again */
  at: Stroke;
}
export type Sketch = Line[];

export const lengthOf = (s: Stroke) => {
  let d = 0;
  for (let i = 2; i < s.length; i += 2) d += Math.hypot(s[i] - s[i - 2], s[i + 1] - s[i - 1]);
  return d;
};

/** A line without the points that don't bend it (Douglas and Peucker's way). */
export function simplify(s: Stroke, by = 2.2): Stroke {
  const n = s.length / 2;
  if (n < 3) return s.slice();
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const todo: [number, number][] = [[0, n - 1]];
  while (todo.length) {
    const [a, b] = todo.pop()!;
    const ax = s[a * 2];
    const ay = s[a * 2 + 1];
    const dx = s[b * 2] - ax;
    const dy = s[b * 2 + 1] - ay;
    const long = Math.hypot(dx, dy);
    let far = by;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const ox = s[i * 2] - ax;
      const oy = s[i * 2 + 1] - ay;
      const k = long ? Math.max(0, Math.min(1, (ox * dx + oy * dy) / (long * long))) : 0;
      const d = Math.hypot(ox - dx * k, oy - dy * k);
      if (d > far) {
        far = d;
        at = i;
      }
    }
    if (at < 0) continue;
    keep[at] = 1;
    todo.push([a, at], [at, b]);
  }
  const out: Stroke = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(s[i * 2], s[i * 2 + 1]);
  return out;
}

/** A smooth line through a few points (Catmull and Rom's), a point every `step`. */
export function smooth(p: Stroke, step = 9): Stroke {
  const n = p.length / 2;
  if (n < 3) return p.slice();
  const closed = Math.hypot(p[0] - p[p.length - 2], p[1] - p[p.length - 1]) < 1;
  const at = (i: number, o: 0 | 1) => {
    const k = closed ? (i + n - 1) % (n - 1) : Math.max(0, Math.min(n - 1, i));
    return p[k * 2 + o];
  };
  const out: Stroke = [p[0], p[1]];
  for (let i = 0; i < n - 1; i++) {
    const c = [0, 1].map((o) => [at(i - 1, o as 0), at(i, o as 0), at(i + 1, o as 0), at(i + 2, o as 0)]);
    const parts = Math.max(1, Math.round(Math.hypot(c[0][2] - c[0][1], c[1][2] - c[1][1]) / step));
    for (let k = 1; k <= parts; k++) {
      const t = k / parts;
      for (const [a, b, d, e] of c) out.push(0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t));
    }
  }
  return out;
}

const curves = new WeakMap<Line, Stroke>();
/** The line as it's drawn, bends and all (worked out once). */
export function curve(line: Line): Stroke {
  let c = curves.get(line);
  if (!c) curves.set(line, (c = smooth(line.at)));
  return c;
}

/** What a link can hold: the longest a sketch gets, in bytes (a third more in
 *  letters). Some mail programs cut a mail off at about two thousand letters. */
export const FITS = 900;
const MOST = { lines: 90, points: 700 };

/** The sketch as letters for a link: a byte for every point's place across the
 *  sheet and one for its place down it, after two for the line's pencil and
 *  how many there are. A busy drawing loses its smallest bends until it fits,
 *  and then its last lines. */
export function encode(sketch: Sketch, fits = FITS): string {
  let bytes: number[] = [];
  let lines = sketch.slice(0, MOST.lines);
  for (let by = 2; ; by *= 1.4) {
    if (by > 60) lines = lines.slice(0, -5);
    bytes = [];
    for (const { pen, at } of lines) {
      const p = simplify(at, by).slice(0, MOST.points * 2);
      const n = p.length / 2;
      bytes.push((pen << 6) | (n >> 8), n & 255);
      for (let i = 0; i < p.length; i += 2) bytes.push(byte(p[i] / SHEET.w), byte(p[i + 1] / SHEET.h));
    }
    if (bytes.length <= fits) break;
  }
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
const byte = (k: number) => Math.max(0, Math.min(255, Math.round(k * 255)));

/** And back; null when it isn't one (anybody can type anything in a link). */
export function decode(text: string): Sketch | null {
  if (!/^[\w-]{6,4000}$/.test(text)) return null;
  let raw: string;
  try {
    raw = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  } catch {
    return null;
  }
  const out: Sketch = [];
  for (let i = 0; i < raw.length; ) {
    const head = raw.charCodeAt(i);
    const n = ((head & 63) << 8) | raw.charCodeAt(i + 1);
    const pen = head >> 6;
    if (pen > 2 || !n || n > MOST.points || out.length >= MOST.lines || i + 2 + n * 2 > raw.length) return null;
    const at: Stroke = [];
    for (let k = i + 2; k < i + 2 + n * 2; k += 2) at.push((raw.charCodeAt(k) / 255) * SHEET.w, (raw.charCodeAt(k + 1) / 255) * SHEET.h);
    out.push({ pen: pen as Pen, at });
    i += 2 + n * 2;
  }
  return out.length ? out : null;
}
