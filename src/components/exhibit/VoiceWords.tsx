import { Fragment, forwardRef, useEffect, useLayoutEffect, useMemo, useRef, type KeyboardEvent } from 'react';
import { byKeyboard } from '../../lib/input';
import { lastBy, type Script } from '../../lib/voice';
import { type Voice } from './useVoice';

// What I say in the audio tour, in words. While I talk they light up one by one
// and the text moves up a line at a time, so the line being said stays second
// from the top; pressing a word goes there. It can be read without the sound
// too, and scrolled by hand at any time: then it waits a few seconds before it
// follows the voice again.
//
// It stands where the exhibit's own text does (the note on the label, the
// headline in the story), over exactly the room that has, so nothing moves.

/** A word lights this much ahead of its time, so that it's lit as it's heard. */
const AHEAD = 0.05;
/** …and the line it's on is brought up this much ahead. */
const AHEAD_LINE = 0.4;
/** A word is the one being said until the next, or until this long after it. */
const LINGER = 0.3;
/** How long it stays where a hand has put it, in ms. */
const HANDS_OFF = 4000;

export const VoiceWords = forwardRef<HTMLDivElement, { voice: Voice; script: Script; title: string; reduced: boolean }>(function VoiceWords(
  { voice, script, title, reduced },
  ref,
) {
  const { playing, asked, now, speak } = voice;
  const box = useRef<HTMLDivElement>(null);
  const words = useRef<HTMLElement[]>([]);
  const at = useRef({ word: -1, said: -1, y: 0, hands: 0, line: 0 });

  // Every word is on the page once; which are lit is set on them directly, a
  // word or two at a time.
  const text = useMemo(
    () =>
      script.passages.map(({ announcer, from, words: said }) => (
        <p key={from} data-announcer={announcer || undefined}>
          {/* (read out as the sentences they are, not word by word) */}
          <span className="visually-hidden">{said.join(' ')}</span>
          <span aria-hidden="true">
            {said.map((word, i) => (
              <Fragment key={i}>
                <i>{word}</i>{' '}
              </Fragment>
            ))}
          </span>
        </p>
      )),
    [script],
  );

  const show = useMemo(() => {
    const light = (t: number) => {
      const s = at.current;
      const word = t > AHEAD ? lastBy(script.starts, t) : -1;
      const said = word >= 0 && t > script.ends[word] + LINGER ? word : word - 1; // the last one that's done
      if (word === s.word && said === s.said) return;
      for (let i = Math.max(0, Math.min(s.said, said)); i <= Math.max(s.word, word); i++) {
        const el = words.current[i];
        if (!el) continue;
        if (i <= said) el.dataset.is = 'said';
        else if (i === word) el.dataset.is = 'now';
        else delete el.dataset.is;
      }
      s.word = word;
      s.said = said;
    };
    /** Bring the line that's being said up to second from the top: a share of
     *  the way there, or all of it. */
    const follow = (t: number, share: number) => {
      const el = box.current;
      const s = at.current;
      if (!el) return;
      if (performance.now() < s.hands) {
        s.y = el.scrollTop;
        return;
      }
      const word = words.current[Math.max(0, lastBy(script.starts, t + AHEAD_LINE))];
      const goal = word ? Math.max(0, Math.min(el.scrollHeight - el.clientHeight, word.offsetTop - s.line)) : 0;
      if (Math.abs(goal - s.y) < 0.3 && s.y === goal) return;
      s.y = Math.abs(goal - s.y) < 0.3 ? goal : s.y + (goal - s.y) * share;
      el.scrollTop = s.y;
    };
    return { light, follow };
  }, [script]);

  // As it opens (and on a new script): every word where it should be already
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    words.current = [...el.querySelectorAll('i')];
    at.current = { word: -1, said: -1, y: 0, hands: 0, line: 0 };
    // The text fades out at an edge it runs on past, and only there.
    const edges = () => {
      const line = at.current.line;
      el.style.setProperty('--over', `${Math.min(line, el.scrollTop)}px`);
      el.style.setProperty('--under', `${Math.min(line, el.scrollHeight - el.clientHeight - el.scrollTop)}px`);
    };
    const measure = () => {
      at.current.line = parseFloat(getComputedStyle(el).lineHeight) || 28;
      edges();
    };
    measure();
    show.light(now() + AHEAD);
    show.follow(now(), 1);
    edges();
    const hands = () => {
      at.current.hands = performance.now() + HANDS_OFF;
    };
    const seen = new ResizeObserver(measure);
    seen.observe(el);
    el.addEventListener('scroll', edges, { passive: true });
    el.addEventListener('wheel', hands, { passive: true });
    el.addEventListener('touchmove', hands, { passive: true });
    return () => {
      seen.disconnect();
      el.removeEventListener('scroll', edges);
      el.removeEventListener('wheel', hands);
      el.removeEventListener('touchmove', hands);
    };
  }, [show, now]);

  // They come out where they can be seen (a phone may have scrolled past where
  // they stand), and asked for on the keyboard, under its arrows.
  useEffect(() => {
    box.current?.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
    if (asked && byKeyboard()) box.current?.focus({ preventScroll: true });
    // (once, as they come out)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let raf = requestAnimationFrame(function step(ms) {
      const t = now();
      show.light(t + AHEAD);
      show.follow(t, reduced ? 1 : 1 - Math.exp(-(ms - last) / 130));
      last = ms;
      raf = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(raf);
  }, [playing, show, now, reduced]);

  const go = (word: number) => {
    at.current.hands = 0;
    speak(script.starts[word] - AHEAD);
  };
  // While I talk the arrows up and down go a sentence back or on (when I don't,
  // they scroll, as they do anywhere).
  const onKeyDown = (e: KeyboardEvent) => {
    const by = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (!by || !playing) {
      at.current.hands = performance.now() + HANDS_OFF;
      return;
    }
    e.preventDefault();
    const t = now();
    const said = script.sentences.map((word) => script.starts[word]);
    // (back is first to the start of this one)
    const to = by === 1 ? lastBy(said, t + 0.1) + 1 : lastBy(said, t - 1.2);
    if (to < said.length) go(script.sentences[Math.max(0, to)]);
  };

  return (
    <div ref={ref} className="spoken" data-playing={playing || undefined}>
      <div
        ref={box}
        className="spoken__text"
        role="group"
        aria-label={`${title}: the audio tour, in words`}
        tabIndex={0}
        data-own-scroll
        onKeyDown={onKeyDown}
        onClick={(e) => {
          const word = words.current.indexOf(e.target as HTMLElement);
          // (a word that's being selected isn't being pressed)
          if (word >= 0 && window.getSelection()?.isCollapsed !== false) go(word);
        }}
      >
        {text}
      </div>
    </div>
  );
});
