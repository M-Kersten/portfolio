// What's on the bench: the bench itself, the board the paper's clipped to, the
// pencils, the lamp, and what else lies about.
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CanvasTexture, LinearFilter, Matrix4, MeshStandardMaterial, PlaneGeometry, Quaternion, SRGBColorSpace, Vector3, type Group, type Mesh, type SpotLight } from 'three';
import type { Bench } from '../../components/workshop/bench';
import { SHEET } from '../../lib/sketch';
import { springVec, wobble } from '../../lib/spring';
import type { WorkshopKit } from '../maquette/kit';
import type { Act } from './act';
import { across, BOARD, fallen, LANDS, places, type Plan } from './plan';

/** Everything that's made of the kit: in the colours it was painted, the lamp's bulb aglow. */
export function paint() {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.62 });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#ifdef USE_COLOR_ALPHA\n\ttotalEmissiveRadiance += vColor.rgb * vColor.a;\n#endif');
  };
  return m;
}

const FLAT = new PlaneGeometry(1, 1);

/** The top of the bench, with the page's dots on it. (Its front's the page's: footer.css.) */
export function Top({ plan }: { plan: Plan }) {
  const m = useMemo(() => {
    // (never darker than the page it's in front of)
    const top = new MeshStandardMaterial({ color: '#141b21', emissive: '#0a0d10', roughness: 0.85, transparent: true });
    top.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;').replace('#include <project_vertex>', '#include <project_vertex>\n\tvSpot = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vSpot;')
        .replace(
          '#include <color_fragment>',
          [
            // the dots of the page behind, folded over the edge of the bench
            'vec2 at = ( fract( vSpot.xz / 30.0 ) - 0.5 ) * 30.0;',
            'vec2 soft = fwidth( vSpot.xz );',
            'vec2 in2 = 1.0 - smoothstep( vec2( 1.3 ) - soft * 0.5, vec2( 1.3 ) + soft * 0.5, abs( at ) );',
            'diffuseColor.rgb += in2.x * in2.y * 0.06;',
            'diffuseColor.a = smoothstep( -1150.0, -420.0, vSpot.z );',
          ].join('\n\t'),
        );
    };
    return top;
  }, []);
  useEffect(() => () => m.dispose(), [m]);
  const deep = 1200 + plan.front;
  return <mesh geometry={FLAT} material={m} rotation-x={-Math.PI / 2} position={[-plan.x, 0, plan.front - deep / 2]} scale={[plan.w * 2.4, deep, 1]} receiveShadow />;
}

/** The board, and the paper on it. It falls back when what's drawn gets up. */
export function Board({ kit, mat, bench, act, plan }: { kit: WorkshopKit; mat: MeshStandardMaterial; bench: Bench; act: Act; plan: Plan }) {
  const hinge = useRef<Group>(null);
  const [tex, paper] = useMemo(() => {
    const t = new CanvasTexture(bench.paper);
    t.colorSpace = SRGBColorSpace;
    t.generateMipmaps = false;
    t.minFilter = LinearFilter;
    t.anisotropy = 4;
    // (white paper's a bit brighter than the light on it: it has to be what you see first)
    return [t, new MeshStandardMaterial({ map: t, roughness: 0.92, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.2 })];
  }, [bench]);
  useEffect(
    () => () => {
      tex.dispose();
      paper.dispose();
    },
    [tex, paper],
  );
  const seen = useRef(-1);
  useFrame(() => {
    if (seen.current !== bench.painted) {
      seen.current = bench.painted;
      tex.needsUpdate = true;
    }
    const f = fallen(act.t);
    hinge.current!.rotation.x = (-f * Math.PI) / 2;
    hinge.current!.position.y = BOARD.thick * plan.u * f;
  });
  const { u } = plan;
  return (
    <group ref={hinge}>
      <mesh geometry={kit.board} material={mat} scale={u} castShadow receiveShadow />
      <mesh geometry={FLAT} material={paper} position={[0, (BOARD.under + SHEET.h / 200) * u, 0.8]} scale={[10 * u, (SHEET.h / 100) * u, 1]} receiveShadow />
    </group>
  );
}

const Y = new Vector3(0, 1, 0);
/** How a pencil's held: which way its other end points from the paper. */
const HELD = new Quaternion().setFromUnitVectors(Y, new Vector3(0.6, 0.42, 0.68).normalize());
const PENCILS = ['pencil_city', 'pencil_room', 'pencil_chip'] as const;

