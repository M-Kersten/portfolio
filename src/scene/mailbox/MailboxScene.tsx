// The mailbox in the contact section: a tin one on a post, beside the words
// (under them on a phone). A letter comes down the page with you and goes in as
// you get to the end of it. It lines up with the page to the pixel (plan.ts), so
// one can set off from the email address as well.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import { Color, Euler, Matrix4, MeshStandardMaterial, Object3D, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Quaternion, SphereGeometry, Vector2, Vector3, type Group, type Mesh, type PointLight, type SpotLight } from 'three';
import { ring } from '../../lib/ease';
import { isLiteDevice } from '../../lib/media';
import { watchContext } from '../../lib/watchContext';
import { useMailboxKit, type MailboxKit } from '../maquette/kit';
import { enamel, paint } from '../paint';
import type { Act, Letter } from './act';
import front from '../../assets/mailbox/letter-front.webp';
import back from '../../assets/mailbox/letter-back.webp';
import { FLAG, HINGE, isOut, look, onTin, SHELF, TURN, wayDown, type Plan } from './plan';
import { studio } from './studio';

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function Eye({ plan }: { plan: Plan }) {
  const cam = useThree((s) => s.camera) as PerspectiveCamera;
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    look(cam, plan);
    invalidate();
  }, [cam, plan, invalidate]);
  return null;
}

/** What the light falls on: the page, laid down flat, its dots and all, as far as the light reaches. */
const FLAT = new PlaneGeometry(1, 1);
function Ground({ plan }: { plan: Plan }) {
  const m = useMemo(() => {
    const g = new MeshStandardMaterial({ color: '#151d23', emissive: '#0a0d10', roughness: 0.9, transparent: true });
    g.userData.grid = { value: new Vector2() };
    g.onBeforeCompile = (sh) => {
      sh.uniforms.uGrid = g.userData.grid;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;').replace('#include <project_vertex>', '#include <project_vertex>\n\tvSpot = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vSpot;\nuniform vec2 uGrid;')
        .replace(
          '#include <color_fragment>',
          [
            // (the page's dots are 30 apart)
            'vec2 at = ( fract( vSpot.xz * uGrid.x / 30.0 + vec2( uGrid.y, 0.0 ) ) - 0.5 ) * 30.0;',
            'vec2 soft = fwidth( vSpot.xz ) * uGrid.x;',
            'vec2 in2 = 1.0 - smoothstep( vec2( 1.2 ) - soft * 0.5, vec2( 1.2 ) + soft * 0.5, abs( at ) );',
            'diffuseColor.rgb += in2.x * in2.y * 0.07;',
            'diffuseColor.a = smoothstep( 10.5, 2.5, length( ( vSpot.xz - vec2( 0.3, 0.0 ) ) * vec2( 1.0, 0.85 ) ) );',
          ].join('\n\t'),
        );
    };
    return g;
  }, []);
  useEffect(() => () => m.dispose(), [m]);
  m.userData.grid.value.set(plan.u, ((plan.x + plan.w / 2) / 30) % 1);
  return <mesh geometry={FLAT} material={m} rotation-x={-Math.PI / 2} position={[0, 0, plan.front - 12]} scale={[26, 24, 1]} receiveShadow />;
}

// ---- the letters
const DOT = new SphereGeometry(0.15, 20, 14);
const IN = new Quaternion().setFromEuler(new Euler(0, TURN, 0)).multiply(new Quaternion().setFromEuler(new Euler(-Math.PI / 2 + 0.1, 0, 0)));
const _e = new Euler();
/** Where a letter is and how it's held, `t` of the way in: it turns over once, sways like
 *  something with no weight, and lies down flat to go through the door. */
function pose(o: Object3D, { way, t }: Pick<Letter, 'way' | 't'>) {
  way.getPointAt(t, o.position);
  const left = (1 - t) * way.getLength();
  const calm = smoothstep(9.5, 4.2, left);
  const turn = Math.PI * 2 * smoothstep(0.12, 0.62, t);
  o.quaternion.setFromEuler(_e.set(-0.18 + 0.32 * Math.sin(8 * t + 0.6), 0.5 * Math.sin(6.4 * t) - 0.35 + turn, 0.26 * Math.sin(7.3 * t + 2), 'YXZ')).slerp(IN, calm);
}

