import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { useMediaQuery, useReducedMotion } from '../../lib/media';
import { useWebGLSupport } from '../../lib/useWebGLSupport';
import { Act } from '../../scene/mailbox/act';
import { planOf, wayFrom, wayOut, type Plan } from '../../scene/mailbox/plan';
import { SceneBoundary } from '../hero/SceneBoundary';
import picture from '../../assets/mailbox/still.webp';

const MailboxScene = lazy(() => import('../../scene/mailbox/MailboxScene'));

/** Where there's no room for it beside the words, it stands under the links
 *  (about-contact.css keeps a strip free for it there). */
const LOW = '(max-width: 1023px)';

// The mailbox beside the email address (scene/mailbox). A letter comes down the
// page as you scroll, and by the end of the section it's in and the flag's up;
// scroll back and it comes out again. It listens to the address as well: point
// at that and its door opens, press it and a letter goes over. Pressing the
// mailbox does the same as pressing the address.
//
// And it works both ways. What you send goes in; ask for my CV and that comes
// out, as a letter that flies up and off the page to where your browser puts
// what it's downloaded. The file itself doesn't wait for it.
//
// It's a picture as far as a screen reader's concerned: the address is the link.
export function Mailbox({ email, cv, href }: { email: RefObject<HTMLAnchorElement>; cv: RefObject<HTMLElement>; href: string }) {
  const still = useReducedMotion();
  const webgl = useWebGLSupport();
  const low = useMediaQuery(LOW);
  const root = useRef<HTMLDivElement>(null);
  const [act] = useState(() => new Act());
  const [soon, setSoon] = useState(false);
  const [live, setLive] = useState(false);
  const [scene, setScene] = useState<'on its way' | 'up' | 'gone'>('on its way');
  const [plan, setPlan] = useState<Plan | null>(null);

  useEffect(() => {
    const el = root.current!;
    const ahead = new IntersectionObserver(([e]) => e.isIntersecting && setSoon(true), { rootMargin: '120% 0px' });
    const now = new IntersectionObserver(([e]) => setLive(e.isIntersecting));
    ahead.observe(el);
    now.observe(el);
    return () => {
      ahead.disconnect();
      now.disconnect();
    };
  }, []);

  // where the words are, which is where it isn't
  useLayoutEffect(() => {
    const el = root.current!;
    const words = el.parentElement!;
    const measure = () => {
      const all = el.getBoundingClientRect();
      const of = (q: string) => [...words.querySelectorAll(q)].map((e) => e.getBoundingClientRect());
      setPlan(
        planOf({
          w: all.width,
          h: all.height,
          right: Math.max(...of('.contact__email, .contact__socials li').map((r) => r.right)) - all.left,
          title: of('.section__title')[0].bottom - all.top,
          under: of('.contact__socials')[0].bottom - all.top,
          low,
        }),
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    ro.observe(words.querySelector('.contact')!);
    return () => ro.disconnect();
  }, [low]);

  // how far down the section you are is how far along the letter is
  useEffect(() => {
    if (!plan) return;
    const [from, to] = plan.low ? [plan.h - 7.5 * plan.u, plan.h - 0.2 * plan.u] : [plan.h * 0.3, plan.h * 0.97];
    const follow = () => {
      const seen = window.innerHeight - root.current!.getBoundingClientRect().top;
      act.goal = Math.max(0, Math.min(1, (seen - from) / (to - from)));
    };
    follow();
    window.addEventListener('scroll', follow, { passive: true });
    window.addEventListener('resize', follow);
    return () => {
      window.removeEventListener('scroll', follow);
      window.removeEventListener('resize', follow);
    };
  }, [act, plan]);

  // you're at the address (or at the mailbox), and you press it
  const near = useCallback((is: boolean) => () => void (act.near = is), [act]);
  const send = useCallback(() => {
    if (!plan || still) return;
    const all = root.current!.getBoundingClientRect();
    const r = email.current!.getBoundingClientRect();
    act.post(wayFrom(plan, r.right - all.left, r.top + r.height / 2 - all.top)); // (off the end of it, so it isn't in the way of the words)
  }, [act, email, plan, still]);
  useEffect(() => {
    const a = email.current!;
    // (a press focuses it too, and after a tap it'd stay that way)
    const tabbed = () => a.matches(':focus-visible') && near(true)();
    const on: [string, () => void][] = [['pointerenter', near(true)], ['focus', tabbed], ['pointerleave', near(false)], ['blur', near(false)], ['click', send]];
    for (const [e, f] of on) a.addEventListener(e, f);
    return () => {
      for (const [e, f] of on) a.removeEventListener(e, f);
    };
  }, [email, near, send]);

  // and you ask for my CV: the door's open by the time you've picked a language
  useEffect(() => {
    const el = cv.current!.querySelector('.cv-pick')!; // (its row's as wide as the page)
    // (the panel shutting under your pointer counts as coming in, and then you're done)
    const enter = () => void (act.near ||= !act.out);
    const focus = (e: FocusEvent) => (e.target as Element).matches(':focus-visible') && near(true)();
    const take = (e: MouseEvent) => {
      if (!plan || still || !(e.target as Element).closest('a[download]')) return;
      act.near = false;
      const all = root.current!.getBoundingClientRect();
      const { x, y, over } = downloads();
      act.deliver(wayOut(plan, x - all.left, y - all.top, over - all.top));
    };
    const on: [string, EventListener][] = [['pointerenter', enter], ['focusin', focus as EventListener], ['pointerleave', near(false)], ['focusout', near(false)], ['click', take as EventListener]];
    for (const [e, f] of on) el.addEventListener(e, f);
    return () => {
      for (const [e, f] of on) el.removeEventListener(e, f);
    };
  }, [act, cv, near, plan, still]);

  const up = useCallback(() => setScene('up'), []);
  const gone = useCallback(() => setScene('gone'), []);
  const plain = webgl === false || scene === 'gone';
  return (
    <div
      ref={root}
      className="mailbox"
      data-up={(!plain && scene === 'up') || undefined}
      data-plan={import.meta.env.DEV && plan ? JSON.stringify({ u: plan.u, x: plan.w / 2 + plan.x, y: plan.h / 2 - plan.y }) : undefined}
      aria-hidden="true"
    >
      {webgl && !plain && soon && plan && (
        <div className="mailbox__scene">
          <SceneBoundary fallback={<Gone tell={gone} />}>
            <Suspense fallback={null}>
              <MailboxScene plan={plan} act={act} live={live} still={still} onUp={up} onLost={gone} />
            </Suspense>
          </SceneBoundary>
        </div>
      )}
      {plain && plan && (
        <img
          className="mailbox__still"
          src={picture}
          alt=""
          style={{ left: plan.w / 2 + plan.x - 5.5 * plan.u, bottom: plan.h / 2 + plan.y - plan.u, width: 12 * plan.u, height: 11 * plan.u }}
        />
      )}
      {plan && !plain && scene === 'up' && (
        <a
          className="mailbox__press"
          href={href}
          tabIndex={-1}
          style={{ left: plan.w / 2 + plan.x - 3.2 * plan.u, bottom: plan.h / 2 + plan.y, width: 6.2 * plan.u, height: 7.4 * plan.u }}
          onPointerEnter={near(true)}
          onPointerLeave={near(false)}
          onClick={send}
        />
      )}
    </div>
  );
}

/** Where a browser shows what's been downloaded, in the window: a page can't ask,
 *  but on a computer it's in the bar above it, near the right end. An iPhone has
 *  its bar at the foot of the screen, an Android phone at the top. A little past
 *  the edge, so it goes in under the bar. `over` is how high it turns. */
function downloads() {
  const { innerWidth: w, innerHeight: h } = window;
  if (/iPhone/.test(navigator.userAgent)) return { x: w * 0.5, y: h + 50, over: h * 0.4 };
  return { x: w - Math.min(110, w * 0.2), y: -60, over: h * 0.55 };
}

/** Stands in for a scene that failed, and says so, so the picture comes instead. */
function Gone({ tell }: { tell: () => void }) {
  useEffect(tell, [tell]);
  return null;
}
