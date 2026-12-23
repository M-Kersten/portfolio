import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import {
  AnimationMixer,
  BoxGeometry,
  Color,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  NeutralToneMapping,
  Object3D,
  PCFSoftShadowMap,
  PMREMGenerator,
  type DirectionalLight,
  type Group,
  type Mesh,
  type PerspectiveCamera,
} from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { asset } from '../../lib/asset';
import { easeInOut } from '../../lib/ease';
import { isLiteDevice } from '../../lib/media';
import { play, preload, type SoundName } from '../../lib/sound';
import { spring, wobble } from '../../lib/spring';

// The toy globe on its stand in the gift shop (/ar), live: the same thing that
// stands on your table, on a turntable. It has a 28-second act that goes round
// by itself (scripts/models/build_globe.py), and two things can be done to it.
// Dragging turns it. Pressing it squashes it, and it hurries on to the next
// part of the act: shut, it takes off and opens; open, they all jump back in.
//
// It has colour, as nothing else in the exhibition does. The model on the front
// page is a drawing of the work; this is the toy of it.

/** The act's moments, in seconds (build_globe.py's LOOP, GO, SHUT and LAND). */
const LOOP = 28;
const GO = 3.9;
const SHUT = 22;
const LAND = 25.3;
/** The two it holds still at for someone who'd rather nothing moved, and for
 *  its pictures. (It starts from the first, so that it takes over from its
 *  picture in the same pose.) */
export const POSE = { shut: 0.8, open: 12.6 } as const;

/** What's heard of it, when the sound's on: the recordings the model has
 *  already, at the moments they'd belong to. */
const CUES: [at: number, sound: SoundName, volume: number, rate?: number][] = [
  [GO, 'launch-release', 0.3],
  ...[0, 1, 2, 3, 4, 5].map((k): [number, SoundName, number, number] => [GO + 0.42 + 0.09 * k, 'ball-pop', 0.35, 0.9 + 0.08 * k]),
  [GO + 0.8, 'bin-cheer', 0.3],
  [GO + 1.75, 'critter-in', 0.3],
  [SHUT - 0.3, 'critter-away', 0.35],
  [SHUT + 1.85, 'book-close', 0.4],
  [LAND, 'stamp', 0.35, 0.8],
];

/** Where it's looked at from, in degrees: a little from the left, and down on it. */
const HOME = { turn: -22, tilt: 25 };
const TILT = { min: 8, max: 58 };
const FOV = 30;
/** How far off the camera stands and how high it looks, in metres: closer while
 *  it's shut, back as it opens (it's half as wide again, and the rocket's out). */
const SHUT_VIEW = { far: 0.94, up: 0.13 };
const OPEN_VIEW = { far: 1.12, up: 0.16 };
/** It turns by itself, this many degrees a second, once it's been left alone this long. */
const IDLE = { speed: 5, after: 2.5 };
/** How fast the act runs while it hurries. */
const HURRY = 7;

const RAD = Math.PI / 180;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** 0 while it's shut, 1 while it's open, and the way between at the camera's own pace. */
const openness = (t: number) => easeInOut((t - GO) / 2.4) * (1 - easeInOut((t - SHUT - 0.4) / 2.6));
const isOpen = (t: number) => t >= GO && t < SHUT;

let loading: Promise<GLTF> | null = null;
function loadGlobe() {
  if (!loading) {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    loading = loader.loadAsync(asset('/models/globe.glb'));
    loading.catch(() => (loading = null)); // the next visit asks again
  }
  return loading;
}

/** What the page's side (the pointer, the keys) tells the globe, and what it answers. */
interface Hand {
  turn: number;
  tilt: number;
  held: boolean;
  /** seconds since it was last touched */
  left: number;
  /** pressed since the last frame */
  pressed: boolean;
}

