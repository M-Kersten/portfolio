// Content sanity check — runs first in `npm run build` (and via `npm run check`).
//
// The site is edited by hand in src/content/*.json, and several things point
// at each other by typed-out slug: the 3D hotspots (src/scene/framing.ts),
// the cross-layer relation cables (src/scene/maquette/signals.tsx), the poster
// images (public/posters/<slug>.jpg) and a case's gallery frames
// (public/gallery/<slug>/*). A typo in any of them fails silently in the
// browser — a hotspot that opens nothing, a cable to nowhere, a card without
// artwork, a photograph that was uploaded but never listed. This script fails
// the build instead, with a message that says exactly what to fix. Warnings
// (⚠) don't fail the build.
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const root = join(scriptDir, '..');
const errors = [];
const warnings = [];

function readJson(rel) {
  const text = readFileSync(join(root, rel), 'utf8');
  try {
    return JSON.parse(text);
  } catch (e) {
    errors.push(`${rel}: invalid JSON — ${e.message}`);
    return null;
  }
}

const site = readJson('src/content/site.json');
const cases = readJson('src/content/cases.json');
const capabilities = readJson('src/content/capabilities.json');
const cv = readJson('src/content/cv.json');
const cvNl = readJson('src/content/cv.nl.json');
if (errors.length) fail(); // JSON that doesn't parse blocks every other check

const LAYERS = new Set(['city', 'room', 'chip']);
// Keep in step with the Discipline union in src/content/types.ts — this is the
// facet the /projects index filters on, so a typo would silently orphan a case.
const DISCIPLINES = new Set(['AR', 'VR', 'AI', 'Games', 'Geo', 'Installation', 'Design']);
const slugs = new Set();