/** And one on its way out: flat through the door, then up on its edge, and
 *  smaller as it goes, down to about the size of what it turns into up there. */
const UP = new Quaternion().setFromEuler(new Euler(-0.12, 0.28, -0.2));
const AWAY = new Quaternion().setFromEuler(new Euler(0.1, -0.35, 0.5));
const _q = new Quaternion();
function poseOut(o: Object3D, { way, t }: Letter) {
  way.getPointAt(t, o.position);
  _q.copy(UP).slerp(AWAY, smoothstep(0.35, 1, t));
  o.quaternion.copy(IN).slerp(_q, smoothstep(0.1, 0.42, t));
  o.scale.setScalar(1 - 0.62 * smoothstep(0.4, 1, t));
}

// ---- and past the edge of the scene
/** The letter's size in the model, and that of its two pictures (npm run og -- letter). */
const LETTER = { w: 1.96, h: 1.32, px: 294, py: 198 };
/** The letter that comes out goes over the whole page, header and all, where the
 *  scene doesn't reach. So from the door on it's a picture of one, held exactly
 *  where the scene would have it: the page's matrix3d, from the same eye. */
function Post({ plan, act, live }: { plan: Plan; act: Act; live: boolean }) {
  const el = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLSpanElement>(null);
  const tools = useMemo(() => ({ cam: new PerspectiveCamera(), o: new Object3D(), m: new Matrix4(), n: new Vector3(), v: new Vector3() }), []);
  useEffect(() => {
    const { cam, o, m, n, v } = tools;
    look(cam, plan);
    cam.updateMatrixWorld();
    const { w, h } = plan;
    const flat = new Matrix4().set(LETTER.w / LETTER.px, 0, 0, -LETTER.w / 2, 0, -LETTER.h / LETTER.py, 0, LETTER.h / 2, 0, 0, 1, 0, 0, 0, 0, 1);
    let raf = 0;
    let last = performance.now();
    let root: DOMRect | null = null;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (!act.out) root = null;
      else {
        if (!live) act.step(dt); // (the scene's asleep when it's out of view)
        root ??= canvas.current!.parentElement!.getBoundingClientRect(); // (from here on it isn't the page's any more: scroll, and it flies on)
      }
      const l = act.out;
      const over = !!l && isOut(l.way, l.t);
      const d = el.current!;
      d.hidden = !over;
      if (!over || !root) return;
      poseOut(o, l);
      o.updateMatrix();
      m.set(w / 2, 0, 0, w / 2 + root.left, 0, -h / 2, 0, h / 2 + root.top, 0, 0, 1, 0, 0, 0, 0, 1);
      m.multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse).multiply(o.matrix).multiply(flat);
      const e = m.elements;
      d.style.transform = `matrix3d(${e.map((q) => (q / e[15]).toFixed(8)).join()})`;
      const facing = n.set(0, 0, 1).applyQuaternion(o.quaternion).dot(v.copy(cam.position).sub(o.position)) > 0;
      d.dataset.side = facing ? 'front' : 'back';
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [act, live, plan, tools]);
  return (
    <>
      <span ref={canvas} hidden />
      {createPortal(
        <div ref={el} className="mailbox__post" aria-hidden="true" hidden>
          <img src={front} width={LETTER.px} height={LETTER.py} alt="" />
          <img src={back} width={LETTER.px} height={LETTER.py} alt="" />
        </div>,
        document.body,
      )}
    </>
  );
}

