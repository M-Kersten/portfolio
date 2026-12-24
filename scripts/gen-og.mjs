// The share previews, 1200×630, for when someone posts a link:
//
// · the site's own (public/og.jpg, index.html): the hero as it opens, rendered
//   live: "Work in miniature", the name and the line under it, beside the
//   model, lit as if every exhibit but one had been seen (all ten would put
//   the launch's invitation over the city). What's only there to be used on a
//   live page is left out: the nav, the ticket, the markers' names.
// · one per project (public/og/<slug>.jpg, for a /work/<slug> link): the
//   project's poster, full bleed, under its exhibit number ("Exhibit 02 ·
//   Merijn Kersten", or "From the collection"), its title and what it
//   achieved, in the site's own type and the layer's colour.
//   scripts/gen-pages.mjs points each project's page at its card.
// · the gift shop's (public/og/ar.jpg): the toy globe, open. The two pictures
//   the shop shows until the live globe has loaded are taken along with it
//   (src/assets/shop/globe-shut.webp and globe-open.webp), from the same spot,
//   so the one can take over from the other unseen.
//
// Run it after the hero, the model, a poster, a title or the globe changes, and
// commit the results:
//
//   npm run og              all of them
//   npm run og -- site      only the site's card
//   npm run og -- projects  only the projects'
//   npm run og -- shop      only the gift shop's, and its pictures
//   npm run og -- mailbox   the contact section's: the letter that flies off
//                           with my CV, and the mailbox for without WebGL
//
// It draws them in a browser, so it needs one: it uses the Chrome you have
// installed, or the one at CHROME_PATH. The site's card and the shop's run the
// site itself (a Vite dev server of its own) and need WebGL.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { loadExhibits } from './exhibits.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'public/og');
mkdirSync(out, { recursive: true });
const { cases, no, order } = loadExhibits(root);

