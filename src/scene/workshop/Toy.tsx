// Your drawing, once it's standing: turned slowly, or by you, on the sheet it
// was drawn on. (inflate.ts makes it round; this puts it on the bench.)
import { useEffect, useMemo, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferAttribute, BufferGeometry, Color, MeshPhysicalMaterial } from 'three';
import type { Bench, Look } from '../../components/workshop/bench';
import { SHEET } from '../../lib/sketch';
import type { Act } from './act';
import { Eyes, SewnLabel } from './Extras';
import { inflate, ROPE, type Puff } from './inflate';
import { across, BOARD, down, full, jump, squash, type Plan } from './plan';

/** The pencils' colours in the lamplight: the three floors' own. */
const INKS = ['#14c4d2', '#ff7a4c', '#8cdc3e'].map((c) => new Color(c));
const SKIN = '#e4e8e7';
/** how far a line's colour goes (a bit past the rope itself, or its outermost edge would be bare) */
const EDGE = (ROPE + 1.5).toFixed(1);

/** Painted where it was drawn, bare where it filled up. */
function clay() {
  const m = new MeshPhysicalMaterial({ color: SKIN, roughness: 0.46, clearcoat: 0.35, clearcoatRoughness: 0.35 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uInks = { value: INKS };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 near;\nvarying vec3 vNear;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvNear = near;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vNear;\nuniform vec3 uInks[ 3 ];')
      .replace(
        '#include <color_fragment>',
        [
          'float d = min( vNear.x, min( vNear.y, vNear.z ) );',
          'vec3 ink = vNear.x <= d ? uInks[ 0 ] : vNear.y <= d ? uInks[ 1 ] : uInks[ 2 ];',
          'float soft = min( 3.0, length( vec2( dFdx( d ), dFdy( d ) ) ) * 0.6 );',
          `diffuseColor.rgb = mix( ink, diffuseColor.rgb, smoothstep( ${EDGE} - soft, ${EDGE} + soft, d ) );`,
        ].join('\n\t'),
      );
  };
  return m;
}

function build(f: Puff) {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(f.position, 3));
  g.setAttribute('normal', new BufferAttribute(f.normal, 3));
  g.setAttribute('near', new BufferAttribute(f.near, 3));
  g.setIndex(new BufferAttribute(f.index, 1));
  // on its feet, turning about its middle
  g.translate(-(f.box.x0 + f.box.x1) / 2, f.box.y1, 0);
  g.computeBoundingSphere();
  return g;
}

export function Toy({ bench, look, act, plan, still }: { bench: Bench; look: Look; act: Act; plan: Plan; still: boolean }) {
  const { up } = look;
  const paint = useMemo(clay, []);
  useEffect(() => () => paint.dispose(), [paint]);
  const [made, setMade] = useState<{ g: BufferGeometry; box: Puff['box']; eyes: Puff['eyes']; seam: Puff['seam'] } | null>(null);
  useEffect(() => {
    if (!up) return;
    const f = inflate(bench.sketch);
    if (!f) return;
    const g = build(f);
    // (from the sheet to standing on its feet, y up)
    const [x, y] = [(f.box.x0 + f.box.x1) / 2, f.box.y1];
    setMade({ g, box: f.box, eyes: { r: f.eyes.r, at: f.eyes.at.map((e) => [e[0] - x, y - e[1], e[2]]) }, seam: f.seam && { x: f.seam.x - x, y: y - f.seam.y } });
    return () => g.dispose();
  }, [up, bench]);
  useEffect(() => {
    act.ready = up && made !== null;
  }, [up, made, act]);

  const k = plan.u / 100;
  useFrame(() => {
    const o = act.toy.current;
    if (!o || !made) return;
    const { box } = made;
    const t = act.t;
    o.visible = t > 0;
    if (!o.visible) return;
    const wide = box.x1 - box.x0;
    const tall = box.y1 - box.y0;
    // a small drawing stands up a bit bigger than it was drawn, and none of them off the sheet
    const fit = Math.max(0.6, Math.min(1.5, 760 / wide, 600 / tall));
    const a = across(t);
    const sq = squash(act.landed) * 0.16 + act.poke;
    const s = k * (1 + (fit - 1) * a);
    const flat = (BOARD.thick + 0.03) * plan.u;
    const drawn = ((SHEET.h - box.y1) * plan.u) / 100 + BOARD.under * plan.u;
    o.position.set(
      ((box.x0 + box.x1) / 2 - SHEET.w / 2) * k * (1 - a),
      drawn + (flat - drawn) * down(t) + jump(t) * 0.5 * plan.u + act.hop * plan.u,
      2 - (0.42 * SHEET.h * k + 2) * a,
    );
    o.rotation.y = act.yaw;
    o.scale.set(s * (1 + sq * 0.55), s * (1 - sq), s * full(t) * (1 + sq * 0.55));
  });
  if (!made) return null;
  return (
    <mesh ref={act.toy} geometry={made.g} material={paint} castShadow receiveShadow visible={false}>
      {made.seam && <SewnLabel act={act} at={[made.seam.x, made.seam.y]} still={still} />}
      <Eyes key={made.g.uuid} act={act} eyes={made.eyes} on={look.eyes && up} yours={look.who === 'you'} still={still} />
    </mesh>
  );
}
