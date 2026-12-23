import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { scriptFor, tourFor, voiceFor } from '../../content/media';
import { duck } from '../../lib/sound';
import { type Script } from '../../lib/voice';

// The audio tour of what's open: its recording, whether it's speaking, and
// whether its words are out. The exhibit holds it (Exhibit.tsx) and hands it to
// the label and to the story, so it speaks on when the one opens into the other.
// What it looks like is VoiceNote (its row), VoiceWords and VoiceLine. One
// speaks at a time, and it stops when the exhibit closes or walks on.

export type Voice = {
  /** The recording itself; null for a project without one, which shows nothing. */
  audio: HTMLAudioElement | null;
  /** How long it is, in seconds (NaN until that's known). */
  length: number;
  /** How loud it gets along the way (0 to 1), as its row draws it. */
  bars: number[];
  playing: boolean;
  /** Its words are out: while it speaks, or to be read in silence. */
  open: boolean;
  /** …because they were asked for: then they stay when the voice has finished. */
  asked: boolean;
  /** Its words and its loudness, once they've loaded; null for one without. */
  script: Script | null;
  /** Where it is right now, in seconds, smooth from one frame to the next. */
  now: () => number;
  /** The button: speak, or hold it there. */
  press: () => void;
  /** Speak from here on. */
  speak: (from: number) => void;
  /** Stop speaking. */
  hush: () => void;
  /** Its words out to be read, or away. */
  read: () => void;
};

const BARS = 18;
let current: HTMLAudioElement | null = null; // the one speaking, site-wide

/** Bars for a recording nobody has listened to yet (voice-words.py hasn't run
 *  on it): a waveform-ish row, the same every time for a slug. */
function shape(slug: string): number[] {
  let h = 2166136261;
  for (let i = 0; i < slug.length; i++) h = Math.imul(h ^ slug.charCodeAt(i), 16777619);
  const rnd = () => ((h = Math.imul(h ^ (h >>> 13), 1274126177)) >>> 0) / 4294967296;
  return Array.from({ length: BARS }, (_, i) => {
    // speech: phrases that swell and fall, with a ragged edge
    const phrase = 0.55 + 0.45 * Math.sin((i / BARS) * Math.PI * 3 + rnd() * 0.8) ** 2;
    return Math.max(0.2, Math.min(1, phrase * (0.55 + rnd() * 0.5)));
  });
}

/** Where a recording is, frame by frame. What a browser says of it moves in
 *  steps (a few hundredths of a second in some), which a line shows as a
 *  stutter: so this runs on by the clock, and leans to what the browser says. */
function clockOf(audio: HTMLAudioElement | null) {
  let at = 0;
  let last = 0;
  return () => {
    if (!audio) return 0;
    const ms = performance.now();
    const real = audio.currentTime;
    const since = (ms - last) / 1000;
    const on = at + since * audio.playbackRate;
    if (audio.paused || audio.readyState < 3 || since > 0.25 || Math.abs(real - on) > 0.2) at = real;
    else at = on + (real - on) * Math.min(1, since * 4);
    last = ms;
    return at;
  };
}

type State = Pick<Voice, 'playing' | 'open' | 'asked' | 'script' | 'length'> & { of: string | undefined };
const quiet = (of: string | undefined): State => ({ of, playing: false, open: false, asked: false, script: null, length: NaN });

export function useVoice(slug: string): Voice {
  const src = voiceFor(slug);
  const tour = useMemo(() => tourFor(slug), [slug]);
  // (what's held belongs to one recording: on a walk to the next project the
  // last one's is let go of in the same render)
  const [held, setHeld] = useState(() => quiet(src));
  const state = held.of === src ? held : quiet(src);
  const latest = useRef(state);
  latest.current = state;
  const patch = useCallback((more: Partial<State>) => setHeld((was) => ({ ...(was.of === src ? was : quiet(src)), ...more })), [src]);

  const audio = useMemo(() => {
    if (!src) return null;
    const a = new Audio();
    a.preload = 'none';
    a.src = src;
    return a;
  }, [src]);
  const now = useMemo(() => clockOf(audio), [audio]);

  useEffect(() => {
    if (!audio) return;
    audio.preload = 'metadata'; // (the rest of it when it's pressed)
    // the site's other sound comes back up, unless another recording took over
    const done = () => {
      if (current !== audio) return;
      current = null;
      duck(false);
    };
    const heard: [string, () => void][] = [
      ['loadedmetadata', () => patch({ length: audio.duration })],
      [
        'play',
        () => {
          const before = current;
          current = audio;
          if (before !== audio) before?.pause();
          patch({ playing: true });
          duck(true); // the site's other sound steps back while I talk
        },
      ],
      [
        'pause',
        () => {
          patch({ playing: false });
          done();
        },
      ],
      [
        'ended',
        () => {
          audio.currentTime = 0;
          // the words go when the voice does, unless they were asked for
          patch({ playing: false, open: latest.current.asked });
          done();
        },
      ],
    ];
    heard.forEach(([event, on]) => audio.addEventListener(event, on));
    return () => {
      heard.forEach(([event, on]) => audio.removeEventListener(event, on));
      audio.pause();
      done();
    };
  }, [audio, patch]);

  useEffect(() => {
    if (!src) return;
    let gone = false;
    scriptFor(slug)
      .then((script) => !gone && patch({ script }))
      .catch(() => {}); // (it speaks without its words)
    return () => {
      gone = true;
    };
  }, [slug, src, patch]);

  const moves = useMemo(() => {
    const speak = (from?: number) => {
      if (!audio) return;
      if (from !== undefined) {
        // (a phone forgets where it was sent before it knows the recording)
        const go = () => {
          audio.currentTime = Math.max(0, from);
        };
        if (audio.readyState) go();
        else audio.addEventListener('loadedmetadata', go, { once: true });
      }
      patch({ open: true });
      audio.play().catch(() => patch({ playing: false, open: latest.current.asked }));
    };
    return {
      speak,
      hush: () => audio?.pause(),
      press: () => (audio?.paused ? speak() : audio?.pause()),
      read: () => patch({ open: !latest.current.open, asked: !latest.current.open }),
    };
  }, [audio, patch]);

  // Words that were timed on another recording than this one (it was swapped
  // and the script hasn't run again) would light up all wrong: then it has none.
  const known = state.length;
  const script = state.script && Number.isFinite(known) && Math.abs(known - state.script.length) > 1 ? null : state.script;
  const { playing, open, asked } = state;
  return useMemo(
    () => ({ audio, now, ...moves, playing, open, asked, script, length: Number.isFinite(known) ? known : (tour?.length ?? NaN), bars: tour?.bars ?? shape(slug) }),
    [audio, now, moves, playing, open, asked, script, known, tour, slug],
  );
}