const COLOR = { city: '#27e8f2', room: '#ff9068', chip: '#a9f75c' };
const font = (pkg, file) => `data:font/woff2;base64,${readFileSync(join(root, 'node_modules', pkg, 'files', file)).toString('base64')}`;
const FONTS = `
@font-face { font-family: Oxanium; src: url(${font('@fontsource-variable/oxanium', 'oxanium-latin-wght-normal.woff2')}) format('woff2'); font-weight: 200 800; }
@font-face { font-family: Grotesk; src: url(${font('@fontsource/space-grotesk', 'space-grotesk-latin-400-normal.woff2')}) format('woff2'); }
@font-face { font-family: Mono; src: url(${font('@fontsource/space-mono', 'space-mono-latin-400-normal.woff2')}) format('woff2'); }
@font-face { font-family: Mono; src: url(${font('@fontsource/space-mono', 'space-mono-latin-700-normal.woff2')}) format('woff2'); font-weight: 700; }`;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function card(c) {
  const n = no(c.slug);
  const accent = COLOR[c.layer] ?? COLOR.city;
  const poster = join(root, 'public/posters', `${c.slug}.jpg`);
  const bg = existsSync(poster) ? `url(data:image/jpeg;base64,${readFileSync(poster).toString('base64')})` : 'none';
  const kicker = n ? `<b>Exhibit ${n}</b> · Merijn Kersten` : `From the collection · Merijn Kersten`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>${FONTS}
  * { box-sizing: border-box; margin: 0; }
  body { width: 1200px; height: 630px; overflow: hidden; background: #0a0d10; color: #eaeaea; }
  .bg { position: absolute; inset: 0; background: ${bg} center / cover; filter: saturate(0.9); }
  .shade { position: absolute; inset: 0; background: linear-gradient(to top, rgba(10,13,16,.97) 0%, rgba(10,13,16,.82) 34%, rgba(10,13,16,.25) 70%, rgba(10,13,16,.05) 100%); }
  .frame i { position: absolute; width: 34px; height: 34px; border: 0 solid ${accent}; }
  .frame i:nth-child(1) { top: 28px; left: 28px; border-top-width: 3px; border-left-width: 3px; }
  .frame i:nth-child(2) { top: 28px; right: 28px; border-top-width: 3px; border-right-width: 3px; }
  .frame i:nth-child(3) { bottom: 28px; left: 28px; border-bottom-width: 3px; border-left-width: 3px; }
  .frame i:nth-child(4) { bottom: 28px; right: 28px; border-bottom-width: 3px; border-right-width: 3px; }
  .text { position: absolute; left: 72px; right: 72px; bottom: 68px; display: grid; gap: 16px; }
  .kicker { font: 400 22px/1 Mono, monospace; letter-spacing: .16em; text-transform: uppercase; color: rgba(234,234,234,.75); }
  .kicker b { color: ${accent}; font-weight: 700; }
  h1 { font: 650 76px/1.02 Oxanium, sans-serif; letter-spacing: -.005em; text-wrap: balance; max-width: 1000px; }
  p { font: 400 30px/1.3 Grotesk, sans-serif; color: ${accent}; max-width: 980px; }
  </style></head><body>
  <div class="bg"></div><div class="shade"></div>
  <div class="frame"><i></i><i></i><i></i><i></i></div>
  <div class="text"><span class="kicker">${kicker}</span><h1>${esc(c.title)}</h1><p>${esc(c.outcome)}</p></div>
  </body></html>`;
}

/* ---------- the site's card ---------- */

/** Seen, for the render: every exhibit but the last (the chip's), so the model
 *  is lit and the next launch is one away (fuelling), without the invitation
 *  that all ten bring out over the city. */
const SEEN = order.slice(0, -1);
/** What's only there to be used, on a live page: left out of the picture. The
 *  logo stays, on the hero rather than on the header's bar. */
const LEAVE_OUT = `
  .header__right, .hero__signals, .hero__ways, .hotspot__label, .nextsite-wrap, .scene-loading,
  button[title="Open the dev tools"] { visibility: hidden !important; }
  .header { background: none !important; border-color: transparent !important; box-shadow: none !important;
    -webkit-backdrop-filter: none !important; backdrop-filter: none !important; }
  html { scrollbar-width: none !important; }
  ::-webkit-scrollbar { display: none !important; }`;
/** How long the model gets to wake and settle before it's taken (ms). */
const SETTLE = 12000;

/** Runs the site while `use` has something to take a picture of in it. */
async function withSite(use) {
  const { createServer } = await import('vite');
  const server = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port: 5189 } });
  await server.listen();
  try {
    await use(server.resolvedUrls.local[0]);
  } finally {
    await server.close();
  }
}

const siteCard = (browser) =>
  withSite(async (url) => {
    // twice the pixels, then down to size: the type stays crisp and the model
    // gets a little supersampling
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2 });
    await ctx.addInitScript(() => {
      try {
        localStorage.setItem('mk-intro-seen', '1'); // the short opening, without its line
        localStorage.setItem('mk-model-hint', '1'); // and no cue to scroll
      } catch {
        /* no storage: the long opening plays instead, and the card waits for it */
      }
    });
    await ctx.addCookies([{ name: 'mk-woken', value: encodeURIComponent(SEEN.join(',')), url }]);
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: 'load' });
    await page.addStyleTag({ content: LEAVE_OUT });
    await page.evaluate(() => document.fonts.ready);
    // The opening shot plays first (the short one: this is a returning
    // visitor), and on a machine drawing the model in software it can take a
    // minute or two of real time. The card is the hero at rest, so wait for
    // the shot to land and the title to come up (the dev build says when:
    // CameraRig's __cam), then let the model settle.
    await page
      .waitForFunction(() => window.__cam && !window.__cam.opening.dollying && window.__cam.store.snapshot().introOver, null, { timeout: 300000, polling: 500 })
      .catch(() => console.warn('og: the opening did not report landing; taking the card anyway'));
    await page.waitForTimeout(SETTLE);
    const shot = await page.screenshot({ type: 'png' });
    // down to 1200×630 in the browser's own resampler, and out as a JPEG
    await page.setContent('<canvas width="1200" height="630"></canvas>');
    const jpeg = await page.evaluate(async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const c = document.querySelector('canvas');
      const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.86).split(',')[1];
    }, `data:image/png;base64,${shot.toString('base64')}`);
    writeFileSync(join(root, 'public/og.jpg'), Buffer.from(jpeg, 'base64'));
    console.log('og.jpg');
    await ctx.close();
  });

/* ---------- the gift shop's card, and its pictures ---------- */

const SHOP = join(root, 'src/assets/shop');
/** The size of a picture (px a side): a big screen's stage is about 900 across. */
const STILL = 1200;

const shopCard = (browser) =>
  withSite(async (url) => {
    mkdirSync(SHOP, { recursive: true });
    // the page asks for its pictures, so the first time there have to be some
    for (const f of ['globe-shut.webp', 'globe-open.webp']) {
      if (!existsSync(join(SHOP, f))) await sharp({ create: { width: 2, height: 2, channels: 4, background: '#0000' } }).webp().toFile(join(SHOP, f));
    }
    const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
    await page.goto(`${url}ar`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__globe, null, { timeout: 120000 }); // (GlobeView, dev only)
    const shot = async (...how) => Buffer.from((await page.evaluate((a) => window.__globe.shot(...a), how)).split(',')[1], 'base64');
    for (const pose of ['shut', 'open']) {
      await sharp(await shot(pose, STILL, STILL)).webp({ quality: 82, alphaQuality: 90 }).toFile(join(SHOP, `globe-${pose}.webp`));
      console.log(`shop/globe-${pose}.webp`);
    }
    const globe = (await sharp(await shot('open', 1400, 1400)).png().toBuffer()).toString('base64');
    await page.setViewportSize({ width: 1200, height: 630 });
    await page.setContent(shopHtml(globe), { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: join(out, 'ar.jpg'), type: 'jpeg', quality: 86 });
    console.log('og/ar.jpg');
    await page.close();
  });

const shopHtml = (globe) => `<!doctype html><html><head><meta charset="utf-8"><style>${FONTS}
  * { box-sizing: border-box; margin: 0; }
  body { width: 1200px; height: 630px; overflow: hidden; color: #eaeaea; background: radial-gradient(90% 110% at 72% 40%, #14222a 0%, #0a0d10 70%); }
  img { position: absolute; width: 860px; right: -70px; top: -118px; }
  .text { position: absolute; left: 72px; bottom: 68px; display: grid; gap: 20px; }
  .kicker { font: 400 22px/1 Mono, monospace; letter-spacing: .16em; text-transform: uppercase; color: rgba(234,234,234,.75); }
  h1 { font: 700 92px/.95 Oxanium, sans-serif; letter-spacing: -.02em; }
  p { font: 400 30px/1.3 Grotesk, sans-serif; color: #5cf0f7; max-width: 400px; }
  </style></head><body><img src="data:image/png;base64,${globe}" alt="">
  <div class="text"><span class="kicker">Merijn Kersten</span><h1>The gift<br>shop</h1><p>Stand my work on your own table</p></div>
  </body></html>`;

/* ---------- the mailbox's pictures (src/assets/mailbox) ---------- */

const MAIL = join(root, 'src/assets/mailbox');

const mailbox = (browser) =>
  withSite(async (url) => {
    mkdirSync(MAIL, { recursive: true });
    for (const f of ['letter-front.webp', 'letter-back.webp', 'still.webp']) {
      if (!existsSync(join(MAIL, f))) await sharp({ create: { width: 2, height: 2, channels: 4, background: '#0000' } }).webp().toFile(join(MAIL, f));
    }
    // the letter from the front and the back, 1.96 by 1.32 of the model's units (LETTER in MailboxScene.tsx)
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await page.goto(`${url}cv`, { waitUntil: 'load' });
    for (const side of ['front', 'back']) {
      const data = await page.evaluate(async (side) => {
        const [T, { GLTFLoader }, { MeshoptDecoder }, { paint }] = await Promise.all(['/@id/three', '/@id/three/examples/jsm/loaders/GLTFLoader.js', '/@id/three/examples/jsm/libs/meshopt_decoder.module.js', '/src/scene/paint.ts'].map((m) => import(m)));
        const gl = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
        gl.setSize(588, 396);
        const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/models/mailbox.glb');
        const s = new T.Scene();
        scene.traverse((o) => (o.material = paint(0.4)));
        const letter = scene.getObjectByName('letter');
        letter.rotation.y = side === 'back' ? Math.PI : 0;
        const all = new T.Group();
        all.add(letter);
        const key = new T.DirectionalLight('#fff8ee', 1.5);
        key.position.set(-3, 5, 7);
        s.add(all, key, new T.HemisphereLight('#dfeaf0', '#1a242b', 0.7));
        const cam = new T.OrthographicCamera(-0.98, 0.98, 0.66, -0.66, 0.1, 20);
        cam.position.z = 5;
        gl.render(s, cam);
        const data = gl.domElement.toDataURL();
        gl.dispose();
        return data;
      }, side);
      await sharp(Buffer.from(data.split(',')[1], 'base64')).webp({ quality: 84 }).toFile(join(MAIL, `letter-${side}.webp`));
      console.log(`mailbox/letter-${side}.webp`);
    }
    // and the mailbox itself, for a browser that can't draw it: 12 by 11 units, its foot 5.5 from the left and 1 up (Mailbox.tsx)
    await page.goto(url, { waitUntil: 'load' });
    await page.evaluate(() => document.querySelector('#contact').scrollIntoView({ block: 'end' }));
    await page.waitForSelector('.mailbox[data-up]', { timeout: 120000 });
    await page.addStyleTag({ content: 'body *{visibility:hidden} .mailbox__scene canvas{visibility:visible} html,body,#root,main,.section{background:none!important} body::before,body::after,.section::before,.section::after{display:none!important}' });
    await page.waitForTimeout(3000);
    const clip = await page.evaluate(() => {
      const { u, x, y } = JSON.parse(document.querySelector('.mailbox').dataset.plan);
      const r = document.querySelector('.mailbox').getBoundingClientRect();
      return { x: r.left + x - 5.5 * u, y: r.top + y - 10 * u, width: 12 * u, height: 11 * u };
    });
    await sharp(await page.screenshot({ clip, omitBackground: true })).webp({ quality: 84, alphaQuality: 90 }).toFile(join(MAIL, 'still.webp'));
    console.log('mailbox/still.webp');
    await ctx.close();
  });

/* ---------- the run ---------- */

const only = process.argv[2];
const exe = process.env.CHROME_PATH;
// (software WebGL where there's no graphics card to draw it)
const browser = await chromium.launch({ ...(exe ? { executablePath: exe } : { channel: 'chrome' }), args: ['--enable-unsafe-swiftshader'] });
if (!only || only === 'site') await siteCard(browser);
if (!only || only === 'shop') await shopCard(browser);
if (!only || only === 'mailbox') await mailbox(browser);
if (!only || only === 'projects') {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  for (const c of cases) {
    await page.setContent(card(c), { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: join(out, `${c.slug}.jpg`), type: 'jpeg', quality: 84 });
    console.log(`og/${c.slug}.jpg`);
  }
}
await browser.close();
