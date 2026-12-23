// A recording of the audio tour, ready to be shown: the words in it and when
// each of them is said, and how loud the voice is from one moment to the next.
// scripts/voice-words.py works both out from the recording ahead of time and
// leaves them beside it (src/assets/voice/<slug>.txt and .json). With them the
// words light up as they're said (exhibit/VoiceWords.tsx), and the voice runs
// along the exhibit's line (exhibit/VoiceLine.tsx).

/** What's kept beside a recording: its length in seconds, how loud and how
 *  bright the voice is `hz` times a second (one letter a moment), and each
 *  word's start and end, in hundredths of a second. */
export type VoiceData = { length: number; hz: number; loud: string; tone: string; times: number[] };

/** A stretch that belongs together: the announcer saying which stop it is, or
 *  one thought of mine. `from` is where its first word comes in the whole. */
export type Passage = { announcer: boolean; from: number; words: string[] };

export type Script = {
  length: number;
  passages: Passage[];
  /** When each word starts and ends, in seconds. */
  starts: Float32Array;
  ends: Float32Array;
  /** The first word of every sentence. */
  sentences: number[];
  /** How loud the voice is at a moment: 0 silent, 1 at its loudest. */
  loud: (t: number) => number;
  /** How bright it is: 0 for a dark vowel, 1 for an s. */
  tone: (t: number) => number;
};

// (LEVELS in scripts/voice-words.py: the letter's place is the level)
const LEVELS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
/** Its levels, 0 to 1, out of the letters they're kept in. */
export const levels = (packed: string) => Float32Array.from(packed, (letter) => LEVELS.indexOf(letter) / (LEVELS.length - 1));

const reader = (packed: string, hz: number) => {
  const at = levels(packed);
  return (t: number) => {
    const i = Math.floor(t * hz);
    if (!(i >= 0 && i < at.length - 1)) return 0;
    return at[i] + (at[i + 1] - at[i]) * (t * hz - i);
  };
};

/** The words of a recording with their times. In the text a sentence is a line,
 *  an empty line starts a new thought, and the announcer's line is in [ ]. */
export function readScript(text: string, data: VoiceData): Script {
  const passages: Passage[] = [];
  const sentences: number[] = [];
  let n = 0;
  let going = false; // in the middle of a thought
  for (const raw of text.split('\n')) {
    const announced = /^\[(.*)\]$/.exec(raw.trim());
    const words = (announced ? announced[1] : raw).split(/\s+/).filter(Boolean);
    if (!words.length || announced) going = false;
    if (!words.length) continue;
    sentences.push(n);
    if (going) passages[passages.length - 1].words.push(...words);
    else passages.push({ announcer: Boolean(announced), from: n, words });
    going = !announced;
    n += words.length;
  }
  // A word added or taken out since the times were made: until the script has
  // run again they're shared out over the words there are, which stays close.
  const timed = data.times.length / 2;
  const of = (i: number) => (n === timed ? i : Math.round((i * (timed - 1)) / Math.max(1, n - 1)));
  return {
    length: data.length,
    passages,
    sentences,
    starts: Float32Array.from({ length: n }, (_, i) => data.times[of(i) * 2] / 100),
    ends: Float32Array.from({ length: n }, (_, i) => data.times[of(i) * 2 + 1] / 100),
    loud: reader(data.loud, data.hz),
    tone: reader(data.tone, data.hz),
  };
}

/** The last of these to have started by `t` (−1 before the first). */
export function lastBy(starts: ArrayLike<number>, t: number): number {
  let lo = 0;
  let hi = starts.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (starts[mid] <= t) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}

// ---------- the voice on a line ----------

export type Point = readonly [x: number, y: number];

/** A line laid out to carry the voice: points close together along it, which
 *  way is out from it at each, and how far each may swing (0 to 1). */
export type Wire = { along: Float32Array; x: Float32Array; y: Float32Array; outX: Float32Array; outY: Float32Array; free: Float32Array; length: number };

const APART = 1.5; // px between the points
const TURN = 14; // px either side of a corner over which the wave turns it

/** Lay a wire along `points`. `free` says how far it may swing at `along` px
 *  from its start: nothing where it's fastened. */
export function layWire(points: Point[], free: (along: number, length: number) => number): Wire {
  const legs = points.slice(1).map((to, i) => ({ from: points[i], to, long: Math.hypot(to[0] - points[i][0], to[1] - points[i][1]) }));
  const length = legs.reduce((sum, leg) => sum + leg.long, 0);
  const at = (s: number): Point => {
    let left = Math.max(0, Math.min(length, s));
    for (const leg of legs) {
      if (left <= leg.long || leg === legs[legs.length - 1]) {
        const k = leg.long ? left / leg.long : 0;
        return [leg.from[0] + (leg.to[0] - leg.from[0]) * k, leg.from[1] + (leg.to[1] - leg.from[1]) * k];
      }
      left -= leg.long;
    }
    return points[0];
  };
  const count = Math.max(2, Math.ceil(length / APART) + 1);
  const room = () => new Float32Array(count);
  const wire: Wire = { along: room(), x: room(), y: room(), outX: room(), outY: room(), free: room(), length };
  for (let i = 0; i < count; i++) {
    const s = (i / (count - 1)) * length;
    const [x, y] = at(s);
    const before = at(s - TURN);
    const after = at(s + TURN);
    const dx = after[0] - before[0];
    const dy = after[1] - before[1];
    const l = Math.hypot(dx, dy) || 1;
    wire.along[i] = s;
    wire.x[i] = x;
    wire.y[i] = y;
    wire.outX[i] = -dy / l;
    wire.outY[i] = dx / l;
    wire.free[i] = free(s, length);
  }
  return wire;
}

/** The wire with the voice on it, as the points of a polyline. `moment` says
 *  which moment of the recording passes `along` px from its start, `high` how
 *  far the loudest of it swings, in px, and `now` is the time in seconds that
 *  the ripples run on. There are three: a wide, slow one for the dark of a
 *  vowel, a fine tremble for the brightness of an s, and one in between that's
 *  always there. */
export function voiceOn(wire: Wire, script: Script, moment: (along: number) => number, high: number, now: number): string {
  let points = '';
  for (let i = 0; i < wire.along.length; i++) {
    const s = wire.along[i];
    const t = moment(s);
    const swing = script.loud(t) * wire.free[i] * high;
    let d = 0;
    if (swing > 0.05) {
      const bright = script.tone(t);
      d = (swing / 2) * (Math.sin(s * 0.2 - now * 31) * (1 - bright) + Math.sin(s * 0.33 - now * 46) + Math.sin(s * 0.7 - now * 66) * bright);
    }
    points += `${(wire.x[i] + wire.outX[i] * d).toFixed(1)},${(wire.y[i] + wire.outY[i] * d).toFixed(1)} `;
  }
  return points;
}
