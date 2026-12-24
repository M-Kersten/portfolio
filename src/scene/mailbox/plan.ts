// Where the mailbox stands in the contact section, and the way a letter takes to it.
//
// The scene lies over the section: a pixel of the page is a unit in here, at the
// depth the post stands (z 0), as it is in the workshop (scene/workshop/plan.ts).
// So a letter can set off from the email address, and come in where the page is
// empty. The mailbox itself is measured in units of its own (`u`, about a tenth
// of its height), and so is the distance it's seen from: it's the same picture
// at every size.
import { CatmullRomCurve3, Vector3, type PerspectiveCamera } from 'three';

// ---- the model's own sizes (scripts/models/build_mailbox.py)
/** What the tin stands on is this high. */
export const SHELF = 3.6;
/** The pin of the door and that of the flag, from the middle of the tin's floor. */
export const HINGE: [number, number, number] = [0, 0.07, 2.45];
export const FLAG: [number, number, number] = [1.8, 1.72, -0.95];
export const ROOF = 3.35;

/** Which way it's turned: its door to the words, its flag to you. */
export const TURN = -0.66;
/** The eye: how far away, how high above the ground, how far to its left. */
export const EYE = { far: 27, up: 7.4, left: 2.6 };

export interface Plan {
  w: number;
  h: number;
  u: number;
  /** the foot of the post, from the middle of the canvas */
  x: number;
  y: number;
  /** how far in front of the post the ground ends, at the foot of the section (u) */
  front: number;
  /** Under the links rather than beside them: a phone, a tablet. */
  low: boolean;
}

/** What of the page it has to stand clear of: the right edge of the words beside it, and the lowest of the words above it. */
export interface Room {
  w: number;
  h: number;
  right: number;
  title: number;
  under: number;
  low: boolean;
}

const within = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

export function planOf({ w, h, right, title, under, low }: Room): Plan {
  const foot = low ? 26 : 38; // from the section's own foot
  const high = 9.9; // with the flag up, and the bubble over it
  const u = low ? within(Math.min((h - under - foot) / high, w / 13), 18, 32) : within(Math.min((h - foot - title) / high, (w - right) / 8.6), 26, 39);
  const x = low ? w * 0.6 : Math.min(right + (w - right) / 2, right + 6.6 * u);
  return { w, h, u, x: x - w / 2, y: foot - h / 2, front: (EYE.far * foot) / (EYE.up * u + foot), low };
}

/** A point on the tin (from the middle of its floor), as it stands. */
export function onTin(x: number, y: number, z: number, out = new Vector3()) {
  return out.set(x * Math.cos(TURN) + z * Math.sin(TURN), y + SHELF, -x * Math.sin(TURN) + z * Math.cos(TURN));
}

const MOUTH = onTin(0, 1.6, 2.4);
const RESTS = onTin(0.1, 0.62, -0.7);
/** Straight in front of the open door, `far` away from it. */
const before = (far: number, up = 0) => onTin(0, 1.6 + up, 2.4 + far);

/** The way in, from wherever a letter sets off (in the mailbox's units, from the
 *  foot of its post): round to the front of the door, and in. */
export function wayIn(from: Vector3[]): CatmullRomCurve3 {
  return new CatmullRomCurve3([...from, before(2.5, 0.5), MOUTH, RESTS], false, 'centripetal');
}

/** Down the page beside the words, as you come down it yourself. Where there's
 *  no room beside them, in from the left under the links. */
export function wayDown({ w, h, u, x, y, low }: Plan): CatmullRomCurve3 {
  const X = (px: number) => (px - w / 2 - x) / u;
  const Y = (px: number) => (h / 2 - px - y) / u;
  if (low) return wayIn([new Vector3(X(-1.6 * u), 6.4, 0.5), new Vector3(X(w * 0.12), 4.4, 2)]);
  const edge = Math.min(2.7, X(w - 1.3 * u));
  return wayIn([new Vector3(edge, Y(-1.4 * u), 0), new Vector3(edge - 0.3, Y(h * 0.2), 0.4), new Vector3(edge * 0.2, Y(h * 0.42), 1), new Vector3(-2.9, Math.min(8, Y(h * 0.55)), 2.4)]);
}

/** Out again, and off to a spot on the page that needn't be in the section (it's
 *  counted from its corner): over the open door, a turn out over the page, and away. */
export function wayOut({ w, h, u, x, y }: Plan, px: number, py: number, over: number): CatmullRomCurve3 {
  const X = (q: number) => (q - w / 2 - x) / u;
  const Y = (q: number) => (h / 2 - q - y) / u;
  const to = new Vector3(X(px), Y(py), 0);
  const out = before(3.4, 1.1);
  const turn = new Vector3(out.x + (to.x - out.x) * 0.12 - 0.6, Y(over), 1.5);
  return new CatmullRomCurve3([RESTS, MOUTH, before(OUTSIDE, 0.1), out, turn, to], false, 'centripetal');
}
/** So far in front of the door a letter's all the way out of it. */
const OUTSIDE = 1.5;
/** And how much of that way it's in the tin's own picture for: until it's there.
 *  After that it's over the whole page (Post in MailboxScene.tsx). */
export const isOut = (way: CatmullRomCurve3, t: number) => t * way.getLength() > RESTS.distanceTo(MOUTH) + OUTSIDE;

/** An eye a little above the roof that still has the page square on: the
 *  picture's shifted, as in the workshop, rather than the camera turned. */
export function look(cam: PerspectiveCamera, { w, h, u, x, y }: Plan) {
  const near = 8;
  const k = near / EYE.far / u;
  const X = x - EYE.left * u;
  const Y = y + EYE.up * u;
  cam.position.set(-EYE.left, EYE.up, EYE.far);
  cam.projectionMatrix.makePerspective((-w / 2 - X) * k, (w / 2 - X) * k, (h / 2 - Y) * k, (-h / 2 - Y) * k, near, EYE.far + 40);
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
}

/** From the email address, when that's pressed. */
export function wayFrom({ w, h, u, x, y }: Plan, px: number, py: number): CatmullRomCurve3 {
  const from = new Vector3((px - w / 2 - x) / u, (h / 2 - py - y) / u, 0);
  const mid = from.clone().lerp(before(2.5, 0.5), 0.45);
  mid.y += 0.7;
  return wayIn([from, mid]);
}
