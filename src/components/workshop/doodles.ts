// What the pencil draws by itself while nobody's at the bench, to show what
// happens to a drawing here. By hand: each line's a few points it bends at.
import type { Pen, Sketch, Stroke } from '../../lib/sketch';

const line = (pen: Pen, ...at: Stroke) => ({ pen, at });
/** A round thing, not quite closed and not quite round. */
function round(pen: Pen, x: number, y: number, r: number, tall = 1) {
  const at: Stroke = [];
  for (let i = 0; i <= 12; i++) {
    const a = -1.5 + (i / 12) * 6.42;
    const k = 1 + 0.035 * Math.sin(a * 2 + x);
    at.push(x + r * k * Math.cos(a), y + r * k * tall * Math.sin(a));
  }
  return { pen, at };
}
const dot = (pen: Pen, x: number, y: number) => line(pen, x, y);

/** (and the one that lies there where nothing moves) */
export const ROCKET: Sketch = [
  line(0, 500, 62, 562, 150, 596, 280, 592, 420, 566, 496, 500, 506, 434, 496, 408, 420, 404, 280, 438, 150, 500, 62),
  round(0, 500, 262, 46),
  line(1, 410, 372, 350, 440, 322, 556, 376, 540, 432, 498),
  line(1, 590, 372, 650, 440, 678, 556, 624, 540, 568, 498),
  line(1, 452, 512, 440, 590, 474, 566, 500, 650, 526, 566, 560, 590, 548, 512),
];
const robot: Sketch = [
  line(2, 352, 214, 500, 204, 648, 212, 668, 236, 662, 466, 640, 494, 500, 500, 362, 494, 338, 468, 332, 236, 352, 214),
  round(0, 500, 326, 78),
  dot(0, 514, 334),
  line(1, 408, 446, 440, 424, 470, 448, 500, 424, 530, 448, 560, 424, 592, 446),
  line(2, 426, 500, 424, 606, 376, 616),
  line(2, 574, 500, 576, 606, 624, 616),
  line(2, 500, 204, 504, 128),
  round(1, 506, 96, 26),
  line(2, 332, 330, 262, 376, 254, 440),
  line(2, 668, 330, 742, 286, 758, 206),
];
const dino: Sketch = [
  line(2, 236, 106, 172, 116, 138, 152, 158, 190, 214, 196, 246, 250, 264, 330, 288, 420, 316, 480, 310, 598, 344, 614, 380, 600, 392, 520, 480, 536, 560, 522, 572, 600, 606, 614, 640, 600, 648, 498, 736, 452, 822, 442, 906, 476, 824, 380, 722, 336, 600, 288, 480, 284, 402, 300, 352, 250, 332, 176, 296, 120, 236, 106),
  dot(0, 220, 146),
  round(1, 484, 388, 34),
  round(1, 586, 402, 24),
  round(1, 396, 404, 20),
  line(1, 404, 262, 428, 214, 462, 252, 496, 200, 530, 248, 566, 208, 596, 262),
];
const ghost: Sketch = [
  line(0, 330, 604, 316, 420, 338, 250, 418, 132, 520, 106, 622, 146, 682, 268, 692, 430, 694, 604, 642, 556, 590, 612, 540, 556, 488, 614, 430, 556, 380, 612, 330, 604),
  line(1, 456, 376, 506, 408, 560, 374),
  line(0, 320, 420, 258, 398, 226, 332),
  line(0, 692, 420, 762, 408, 794, 344),
];
export const DOODLES: { sketch: Sketch; eyes?: true }[] = [{ sketch: ghost, eyes: true }, { sketch: ROCKET }, { sketch: robot }, { sketch: dino }];

/** And then what it writes: your turn. */
export const YOUR_TURN: Sketch = [
  // y
  line(1, 214, 300, 222, 344, 252, 356, 280, 336, 286, 298),
  line(1, 286, 298, 284, 380, 262, 424, 226, 418),
  // o
  line(1, 352, 300, 324, 316, 322, 346, 348, 360, 378, 346, 380, 314, 352, 300),
  // u
  line(1, 420, 300, 422, 342, 446, 358, 474, 344, 480, 300),
  line(1, 480, 300, 482, 358),
  // r
  line(1, 528, 302, 530, 358),
  line(1, 530, 322, 552, 302, 578, 304),
  // t
  line(1, 246, 452, 248, 536, 266, 552, 292, 546),
  line(1, 214, 482, 286, 478),
  // u
  line(1, 334, 482, 336, 524, 360, 542, 388, 528, 394, 482),
  line(1, 394, 482, 396, 542),
  // r
  line(1, 442, 484, 444, 542),
  line(1, 444, 506, 466, 486, 492, 488),
  // n
  line(1, 532, 484, 534, 542),
  line(1, 534, 510, 556, 486, 584, 494, 592, 542),
  // and where: an arrow that comes round to the sheet
  line(0, 672, 330, 744, 300, 806, 344, 800, 424, 736, 462, 672, 446),
  line(0, 706, 410, 668, 446, 710, 482),
];
