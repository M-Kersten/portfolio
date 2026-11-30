import { site } from '../../content';
import { ContactMotif } from './ContactMotif';
import { CvPicker } from './CvPicker';
import { SectionHead } from '../shell/SectionHead';

export function Contact() {
  const c = site.contact;
  return (
    <section id="contact" className="section section--instrument">
      <div className="container">
        <div className="contact">
          <ContactMotif />
          <SectionHead id="contact" title={c.title} lead={c.lead} align="center" />
          <a className="contact__email" href={`mailto:${c.email}`}>
            {c.email}
          </a>
          <div className="contact__links">
            <CvPicker />
          </div>
          {/* where else to find me: places to go, not things to do, so they're
              links in the nav's voice rather than four more buttons beside the
              two that are */}
          <ul className="contact__socials">
            {c.links.map((l) => (
              <li key={l.label}>
                <a className="contact__social ui-link" href={l.href} target="_blank" rel="noreferrer">
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
