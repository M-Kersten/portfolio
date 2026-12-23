import { Link, useLocation } from 'react-router-dom';
import { site } from '../../content';
import { Workshop } from '../workshop/Workshop';

/** The CMS the site's content is edited in (it asks for a sign-in). */
const CMS = 'https://merijn-cms.azurewebsites.net/';

export function Footer() {
  const inTheShop = useLocation().pathname === '/ar';
  return (
    <footer className="footer" id="workshop">
      <Workshop />
      <div className="footer__edge">
        <div className="container footer__inner">
          <span>
            © {new Date().getFullYear()} {site.brand}
          </span>
          {!inTheShop && (
            <Link className="footer__shop ui-link" to="/ar">
              Exit through the gift shop
            </Link>
          )}
          {/* the way into the CMS; nofollow so crawlers don't chase a sign-in wall */}
          <a className="footer__admin ui-link" href={CMS} target="_blank" rel="noreferrer nofollow">
            Edit
          </a>
        </div>
      </div>
    </footer>
  );
}