function Inside({ plan, kit, act, still, lite }: { plan: Plan; kit: MailboxKit; act: Act; still: boolean; lite: boolean }) {
  const gl = useThree((s) => s.gl);
  const mats = useMemo(() => {
    const env = studio(gl);
    const tin = enamel();
    const matt = paint();
    const lining = paint();
    const paper = paint(0.4); // (it starts out well above the light)
    const at = new MeshStandardMaterial({ vertexColors: true, roughness: 0.4, emissive: new Color('#27e8f2') });
    const dot = new MeshStandardMaterial({ color: '#12a9b6', emissive: '#12a9b6', emissiveIntensity: 0.5, roughness: 0.5 });
    for (const [m, much] of [[tin, 0.6], [matt, 0.3], [paper, 0.2], [lining, 0.25], [at, 0.3]] as const) {
      m.envMap = env;
      m.envMapIntensity = much;
    }
    return { env, tin, matt, paper, lining, at, dot };
  }, [gl]);
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);

  const way = useMemo(() => wayDown(plan), [plan]);
  const tin = useRef<Group>(null);
  const door = useRef<Group>(null);
  const flag = useRef<Group>(null);
  const letters = useRef<(Mesh | null)[]>([]);
  const leaves = useRef<Mesh>(null);
  const reply = useRef<Group>(null);
  const dots = useRef<(Mesh | null)[]>([]);
  const all = useRef<Group>(null);
  const lamp = useRef<PointLight>(null);
  const light = useRef<SpotLight>(null);
  const aim = useMemo(() => {
    const o = new Object3D();
    o.position.set(-0.2, 3.6, 0);
    return o;
  }, []);

  // where your pointer is: it turns with you a little, so you can see it's round
  const eye = useRef({ x: 0, y: 0, to: 0 }).current;
  useEffect(() => {
    if (still) return;
    const see = (e: PointerEvent) => void (e.pointerType === 'mouse' && (eye.to = (e.clientX / window.innerWidth) * 2 - 1));
    window.addEventListener('pointermove', see, { passive: true });
    return () => window.removeEventListener('pointermove', see);
  }, [eye, still]);

  useFrame((_, dt) => {
    if (still) act.rest();
    else act.step(Math.min(dt, 0.05));
    eye.x += (eye.to - eye.x) * (1 - Math.exp(-dt * 3));
    all.current!.rotation.y = TURN + eye.x * 0.07;
    door.current!.rotation.x = act.door * 1.95;
    flag.current!.rotation.x = (1 - act.flag) * Math.PI * 0.5;
    const knock = ring(act.shut, 5, 7) * 0.05;
    tin.current!.scale.set(1 + knock * 0.5, 1 - knock, 1 + knock * 0.5);
    tin.current!.rotation.x = -ring(act.shut, 3.4, 6) * 0.035;
    lamp.current!.intensity = 26 * act.door;
    mats.at.emissiveIntensity = 0.16 + 0.4 * act.door;
    const flying: Pick<Letter, 'way' | 't'>[] = [{ way, t: act.p }, ...act.sent];
    const r = reply.current!;
    r.visible = act.reply > 0.01;
    r.scale.setScalar(Math.max(0.01, act.reply));
    r.position.y = SHELF + 3.7 + 0.06 * Math.sin(act.time * 1.7);
    dots.current.forEach((o, i) => o && (o.position.y = 0.98 + 0.13 * Math.max(0, Math.sin(act.time * 7 - i * 0.9))));
    const post = leaves.current!;
    post.visible = !!act.out && act.out.age > 0 && !isOut(act.out.way, act.out.t);
    if (post.visible) poseOut(post, act.out!);
    letters.current.forEach((o, i) => {
      if (!o) return;
      const l = flying[i];
      o.visible = !!l && !(l.t >= 0.985 && act.door < 0.02);
      if (o.visible) pose(o, l);
    });
  });

  return (
    <>
      <Ground plan={plan} />
      <group ref={all} rotation-y={TURN}>
        <mesh geometry={kit.mailbox_post} material={mats.matt} castShadow receiveShadow />
        <group ref={tin} position-y={SHELF}>
          <mesh geometry={kit.mailbox_body} material={mats.tin} castShadow receiveShadow />
          <mesh geometry={kit.mailbox_inside} material={mats.lining} receiveShadow />
          <mesh geometry={kit.mail} material={mats.matt} receiveShadow />
          <pointLight ref={lamp} color="#fff0d8" position={[0, 2.5, 0.4]} intensity={0} distance={7} decay={2} />
          <group ref={door} position={HINGE}>
            <mesh geometry={kit.mailbox_door} material={mats.tin} castShadow receiveShadow />
            <mesh geometry={kit.mailbox_at} material={mats.at} castShadow receiveShadow />
          </group>
          <group ref={flag} position={FLAG}>
            <mesh geometry={kit.mailbox_flag} material={mats.tin} castShadow receiveShadow />
          </group>
        </group>
      </group>
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={i} ref={(o) => void (letters.current[i] = o)} geometry={kit.letter} material={mats.paper} castShadow receiveShadow visible={false} />
      ))}
      <mesh ref={leaves} geometry={kit.letter} material={mats.paper} castShadow receiveShadow visible={false} />
      <group ref={reply} position={BUBBLE} visible={false}>
        <mesh geometry={kit.bubble} material={mats.paper} castShadow />
        {[-0.5, 0, 0.5].map((x, i) => (
          <mesh key={x} ref={(o) => void (dots.current[i] = o)} geometry={DOT} material={mats.dot} position={[x, 0.98, 0.14]} />
        ))}
      </group>
      {ROUND.map(([part, x, z, turn, size], i) => (
        <mesh key={i} geometry={kit[part]} material={mats.matt} position={[x, 0, z]} rotation-y={turn} scale={size} castShadow receiveShadow />
      ))}

      <primitive object={aim} />
      <spotLight
        ref={light}
        target={aim}
        color="#fff8ee"
        position={[-9, 13, 13]}
        intensity={2.35}
        decay={0}
        angle={0.42}
        penumbra={1}
        castShadow
        shadow-mapSize={lite ? [1024, 1024] : [2048, 2048]}
        shadow-camera-near={6}
        shadow-camera-far={36}
        shadow-normalBias={0.03}
        shadow-radius={lite ? 2 : 3.5}
      />
      <directionalLight color="#dff3f6" intensity={0.35} position={[3, 3, 9]} />
      <directionalLight color="#35d3e0" intensity={0.9} position={[7, 4, -8]} />
      <hemisphereLight args={['#dfeaf0', '#1a242b', 0.6]} />
    </>
  );
}

