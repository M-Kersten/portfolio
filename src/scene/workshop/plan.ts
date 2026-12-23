// Where everything is on the bench, and when it moves.
//
// The scene lies over the page: a pixel of the page is a unit in here, and
// whatever stands at z 0 is exactly where the page has it, however far the eye
// is above the bench (WorkshopScene.tsx, the camera). So the sheet of paper is
// the box the page keeps free for it, and a pencil on it is under your pointer.
// Everything else is measured in tenths of the sheet's width (`u`).
import { bump, easeIn, easeInOut, ring, settle } from '../../lib/ease';

/** The eye: how far in front of the sheet, and how high above the bench. */
export const EYE = { far: 1500, up: 560 };
/** The paper on its board: what's left under it, and how thick the board is (u). */
export const BOARD = { under: 0.34, thick: 0.16, back: 11 };

export interface Plan {
  w: number;
  h: number;
  /** the sheet's middle, from the middle of the canvas */
  x: number;
  u: number;
  /** the top of the bench, up from the middle of the canvas */
  y: number;
  /** its front edge */
  front: number;
  /** what's left of it on either side of the sheet (u) */
  left: number;
  right: number;
}

/** From the boxes on the page: the canvas, the sheet in it, and how far down the bench's edge is. */
export function planOf(w: number, h: number, sheet: { x: number; y: number; w: number; h: number }, edge: number): Plan {
  const u = sheet.w / 10;
  const foot = sheet.y + sheet.h + BOARD.under * u;
  const drop = Math.max(20, edge - foot);
  return { w, h, x: sheet.x + sheet.w / 2 - w / 2, u, y: h / 2 - foot, front: (EYE.far * drop) / (EYE.up + drop), left: sheet.x / u, right: (w - sheet.x - sheet.w) / u };
}

type Spot = [x: number, z: number];
export type Part = 'pot' | 'tape' | 'rubber' | 'ruler' | 'knife' | 'mug' | 'offcuts';
/** What stands and lies where (u, from the middle of the sheet's foot; +z is
 *  toward you): between the words and the sheet if there's room. If there isn't,
 *  just what you need: the lamp reaches in from outside the picture, and that's
 *  where the pencils you're not using are as well. */
export function places({ left, right, u }: Plan): { lamp: Spot; pot: Spot; lying: [part: Part, x: number, z: number, turn: number][] } {
  const rubber: [Part, number, number, number] = ['rubber', (u > 54 ? 470 : 345) / u - 4.5, 2.75, 0.35]; // (past the last of the buttons, which are the page's)
  if (left < 4 || u < 38) return { lamp: [6.3 + Math.min(1.4, right), -1.4], pot: [-8.5 - left, 1], lying: u > 45 ? [rubber] : [] };
  return {
    lamp: [-6.75, -1.1],
    pot: [-8.25, 0.9],
    lying: [
      rubber,
      ['ruler', -13.4, 5, 0.05],
      ['tape', -9.2, 3.5, 0],
      ['knife', -14.4, 3.7, 0.2],
      ...(right > 2.4 ? ([['mug', 7.4, -1.2, -0.6], ['offcuts', 7.6, 1.6, 0.2]] as [Part, number, number, number][]) : []),
    ],
  };
}

/** How long it takes a drawing to stand up. Everything below is where things
 *  are `t` seconds into that; to lie down again, it runs the other way. */
export const UP = 1.55;
/** when the board's down on the bench, and when the drawing is */
export const FLAT = 0.86;
export const LANDS = 1.04;
const over = (t: number, from: number, to: number) => (t - from) / (to - from);

/** How much of its thickness it has. */
export const full = (t: number) => 0.012 + 0.988 * settle(over(t, 0, 0.85), 0.42, 11);
/** How far the board's fallen back: 0 standing, 1 flat on the bench. */
export const fallen = (t: number) => Math.min(1, easeIn(over(t, 0.32, FLAT), 2.2)) - 0.05 * bump(over(t, FLAT, 1.12)); // (and it bounces once)
/** How far along it is from where it was drawn to where it stands. */
export const across = (t: number) => easeInOut(over(t, 0.3, LANDS));
/** How far down: it hangs in the air a moment, and then it doesn't. */
export const down = (t: number) => easeIn(over(t, 0.5, LANDS), 2.3);
/** The small jump it takes first (1 at its highest). */
export const jump = (t: number) => bump(over(t, 0.22, 0.98));
/** What landing does to it: squashed flat a moment, and back up past itself. */
export const squash = (since: number) => ring(since, 3.1, 7);
