import { Suspense, lazy, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { site } from '../../content';
import { NO_AR, SHOP_URL, arWay, openQuickLook, rightBrowser, sceneViewerLink } from '../../lib/ar';
import { useReducedMotion } from '../../lib/media';
import { useDocumentTitle } from '../../lib/page';
import { useWebGLSupport } from '../../lib/useWebGLSupport';
import { SceneBoundary } from '../hero/SceneBoundary';
import { Footer } from '../shell/Footer';
import { Header } from '../shell/Header';
import { SectionHead } from '../shell/SectionHead';
import globeOpen from '../../assets/shop/globe-open.webp';
import globeShut from '../../assets/shop/globe-shut.webp';
import { CODE_PATH, CODE_SIZE } from './shopCode';

const GlobeView = lazy(() => import('../../scene/globe/GlobeView'));

// The gift shop (/ar): every exhibition has one, and you leave through it. This
// one sells one thing, for nothing: the whole model as a toy globe, to stand on
// your own table through your phone. It's on show here on a turntable, going
// through its act; on a phone the button stands it in the room, and on a
// computer there's a code to scan with the phone in your pocket.
//
// The way in is on the front page beside the tour (phones and tablets), on the
// back of the ticket, and in the footer of every page.
const TITLE = 'The gift shop';
const LEAD = 'It has one thing in it: the whole model as a toy, to stand on your own table.';

export function GiftShopPage() {
  useDocumentTitle(`${TITLE} — ${site.hero.name}`);
  return (
    <>
      <Header />
      <main id="main" className="pc-stage">
        <section className="shop container">
          <div className="shop__text">
            <Link className="pc__back" to="/">
              <span aria-hidden="true">← </span>Back to the model
            </Link>
            <SectionHead id="ar" level={1} title={TITLE} lead={LEAD} />
          </div>
          <Stand />
          <Take />
        </section>
        <Footer />
      </main>
    </>
  );
}

/** The globe on its turntable: its picture, and over it the live one as soon as
 *  that has drawn itself, in the same place and the same pose. */
function Stand() {
  const webgl = useWebGLSupport();
  const still = useReducedMotion();
  const [up, setUp] = useState(false);
  const [open, setOpen] = useState(still);
  return (
    <div className="shop__stand" data-up={up || undefined}>
      <img
        className="shop__still"
        src={still || webgl === false ? globeOpen : globeShut}
        width={1200}
        height={1200}
        alt={up ? '' : 'A toy globe on a turntable: a small city all round it, a rocket on top, and two cars racing on a track round the middle.'}
      />
      {webgl && (
        <SceneBoundary fallback={null}>
          <Suspense fallback={null}>
            <GlobeView still={still} label={open ? 'Shut the globe' : 'Open the globe'} onUp={() => setUp(true)} onOpen={setOpen} />
          </Suspense>
        </SceneBoundary>
      )}
      {up && <p className="shop__hint">Drag to turn it, press to {open ? 'shut' : 'open'} it</p>}
    </div>
  );
}

/** How you take it with you, on what you're looking at this on. */
function Take() {
  const { hash } = useLocation();
  const [way] = useState(arWay);
  if (hash === NO_AR) return <Note>Your phone has no AR viewer to put it in. It’s all yours on this page, though.</Note>;
  if (way === 'wrong-browser') {
    return (
      <Note>
        Your phone can stand it on your table, but not from this browser. Open <b>{SHOP_URL.replace('https://', '')}</b> in {rightBrowser()}.
      </Note>
    );
  }
  if (way === 'no') {
    return (
      <div className="shop__take">
        <svg className="shop__code" viewBox={`-3 -3 ${CODE_SIZE + 6} ${CODE_SIZE + 6}`} role="img" aria-label={`A QR code for ${SHOP_URL.replace('https://', '')}`}>
          <path d={CODE_PATH} />
        </svg>
        <p className="shop__how">
          Scan this with your phone’s camera, and the globe stands on your table.
          <span className="shop__address">{SHOP_URL.replace('https://', '')}</span>
        </p>
      </div>
    );
  }
  const face = (
    <>
      Stand it on your table <span aria-hidden="true">→</span>
    </>
  );
  return (
    <div className="shop__take">
      {way === 'quick-look' ? (
        <button type="button" className="btn shop__go" onClick={openQuickLook}>
          {face}
        </button>
      ) : (
        <a className="btn shop__go" href={sceneViewerLink()}>
          {face}
        </a>
      )}
      <p className="shop__size">31 cm tall, 51 cm across once it opens</p>
    </div>
  );
}

const Note = ({ children }: { children: ReactNode }) => (
  <div className="shop__take">
    <p className="shop__how">{children}</p>
  </div>
);