/** Where a reply's being typed: over the roof, this side of the flag. */
const BUBBLE = onTin(0.1, 3.7, 0.7).toArray();

/** What grows round its foot, and what lies there. */
const ROUND: [part: 'tuft_a' | 'tuft_b' | 'tuft_c' | 'flower' | 'stone_a' | 'stone_b', x: number, z: number, turn: number, size: number][] = [
  ['tuft_a', -0.75, 0.55, 0.3, 1],
  ['tuft_b', 0.85, 0.6, 1.4, 1.05],
  ['tuft_c', 0.2, 0.95, 2.2, 1],
  ['tuft_b', 0.9, -0.6, 4, 1.1],
  ['stone_a', 1.55, 0.25, 0.5, 1],
  ['stone_b', -1.55, 0.3, 1.2, 1],
  ['tuft_c', -1.9, 0.0, 0.8, 1.1],
  ['flower', -1.05, 0.85, 0.2, 0.95],
  ['flower', 1.2, 0.95, -0.7, 0.75],
];

export default function MailboxScene({
  plan,
  act,
  live,
  still,
  onUp,
  onLost,
}: {
  plan: Plan;
  act: Act;
  /** whether it's in view */
  live: boolean;
  still: boolean;
  onUp: () => void;
  onLost: () => void;
}) {
  const kit = useMailboxKit();
  const lite = useMemo(isLiteDevice, []);
  const [dpr, setDpr] = useState(() => Math.min(window.devicePixelRatio, lite ? 2 : 1.75));
  useEffect(() => {
    if (kit) requestAnimationFrame(() => requestAnimationFrame(onUp));
  }, [kit, onUp]);
  return (
    <>
      {!still && kit && <Post plan={plan} act={act} live={live} />}
      <Canvas
        flat
        shadows={{ type: PCFShadowMap }}
        dpr={dpr}
        camera={{ manual: true }}
        gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
        frameloop={!live ? 'never' : still ? 'demand' : 'always'}
        style={{ pointerEvents: 'none' }}
        onCreated={({ gl }) => watchContext(gl.domElement, onLost)}
      >
        <PerformanceMonitor onDecline={() => setDpr((d) => Math.max(1, d - 0.5))} />
        <Eye plan={plan} />
        {kit && <Inside plan={plan} kit={kit} act={act} still={still} lite={lite} />}
      </Canvas>
    </>
  );
}
