// What I put on whatever gets made here: a cloth label in its seam, and a pair
// of eyes for who wants them. The eyes are the stick-on kind from a craft box:
// they look at your pointer, and they're loose, so it takes them a moment.
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CanvasTexture, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, SphereGeometry, SRGBColorSpace, TorusGeometry, Vector3, type Group, type Mesh } from 'three';
import { MARK } from '../../lib/mark';
import { bump } from '../../lib/ease';
import { play } from '../../lib/sound';
import { wobble } from '../../lib/spring';
import type { Act } from './act';
import type { Puff } from './inflate';
import { LANDS } from './plan';

const clamp = (x: number, by: number) => Math.max(-by, Math.min(by, x));
/** An angle, the short way round. */
const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

// ---- the eyes (each a unit big, looking at +z)
const BALL = new SphereGeometry(1, 36, 24);
const PUPIL = new SphereGeometry(1.014, 32, 12, 0, Math.PI * 2, 0, 0.66).rotateX(Math.PI / 2);
const RIM = new TorusGeometry(0.98, 0.075, 10, 44);
/** how far they can look sideways, and how far in front of the bench your pointer is, for something to look at */
const FAR = 0.62;
const NOSE = 520;

export function Eyes({ act, eyes, on, yours, still }: { act: Act; eyes: Puff['eyes']; on: boolean; yours: boolean; still: boolean }) {
  const mats = useMemo(
    () => ({
      white: new MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08 }),
      black: new MeshPhysicalMaterial({ color: '#0a0f12', roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 }),
      rim: new MeshStandardMaterial({ color: '#27333a', roughness: 0.5 }),
    }),
    [],
  );
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);
  const refs = useRef<(Group | null)[]>([]);
  const pupils = useRef<(Mesh | null)[]>([]);
  const own = useMemo(() => eyes.at.map((_, i) => ({ size: 0, grow: { v: 0 }, x: 0, y: 0, vx: { v: 0 }, vy: { v: 0 }, freq: 2.7 + i * 0.5, late: i * 0.13, out: false })), [eyes]);
  const mind = useRef({ since: 0, blink: 2.4, look: 0, x: 0, y: 0, landed: 9, spin: 0 }).current;

  // where your pointer is on the page (a finger's only there while it's down)
  const pointer = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const see = (e: PointerEvent) => void (pointer.current = { x: e.clientX, y: e.clientY });
    const lose = (e: PointerEvent) => void (e.pointerType === 'touch' && (pointer.current = null));
    window.addEventListener('pointermove', see, { passive: true });
    window.addEventListener('pointerup', lose);
    return () => {
      window.removeEventListener('pointermove', see);
      window.removeEventListener('pointerup', lose);
    };
  }, []);
  const v = useMemo(() => ({ eye: new Vector3(), to: new Vector3() }), []);

  useFrame(({ gl, camera }, dt) => {
    const toy = act.toy.current;
    if (!toy) return;
    const step = Math.min(dt, 0.05);
    const there = on && act.t >= LANDS;
    mind.since = there ? mind.since + step : 0;

    // what they're on: your pointer, held up in front of them, or just about
    const p = pointer.current;
    let dx = 0;
    let dy = 0;
    if (p && !still) {
      const r = gl.domElement.getBoundingClientRect();
      v.to.set(p.x - r.left - r.width / 2, r.top + r.height / 2 - p.y, 0).lerp(camera.position, NOSE / camera.position.z);
      toy.localToWorld(v.eye.set((eyes.at[0][0] + eyes.at[1][0]) / 2, eyes.at[0][1], 0));
      v.to.sub(v.eye);
      dx = Math.atan2(v.to.x, v.to.z);
      dy = Math.atan2(v.to.y, Math.hypot(v.to.x, v.to.z));
    } else if (!still) {
      if ((mind.look -= step) < 0) {
        mind.look = 0.9 + 2.6 * Math.random();
        mind.x = Math.random() < 0.4 ? 0 : (Math.random() - 0.5) * 1.6;
        mind.y = Math.random() < 0.4 ? 0 : (Math.random() - 0.5) * 0.8;
      }
      dx = mind.x;
      dy = mind.y;
    }
    act.glance = there ? clamp(dx, 0.8) : 0;
    const x = clamp(dx - wrap(act.yaw), FAR);
    const y = clamp(dy, FAR);

    // a landing or a flick shakes them
    const bumped = act.landed < mind.landed;
    mind.landed = act.landed;
    const jolt = clamp(act.spin - mind.spin, 3);
    mind.spin = act.spin;
    // and now and then they blink
    if ((mind.blink -= step) < -0.17) mind.blink = Math.random() < 0.2 ? 0.12 : 2 + 4.5 * Math.random();
    const lid = still ? 0 : bump(-mind.blink / 0.17);

    own.forEach((e, i) => {
      const o = refs.current[i];
      if (!o) return;
      const out = mind.since > e.late;
      if (out && !e.out && yours) play('ball-pop', { volume: 0.5, rate: 1.05 + i * 0.22 });
      e.out = out;
      e.size = still ? +out : wobble(e.size, out ? 1 : 0, e.grow, step, out ? 3.4 : 5, out ? 0.42 : 1);
      o.visible = e.size > 0.02;
      if (bumped) {
        e.vy.v -= 11 + 4 * i;
        e.vx.v += (i ? 1 : -1) * 5;
      }
      e.vx.v -= jolt * 1.5;
      e.x = still ? x : clamp(wobble(e.x, x, e.vx, step, e.freq, 0.42), FAR + 0.12);
      e.y = still ? y : clamp(wobble(e.y, y, e.vy, step, e.freq, 0.42), FAR + 0.12);
      const s = eyes.r * Math.max(0.001, e.size);
      o.scale.set(s, s * (1 - 0.92 * lid), s * 0.72);
      pupils.current[i]!.rotation.set(-e.y, e.x, 0, 'YXZ');
    });
  });
  return (
    <>
      {eyes.at.map(([x, y, z], i) => (
        <group key={i} ref={(o) => void (refs.current[i] = o)} position={[x, y, z - 0.1 * eyes.r]} visible={false}>
          <mesh geometry={BALL} material={mats.white} castShadow />
          <mesh ref={(o) => void (pupils.current[i] = o)} geometry={PUPIL} material={mats.black} />
          <mesh geometry={RIM} material={mats.rim} position-z={0.13} castShadow />
        </group>
      ))}
    </>
  );
}

