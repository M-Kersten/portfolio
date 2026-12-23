/** How long a lost context gets to come back. A driver reset or a restarted GPU
 *  process usually restores it within a second; one that stays gone means the
 *  browser has stopped giving this page a GPU. */
const RESTORE_GRACE_MS = 3000;

/** Calls `onLost` when the canvas loses its context and it isn't restored in
 *  time. three already keeps the context restorable (it prevents the lost
 *  event's default) and rebuilds itself on restore; this only watches. */
export function watchContext(canvas: HTMLCanvasElement, onLost: () => void) {
  let timer = 0;
  canvas.addEventListener('webglcontextlost', () => {
    console.warn('The 3D view lost its GPU context; waiting for it to come back.');
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      console.warn('The GPU context was not restored; showing the static poster.');
      onLost();
    }, RESTORE_GRACE_MS);
  });
  canvas.addEventListener('webglcontextrestored', () => window.clearTimeout(timer));
}
