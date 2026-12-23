// How a drawing stands up. Every line becomes a rope, and whatever a line goes
// all the way round (or nearly: nobody closes a circle exactly) or has been
// coloured in fills up like a cushion, fullest in the middle. So a scribble
// turns into something with a front, a back and sides, and it's still your
// scribble.
//
// It's worked out on a grid over the drawing. For every spot: how far it is
// from the nearest line; whether it's inside something; and, inside, how far up
// the cushion comes there, which is what a skin does that's held at the edge
// and blown up from below (Poisson's equation). Its height squared is what all
// of this is kept as: ropes and cushions can then simply be added up, and it
// falls away to nothing at the edge as steeply as something round does.
import { curve, lengthOf, LINE, type Sketch } from '../../lib/sketch';

/** The grid (units of the sheet), and half the thickness of a line's rope. */
const CELL = 5;
export const ROPE = 13;
/** (how far in one runs out into a cushion) */
const PIPE = 17;
/** How much air goes in, and how far in from its edge a cushion has all of it. */
const AIR = 1.5;
const HEM = 24;
/** The widest gap in an outline that still counts as closed is twice the last of these. */
const GAPS = [6, 13, 24, 38];

export interface Puff {
  position: Float32Array;
  normal: Float32Array;
  /** how far each spot is from the nearest line of every pencil: what's painted
   *  as line, in which colour, and what's skin */
  near: Float32Array;
  index: Uint32Array;
  /** where it is on the sheet */
  box: { x0: number; y0: number; x1: number; y1: number };
  /** where a pair of eyes goes: how big each is, and where (on the sheet, and how far in front of it) */
  eyes: { r: number; at: [x: number, y: number, z: number][] };
  /** where there's a seam to sew a label in, if there's one */
  seam: { x: number; y: number } | null;
}