/** Three pencils: one in the hand, or lying by the board, and two in the pot. */
export function Pencils({ kit, mat, bench, act, plan, pot }: { kit: WorkshopKit; mat: MeshStandardMaterial; bench: Bench; act: Act; plan: Plan; pot: [number, number] }) {
  const refs = useRef<(Mesh | null)[]>([]);
  const own = useMemo(
    () =>
      PENCILS.map((_, i) => ({
        pos: new Vector3(),
        vel: new Vector3(),
        rot: new Quaternion(),
        // on its point in the pot, leaning on the rim, each its own way
        pot: new Quaternion().setFromUnitVectors(Y, new Vector3([-0.22, 0.2, 0.05][i], 1, [0.06, 0.1, -0.2][i]).normalize()),
        fresh: true,
      })),
    [],
  );
  const goal = useMemo(() => ({ pos: new Vector3(), rot: new Quaternion(), lean: new Quaternion(), rest: new Quaternion().setFromUnitVectors(Y, new Vector3(0.96, 0.028, -0.2).normalize()) }), []);
  useFrame((_, dt) => {
    const { u } = plan;
    const { tip, look } = bench;
    own.forEach((p, i) => {
      const o = refs.current[i];
      if (!o) return;
      let glide = 0.22;
      if (i !== look.pen) {
        goal.pos.set((pot[0] + [-0.12, 0.14, 0.02][i]) * u, 0.14 * u, (pot[1] + [0.1, 0.05, -0.1][i]) * u);
        goal.rot.copy(p.pot);
      } else if (tip.over && !look.up && act.t < 0.2) {
        goal.pos.set((tip.x / 100 - 5) * u, (BOARD.under + (SHEET.h - tip.y) / 100) * u, tip.down ? 2 : 0.22 * u);
        goal.rot.copy(HELD);
        glide = tip.down ? 0.035 : 0.09;
      } else {
        goal.pos.set(1.7 * u, 0.13 * u, 1.15 * u);
        goal.rot.copy(goal.rest);
      }
      if (p.fresh) {
        p.pos.copy(goal.pos);
        p.rot.copy(goal.rot);
        p.fresh = false;
      }
      springVec(p.pos, goal.pos, p.vel, Math.min(dt, 0.05), glide);
      p.rot.slerp(goal.rot, 1 - Math.exp(-dt * (i === look.pen && tip.over ? 16 : 9)));
      // (it trails a little behind the point)
      goal.lean.set(-p.vel.y * 0.00006, 0, p.vel.x * 0.00006, 1).normalize();
      o.position.copy(p.pos);
      o.quaternion.copy(goal.lean).multiply(p.rot);
    });
  });
  return (
    <>
      {PENCILS.map((name, i) => (
        <mesh key={name} ref={(o) => void (refs.current[i] = o)} geometry={kit[name]} material={mat} scale={plan.u} castShadow receiveShadow />
      ))}
    </>
  );
}

const LOW = 5.1; // the lamp's arms (build_workshop.py)
const HIGH = 4.7;
const PIN = 0.72;

/** The lamp. It stands beside the board and leans over it, to look at whatever's
 *  going on: the point of the pencil, or what's just got up. */