export default function GlobeView({ still, label, onUp, onOpen }: { still: boolean; label: string; onUp: () => void; onOpen: (open: boolean) => void }) {
  const [gltf, setGltf] = useState<GLTF | null>(null);
  const [failed, setFailed] = useState<Error | null>(null);
  if (failed) throw failed; // for the boundary round it, which keeps the picture up
  useEffect(() => {
    let here = true;
    loadGlobe().then(
      (g) => here && setGltf(g),
      (e) => here && setFailed(e instanceof Error ? e : new Error(String(e))),
    );
    preload([...new Set(CUES.map(([, sound]) => sound))]);
    return () => void (here = false);
  }, []);

  const hand = useRef<Hand>({ turn: HOME.turn, tilt: HOME.tilt, held: false, left: 0, pressed: false });
  const wake = useRef<() => void>(() => {});

  // drawn only while it can be seen
  const box = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(true);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting));
    if (box.current) io.observe(box.current);
    return () => io.disconnect();
  }, []);

  // A drag turns it; a press that didn't go anywhere is a press. On a touch
  // screen only a sideways drag is the globe's: up and down is still the page
  // (touch-action, gift-shop.css).
  const drag = useRef<{ id: number; x: number; y: number; far: number } | null>(null);
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
    hand.current.held = true;
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    d.far += Math.hypot(dx, dy);
    d.x = e.clientX;
    d.y = e.clientY;
    if (d.far < 5) return;
    const h = hand.current;
    h.turn -= dx * 0.45;
    if (e.pointerType === 'mouse') h.tilt = Math.min(TILT.max, Math.max(TILT.min, h.tilt + dy * 0.3));
    h.left = 0;
    wake.current();
  };
  const press = () => {
    hand.current.pressed = true;
    wake.current();
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    hand.current.held = false;
    hand.current.left = 0;
    if (e.type === 'pointerup' && d.far < 5) press();
  };
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    const by = { ArrowLeft: -30, ArrowRight: 30 }[e.key];
    if (by) {
      hand.current.turn += by;
      hand.current.left = 0;
      wake.current();
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (!e.repeat) press();
    } else return;
    e.preventDefault();
  };

  // As the front page's: sharp to begin with, and coarser if the frames don't come.
  const lite = isLiteDevice();
  const [dpr, setDpr] = useState(() => Math.min(window.devicePixelRatio, lite ? 1.5 : 2));

  return (
    <div
      ref={box}
      className="shop__toy"
      role="button"
      tabIndex={0}
      aria-label={label}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onKeyDown={keys}
    >
      <Canvas
        dpr={dpr}
        frameloop={still ? 'demand' : inView ? 'always' : 'never'}
        shadows={{ type: PCFSoftShadowMap }}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance', toneMapping: NeutralToneMapping }}
        camera={{ fov: FOV, near: 0.05, far: 10 }}
      >
        <PerformanceMonitor onDecline={() => setDpr(1)} />
        <Light lite={lite} />
        <Turntable />
        {gltf && <Globe gltf={gltf} hand={hand} wake={wake} still={still} onUp={onUp} onOpen={onOpen} />}
      </Canvas>
    </div>
  );
}

/** A plain room to reflect, and one lamp over its shoulder for the shadows. */
function Light({ lite }: { lite: boolean }) {
  const { gl, scene } = useThree();
  const lamp = useRef<DirectionalLight>(null);
  useLayoutEffect(() => {
    const pmrem = new PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const env = pmrem.fromScene(room, 0.04);
    scene.environment = env.texture;
    scene.environmentIntensity = 0.95;
    room.dispose();
    pmrem.dispose();
    return () => {
      scene.environment = null;
      env.dispose();
    };
  }, [gl, scene]);
  useLayoutEffect(() => {
    const s = lamp.current?.shadow;
    if (!s) return;
    Object.assign(s.camera, { left: -0.42, right: 0.42, top: 0.42, bottom: -0.42, near: 0.3, far: 2.4 });
    s.camera.updateProjectionMatrix();
    s.normalBias = 0.0015;
    s.radius = 4;
  }, []);
  const map = lite ? 1024 : 2048;
  return <directionalLight ref={lamp} position={[-0.5, 1.1, 0.55]} color="#fff4e4" intensity={1.5} castShadow shadow-mapSize={[map, map]} />;
}

const TABLE = { r: 0.19, h: 0.012, ticks: 72 };

/** What it stands on: a turntable, with a tick for every five degrees. */
function Turntable() {
  const ticks = useMemo(() => {
    const m = new InstancedMesh(new BoxGeometry(0.001, 0.0004, 0.007), new MeshBasicMaterial({ color: '#8d949b', transparent: true, opacity: 0.55 }), TABLE.ticks);
    const at = new Matrix4();
    const o = new Object3D();
    const long = new Color('#eaeaea');
    const short = new Color('#6d757d');
    for (let i = 0; i < TABLE.ticks; i++) {
      const a = (i / TABLE.ticks) * Math.PI * 2;
      const main = i % 6 === 0;
      o.position.set(Math.sin(a) * (TABLE.r - (main ? 0.0105 : 0.009)), 0.0002, Math.cos(a) * (TABLE.r - (main ? 0.0105 : 0.009)));
      o.rotation.y = a;
      o.scale.z = main ? 1.6 : 1;
      o.updateMatrix();
      m.setMatrixAt(i, at.copy(o.matrix));
      m.setColorAt(i, main ? long : short);
    }
    return m;
  }, []);
  useEffect(
    () => () => {
      ticks.geometry.dispose();
      (ticks.material as MeshBasicMaterial).dispose();
      ticks.dispose();
    },
    [ticks],
  );
  return (
    <group>
      <mesh position-y={-TABLE.h / 2} receiveShadow>
        <cylinderGeometry args={[TABLE.r, TABLE.r + 0.004, TABLE.h, 128]} />
        <meshStandardMaterial color="#1b232b" roughness={0.82} metalness={0.05} />
      </mesh>
      <primitive object={ticks} />
    </group>
  );
}

