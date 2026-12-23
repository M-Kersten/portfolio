import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { easeInOut } from '../../lib/ease';
import { MOTION } from '../../lib/motion';
import { layWire, voiceOn, type Point, type Wire } from '../../lib/voice';
import { sheetLayout } from './parts';
import { type Voice } from './useVoice';

// The line speaks. An exhibit hangs on a line: in the maquette it runs from the
// object to its label, in the story the stops stand on it. While the audio tour
// plays, my voice runs along that same line, as loud as I am and as still as I
// am in between: a vowel swings it wide, an s makes it tremble.
//
// In the maquette the voice leaves the object a moment before it's heard, and
// gets to the label just as its word lights up there; the line's end moves over
// from the film to the words for as long as they're out. In the story the line
// carries it from the start, where the words are, off to the right, held at
// every stop.
//
// With reduced motion the line stays a line, and only the words light up.

/** How fast the voice runs along a line, in px a second. */
const SPEED = 1300;
/** How far the loudest of it swings the line, in px. */
const HIGH = { label: 15, sheet: 11, story: 10 };
/** After a jump to another moment the wave lies down this quickly (ms) before
 *  it gets up again there. */
const CUT = 90;

/** Runs `draw` every frame the voice is on a line, with the moment it's at and
 *  how much of it to show (it swells in as I start, and dies away when I
 *  stop). `draw` returns whether something of its own is still moving; `wake`
 *  runs it for that alone. */
function useOnTheLine(voice: Voice, still: boolean, draw: (t: number, much: number, ms: number) => boolean) {
  const latest = useRef({ voice, still, draw });
  latest.current = { voice, still, draw };
  const run = useRef({ t: 0, much: 0, last: 0, raf: 0 });
  const wake = useCallback(() => {
    const r = run.current;
    if (r.raf) return;
    r.last = performance.now();
    r.raf = requestAnimationFrame(function step(ms) {
      const { voice, still, draw } = latest.current;
      const since = Math.max(0, Math.min(60, ms - r.last));
      r.last = ms;
      const on = voice.playing && !still && voice.script !== null;
      const t = voice.now();
      const jumped = r.much > 0 && on && Math.abs(t - r.t - since / 1000) > 0.3;
      r.t = on && !jumped ? t : r.t + since / 1000;
      r.much = jumped ? Math.max(0, r.much - since / CUT) : Math.max(0, Math.min(1, r.much + ((on ? 1 : -1) * since) / MOTION.base));
      const moving = draw(r.t, r.much * r.much * (3 - 2 * r.much), ms);
      r.raf = on || r.much > 0 || moving ? requestAnimationFrame(step) : 0;
    });
  }, []);
  const { playing, script } = voice;
  useEffect(() => wake(), [playing, script, still, wake]);
  useEffect(
    () => () => {
      cancelAnimationFrame(run.current.raf);
      run.current.raf = 0;
    },
    [],
  );
  return wake;
}

/** Read a length custom property off :root as px (a % of the viewport's width
 *  or height, a vh / vw, or px). */
function rootPx(name: string, axis: 'x' | 'y'): number {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const n = parseFloat(raw);
  if (!Number.isFinite(n)) return 0;
  if (raw.endsWith('%')) return (n / 100) * (axis === 'x' ? window.innerWidth : window.innerHeight);
  if (raw.endsWith('vh')) return (n / 100) * window.innerHeight;
  if (raw.endsWith('vw')) return (n / 100) * window.innerWidth;
  return n;
}

/** The line that connects a label to its object: from the centre of the
 *  porthole (where the camera has just framed the object) an elbow to the
 *  label beside it, reaching its film, or its words while they're out;
 *  straight down to it on a phone. */
