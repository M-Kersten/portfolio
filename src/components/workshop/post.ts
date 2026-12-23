// How a drawing leaves the bench, and how it's found there again: in a link,
// which goes out in a mail to me, and in this browser.
import { site } from '../../content';
import { remember, remembered } from '../../lib/page';
import { decode, encode, FITS } from '../../lib/sketch';
import type { Bench } from './bench';

const KEPT = 'mk-idea';
export const LONGEST_NAME = 32;
/** The longest a mail can be before Windows drops it without a word, with a bit to spare. */
const LONGEST_MAIL = 2000;

/** A name that's fit to go in a link and a mail. (Cut off halfway through an
 *  emoji it'd end in half a letter, which encodeURIComponent throws at.) */
const tidy = (name: string) => [...name.slice(0, LONGEST_NAME)].filter((c) => !/^[\uD800-\uDFFF]$/.test(c)).join('').trim();

const read = (q: URLSearchParams) => {
  const sketch = decode(q.get('idea') ?? '');
  return sketch && { sketch, name: tidy(q.get('called') ?? ''), eyes: q.has('eyes') };
};
const write = ({ sketch, name, look }: Bench, fits?: number) => {
  const called = tidy(name);
  return new URLSearchParams({ idea: encode(sketch, fits), ...(called && { called }), ...(look.eyes && { eyes: '1' }) }).toString();
};

/** What came in a link is still in that link: it's only kept, in the place of
 *  what you had here yourself, once you've changed something about it. */
let came = '';
/** Puts on the bench what came along in the page's own link, or else what you
 *  left here last time. */
export function find(bench: Bench) {
  const sent = read(new URLSearchParams(window.location.search));
  const there = sent ?? read(new URLSearchParams(remembered(KEPT) ?? ''));
  if (!there) return;
  bench.name = there.name;
  bench.put(there.sketch);
  bench.set({ who: 'you', up: true, eyes: there.eyes });
  came = sent ? write(bench) : '';
  if (sent) bench.sent = sent.sketch;
}
export function keep(bench: Bench) {
  if (bench.look.who !== 'you' || bench.sent) return;
  const now = write(bench);
  if (now === came) return;
  remember(KEPT, bench.sketch.length ? now : null);
  if (!came) return;
  // (and it's out of the page's address, or that would bring back the old one)
  came = '';
  const at = new URL(window.location.href);
  for (const k of ['idea', 'called', 'eyes']) at.searchParams.delete(k);
  window.history.replaceState(window.history.state, '', at);
}

/** The link that puts it back on the bench. */
export const linkTo = (bench: Bench, fits?: number) => `${window.location.origin}${import.meta.env.BASE_URL}?${write(bench, fits)}#workshop`;

/** The mail it goes out with, and what I'd ask you anyway. */
export function mailWith(bench: Bench, fits = FITS): string {
  const called = tidy(bench.name);
  const lines = [
    'Hi Merijn,',
    '',
    `I drew this on your workbench${called ? ` and it’s called ${called}` : ''}:`,
    linkTo(bench, fits),
    '',
    'What it should do:',
    '',
    'Who it’s for:',
    '',
    'When I’d need it:',
    '',
  ];
  const mail = `mailto:${site.contact.email}?subject=${encodeURIComponent(called || 'An idea for number 11')}&body=${encodeURIComponent(lines.join('\r\n'))}`;
  // (a long name in letters a link has to spell out leaves the drawing less room)
  return mail.length > LONGEST_MAIL && fits > 200 ? mailWith(bench, fits - 100) : mail;
}
