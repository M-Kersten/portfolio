import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { type Voice } from './useVoice';

// The audio tour's row: a play mark, the recording's loudness in a few bars
// that fill as it plays (the bar it's at moves with my voice), "Audio tour" and
// its length. "in my own words" is a button of its own: it puts what I say on
// the page to be read, without the sound.

const clock = (s: number) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '');

export function VoiceNote({
  voice,
  title,
  label = 'Audio tour',
  after,
}: {
  voice: Voice;
  title: string;
  label?: string;
  /** What comes after its name; pressing it brings the words out, if it has them. */
  after?: string;
}) {
  const { audio, bars, length, playing, open, script, now } = voice;
  const [time, setTime] = useState(audio?.currentTime ?? 0);
  useEffect(() => {
    if (!audio) return;
    const tell = () => setTime(audio.currentTime);
    tell();
    const events = ['timeupdate', 'seeked', 'ended'];
    events.forEach((e) => audio.addEventListener(e, tell));
    return () => events.forEach((e) => audio.removeEventListener(e, tell));
  }, [audio]);

  const wave = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!playing || !script) return;
    let raf = requestAnimationFrame(function beat() {
      wave.current?.style.setProperty('--loud', script.loud(now()).toFixed(2));
      raf = requestAnimationFrame(beat);
    });
    return () => cancelAnimationFrame(raf);
  }, [playing, script, now]);

  if (!audio) return null;
  const bar = length > 0 ? (time / length) * bars.length : 0; // how many of them it has played

  return (
    <div className="voice" data-playing={playing || undefined}>
      <button type="button" className="voice__btn" onClick={voice.press} aria-label={`${playing ? 'Pause' : 'Play'} the audio tour: ${title}`}>
        {/* the play mark: small and quiet, a pause while it plays */}
        <span className="voice__mark" aria-hidden="true">
          <svg viewBox="0 0 12 12">{playing ? <path d="M3 2.5h2v7H3zM7 2.5h2v7H7z" /> : <path d="M3.5 2.2 9.8 6l-6.3 3.8z" />}</svg>
        </span>
        <span ref={wave} className="voice__wave" aria-hidden="true">
          {bars.map((b, i) => (
            <i key={i} style={{ '--b': b } as CSSProperties} data-on={i + 0.5 <= bar || undefined} data-now={(playing && i === Math.floor(bar)) || undefined} />
          ))}
        </span>
        <span className="voice__label">{label}</span>
      </button>
      {after && (
        <span className="voice__after">
          {script ? (
            <button type="button" onClick={voice.read} aria-expanded={open} aria-label={`${after}: read what I say`}>
              {after}
            </button>
          ) : (
            after
          )}
        </span>
      )}
      {/* (how long it is, and once it's under way how far in: the bars say out of what) */}
      <span className="voice__time">{clock(time > 0 ? time : length)}</span>
    </div>
  );
}
