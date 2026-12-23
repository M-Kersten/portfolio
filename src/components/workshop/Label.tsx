import { useEffect, useState, type CSSProperties } from 'react';
import { capabilities, LAYER_VAR, site } from '../../content';
import { lengthOf, type Pen, type Sketch } from '../../lib/sketch';
import type { Bench, Look } from './bench';
import { linkTo, LONGEST_NAME, mailWith } from './post';

/** "City: maps and the real world", in its two halves. */
const FLOORS = capabilities.map((c) => {
  const [name, about] = c.title.split(': ');
  return { layer: c.layer, name, about };
});

/** What to do here, before there's anything standing. */
export function Intro({ bench, look }: { bench: Bench; look: Look }) {
  return (
    <>
      <fieldset className="bench__pens">
        <legend className="visually-hidden">Which pencil to draw with</legend>
        {FLOORS.map(({ layer, name, about }, i) => (
          <label key={layer} className="bench__pen" style={{ '--pen': LAYER_VAR[layer] } as CSSProperties}>
            <input
              className="visually-hidden"
              type="radio"
              name="bench-pencil"
              checked={look.pen === i}
              onChange={() => {
                bench.take();
                bench.set({ pen: i as Pen });
              }}
            />
            <Pencil />
            <span className="bench__pen-name">{name}</span>
            <span className="bench__pen-about">{about}</span>
          </label>
        ))}
      </fieldset>
      <p className="bench__small">
        Rather in words?{' '}
        <a className="ui-link" href={`mailto:${site.contact.email}`}>
          {site.contact.email}
        </a>
      </p>
    </>
  );
}

function Pencil() {
  return (
    <svg className="bench__pencil" viewBox="0 0 72 12" aria-hidden="true">
      <path d="M1 2.5A1.5 1.5 0 0 1 2.5 1H8v10H2.5A1.5 1.5 0 0 1 1 9.5zM9.5 1h5v10h-5z" />
      <path className="bench__pencil-body" d="M16 1h36v10H16z" />
      <path d="M53.5 1.2 64 4.3v3.4l-10.5 3.1z" />
      <path className="bench__pencil-body" d="M65.4 4.7 71 6l-5.6 1.3z" />
    </svg>
  );
}

/** Which floors it's made of, by how much was drawn with each pencil. */
function madeOf(sketch: Sketch) {
  const by = [0, 0, 0];
  for (const l of sketch) by[l.pen] += lengthOf(l.at) + 20;
  const all = by[0] + by[1] + by[2];
  const order = [0, 1, 2].filter((i) => by[i]).sort((a, b) => by[b] - by[a]);
  const names = order.map((i) => FLOORS[i].name);
  if (order.length === 1) return `All ${names[0]}`;
  if (order.length === 3 && by[order[0]] < all * 0.5) return 'A bit of everything';
  return `Mostly ${names[0]}, some ${names.slice(1).join(' and ')}`;
}

/** What's standing there: its label, for you to finish, and the way to me. */
export function Label({ bench, look, eyes }: { bench: Bench; look: Look; eyes: boolean }) {
  const [name, setName] = useState(bench.name);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 2400);
    return () => window.clearTimeout(t);
  }, [copied]);
  return (
    <>
      <input
        className="bench__name"
        data-long={name.length > 22 ? 'very' : name.length > 15 ? 'bit' : undefined}
        value={name}
        onChange={(e) => {
          bench.name = e.target.value;
          setName(e.target.value);
          bench.told();
        }}
        placeholder="Name it"
        aria-label="Name it"
        maxLength={LONGEST_NAME}
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="done"
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
      <p className="bench__by">
        You and {site.brand}, {new Date().getFullYear()}
      </p>
      <p className="bench__small" role="status">
        {madeOf(bench.sketch)}.
        <br />
        Pencil on paper, {look.lines === 1 ? 'one line' : `${look.lines} lines`}.{eyes && ' Eyes by me.'}
      </p>
      <div className="bench__do">
        <a className="btn" href={mailWith(bench)}>
          Send it to me <span aria-hidden="true">→</span>
        </a>
        <button type="button" className="bench__link ui-link" onClick={() => void navigator.clipboard?.writeText(linkTo(bench)).then(() => setCopied(true), () => setCopied(false))}>
          {copied ? 'Copied' : 'Copy the link'}
        </button>
      </div>
      <p className="bench__small">To {site.contact.email}, with a link that puts it back on this bench.</p>
    </>
  );
}
