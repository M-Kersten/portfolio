// The workshop at the foot of the page: a bench with a sheet of paper on it,
// what you draw on that, and what becomes of it (Toy.tsx). It lies behind the
// footer's words, and lines up with the page to the pixel (plan.ts).
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import { Object3D, PCFShadowMap, type PerspectiveCamera, type SpotLight } from 'three';
import type { Bench } from '../../components/workshop/bench';
import { isLiteDevice } from '../../lib/media';
import { watchContext } from '../../lib/watchContext';
import { useWorkshopKit, type WorkshopKit } from '../maquette/kit';
import { paint } from '../paint';
import { Act } from './act';
import { Hand } from './hand';
import { EYE, places, type Plan } from './plan';
import { Board, Lamp, Pencils, Things, Top } from './Tools';
import { Toy } from './Toy';

const NEAR = 200;

/** An eye above the bench that still sees the sheet square on: the picture's
 *  shifted (as a view camera's is) rather than the camera tipped. */
function Eye({ plan }: { plan: Plan }) {
  const cam = useThree((s) => s.camera) as PerspectiveCamera;
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const { w, h } = plan;
    const X = plan.x - plan.w * 0.06;
    const Y = plan.y + EYE.up;
    const k = NEAR / EYE.far;
    cam.position.set(X, Y, EYE.far);
    cam.projectionMatrix.makePerspective((-w / 2 - X) * k, (w / 2 - X) * k, (h / 2 - Y) * k, (-h / 2 - Y) * k, NEAR, EYE.far + 1400);
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    invalidate();
  }, [cam, plan, invalidate]);
  return null;
}

function Inside({ bench, plan, kit, still, lite, act, hand }: { bench: Bench; plan: Plan; kit: WorkshopKit; still: boolean; lite: boolean; act: Act; hand: Hand }) {
  const look = useSyncExternalStore(bench.on, bench.now);
  const mat = useMemo(paint, []);
  useEffect(() => () => mat.dispose(), [mat]);
  const light = useRef<SpotLight>(null);
  const aim = useMemo(() => new Object3D(), []); // what it's pointed at; in the scene, or three takes it for being at the origin
  useEffect(() => {
    if (!bench.sent) return;
    if (!still) return hand.replay(bench, act, bench.sent);
    bench.skip();
    bench.set({ up: true });
  }, [bench, act, hand, still]);
  useFrame((_, dt) => {
    const step = Math.min(dt, 0.05);
    if (!still) hand.step(step, bench, act);
    act.step(step, bench, still);
  }, -1);
  const { u } = plan;
  const { lamp, pot } = places(plan);
  return (
    <group position={[plan.x, plan.y, 0]}>
      <Top plan={plan} />
      <Board kit={kit} mat={mat} bench={bench} act={act} plan={plan} />
      <Toy bench={bench} look={look} act={act} plan={plan} still={still} />
      <Pencils kit={kit} mat={mat} bench={bench} act={act} plan={plan} pot={pot} />
      <Things kit={kit} mat={mat} plan={plan} />
      <Lamp kit={kit} mat={mat} bench={bench} act={act} plan={plan} at={lamp} light={light} />
      <primitive object={aim} />
      <spotLight
        ref={light}
        target={aim}
        color="#fff8ee"
        intensity={3.3}
        decay={0}
        angle={0.86}
        penumbra={1}
        castShadow
        shadow-mapSize={lite ? [1024, 1024] : [2048, 2048]}
        shadow-camera-near={u}
        shadow-camera-far={u * 28}
        shadow-normalBias={0.03 * u}
        shadow-radius={lite ? 2 : 3.5}
      />
      <directionalLight color="#dff3f6" intensity={0.55} position={[-3, 4, 9]} />
      <directionalLight color="#35d3e0" intensity={0.9} position={[-6, 3, -8]} />
      <hemisphereLight args={['#dfeaf0', '#1a242b', 0.75]} />
    </group>
  );
}

export default function WorkshopScene({
  bench,
  plan,
  live,
  still,
  onUp,
  onLost,
}: {
  bench: Bench;
  plan: Plan;
  /** whether it's in view */
  live: boolean;
  still: boolean;
  onUp: () => void;
  onLost: () => void;
}) {
  const kit = useWorkshopKit();
  const [act] = useState(() => new Act(bench.look.up));
  const [hand] = useState(() => new Hand());
  const lite = useMemo(isLiteDevice, []);
  const [dpr, setDpr] = useState(() => Math.min(window.devicePixelRatio, lite ? 2 : 1.75));
  useEffect(() => {
    if (kit) requestAnimationFrame(() => requestAnimationFrame(onUp));
  }, [kit, onUp]);
  return (
    <Canvas
      flat
      shadows={{ type: PCFShadowMap }}
      dpr={dpr}
      camera={{ manual: true }}
      gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
      frameloop={live ? 'always' : 'never'}
      style={{ pointerEvents: 'none' }}
      onCreated={({ gl }) => watchContext(gl.domElement, onLost)}
    >
      <PerformanceMonitor onDecline={() => setDpr((d) => Math.max(1, d - 0.5))} />
      <Eye plan={plan} />
      {kit && <Inside bench={bench} plan={plan} kit={kit} still={still} lite={lite} act={act} hand={hand} />}
    </Canvas>
  );
}
