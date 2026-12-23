import { useEffect, useRef, useState, type MutableRefObject, type RefObject } from 'react';
import { roleFor, type CaseStudy } from '../../content';
import { EXHIBIT_COUNT, creditLine, exhibitNo, pad2, splitHook } from '../../content/exhibits';
import { loopFor } from '../../content/media';
import { asset } from '../../lib/asset';
import { MOTION } from '../../lib/motion';
import { useSheetDrag } from '../../lib/useSheetDrag';
import { useYouTubeClock, youtubeEmbed, youtubeStart, type FilmClock } from '../../lib/youtube';
import { Scramble } from '../shell/Scramble';
import { LabelLine } from './VoiceLine';
import { VoiceNote } from './VoiceNote';
import { VoiceWords } from './VoiceWords';
import { PlayMark, Player, Walk, sheetLayout, type Dir } from './parts';
import { type Voice } from './useVoice';

// The label, in the maquette: it opens beside the porthole once the camera has
// reached the object, with a line drawn from the object to it (VoiceLine.tsx).
// The film at the top, the number, the title and what it achieved, its credit
// line, one sentence of curator's note, the audio tour, and "Read the full
// story". While the audio tour speaks, its words take the place of the credit
// and the note.

export function Label({
  study,
  labelRef,
  headRef,
  filmRef,
  closeRef,
  clock,
  prev,
  next,
  voice,
  reduced,
  onOpen,
  onClose,
  onWalk,
  onStep,
}: {
  study: CaseStudy;
  labelRef: RefObject<HTMLDivElement>;
  headRef: RefObject<HTMLDivElement>;
  filmRef: RefObject<HTMLDivElement>;
  closeRef: RefObject<HTMLButtonElement>;
  clock: MutableRefObject<FilmClock>;
  prev?: CaseStudy;
  next?: CaseStudy;
  voice: Voice;
  reduced: boolean;
  onOpen: () => void;
  onClose: () => void;
  onWalk: (slug: string) => void;
  onStep: (dir: Dir) => void;
}) {
  const loop = loopFor(study.slug);
  const embed = youtubeEmbed(study.video);
  const filmStart = youtubeStart(study.video);
  const no = exhibitNo(study.slug);
  const year = study.year?.slice(0, 4);
  const role = roleFor(study);
  const second = [study.sector, role].filter(Boolean).join(' · ');
  const [imgOk, setImgOk] = useState(true);
  // The film plays itself as the label opens: silent, on a loop, with none of
  // YouTube's controls (a loop file first if the project has one). The label
  // has its own three along the film's foot: stop, sound, full screen. Not
  // under reduced motion, nor on a connection that asked for less data: there
  // the poster stands in, behind "Play the film".
  const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
  const [asked, setAsked] = useState(false); // the film, asked for by hand
  const rolling = Boolean(embed) && (asked || (!loop && !reduced && !saveData));
  const looping = Boolean(loop) && !asked && !reduced;
  const [filmUp, setFilmUp] = useState(false);
  const [held, setHeld] = useState(false);
  const [sound, setSound] = useState(false);
  const playerRef = useRef<HTMLIFrameElement>(null);
  const loopRef = useRef<HTMLVideoElement>(null);
  const tell = (func: string, args: unknown[] = []) => playerRef.current?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args }), '*');
  const unmute = (on: boolean) => {
    if (on) {
      tell('unMute');
      tell('setVolume', [100]);
    } else tell('mute');
  };
  // (asked for with its sound: the player has to be there before it can be told)
  useEffect(() => {
    if (!filmUp || !sound) return;
    const timers = [200, 900, 2000].map((ms) => window.setTimeout(() => unmute(true), ms));
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filmUp]);
  // One of the two talks at a time: the film goes quiet when the audio tour
  // starts (and turning the film's sound on stops the tour).
  useEffect(() => {
    if (!voice.playing || !sound) return;
    unmute(false);
    setSound(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice.playing]);
  const spoken = voice.open ? voice.script : null; // the audio tour's words are out
  const wordsRef = useRef<HTMLDivElement>(null);
  // a curator's note: the problem, in its first sentence (the book has the rest)
  const note = splitHook(study.problem)[0];
  const sheet = sheetLayout();

  // this label's player starts from nothing
  useEffect(() => {
    clock.current = { t: 0, playing: false };
  }, [clock]);
  useYouTubeClock(playerRef, clock, rolling);
  useSheetDrag(labelRef, {
    enabled: true,
    canWalk: (d) => Boolean(d === 1 ? next : prev),
    onWalk: onStep,
    onUp: sheet ? onOpen : undefined,
    onDown: sheet ? onClose : undefined,
    grab: '.xl__film',
  });

  return (
    <>
      <LabelLine voice={voice} labelRef={labelRef} filmRef={filmRef} wordsRef={wordsRef} reduced={reduced} />
      <div ref={labelRef} className="xl" role="dialog" aria-modal="true" aria-label={study.title} tabIndex={-1}>
        {sheet && <span className="xl__grip" aria-hidden="true" />}
        {/* the film first: a silent loop (or the poster, drifting), and pressed,
            the film itself, right here */}
        <div ref={filmRef} className="xl__film" data-playing={(rolling && sound) || undefined}>
          {looping ? (
            <video ref={loopRef} src={loop} poster={asset(`/posters/${study.slug}.jpg`)} muted autoPlay loop playsInline preload="metadata" aria-hidden="true" />
          ) : imgOk ? (
            <img src={asset(`/posters/${study.slug}.jpg`)} alt="" data-drift={reduced || rolling ? undefined : ''} onError={() => setImgOk(false)} />
          ) : (
            <span className="xl__ph" />
          )}
          {rolling && embed && <Player bare embed={embed} title={study.title} start={filmStart} frameRef={playerRef} loaded={filmUp} onLoad={() => setFilmUp(true)} />}
          {embed && !rolling && !looping && (
            <button type="button" className="xl__watch" onClick={() => setAsked(true)}>
              <PlayMark />
              Play the film
            </button>
          )}
          {/* the film's own few controls, in the site's hand */}
          {(rolling || looping) && (
            <div className="xs__controls">
              <button
                type="button"
                aria-pressed={held}
                onClick={() => {
                  if (rolling) tell(held ? 'playVideo' : 'pauseVideo');
                  else if (held) void loopRef.current?.play();
                  else loopRef.current?.pause();
                  setHeld(!held);
                }}
              >
                {held ? 'Play' : 'Pause'}
              </button>
              {embed && (
                <button
                  type="button"
                  aria-pressed={sound}
                  onClick={() => {
                    // (a loop has no sound of its own: its sound is the film's)
                    if (rolling) unmute(!sound);
                    else setAsked(true);
                    if (!sound) voice.hush();
                    setHeld(false);
                    setSound(!sound);
                  }}
                >
                  {sound ? 'Sound off' : 'Sound on'}
                </button>
              )}
              {document.fullscreenEnabled && (
                <button type="button" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : filmRef.current?.requestFullscreen())?.catch(() => {})}>
                  Full screen
                </button>
              )}
            </div>
          )}
        </div>
        <div className="xl__body">
          <div ref={headRef} className="xl__head">
            <div className="xl__top">
              {no !== null ? (
                <span className="xl__no">
                  <b>{pad2(no)}</b> of {EXHIBIT_COUNT} in the model
                </span>
              ) : (
                <span className="xl__no">In the depot</span>
              )}
              <button ref={closeRef} type="button" className="xl__close" onClick={onClose} aria-label="Close">
                <span aria-hidden="true">✕</span>
              </button>
            </div>
            <h2 className="xl__title">{reduced ? study.title : <Scramble text={study.title} delay={MOTION.fast} wrap />}</h2>
            <p className="xl__outcome">{study.outcome}</p>
          </div>
          <div className="xl__about" data-spoken={spoken ? '' : undefined}>
            {/* who it was for (or where it was made) and the year, then the
                field and my part in it (what it's made with is in the book) */}
            <div className="xl__facts">
              {/* (the year kept on the line with the credit's last word) */}
              <p className="xl__meta">{[creditLine(study), year].filter(Boolean).join('\u00a0·\u00a0')}</p>
              {second && <p className="xl__materials">{second}</p>}
            </div>
            <p className="xl__note">{note}</p>
            {spoken && <VoiceWords ref={wordsRef} voice={voice} script={spoken} title={study.title} reduced={reduced} />}
          </div>
          <VoiceNote voice={voice} title={study.title} after="in my own words" />
          {/* the way to the content: the whole story, in the book */}
          <button type="button" className="xl__read" onClick={onOpen}>
            <span>Read the full story</span>
            <span aria-hidden="true">→</span>
          </button>
          <Walk place="maquette" prev={prev} next={next} onWalk={onWalk} />
        </div>
      </div>
    </>
  );
}