function Globe({
  gltf,
  hand,
  wake,
  still,
  onUp,
  onOpen,
}: {
  gltf: GLTF;
  hand: React.MutableRefObject<Hand>;
  wake: React.MutableRefObject<() => void>;
  still: boolean;
  onUp: () => void;
  onOpen: (open: boolean) => void;
}) {
  const { camera, size, invalidate, scene } = useThree();
  const root = useRef<Group>(null);
  const mixer = useMemo(() => {
    const m = new AnimationMixer(gltf.scene);
    for (const clip of gltf.animations) m.clipAction(clip).play();
    gltf.scene.traverse((o) => {
      const mesh = o as Mesh;
      if (mesh.isMesh) mesh.castShadow = mesh.receiveShadow = true;
    });
    return m;
  }, [gltf]);
  useEffect(() => () => void mixer.stopAllAction(), [mixer]);

  const run = useRef({ t: (still ? POSE.open : POSE.shut) as number, rate: 1, to: null as number | null, turn: HOME.turn, tilt: HOME.tilt, squash: 1, open: false, up: 0 });
  const vel = useRef({ turn: { v: 0 }, tilt: { v: 0 }, squash: { v: 0 } });

  /** Stand the camera where it belongs at this moment of the act. */
  const look = useCallback(
    (t: number, turn: number, tilt: number, aspect: number) => {
      const k = openness(t);
      // (a stage narrower than it's tall fits the width instead)
      const far = mix(SHUT_VIEW.far, OPEN_VIEW.far, k) * Math.max(1, 1 / aspect);
      const y = mix(SHUT_VIEW.up, OPEN_VIEW.up, k);
      const a = turn * RAD;
      const e = tilt * RAD;
      camera.position.set(far * Math.cos(e) * Math.sin(a), y + far * Math.sin(e), far * Math.cos(e) * Math.cos(a));
      camera.lookAt(0, y, 0);
    },
    [camera],
  );

  useEffect(() => {
    wake.current = invalidate;
    invalidate();
  }, [invalidate, wake, still, size]);

  useFrame((_, dt0) => {
    const dt = Math.min(dt0, 0.1); // a tab that was away doesn't come back with a jump
    const h = hand.current;
    const r = run.current;
    const v = vel.current;
    const pressed = h.pressed;
    h.pressed = false;
    if (still) {
      if (pressed) r.t = isOpen(r.t) ? POSE.shut : POSE.open;
      r.turn = h.turn;
      r.tilt = h.tilt;
      r.squash = 1;
    } else {
      if (pressed) {
        r.to = r.t < GO ? GO : r.t < SHUT ? SHUT - 0.4 : LOOP + GO;
        v.squash.v = -3.2;
      }
      const hurry = r.to != null && r.t < r.to;
      if (!hurry) r.to = null;
      r.rate = mix(r.rate, hurry ? HURRY : 1, 1 - Math.exp(-dt * 9));
      const before = r.t;
      r.t += dt * r.rate;
      // (hurrying never runs past the part it's hurrying to)
      if (r.to != null && r.t > r.to) r.t = r.to;
      for (const [at, sound, volume, rate] of CUES) {
        if (before < at && at <= r.t) play(sound, { volume, rate });
      }
      if (r.t >= LOOP) {
        r.t -= LOOP;
        if (r.to != null) r.to -= LOOP;
      }
      if (!h.held) {
        h.left += dt;
        // by itself, once it's been left alone, easing into it
        h.turn += IDLE.speed * dt * Math.min(1, Math.max(0, h.left - IDLE.after) / 2);
      }
      r.turn = spring(r.turn, h.turn, v.turn, dt, 0.28);
      r.tilt = spring(r.tilt, h.tilt, v.tilt, dt, 0.28);
      r.squash = wobble(r.squash, 1, v.squash, dt, 3.2, 0.28);
    }
    mixer.setTime(r.t);
    const g = root.current;
    if (g) g.scale.set(1 / Math.sqrt(r.squash), r.squash, 1 / Math.sqrt(r.squash));
    look(r.t, r.turn, r.tilt, size.width / Math.max(1, size.height));
    if (isOpen(r.t) !== r.open) {
      r.open = !r.open;
      onOpen(r.open);
    }
    // up: the frame after its first, so there's something on screen to fade to
    if (r.up < 2 && ++r.up === 2) onUp();
    else if (r.up < 2) invalidate();
  });

  // For its pictures (scripts/gen-globe.mjs): one moment, at any size, on nothing.
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    (window as unknown as { __globe: unknown }).__globe = {
      shot(pose: keyof typeof POSE | number, w: number, high: number, scale = 1) {
        const cam = camera as PerspectiveCamera;
        const was = { ratio: gl.getPixelRatio(), aspect: cam.aspect };
        const t = typeof pose === 'number' ? pose : POSE[pose];
        gl.setPixelRatio(scale);
        gl.setSize(w, high, false);
        cam.aspect = w / high;
        cam.updateProjectionMatrix();
        mixer.setTime(t);
        look(t, HOME.turn, HOME.tilt, cam.aspect);
        root.current?.scale.setScalar(1);
        gl.render(scene, cam);
        const url = gl.domElement.toDataURL('image/png');
        gl.setPixelRatio(was.ratio);
        gl.setSize(size.width, size.height, false);
        cam.aspect = was.aspect;
        cam.updateProjectionMatrix();
        return url;
      },
    };
  }, [camera, gl, look, mixer, scene, size]);

  return (
    <group ref={root}>
      <primitive object={gltf.scene} />
    </group>
  );
}
