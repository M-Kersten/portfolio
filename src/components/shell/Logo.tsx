import { Link } from 'react-router-dom';
import { MARK } from '../../lib/mark';

// Merijn's real MK + aperture logo (public/logo.svg), inlined so the aperture
// can be animated on its own. Both the wordmark and the aperture inherit
// currentColor (white); the aperture "eye" blinks occasionally (off under
// reduced motion — see header.css).
export function Logo() {
  return (
    <Link to="/" className="logo" aria-label="Merijn Kersten — home">
      <svg className="logo__svg" viewBox={`0 0 ${MARK.w} ${MARK.h}`} role="img" aria-hidden="true" focusable="false">
        <path className="logo__mark" fill="currentColor" d={MARK.letters} />
        <path className="logo__aperture" fill="currentColor" d={MARK.aperture} />
      </svg>
      <span className="visually-hidden">Merijn Kersten — home</span>
    </Link>
  );
}