export function Lamp({ kit, mat, bench, act, plan, at, light }: { kit: WorkshopKit; mat: MeshStandardMaterial; bench: Bench; act: Act; plan: Plan; at: [number, number]; light: React.RefObject<SpotLight> }) {
  const base = useRef<Group>(null);
  const low = useRef<Group>(null);
  const high = useRef<Group>(null);
  const head = useRef<Group>(null);
  const v = useMemo(
    () => ({
      aim: new Vector3(0, 3.6, 0),
      aimVel: new Vector3(),
      want: new Vector3(),
      head: new Vector3(at[0] * 0.5, 9.5, 1.4),
      headVel: new Vector3(),
      to: new Vector3(),
      x: new Vector3(),
      y: new Vector3(),
      z: new Vector3(),
      m: new Matrix4(),
      q: new Quaternion(),
      nod: 0,
      nodVel: { v: 0 },
      was: 0,
    }),
    [], // eslint-disable-line react-hooks/exhaustive-deps
  );
  useFrame((state, dt) => {
    const { u } = plan;
    const { tip } = bench;
    const step = Math.min(dt, 0.05);
    const now = state.clock.elapsedTime;
    const a = across(act.t);
    // what it looks at (u, from the middle of the sheet's foot)
    const watching = tip.over && act.t < 0.2;
    v.want.set(watching ? tip.x / 100 - 5 : 0, watching ? BOARD.under + (SHEET.h - tip.y) / 100 : 3.4 - 1.2 * a, -2.9 * a);
    springVec(v.aim, v.want, v.aimVel, step, 0.45);
    // where it holds its head to do that: over the top of the board, on its own side
    const side = Math.sign(at[0]);
    v.want.set(side * (3.1 - 0.5 * a) + v.aim.x * 0.3 + 0.1 * Math.sin(now * 0.43), 9.15 + 0.1 * Math.sin(now * 0.7) - 0.35 * a, 1.5 - 1.5 * a);
    springVec(v.head, v.want, v.headVel, step, 0.6);
    // (and it nods when something lands)
    if (v.was < LANDS && act.t >= LANDS) v.nodVel.v = 5;
    v.was = act.t;
    v.nod = wobble(v.nod, 0, v.nodVel, step, 2.2, 0.35);

    const dx = v.head.x - at[0];
    const dz = v.head.z - at[1];
    const yaw = Math.atan2(-dz, dx);
    const r = Math.hypot(dx, dz);
    const y = v.head.y - PIN + v.nod * -0.12;
    const d = Math.min(Math.hypot(r, y), LOW + HIGH - 0.02);
    const up = Math.atan2(y, r);
    const first = up + Math.acos(Math.max(-1, Math.min(1, (LOW * LOW + d * d - HIGH * HIGH) / (2 * LOW * d))));
    const second = Math.atan2(d * Math.sin(up) - LOW * Math.sin(first), d * Math.cos(up) - LOW * Math.cos(first));
    base.current!.rotation.y = yaw;
    low.current!.rotation.z = first - Math.PI / 2;
    high.current!.rotation.z = second - first;
    // the head turned to it, its neck still on the pin
    v.to.copy(v.aim).sub(v.head).normalize();
    v.y.copy(v.to).negate();
    v.z.set(Math.sin(yaw), 0, Math.cos(yaw)).addScaledVector(v.y, -v.y.dot(v.z.set(Math.sin(yaw), 0, Math.cos(yaw)))).normalize();
    v.x.crossVectors(v.y, v.z);
    v.q.setFromRotationMatrix(v.m.makeBasis(v.x, v.y, v.z));
    base.current!.updateWorldMatrix(true, true);
    head.current!.quaternion.copy(high.current!.getWorldQuaternion(new Quaternion()).invert().multiply(v.q));

    const l = light.current;
    if (l) {
      // (the light itself hangs a bit further out than the bulb, or the paper
      // would only be lit along its top)
      l.position.set(v.head.x * u, (v.head.y + 1.2) * u, (v.head.z + 3.6) * u);
      l.target.position.set(v.aim.x * 0.5 * u, v.aim.y * 0.75 * u, v.aim.z * 0.7 * u);
    }
  });
  const piece = (name: 'lamp_base' | 'lamp_low' | 'lamp_high' | 'lamp_head') => <mesh geometry={kit[name]} material={mat} castShadow={name !== 'lamp_head'} receiveShadow />;
  return (
    <group position={[at[0] * plan.u, 0, at[1] * plan.u]} scale={plan.u}>
      <group ref={base}>
        {piece('lamp_base')}
        <group ref={low} position={[0, PIN, 0]}>
          {piece('lamp_low')}
          <group ref={high} position={[0, LOW, 0]}>
            {piece('lamp_high')}
            <group ref={head} position={[0, HIGH, 0]}>
              {piece('lamp_head')}
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}

/** What else is there. */
export function Things({ kit, mat, plan }: { kit: WorkshopKit; mat: MeshStandardMaterial; plan: Plan }) {
  const { pot, lying } = places(plan);
  return (
    <>
      {([['pot', ...pot, 0.4], ...lying] as typeof lying).map(([part, x, z, turn]) => (
        <mesh key={part} geometry={kit[part]} material={mat} position={[x * plan.u, 0, z * plan.u]} rotation-y={turn} scale={plan.u} castShadow receiveShadow />
      ))}
    </>
  );
}