// ---- the label, sticking out of the seam (in the sheet's units, one end sewn in)
const LONG = 62;
const HIGH = 34;
const SEWN = 7;
/** One side of it: its half of the cloth's picture. */
function side(half: 0 | 1) {
  const g = new PlaneGeometry(LONG, HIGH);
  const { uv } = g.attributes;
  for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) + half) / 2);
  return g;
}
const FRONT = side(0).translate(LONG / 2 - SEWN, 0, 0.5);
const BACK = side(1).rotateY(Math.PI).translate(LONG / 2 - SEWN, 0, -0.5);

export function SewnLabel({ act, at, still }: { act: Act; at: [x: number, y: number]; still: boolean }) {
  const [cloth, tex] = useMemo(() => {
    const t = new CanvasTexture(weave());
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 4;
    return [new MeshStandardMaterial({ map: t, roughness: 0.95 }), t];
  }, []);
  useEffect(
    () => () => {
      cloth.dispose();
      tex.dispose();
    },
    [cloth, tex],
  );
  const ref = useRef<Group>(null);
  const swing = useRef({ x: 0, v: { v: 0 } }).current;
  useFrame((_, dt) => {
    if (!still) swing.x = wobble(swing.x, clamp(-act.spin * 0.16, 1.1), swing.v, Math.min(dt, 0.05), 1.7, 0.28);
    ref.current!.rotation.y = swing.x;
  });
  return (
    <group ref={ref} position={[at[0], at[1], 0]}>
      <mesh geometry={FRONT} material={cloth} castShadow />
      <mesh geometry={BACK} material={cloth} castShadow />
    </group>
  );
}

/** White cloth with the MK mark woven into it, stitched down where it's sewn
 *  in: both its sides, next to each other. */
function weave() {
  const k = 5;
  const c = document.createElement('canvas');
  c.width = 2 * LONG * k;
  c.height = HIGH * k;
  const x = c.getContext('2d')!;
  x.fillStyle = '#f3f5f4';
  x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = 'rgba(20, 40, 50, 0.05)';
  for (let y = 0; y < c.height; y += 4) x.fillRect(0, y, c.width, 1.6);
  const s = (33 * k) / MARK.w;
  for (const [stitch, mark] of [[9, 21], [2 * LONG - 9.6, LONG + 8]]) {
    x.fillStyle = '#93a0a6';
    for (let y = 6; y < c.height - 6; y += 14) x.fillRect(stitch * k, y, 3, 8);
    x.setTransform(s, 0, 0, s, mark * k, (c.height - MARK.h * s) / 2);
    x.fillStyle = '#141b20';
    x.fill(new Path2D(MARK.letters));
    x.fill(new Path2D(MARK.aperture));
    x.resetTransform();
  }
  return c;
}
