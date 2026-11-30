// Static, self-hosted SVG poster — the first-class no-WebGL / low-power
// fallback (§4, §11). Many corporate viewers may only ever see this, so it is
// art-directed, not a grey box: the model as three slabs (City over Room over
// Chip), and it does what the model does. The floor the scroll is on lights in
// its layer's colour while the others step back, and each exhibit is a square
// on its floor, hollow until it's been seen and filled from then on. Colours
// come from the tokens (page-shell.css), so it can't drift off the palette.
import { HOTSPOTS, type LayerId } from '../../scene/framing';
import { useSceneSelector } from '../../scene/store';

/** Top to bottom, as they stand in the model; a floor's beat is its index + 1. */
const FLOORS: { layer: LayerId; name: string; yc: number }[] = [
  { layer: 'city', name: 'City', yc: 68 },
  { layer: 'room', name: 'Room', yc: 150 },
  { layer: 'chip', name: 'Chip', yc: 232 },
];

/** Half-height of a slab's top face, and how thick the slab is. */
const HH = 58;
const T = 18;

/** Where a floor's exhibits stand: a zigzag row across the front half of the
 *  top face, the half the slab above never covers. */
function spots(n: number, yc: number): [number, number][] {
  return Array.from({ length: n }, (_, i) => [200 + (n > 1 ? -60 + (120 * i) / (n - 1) : 0), yc + (i % 2 ? 24 : 10)]);
}

function MaquettePoster({ beat = 0, seen, decorative = false }: { beat?: number; seen?: string[]; decorative?: boolean }) {
  const on = FLOORS[beat - 1];
  const label = on ? `The model of my work, three floors: City, Room and Chip. On the ${on.name} floor.` : 'The model of my work, three floors: City, Room and Chip.';
  return (
    <svg viewBox="0 0 400 320" {...(decorative ? { 'aria-hidden': true } : { role: 'img', 'aria-label': label })}>
      {/* bottom slab first, so each floor overlaps the one under it */}
      {[...FLOORS].reverse().map(({ layer, yc }) => {
        const exhibits = seen ? HOTSPOTS.filter((h) => h.layer === layer) : [];
        return (
          <g key={layer} className="poster__floor" data-layer={layer} data-on={on?.layer === layer || undefined} data-off={(on && on.layer !== layer) || undefined}>
            <polygon className="poster__side poster__side--left" points={`80,${yc} 200,${yc + HH} 200,${yc + HH + T} 80,${yc + T}`} />
            <polygon className="poster__side" points={`320,${yc} 200,${yc + HH} 200,${yc + HH + T} 320,${yc + T}`} />
            <polygon className="poster__top" points={`200,${yc - HH} 320,${yc} 200,${yc + HH} 80,${yc}`} />
            {spots(exhibits.length, yc).map(([x, y], i) => (
              <rect key={exhibits[i].slug} className="poster__spot" data-seen={seen?.includes(exhibits[i].slug) || undefined} x={x - 3.5} y={y - 3.5} width={7} height={7} />
            ))}
          </g>
        );
      })}
    </svg>
  );
}

export function Poster() {
  const beat = useSceneSelector((s) => s.journeyBeat);
  const seen = useSceneSelector((s) => s.visited);
  return (
    <div className="poster">
      <MaquettePoster beat={beat} seen={seen} />
    </div>
  );
}

/** While the 3D stack is still downloading: the same slabs, faint and
 *  breathing, where the maquette will stand. The page and its text are already
 *  up by then (three.js stays off the path to first paint), so this only has
 *  to say the model is on its way — and it holds back for the first moment
 *  (see .scene-loading), so a fast connection never sees it at all. */
export function SceneLoading() {
  return (
    <div className="scene-loading" role="status">
      <MaquettePoster decorative />
      <p className="scene-loading__note">Loading the maquette</p>
    </div>
  );
}