// ---- cases.json ------------------------------------------------------------
for (const c of cases) {
  const who = `cases.json → "${c.slug ?? c.title ?? '??'}"`;
  if (!c.slug) errors.push(`${who}: missing "slug"`);
  else if (slugs.has(c.slug)) errors.push(`${who}: duplicate slug`);
  else slugs.add(c.slug);
  if (!LAYERS.has(c.layer)) errors.push(`${who}: layer must be city | room | chip (got "${c.layer}")`);
  // Every case needs at least one discipline or it can never be filtered to.
  if (!Array.isArray(c.discipline) || c.discipline.length === 0)
    errors.push(`${who}: needs a non-empty "discipline" array (one or more of ${[...DISCIPLINES].join(' | ')})`);
  else
    for (const d of c.discipline)
      if (!DISCIPLINES.has(d))
        errors.push(`${who}: unknown discipline "${d}" — must be one of ${[...DISCIPLINES].join(' | ')}`);
  // `year` and a poster are what the curated wall tile is built from — the date
  // stamp and the artwork — and the year also places the tile on the timeline.
  // An `archive` case reaches neither: it only ever appears as a node in the
  // /projects cloud (which already degrades a missing poster to a styled empty
  // node) and as a row in the find popup. So for those two they're optional —
  // still validated when present, so a typo can't slip through, and a missing
  // poster is reported as a warning rather than being passed over in silence.
  if (c.year === undefined && c.archive) {
    // fine — a long-tail entry may not have a date worth pinning
  } else if (!/^\d{4}(-(0[1-9]|1[0-2]))?$/.test(c.year ?? '')) {
    errors.push(`${who}: year must be "YYYY" or "YYYY-MM" (got "${c.year}")`);
  }
  for (const field of ['title', 'problem', 'approach', 'outcome'])
    if (!c[field]) errors.push(`${who}: missing "${field}"`);
  if (!existsSync(join(root, 'public', 'posters', `${c.slug}.jpg`)))
    (c.archive ? warnings : errors).push(`${who}: no poster at public/posters/${c.slug}.jpg`);
  if (c.video && !/^https:\/\/(www\.)?(youtube\.com|youtu\.be)\//.test(c.video))
    warnings.push(`${who}: video isn't a YouTube URL — the embed only understands YouTube`);
  checkLinks(c, who);
  checkGallery(c, who);
}
/** A case's outbound links. Both halves are load-bearing and neither can be
 *  recovered if it's wrong, so both are errors rather than warnings: a blank
 *  label renders a button with nothing written on it, and a bad URL renders one
 *  that goes nowhere. Neither shows up in a build log — you find them by
 *  clicking, which is to say you don't.
 *
 *  The protocol check is deliberately strict about `http(s)`. A bare
 *  "example.com" in the JSON reads fine to a human and resolves against the
 *  site's own origin in a browser, so the button quietly 404s on your own
 *  domain instead of going where it was meant to. */
function checkLinks(c, who) {
  if (c.links === undefined) return;
  if (!Array.isArray(c.links) || c.links.length === 0)
    return errors.push(`${who}: "links" must be a non-empty array — drop the field instead of leaving it empty`);
  const seen = new Set();
  c.links.forEach((l, i) => {
    const at = `${who}: links[${i}]`;
    if (!l || typeof l !== 'object') return errors.push(`${at}: must be an object with "url" and "label"`);
    if (!l.label || !String(l.label).trim())
      errors.push(`${at}: missing "label" — the button would render with no words on it`);
    if (!l.url) return errors.push(`${at}: missing "url"`);
    if (!/^https?:\/\//.test(l.url))
      errors.push(`${at}: url must start with http:// or https:// (got "${l.url}")`);
    if (seen.has(l.url)) warnings.push(`${at}: duplicate url — two buttons pointing at the same place`);
    seen.add(l.url);
  });
}
/** A case's picture set. The images live in public/gallery/<slug>/ and are
 *  listed in the JSON — a static build has no directory listing, so the list is
 *  the only thing that puts them on the page.
 *
 *  Which means the failure mode is asymmetric, and so are the rules. A LISTED
 *  file that isn't on disk is a broken image in the popup: an error. A file on
 *  disk that nobody listed is invisible — no broken layout, no console noise,
 *  just a photo you uploaded and can't find. That's the one this check really
 *  exists for, and it can only ever be a warning, because leaving a source
 *  file or an alternate crop in the folder is legitimate. */
function checkGallery(c, who) {
  const dir = join(root, 'public', 'gallery', c.slug);
  const onDisk = existsSync(dir)
    ? readdirSync(dir).filter((f) => /\.(jpe?g|png|webp|avif|gif)$/i.test(f))
    : [];

  if (c.gallery === undefined) {
    if (onDisk.length)
      warnings.push(
        `${who}: public/gallery/${c.slug}/ holds ${onDisk.length} image${onDisk.length > 1 ? 's' : ''} but the case has no "gallery" — nothing will show`,
      );
    return;
  }
  if (!Array.isArray(c.gallery) || c.gallery.length === 0) {
    errors.push(`${who}: "gallery" must be a non-empty array of { file, caption? } — drop the key if there are no images`);
    return;
  }

  const listed = new Set();
  for (const [i, img] of c.gallery.entries()) {
    const at = `${who} → gallery[${i}]`;
    if (!img || typeof img !== 'object' || Array.isArray(img)) {
      errors.push(`${at}: must be an object like { "file": "01.jpg", "caption": "…" }`);
      continue;
    }
    for (const k of Object.keys(img))
      if (k !== 'file' && k !== 'caption') errors.push(`${at}: unknown key "${k}" — only "file" and "caption" are read`);
    if (typeof img.file !== 'string' || !img.file) {
      errors.push(`${at}: missing "file" (the filename inside public/gallery/${c.slug}/)`);
      continue;
    }
    // `file` is a filename, not a path — the folder comes from the slug. A
    // slash here would resolve somewhere the validator never looked.
    if (/[\\/]/.test(img.file))
      errors.push(`${at}: "file" is a filename, not a path — the folder is always public/gallery/${c.slug}/`);
    else if (!existsSync(join(dir, img.file)))
      errors.push(`${at}: no image at public/gallery/${c.slug}/${img.file}`);
    if (listed.has(img.file)) warnings.push(`${at}: "${img.file}" is listed more than once`);
    listed.add(img.file);
    if (img.caption !== undefined && typeof img.caption !== 'string')
      errors.push(`${at}: "caption" must be a string`);
  }

  const orphans = onDisk.filter((f) => !listed.has(f));
  if (orphans.length)
    warnings.push(
      `${who}: public/gallery/${c.slug}/ has ${orphans.length} image${orphans.length > 1 ? 's' : ''} not listed in "gallery" — ${orphans.slice(0, 4).join(', ')}${orphans.length > 4 ? ', …' : ''}`,
    );
}

// `follows` storyline links must point at real cases (checked after the slug
// set is complete, so forward references work too).
for (const c of cases)
  if (c.follows && !slugs.has(c.follows))
    errors.push(`cases.json → "${c.slug}": follows "${c.follows}", which isn't a case slug`);

// ---- hotspots + relations reference real cases ------------------------------
// These live in TypeScript, so pull the slugs out with targeted regexes.
const framing = readFileSync(join(root, 'src/scene/framing.ts'), 'utf8');
for (const m of framing.matchAll(/\{\s*slug:\s*'([^']+)'/g))
  if (!slugs.has(m[1])) errors.push(`framing.ts: hotspot slug "${m[1]}" has no case in cases.json`);

const signals = readFileSync(join(root, 'src/scene/maquette/signals.tsx'), 'utf8');
for (const m of signals.matchAll(/(?:from|to):\s*'([^']+)'/g))
  if (!slugs.has(m[1])) errors.push(`signals.tsx: relation endpoint "${m[1]}" has no case in cases.json`);

// ---- site.json ---------------------------------------------------------------
for (const j of site.career ?? []) {
  const who = `site.json → career "${j.company}"`;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(j.from ?? '')) errors.push(`${who}: "from" must be YYYY-MM (got "${j.from}")`);
  if (j.to !== null && !/^\d{4}-(0[1-9]|1[0-2])$/.test(j.to ?? ''))
    errors.push(`${who}: "to" must be YYYY-MM or null for the current role (got "${j.to}")`);
  if (j.url && !/^https?:\/\//.test(j.url)) errors.push(`${who}: url should start with https://`);
  if (j.logo && !existsSync(join(root,'public',j.logo)))
    warnings.push(`${who}: logo ${j.logo} not found — the tooltip falls back to the site favicon`);
}
for (const l of site.contact?.links ?? [])
  if (!/^https?:\/\//.test(l.href)) errors.push(`site.json → contact link "${l.label}": href should be a full URL`);

// ---- the audio tour's words --------------------------------------------------
// What's said in a recording (<slug>.txt) and when each word is said
// (<slug>.json) are made by scripts/voice-words.py. Correcting a spelling in
// the .txt needs nothing more; with a word more or less, or another recording,
// the times are no longer that text's. The site copes (it shares the words out
// over the times it has, or leaves them away), so these are warnings, but the
// words would light up beside what's being said.
const voices = join(root, 'src/assets/voice');
const voiceIndex = readJson('src/assets/voice/index.json') ?? {};
for (const file of readdirSync(voices)) {
  const slug = file.match(/^(.+)\.(?:mp3|m4a|ogg|webm)$/)?.[1];
  if (!slug) continue;
  if (slug !== 'next-launch' && !slugs.has(slug))
    warnings.push(`src/assets/voice/${file}: "${slug}" isn't a case slug — nothing plays it`);
  const again = `run \`python3 scripts/voice-words.py ${slug}\``;
  const txt = join(voices, `${slug}.txt`);
  if (!existsSync(txt) || !existsSync(join(voices, `${slug}.json`)) || !voiceIndex[slug]) {
    warnings.push(`src/assets/voice/${file}: its words aren't written down yet — ${again}`);
    continue;
  }
  const timed = readJson(`src/assets/voice/${slug}.json`);
  const words = readFileSync(txt, 'utf8').replace(/^\[(.*)\]$/gm, '$1').split(/\s+/).filter(Boolean).length;
  if (timed && timed.bytes !== statSync(join(voices, file)).size)
    warnings.push(`src/assets/voice/${file}: another recording than the one its words were timed on — ${again}`);
  else if (timed && timed.times.length !== words * 2)
    warnings.push(`src/assets/voice/${slug}.txt: ${words} words, and ${timed.times.length / 2} of them timed — ${again}`);
}

// ---- capabilities.json -------------------------------------------------------
if ((capabilities ?? []).length !== 3)
  errors.push(`capabilities.json: expected exactly 3 entries (the three band columns), got ${capabilities?.length}`);
for (const cap of capabilities ?? [])
  if (!LAYERS.has(cap.layer)) errors.push(`capabilities.json → "${cap.title}": layer must be city | room | chip`);

// ---- cv.json + cv.nl.json ----------------------------------------------------
const nCareer = (site.career ?? []).length;
for (const [name, pack, isNl] of [['cv.json', cv, false], ['cv.nl.json', cvNl, true]]) {
  for (const field of ['ui', 'tagline', 'profile', 'location', 'links', 'stack', 'education', 'languages', 'offTheClock'])
    if (!pack[field] || pack[field].length === 0) errors.push(`${name}: missing "${field}"`);
  for (const u of ['profile', 'experience', 'education', 'stack', 'languages', 'now', 'back', 'download'])
    if (!pack.ui?.[u]) errors.push(`${name} → ui: missing "${u}"`);
  for (const e of pack.education ?? [])
    if (!e.school || !e.degree) errors.push(`${name}: every education entry needs "school" and "degree"`);
  for (const c of pack.links ?? [])
    if (c.href && !/^(https?:\/\/|mailto:)/.test(c.href))
      errors.push(`${name} → link "${c.label}": href should be a full URL or mailto:`);
  // a non-English pack must translate every career entry, in site.json's order
  if (isNl) {
    if ((pack.career ?? []).length !== nCareer)
      errors.push(`${name}: career has ${pack.career?.length ?? 0} entries but site.json has ${nCareer} (same order required)`);
    (pack.career ?? []).forEach((c, i) => {
      if (!c.detail) errors.push(`${name} → career[${i}]: missing "detail"`);
    });
  }
}
if (cv.photo && !existsSync(join(root,'public',cv.photo)))
  errors.push(`cv.json: photo ${cv.photo} not found in public/`);
// every career stint should carry a black logo on the CV — warn on the gaps
for (const j of site.career ?? [])
  if (!j.logo) warnings.push(`site.json → career "${j.company}": no logo — the CV entry will have no mark`);
  else if (!existsSync(join(root,'public',j.logo))) warnings.push(`site.json → career "${j.company}": logo ${j.logo} not found`);
for (const f of ['cv.pdf', 'cv-nl.pdf'])
  if (!existsSync(join(root ,'public', f)))
    warnings.push(`public/${f} missing — run \`npm run cv\` to generate the downloadable CVs`);

// ---- report ------------------------------------------------------------------
for (const w of warnings) console.warn('  ⚠ ' + w);
if (errors.length) fail();
console.log(`✓ content ok — ${cases.length} cases, ${slugs.size} slugs, ${site.career?.length ?? 0} career stints` +
  (warnings.length ? ` (${warnings.length} warning${warnings.length > 1 ? 's' : ''})` : ''));

function fail() {
  for (const e of errors) console.error('  ✗ ' + e);
  console.error(`\n${errors.length} content problem${errors.length > 1 ? 's' : ''} — fix the above and rebuild.`);
  process.exit(1);
}
