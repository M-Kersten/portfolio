import { forwardRef, useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { SHEET } from '../../lib/sketch';
import type { Bench, Look } from './bench';

/** How long you're left alone after your last line before the drawing gets up
 *  by itself: a moment of nothing, and then the button filling up. */
const QUIET = 500;
const FILLS = 2400;
/** An empty sheet that nobody's at goes back to showing how it's done (ms). */
const BORED = 9000;
/** How long you can be at the board without drawing before it says something (s). */
const LINGERS = 20;

/** The sheet of paper: the box the scene lines its own up with, the pencil's
 *  way in, and what you can do with a drawing before it stands. */
export const Sheet = forwardRef<HTMLDivElement, { bench: Bench; look: Look; still: boolean; plain: boolean }>(function Sheet({ bench, look, still, plain }, ref) {
  const box = useRef<HTMLDivElement | null>(null);
  const yours = look.who === 'you';
  const drawing = yours && !look.up;
  /** The pencil's in your hand: not while I'm showing, nor while what you opened is being drawn again. */
  const pencil = yours && !bench.sent;

  useEffect(() => {
    const { paper } = bench;
    paper.className = 'bench__paper';
    box.current!.prepend(paper);
    return () => paper.remove();
  }, [bench]);

  // ---- it stands up when you stop
  const timer = useRef(0);
  const [filling, setFilling] = useState(false);
  const hold = useCallback(() => {
    window.clearTimeout(timer.current);
    setFilling(false);
  }, []);
  const wait = useCallback(() => {
    hold();
    if (still || !bench.sketch.length || bench.look.up) return;
    timer.current = window.setTimeout(() => {
      setFilling(true);
      timer.current = window.setTimeout(() => bench.set({ up: true }), FILLS);
    }, QUIET);
  }, [bench, hold, still]);
  useEffect(() => {
    if (!drawing) hold();
    if (!drawing || look.lines) return;
    const t = window.setInterval(() => !bench.tip.over && !bench.busy && !still && bench.set({ who: 'show' }), BORED);
    return () => window.clearInterval(t);
  }, [drawing, look.lines, bench, hold, still]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  // ---- and when you stay, and don't draw
  const drawn = yours && look.lines > 0;
  const [lingers, setLingers] = useState(false);
  useEffect(() => {
    if (drawn) return;
    let inView = false;
    let at = 0;
    const io = new IntersectionObserver(([e]) => void (inView = e.isIntersecting), { threshold: 0.6 });
    io.observe(box.current!);
    // (only the seconds that you have it in front of you count)
    const t = window.setInterval(() => {
      if (!inView || document.hidden || ++at < LINGERS) return;
      setLingers(true);
      window.clearInterval(t);
    }, 1000);
    return () => {
      io.disconnect();
      window.clearInterval(t);
      setLingers(false);
    };
  }, [drawn]);

  // ---- and the way back, from the keyboard
  useEffect(() => {
    if (!drawing || !look.lines) return;
    const key = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'z' || !(e.ctrlKey || e.metaKey) || e.shiftKey || (e.target as Element).closest?.('input, textarea')) return;
      e.preventDefault();
      bench.undo();
      wait();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [drawing, look.lines, bench, wait]);

  // ---- the pencil, and turning what's standing
  const finger = useRef<{ id: number; x: number; y: number; far: number; does: 'draws' | 'turns' | 'waits' } | null>(null);
  const spot = (e: { clientX: number; clientY: number }) => {
    const r = box.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * SHEET.w, ((e.clientY - r.top) / r.height) * SHEET.h] as const;
  };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button || finger.current) return;
    hold();
    // A finger on the sheet that hasn't got the pencil may only be scrolling by.
    // It gets it with a tap, or by going across, which scrolls nothing.
    const does = look.up ? 'turns' : pencil || e.pointerType === 'mouse' ? 'draws' : 'waits';
    finger.current = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0, does };
    if (does === 'waits') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (does === 'turns') bench.held = true;
    else {
      bench.take();
      bench.begin(...spot(e));
    }
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const f = finger.current;
    if (f && f.id !== e.pointerId) return;
    if (f?.does === 'waits') {
      if (Math.abs(e.clientX - f.x) < 7) return;
      f.does = 'draws';
      e.currentTarget.setPointerCapture(e.pointerId);
      bench.take();
      bench.begin(...spot({ clientX: f.x, clientY: f.y }));
    } else if (f) {
      const dx = e.clientX - f.x;
      f.x = e.clientX;
      f.far += Math.abs(dx);
      if (f.does === 'turns') bench.turned += dx * 0.011;
      if (f.does !== 'draws') return;
    } else {
      if (e.pointerType === 'touch' || look.up || !(pencil || bench.asks)) return;
      bench.take();
      wait();
    }
    bench.tip.over = true;
    const all = e.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const p of all.length ? all : [e.nativeEvent]) bench.to(...spot(p));
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    const f = finger.current;
    if (!f || f.id !== e.pointerId) return;
    finger.current = null;
    const pressed = e.type === 'pointerup';
    if (f.does === 'draws') {
      bench.end();
      if (e.pointerType === 'touch') bench.tip.over = false;
      wait();
      return;
    }
    // Pressed and let go: yours jumps, and mine makes way for a clean sheet.
    bench.held = false;
    if (!pressed || f.far >= 6) return;
    if (yours && f.does === 'turns') bench.poked++;
    else {
      bench.take();
      wait();
      const [x, y] = spot(e);
      Object.assign(bench.tip, { x, y, over: true });
    }
  };
  const leave = () => {
    if (finger.current || !pencil) return;
    bench.tip.over = false;
  };

  return (
    <div className="bench__place">
      <div
        ref={(el) => {
          box.current = el;
          if (typeof ref === 'function') ref(el);
          else if (ref) ref.current = el;
        }}
        className="bench__sheet"
        role="img"
        aria-label="A sheet of paper, to draw on with a mouse, a pen or a finger"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onPointerLeave={leave}
      />
      <div className="bench__tools">
        {lingers && !drawn ? (
          <p className="bench__small">
            Oh, you’re still here? <br />
            Grab a pencil and get comfortable.
          </p>
        ) : (
          !yours && (
            <p className="bench__small">
              This is an example. <br />
              Press the sheet to draw your own.
            </p>
          )
        )}
        {yours && look.lines > 0 && (
          <>
            {/* (one button, that says the other thing once it's stood up: pressed
                from the keyboard, the focus stays where it is) */}
            <button type="button" className="btn btn--ghost" data-filling={filling || undefined} onClick={() => (bench.skip(), bench.set({ up: drawing }))}>
              {!drawing ? 'Keep drawing' : plain ? 'Done' : 'Make it 3D'}
            </button>
            {drawing && (
              <button type="button" className="bench__link ui-link" onClick={() => (bench.undo(), wait())}>
                Undo
              </button>
            )}
            {look.up && !plain && (
              <button type="button" className="btn btn--ghost" onClick={() => bench.set({ eyes: !look.eyes })}>
                {look.eyes ? 'Remove eyes' : 'Add eyes'}
              </button>
            )}
            <button type="button" className="bench__link bench__over ui-link" onClick={() => bench.clear()}>
              Start over
            </button>
          </>
        )}
      </div>
    </div>
  );
});