export function LabelLine({
  voice,
  labelRef,
  filmRef,
  wordsRef,
  reduced,
}: {
  voice: Voice;
  labelRef: RefObject<HTMLElement>;
  filmRef: RefObject<HTMLElement>;
  wordsRef: RefObject<HTMLElement>;
  reduced: boolean;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const line = useRef<SVGPolylineElement>(null);
  const mark = useRef<SVGRectElement>(null);
  const dot = useRef<SVGRectElement>(null);
  // where everything is; `film` and `words` are the two heights its end can be at
  const spot = useRef({ x: 0, y: 0, left: 0, top: 0, film: 0, words: 0, sheet: false });
  // the end's way from the one (0) to the other (1); it starts out at the words
  // if they're out already, as they are on the way back from the story
  const out = voice.open && voice.script !== null;
  const end = useRef({ at: Number(out), from: Number(out), to: Number(out), since: 0 });
  const wire = useRef<{ of: string; wire: Wire } | null>(null);

  const measure = useCallback(() => {
    const label = labelRef.current;
    if (!label) return;
    const r = label.getBoundingClientRect();
    const film = filmRef.current?.getBoundingClientRect();
    const words = wordsRef.current?.getBoundingClientRect();
    const s = spot.current;
    s.x = rootPx('--fr-cx', 'x');
    s.y = rootPx('--fr-cy', 'y');
    s.left = label.offsetLeft; // (where it will stand: it may still be on its way in)
    s.top = r.top;
    // (on a short screen the label scrolls: the line follows what it points at
    // as far as the label's own edge)
    const inside = (y: number) => Math.max(r.top + 12, Math.min(r.bottom - 12, y));
    s.film = inside(film ? film.top + film.height / 2 : r.top + 60);
    if (words) s.words = inside(words.top + Math.min(words.height / 2, 44)); // (the line being said, its second)
    s.sheet = sheetLayout();
    for (const [el, half] of [
      [mark.current, 5],
      [dot.current, 1.5],
    ] as const) {
      el?.setAttribute('x', String(s.x - half));
      el?.setAttribute('y', String(s.y - half));
    }
  }, [labelRef, filmRef, wordsRef]);

  const draw = useCallback(
    (t: number, much: number, ms: number) => {
      const e = end.current;
      const s = spot.current;
      if (e.at !== e.to) {
        const k = reduced ? 1 : Math.max(0, ms - e.since) / MOTION.slow; // (a late frame is from before it began)
        e.at = k >= 1 ? e.to : e.from + (e.to - e.from) * easeInOut(k);
      }
      const y = s.film + (s.words - s.film) * e.at;
      const points: Point[] = s.sheet
        ? [
            [s.x, s.y],
            [s.x, s.top],
          ]
        : [
            [s.x, s.y],
            [s.left - 64, y],
            [s.left, y],
          ];
      const { script } = voice;
      const on = much > 0 && script !== null;
      svg.current?.toggleAttribute('data-on', on);
      let grow = 0;
      if (on) {
        const of = points.join(' ');
        if (wire.current?.of !== of) wire.current = { of, wire: layWire(points, (along, length) => Math.max(0, Math.min(1, (along - 6) / 30, (length - along) / 26))) };
        const { wire: laid } = wire.current;
        // it gets to the label as it's heard, so it leaves the object ahead of that
        const moment = (along: number) => t + (laid.length - along) / SPEED;
        line.current?.setAttribute('points', voiceOn(laid, script, moment, (s.sheet ? HIGH.sheet : HIGH.label) * much, ms / 1000));
        grow = script.loud(moment(0)) * much * 4;
      } else line.current?.setAttribute('points', points.join(' '));
      // the mark on the object is where it comes from
      mark.current?.setAttribute('x', (s.x - 5 - grow).toFixed(1));
      mark.current?.setAttribute('y', (s.y - 5 - grow).toFixed(1));
      mark.current?.setAttribute('width', (10 + grow * 2).toFixed(1));
      mark.current?.setAttribute('height', (10 + grow * 2).toFixed(1));
      return e.at !== e.to;
    },
    [voice, reduced],
  );
  const wake = useOnTheLine(voice, reduced, draw);

  // its first appearance, and wherever the screen's size puts it (effects, here
  // and below, not layout ones: the label comes after this line, so by those it
  // can't be measured yet)
  useEffect(() => {
    const place = () => {
      measure();
      wake();
    };
    measure();
    draw(0, 0, 0);
    // once more after layout settles (fonts, the film's box, the label's own way in)
    const raf = requestAnimationFrame(place);
    const label = labelRef.current;
    label?.addEventListener('animationend', place);
    label?.addEventListener('scroll', place, { passive: true });
    window.addEventListener('resize', place);
    return () => {
      cancelAnimationFrame(raf);
      label?.removeEventListener('animationend', place);
      label?.removeEventListener('scroll', place);
      window.removeEventListener('resize', place);
    };
    // (`draw` changes with the voice, which its own frames see to)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [measure, wake, labelRef]);

  // the end goes over to the words when they come out, and back
  useEffect(() => {
    const e = end.current;
    if (e.to === Number(out)) return;
    measure();
    end.current = { at: e.at, from: e.at, to: Number(out), since: performance.now() };
    wake();
  }, [out, measure, wake]);

  return (
    <svg ref={svg} className="xl__line" aria-hidden="true">
      <polyline ref={line} />
      <rect ref={mark} className="xl__mark" width="10" height="10" />
      <rect ref={dot} className="xl__mark-dot" width="3" height="3" />
    </svg>
  );
}

/** The line a story stands on, and the voice along it (on a phone, where it
 *  runs down the page past what's being read, it keeps still). */
export function StoryLine({ voice, lineRef, reduced, sheet }: { voice: Voice; lineRef: RefObject<HTMLSpanElement>; reduced: boolean; sheet: boolean }) {
  const svg = useRef<SVGSVGElement>(null);
  const line = useRef<SVGPolylineElement>(null);
  const wire = useRef<Wire | null>(null);

  // held at every stop, and at the button it ends in
  const lay = useCallback(() => {
    const route = svg.current?.parentElement;
    if (!route) return;
    const stops = [...route.querySelectorAll<HTMLElement>('.xs__stop')].map((stop) => stop.offsetLeft + 6);
    const ask = route.querySelector<HTMLElement>('.xs__ask')?.offsetLeft ?? route.clientWidth;
    const free = (x: number) => {
      if (x <= stops[0] || x >= ask) return 0;
      const from = Math.min(ask - x, ...stops.map((stop) => Math.abs(x - stop)));
      const k = Math.min(1, Math.max(0, from - 8) / 44);
      return k * k * (3 - 2 * k);
    };
    wire.current = layWire(
      [
        [0, 1],
        [route.clientWidth, 1],
      ],
      free,
    );
  }, []);

  const draw = useCallback(
    (t: number, much: number, ms: number) => {
      const { script } = voice;
      const on = much > 0 && script !== null;
      if (on && !wire.current) lay();
      svg.current?.toggleAttribute('data-on', on);
      lineRef.current?.toggleAttribute('data-on', on);
      if (on && wire.current) line.current?.setAttribute('points', voiceOn(wire.current, script, (x) => t - x / SPEED, HIGH.story * much, ms / 1000));
      return false;
    },
    [voice, lay, lineRef],
  );
  useOnTheLine(voice, reduced || sheet, draw);
  useEffect(() => {
    const again = () => {
      wire.current = null;
    };
    window.addEventListener('resize', again);
    return () => window.removeEventListener('resize', again);
  }, []);

  return (
    <>
      <span ref={lineRef} className="xs__line" aria-hidden="true" />
      {!sheet && (
        <svg ref={svg} className="xs__voice" aria-hidden="true">
          <polyline ref={line} />
        </svg>
      )}
    </>
  );
}
