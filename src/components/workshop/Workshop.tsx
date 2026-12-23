import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useReducedMotion } from '../../lib/media';
import { useWebGLSupport } from '../../lib/useWebGLSupport';
import { planOf, type Plan } from '../../scene/workshop/plan';
import { SceneBoundary } from '../hero/SceneBoundary';
import { Scramble } from '../shell/Scramble';
import { Bench } from './bench';
import { ROCKET } from './doodles';
import { Intro, Label } from './Label';
import { find, keep } from './post';
import { Sheet } from './Sheet';

const WorkshopScene = lazy(() => import('../../scene/workshop/WorkshopScene'));

// The workshop, at the foot of the page: a way to start a project with me for
// who'd rather draw it than write it down. A bench with a sheet of paper on it.
// You draw what you have in mind, the paper drops away, and your drawing's still
// standing there, in 3D, for you to turn. Then you say what it is and send it to
// me. ("Let's build it", on the launch pad, comes out here too.)
//
// What it says is plain on purpose: what this is, why I put it here, what a
// button does. The fun's in what happens on the bench.
//
// The words and the sheet are the page's; what's on the bench is the scene
// behind them (scene/workshop), which lines itself up with the box kept free
// for the sheet. Without WebGL the sheet's just a sheet of paper, and
// everything but the standing up still works.
export function Workshop() {
  const still = useReducedMotion();
  const webgl = useWebGLSupport();
  const [bench] = useState(start);
  const look = useSyncExternalStore(bench.on, bench.now);
  const yours = look.who === 'you';

  const root = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [live, setLive] = useState(false);
  const [scene, setScene] = useState<'on its way' | 'up' | 'gone'>('on its way');
  const [plan, setPlan] = useState<Plan | null>(null);
  useEffect(() => {
    const el = root.current!;
    const soon = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: '120% 0px' });
    const now = new IntersectionObserver(([e]) => setLive(e.isIntersecting));
    soon.observe(el);
    now.observe(el);
    return () => {
      soon.disconnect();
      now.disconnect();
    };
  }, []);
  useLayoutEffect(() => {
    const measure = () => {
      const all = root.current!.getBoundingClientRect();
      const s = sheet.current!.getBoundingClientRect();
      setPlan(planOf(all.width, all.height, { x: s.left - all.left, y: s.top - all.top, w: s.width, h: s.height }, all.height));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(root.current!);
    ro.observe(sheet.current!);
    return () => ro.disconnect();
  }, []);
  const up = useCallback(() => setScene('up'), []);
  const gone = useCallback(() => setScene('gone'), []);

  // what you've drawn is still there when you come back
  useEffect(() => keep(bench), [bench, look]);

  // and where nothing moves, or there's no scene, there's one I did earlier
  const plain = webgl === false || scene === 'gone';
  useEffect(() => {
    if ((still || plain) && !yours && !bench.sketch.length) bench.put(ROCKET);
    if (!plain) return;
    bench.skip();
    bench.dent(false);
  }, [bench, still, plain, yours]);

  return (
    <div
      ref={root}
      className="bench"
      data-up={(!plain && scene === 'up') || undefined}
      data-stage={!yours ? 'show' : look.up ? 'stands' : 'draws'}
      data-stands={look.up || undefined}
      data-sent={bench.sent !== null || undefined}
    >
      {webgl && !plain && near && plan && (
        <div className="bench__scene" aria-hidden="true">
          <SceneBoundary fallback={<Gone tell={gone} />}>
            <Suspense fallback={null}>
              <WorkshopScene bench={bench} plan={plan} live={live} still={still} onUp={up} onLost={gone} />
            </Suspense>
          </SceneBoundary>
        </div>
      )}
      <div className="container bench__inner">
        <div className="bench__say">
          <p className="section__kicker">Start a project</p>
          <h2 className="section__title">
            <Scramble text="Draw your idea" wrap />
          </h2>
          <p className="section__lead">
            Some ideas are easier to draw than to explain in an email, so I put a drawing board here. Send me a rough sketch and we can
            talk about building it.
          </p>
          <div className="bench__part">{yours && look.up ? <Label bench={bench} /> : <Intro bench={bench} look={look} />}</div>
          <p className="visually-hidden" role="status">
            {yours && look.up && 'Your sketch is ready to send.'}
          </p>
        </div>
        <Sheet ref={sheet} bench={bench} look={look} still={still} plain={plain} />
      </div>
    </div>
  );
}

/** The bench as you find it. */
function start() {
  const bench = new Bench();
  find(bench);
  return bench;
}

/** Stands in for a scene that failed, and says so, so the plain sheet comes back. */
function Gone({ tell }: { tell: () => void }) {
  useEffect(tell, [tell]);
  return null;
}
