import { useRef } from 'react';
import { site } from '../../content';
import { CvPicker } from './CvPicker';
import { Mailbox } from './Mailbox';
import { SectionHead } from '../shell/SectionHead';

export function Contact() {
  const c = site.contact;
  const email = useRef<HTMLAnchorElement>(null);
  const cv = useRef<HTMLDivElement>(null);
  const href = `mailto:${c.email}`;
  return (
    <section id="contact" className="section section--instrument">
      <Mailbox email={email} cv={cv} href={href} />
      <div className="container">
        <div className="contact">
          <SectionHead id="contact" title={c.title} lead={c.lead} align="center" />
          <a ref={email} className="contact__email" href={href}>
            {c.email}
          </a>
          <div ref={cv} className="contact__links">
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
