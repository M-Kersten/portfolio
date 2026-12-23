import { useEffect, useState, type CSSProperties } from 'react';
import { capabilities, LAYER_VAR, site } from '../../content';
import type { Pen } from '../../lib/sketch';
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
        <legend className="bench__why">Each pencil is a kind of work I do:</legend>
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
        Prefer to write?{' '}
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

/** What's standing there, in your own words, and the way to me. */
export function Label({ bench }: { bench: Bench }) {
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
        placeholder="What is it?"
        aria-label="What is it?"
        maxLength={LONGEST_NAME}
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="done"
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
      <div className="bench__do">
        <a className="btn" href={mailWith(bench)}>
          Send it to me <span aria-hidden="true">→</span>
        </a>
        <button type="button" className="bench__link ui-link" onClick={() => void navigator.clipboard?.writeText(linkTo(bench)).then(() => setCopied(true), () => setCopied(false))}>
          {copied ? 'Copied' : 'Copy the link'}
        </button>
      </div>
      <p className="bench__small">
        Opens an email to {site.contact.email} with a link to your sketch. Add what it should do and who it’s for.
      </p>
    </>
  );
}