export function inflate(sketch: Sketch): Puff | null {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const segs: [ax: number, ay: number, bx: number, by: number, pen: number][] = [];
  for (const line of sketch) {
    const s = curve(line);
    if (s.length < 2) continue;
    for (let i = 0; i < s.length; i += 2) {
      x0 = Math.min(x0, s[i]);
      x1 = Math.max(x1, s[i]);
      y0 = Math.min(y0, s[i + 1]);
      y1 = Math.max(y1, s[i + 1]);
      if (i) segs.push([s[i - 2], s[i - 1], s[i], s[i + 1], line.pen]);
    }
    if (s.length === 2) segs.push([s[0], s[1], s[0], s[1], line.pen]);
    // a line that comes back to about where it began was meant to
    const [ex, ey] = [s[s.length - 2], s[s.length - 1]];
    const gap = Math.hypot(ex - s[0], ey - s[1]);
    if (s.length > 8 && gap < Math.min(150, lengthOf(s) * 0.16)) segs.push([ex, ey, s[0], s[1], line.pen]);
  }
  if (!segs.length) return null;

  const pad = ROPE + 3 * CELL;
  const ox = x0 - pad;
  const oy = y0 - pad;
  const cols = Math.ceil((x1 - x0 + 2 * pad) / CELL) + 1;
  const rows = Math.ceil((y1 - y0 + 2 * pad) / CELL) + 1;
  const n = cols * rows;

  // how far from the nearest line
  const reach = GAPS[GAPS.length - 1] + 4 * CELL;
  const measure = (into: Float32Array, [ax, ay, bx, by]: (typeof segs)[number], reach: number) => {
    const dx = bx - ax;
    const dy = by - ay;
    const long = dx * dx + dy * dy || 1;
    const i1 = Math.min(cols - 1, Math.floor((Math.max(ax, bx) + reach - ox) / CELL));
    const j1 = Math.min(rows - 1, Math.floor((Math.max(ay, by) + reach - oy) / CELL));
    for (let j = Math.max(0, Math.ceil((Math.min(ay, by) - reach - oy) / CELL)); j <= j1; j++)
      for (let i = Math.max(0, Math.ceil((Math.min(ax, bx) - reach - ox) / CELL)); i <= i1; i++) {
        const px = ox + i * CELL - ax;
        const py = oy + j * CELL - ay;
        const k = Math.max(0, Math.min(1, (px * dx + py * dy) / long));
        const d = Math.hypot(px - dx * k, py - dy * k);
        const at = j * cols + i;
        if (d < into[at]) into[at] = d;
      }
  };
  const by = [0, 1, 2].map(() => new Float32Array(n).fill(reach));
  for (const s of segs) measure(by[s[4]], s, reach);
  const near = new Float32Array(n);
  for (let at = 0; at < n; at++) near[at] = Math.min(by[0][at], by[1][at], by[2][at]);

  // What's inside: whatever you can't get to from the edge of the grid, if you
  // can't get through a gap this wide. The wider ones find what's left open.
  const body = new Uint8Array(n);
  const todo: number[] = [];
  const add = (at: number) => {
    body[at] = 1;
    todo.push(at);
  };
  const round = [-1, 1, -cols, cols, -cols - 1, -cols + 1, cols - 1, cols + 1];
  for (const gap of GAPS) {
    const out = new Uint8Array(n);
    const go = (at: number) => {
      if (out[at] || near[at] <= gap) return;
      out[at] = 1;
      todo.push(at);
    };
    for (let i = 0; i < cols; i++) go(i), go(n - 1 - i);
    for (let j = 0; j < rows; j++) go(j * cols), go(j * cols + cols - 1);
    while (todo.length) {
      const at = todo.pop()!;
      const i = at % cols;
      if (i) go(at - 1);
      if (i < cols - 1) go(at + 1);
      if (at >= cols) go(at - cols);
      if (at < n - cols) go(at + cols);
    }
    for (let at = 0; at < n; at++) if (near[at] > gap && !out[at] && !body[at]) add(at);
    // and from there up to the line itself: for as long as it keeps getting nearer
    while (todo.length) {
      const at = todo.pop()!;
      for (const by of round) if (!body[at + by] && near[at + by] < near[at] - 0.01) add(at + by);
    }
  }
  // Whatever's been coloured in is inside as well. There the lines lie so close
  // that nothing's left between them, and what gives it away is how far it is to
  // the edge of what's painted: in a line by itself never more than half its width.
  const thick = new Float32Array(n);
  for (let at = 0; at < n; at++) thick[at] = near[at] <= LINE / 2 || body[at] ? 1e3 : 0;
  const reaches = (at: number, by: number, d: number) => (thick[at] = Math.min(thick[at], thick[at + by] + d * CELL));
  for (let at = cols + 1; at < n; at++) reaches(at, -1, 1), reaches(at, -cols, 1), reaches(at, -cols - 1, 1.41), reaches(at, -cols + 1, 1.41);
  for (let at = n - cols - 2; at >= 0; at--) reaches(at, 1, 1), reaches(at, cols, 1), reaches(at, cols + 1, 1.41), reaches(at, cols - 1, 1.41);
  for (let at = 0; at < n; at++) if (!body[at] && thick[at] > LINE * 0.85) add(at);
  while (todo.length) {
    const at = todo.pop()!;
    for (const by of round) if (!body[at + by] && thick[at + by] > LINE / 2) add(at + by);
  }

  // How far in from its outline a spot is. The outline is whatever has the body
  // on one side of it only, so an arm or a fin doesn't pinch the place it's
  // stuck on to; and where a gap got closed, the edge of the body itself.
  const hem = new Float32Array(n).fill(HEM);
  const inside = (x: number, y: number) => body[Math.round((y - oy) / CELL) * cols + Math.round((x - ox) / CELL)] === 1;
  for (const s of segs) {
    const [ax, ay, bx, by] = s;
    const k = (2.5 * CELL) / (Math.hypot(bx - ax, by - ay) || 1);
    const [mx, my, tx, ty] = [(ax + bx) / 2, (ay + by) / 2, (bx - ax) * k, (by - ay) * k];
    let differ = 0; // (here, a bit further back and a bit further on: where an arm starts, one of those does too)
    for (const go of [-1, 0, 1]) if (inside(mx + tx * go - ty, my + ty * go + tx) !== inside(mx + tx * go + ty, my + ty * go - tx)) differ++;
    if (differ > 1) measure(hem, s, HEM);
  }
  for (let at = 0; at < n; at++)
    if (body[at] && near[at] > 1.5 * CELL && round.some((by) => !body[at + by])) {
      const [x, y] = [ox + (at % cols) * CELL, oy + Math.floor(at / cols) * CELL];
      measure(hem, [x, y, x, y, 0], HEM);
    }

  // Blow it up. It's held at the outline, and where that is exactly makes the
  // difference: held at the nearest spot of the grid, anything slanted comes out
  // with steps in it. So right beside the outline the height goes by how far
  // off that is, compared to the next spot in.
  const high = new Float32Array(n);
  const halves: number[][] = [[], []];
  const beside: number[] = [];
  let wide = 0;
  for (let at = 0, run = 0; at < n; at++) {
    run = body[at] ? run + 1 : 0;
    wide = Math.max(wide, run);
    if (!body[at]) continue;
    let next = at;
    if (hem[at] < 1.5 * CELL) for (const by of round) if (body[at + by] && hem[at + by] > hem[next]) next = at + by;
    if (next === at) halves[(Math.floor(at / cols) + (at % cols)) % 2].push(at);
    else beside.push(at, next);
  }
  const push = AIR * CELL * CELL;
  const over = 2 / (1 + Math.sin(Math.PI / Math.max(4, Math.min(wide, rows))));
  for (let k = Math.min(240, 30 + Math.min(wide, rows) * 2); k > 0; k--) {
    for (const half of halves)
      for (const at of half) {
        const to = (high[at - 1] + high[at + 1] + high[at - cols] + high[at + cols] + push) / 4;
        high[at] += over * (to - high[at]);
      }
    for (let b = 0; b < beside.length; b += 2) high[beside[b]] = (high[beside[b + 1]] * hem[beside[b]]) / hem[beside[b + 1]];
  }

  // the ropes on top: round in the air, and on a cushion piping that runs out into it
  for (let at = 0; at < n; at++) {
    const d = near[at];
    if (body[at]) {
      const k = hem[at] / HEM;
      const blown = Math.max(0, high[at]) * k * k * (3 - 2 * k);
      const pipe = Math.max(0, 1 - (d / PIPE) ** 2);
      high[at] = blown + ROPE * ROPE * pipe * pipe * (1 + Math.sqrt(blown) / 16);
    } else high[at] = ROPE * ROPE - d * d;
  }

  // And its skin. Think of the whole thing in a grid of cubes: every cube the
  // surface goes through gets one point, put on that surface, and the points of
  // cubes next to each other are joined up. That's as fine along the thin sides
  // as it is across the front. Only the front's worked out, the back's the same
  // the other way round: cube `k` is the k'th away from the middle.
  const levels = new Uint8Array(n); // how many of the grid's levels a spot is inside of, from the middle up
  for (let at = 0; at < n; at++) if (high[at] > 0) levels[at] = Math.ceil(Math.sqrt(high[at]) / CELL);
  const first = new Int32Array(n); // a column of cubes: its first point, and which cube that's in
  const from = new Uint8Array(n);
  let count = 0;
  const columns: number[] = [];
  for (let j = 0; j < rows - 1; j++)
    for (let i = 0; i < cols - 1; i++) {
      const at = j * cols + i;
      const l = [levels[at], levels[at + 1], levels[at + cols], levels[at + cols + 1]];
      const most = Math.max(...l);
      if (!most) continue;
      from[at] = Math.max(0, Math.min(...l) - 1);
      first[at] = count;
      count += most - from[at];
      columns.push(at, most);
    }

  const position = new Float32Array(count * 6);
  const normal = new Float32Array(count * 6);
  const ink = new Float32Array(count * 6);
  const between = (f: Float32Array, at: number, x: number, y: number) => (f[at] * (1 - x) + f[at + 1] * x) * (1 - y) + (f[at + cols] * (1 - x) + f[at + cols + 1] * x) * y;
  const gx = new Float32Array(n);
  const gy = new Float32Array(n);
  for (let at = cols; at < n - cols; at++) {
    gx[at] = (high[at + 1] - high[at - 1]) / 2;
    gy[at] = (high[at + cols] - high[at - cols]) / 2;
  }
  const SIDES = [0, 1, 0, cols, 1, cols + 1, cols, cols + 1];
  let v = 0;
  for (let c = 0; c < columns.length; c += 2) {
    const at = columns[c];
    for (let k = from[at]; k < columns[c + 1]; k++, v++) {
      // the middle of everywhere the surface cuts the cube's edges
      let x = 0;
      let y = 0;
      let z = 0;
      let cuts = 0;
      const cut = (px: number, py: number, pz: number) => {
        x += px;
        y += py;
        z += pz;
        cuts++;
      };
      for (const c of [0, 1, cols, cols + 1]) if (levels[at + c] === k + 1) cut(c % cols, c < cols ? 0 : 1, Math.sqrt(high[at + c]) / CELL);
      for (let e = 0; e < 8; e += 2)
        for (let l = k; l <= k + 1; l++) {
          const [p, q] = [SIDES[e], SIDES[e + 1]];
          if (levels[at + p] > l === levels[at + q] > l) continue;
          const t = (high[at + p] - (l * CELL) ** 2) / (high[at + p] - high[at + q]);
          cut((p % cols) * (1 - t) + (q % cols) * t, (p < cols ? 0 : 1 - t) + (q < cols ? 0 : t), l);
        }
      x /= cuts;
      y /= cuts;
      z /= cuts;
      // and from there straight on to the surface
      let nx = 0;
      let ny = 0;
      for (let go = 0; go < 3; go++) {
        nx = between(gx, at, x, y);
        ny = between(gy, at, x, y);
        const off = between(high, at, x, y) - (z * CELL) ** 2;
        const nz = -2 * z * CELL * CELL;
        const by = off / (nx * nx + ny * ny + nz * nz || 1);
        x = Math.max(0, Math.min(1, x - nx * by));
        y = Math.max(0, Math.min(1, y - ny * by));
        z = Math.max(0, z - nz * by);
      }
      const nz = 2 * z * CELL * CELL;
      const long = Math.hypot(nx, ny, nz) || 1;
      const px = ox + ((at % cols) + x) * CELL;
      const py = oy + (Math.floor(at / cols) + y) * CELL;
      for (const [w, way] of [[v, 1], [v + count, -1]] as const) {
        position.set([px, -py, z * CELL * way], w * 3);
        normal.set([-nx / long, ny / long, (nz / long) * way], w * 3);
        ink.set([between(by[0], at, x, y), between(by[1], at, x, y), between(by[2], at, x, y)], w * 3);
      }
    }
  }

  // joined up: round every edge of the grid that goes from inside to outside
  const index: number[] = [];
  const quad = (a: number, b: number, c: number, d: number, turned: boolean) => {
    if (turned) index.push(a, c, b, a, d, c);
    else index.push(a, b, c, a, c, d);
  };
  const point = (at: number, k: number) => first[at] + k - from[at];
  const wall = (at: number, to: number, beside: number, turned: boolean) => {
    const [a, b] = [levels[at], levels[to]];
    for (let k = Math.min(a, b); k < Math.max(a, b); k++) {
      const flip = turned !== b > a;
      const [p, q] = [point(at - beside, k), point(at, k)];
      if (k) {
        const [r, s] = [point(at - beside, k - 1), point(at, k - 1)];
        quad(r, s, q, p, flip);
        quad(r + count, s + count, q + count, p + count, !flip);
      } else quad(p + count, q + count, q, p, flip);
    }
  };
  for (let j = 1; j < rows - 1; j++)
    for (let i = 1; i < cols - 1; i++) {
      const at = j * cols + i;
      const l = levels[at];
      if (l) {
        const [a, b, c, d] = [point(at - cols - 1, l - 1), point(at - 1, l - 1), point(at, l - 1), point(at - cols, l - 1)];
        quad(a, b, c, d, false);
        quad(a + count, b + count, c + count, d + count, true);
      }
      wall(at, at + 1, cols, true);
      wall(at, at + cols, 1, false);
    }

  // The eyes go where there's room for them between the lines, as big as fits
  // and about where a face would have them. If there's nowhere, they go on top,
  // the way a frog has them.
  const wideAll = x1 - x0;
  const tallAll = y1 - y0;
  const most = Math.max(15, Math.min(46, 0.2 * Math.min(Math.max(wideAll, 120), Math.max(tallAll, 120))));
  let eyes: Puff['eyes'] = { r: 0, at: [] };
  let best = -Infinity;
  for (let r = most; r >= 13; r *= 0.88) {
    const apart = Math.round((1.12 * r) / CELL);
    for (let j = 1; j < rows - 1; j += 2)
      for (let i = apart; i < cols - apart; i += 2) {
        const at = j * cols + i;
        const [a, b] = [at - apart, at + apart];
        if (!body[a] || !body[b] || !body[at] || near[a] < r + 9 || near[b] < r + 9 || near[at] < r * 0.6) continue;
        const [x, y] = [ox + i * CELL, oy + j * CELL];
        const good = (1.1 * r) / most - 1.4 * Math.abs(y - y0 - 0.36 * tallAll) / (tallAll || 1) - 0.6 * Math.abs(x - (x0 + x1) / 2) / (wideAll || 1);
        if (good <= best) continue;
        best = good;
        eyes = { r, at: [a, b].map((e) => [ox + (e % cols) * CELL, y, Math.sqrt(high[e])]) };
      }
  }
  if (!eyes.r) {
    let on = 0;
    while (on < n - 1 && high[on] <= 0) on++;
    const [x, y] = [ox + (on % cols) * CELL, y0];
    eyes = { r: 23, at: [[x - 24, y - 14, 4], [x + 24, y - 14, 4]] };
  }
  // the label's in the seam on the right, a bit below the middle, where that's furthest out
  let seam: Puff['seam'] = null;
  for (let j = Math.round((0.52 * tallAll + y0 - oy) / CELL); j < (0.78 * tallAll + y0 - oy) / CELL; j++)
    for (let i = cols - 1; i > 0; i--)
      if (body[j * cols + i]) {
        const x = ox + i * CELL;
        if (!seam || x > seam.x) seam = { x, y: oy + j * CELL };
        break;
      }
  return {
    position,
    normal,
    near: ink,
    index: new Uint32Array(index),
    box: { x0: x0 - ROPE, y0: y0 - ROPE, x1: x1 + ROPE, y1: y1 + ROPE },
    eyes,
    seam,
  };
}
