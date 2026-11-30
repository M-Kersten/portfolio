import { useEffect, useId, useRef, useState } from 'react';
import { asset } from '../../lib/asset';

// "Get my CV": one button, and under it a small panel to pick the language.
// The CV exists in both (generated from the site's own content, see
// `npm run cv`; /cv is the on-screen version with a toggle), and two buttons
// side by side asked the visitor to read both before pressing either.
//
// A disclosure, not a menu: the button says whether the panel is open
// (aria-expanded) and the panel holds two ordinary download links, reached
// with Tab like any others. It closes on Escape (focus back on the button), on
// a press anywhere else, when focus leaves it, and once a language is picked.
const CVS = [
  { lang: 'en', label: 'English', href: '/cv.pdf', file: 'merijn-kersten-cv.pdf' },
  { lang: 'nl', label: 'Nederlands', href: '/cv-nl.pdf', file: 'merijn-kersten-cv-nl.pdf' },
] as const;

export function CvPicker() {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    const onPress = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPress);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPress);
    };
  }, [open]);

  return (
    <div
      ref={root}
      className="cv-pick"
      // focus moved on to something outside (Tab past the last link): put it away
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <button ref={button} type="button" className="btn btn--ghost" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((v) => !v)}>
        Get my CV
      </button>
      <ul id={panelId} className="cv-pick__panel" data-open={open || undefined} aria-label="CV language">
        {CVS.map((cv) => (
          <li key={cv.lang}>
            <a className="cv-pick__opt" href={asset(cv.href)} download={cv.file} hrefLang={cv.lang} lang={cv.lang} onClick={() => setOpen(false)}>
              {cv.label}
              <span className="cv-pick__kind" aria-hidden="true">
                PDF
              </span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
