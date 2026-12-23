import { asset } from './asset';

// Standing the toy globe on your own table (the gift shop, /ar). A web page
// can't do that by itself: it hands the model to the phone, and the phone does
// the rest. An iPhone or iPad opens it in Quick Look, an Android phone in
// Google's Scene Viewer, and each wants the file its own way (both come out of
// scripts/models/build_globe.py). Anything else is shown a code to scan with a
// phone that can.

/** The gift shop's own address, as the code on the page has it. */
export const SHOP_URL = 'https://portfolio.merijnkersten.nl/ar';

/** What an Android phone comes back with when it has no Scene Viewer (see sceneViewerLink). */
export const NO_AR = '#no-ar';

/** How this device can do it:
 *  · quick-look: an iPhone or iPad
 *  · scene-viewer: an Android phone
 *  · wrong-browser: a phone that could, in a browser that won't. The page
 *    inside an app (LinkedIn's, Instagram's), or Firefox on Android
 *  · no: a computer, or a headset */
export type ArWay = 'quick-look' | 'scene-viewer' | 'wrong-browser' | 'no';

export function arWay(): ArWay {
  const ua = navigator.userAgent;
  // An app's own page view says it can, and then nothing happens. The real
  // browsers that are built on the same view do work.
  const inApp = !!(window as unknown as { webkit?: { messageHandlers?: unknown } }).webkit?.messageHandlers && !/CriOS|EdgiOS|FxiOS|GSA|DuckDuckGo/.test(ua);
  // Asked rather than read off the name: an iPad calls itself a Mac, and a Mac
  // answers no.
  if (!inApp && document.createElement('a').relList?.supports?.('ar')) return 'quick-look';
  if (/iPhone|iPad|iPod/.test(ua)) return 'wrong-browser';
  if (/Android/.test(ua) && !/OculusBrowser|Quest/.test(ua)) return /; wv\)|Firefox/.test(ua) ? 'wrong-browser' : 'scene-viewer';
  return 'no';
}

/** The browser that will, on the phone that's asking. */
export const rightBrowser = () => (/Android/.test(navigator.userAgent) ? 'Chrome' : 'Safari');

/** Open the globe in Quick Look. Safari only does it for a link with rel="ar"
 *  and one thing in it, a picture; so that the button can be a button, this
 *  makes such a link, follows it, and takes it away again. (It has to be called
 *  from the press itself.) What's after the # is what gets shared from there:
 *  the page, rather than five megabytes of model. */
export function openQuickLook() {
  const a = document.createElement('a');
  a.rel = 'ar';
  a.href = `${asset('/models/globe-ar.usdz')}#canonicalWebPageURL=${SHOP_URL}`;
  a.style.display = 'none';
  a.append(document.createElement('img'));
  document.body.append(a);
  a.click();
  a.remove();
}

/** The link that opens it in Scene Viewer. A phone without one comes back to
 *  this page with NO_AR on the address. */
export function sceneViewerLink() {
  const page = window.location.href.split('#')[0];
  const about = { file: new URL(asset('/models/globe-ar.glb'), page).href, mode: 'ar_preferred', title: 'Work in miniature', link: SHOP_URL };
  const query = Object.entries(about).map(([k, v]) => `${k}=${encodeURIComponent(v)}`);
  return (
    `intent://arvr.google.com/scene-viewer/1.0?${query.join('&')}#Intent;scheme=https;package=com.google.android.googlequicksearchbox;` +
    `action=android.intent.action.VIEW;S.browser_fallback_url=${encodeURIComponent(page + NO_AR)};end;`
  );
}
