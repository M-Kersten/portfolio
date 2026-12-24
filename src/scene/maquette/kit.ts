// The maquette's Blender models: meshopt-compressed glbs of named pieces
// (public/models, built from scripts/models). A file only carries shapes — its
// layer looks each piece up by name, places it, and dresses it in the
// maquette's own materials, so the parts wake, light and outline exactly like
// everything else.
//   chip.glb    the chip layer's parts (chip.tsx)
//   tower.glb   the city's Alliander tower (city.tsx)
//   blocks.glb  the six blocks round the tower (city.tsx)
//   mill.glb    the windmill at the city's edge (city.tsx)
//   trafo.glb   the transformer house in front of the tower (city.tsx)
//   rocket.glb  the Starship stack on the launch pad (rocket.tsx)
//   car.glb     the Lightship Drive cars and their crown (room.tsx)
//   creatures.glb  the park's creatures, for ARCam's photo game (critters.tsx)
//   workshop.glb  the tools on the workbench in the footer (scene/workshop)
//   mailbox.glb   the mailbox in the contact section (scene/mailbox)
// (and binoculars.gltf, the park's AR viewer, a whole scene rather than parts)
//
// maquetteLoaded() is all of them arriving: the opening dolly waits for it, so
// nothing pops in, and nothing compiles its shader, under the camera's move.
import { useEffect, useState } from 'react';
import { BufferAttribute, BufferGeometry, type Group, type InterleavedBufferAttribute, type Mesh, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { asset } from '../../lib/asset';

/** Every piece each file must hold. A rename in its scripts/models/build_*.py
 *  has to land here too — a missing piece fails the load loudly instead of
 *  drawing an empty mesh. */
const CHIP_PARTS = [
  'board', 'board_rings', 'board_silk',
  'pkg_sub', 'pkg_frame', 'pkg_ip', 'pkg_hbm', 'pkg_balls', 'pkg_die', 'pkg_tiles',
  'hrt_body', 'hrt_ring', 'hrt_lens', 'hrt_legs',
  'hs_chip', 'hs_pads', 'hs_sink', 'hs_fan', 'hs_rotor',
  'cap_can', 'cap_stripe', 'cap_bung',
  'hdr_body', 'hdr_pins',
  'ic_body', 'ic_lands',
] as const;
const TOWER_PARTS = ['tower_body', 'tower_ribs', 'tower_windows', 'tower_lamp', 'tower_spire'] as const;
/** Three parts to each of the six blocks, in the order of city.tsx's plan. */
const BLOCK_PARTS = [0, 1, 2, 3, 4, 5].flatMap((i) => [`block${i}_body`, `block${i}_trim`, `block${i}_windows`]);
const MILL_PARTS = ['mill_ground', 'mill_body', 'mill_cap', 'mill_beard', 'mill_trim', 'mill_windows', 'mill_sails', 'mill_cloth'] as const;
const TRAFO_PARTS = ['trafo_body', 'trafo_doors', 'trafo_trim', 'trafo_power'] as const;
/** The booster's parts (sh_) and the ship's (ss_): the launch separates them. */
const ROCKET_PARTS = [
  'sh_engines', 'sh_body', 'sh_fins', 'sh_ring', 'sh_ring_core',
  'ss_engines', 'ss_body', 'ss_tiles', 'ss_flaps', 'ss_flaps_tiles',
] as const;
/** The race cars on the Room's AR table, and the leader's crown. */
const CAR_PARTS = ['car_body', 'car_cabin', 'car_stripe', 'car_tyres', 'car_rims', 'crown'] as const;
/** The VR headset on the Room's desk (a Quest): the visor, its sensor pills, the face pad, the strap. */
const HEADSET_PARTS = ['hs_shell', 'hs_pods', 'hs_face', 'hs_strap'] as const;
/** The Lightship Drive table in the Room: the table itself, and the kicker set out on its mat. */
const TABLE_PARTS = ['tbl_frame', 'ramp'] as const;
/** The Custom AR framework's CCTV camera on the chip layer: its mount, and the head that nods on the ball. */
const CAMERA_PARTS = ['cam_mount', 'cam_screws', 'cam_body', 'cam_visor', 'cam_front', 'cam_ir', 'cam_cable', 'cam_lens'] as const;
/** The Popcore phone on the Room's couch: the handset, its keys, and the camera island on its back. */
const PHONE_PARTS = ['ph_body', 'ph_keys', 'ph_island', 'ph_lens', 'ph_glass', 'ph_flash'] as const;
/** The books on the Room's bookcase: one hardcover (placed at each book's size), and the Zwijsen book's halves. */
const BOOK_PARTS = ['book_cover', 'book_pages', 'book_bands', 'zw_board', 'zw_block'] as const;
/** The Virtuele Brigade monitor on the Room's desk: the panel with its housing, and the L stand. */
const MONITOR_PARTS = ['mon_panel', 'mon_stand'] as const;
/** The park's creatures (build_creatures.py): each one, and the props some
 *  bring along (the pin's map dot, the mole's molehill, the cloud's anchor,
 *  the parakeet's speech bubble). Painted in vertex colours, which the site
 *  reads as light and dark. */
const CREATURE_PARTS = [
  'orbitot', 'pinboo', 'pinboo_dot', 'cameleon', 'moletage', 'moletage_hill',
  'driftnot', 'driftnot_anchor', 'chatterkeet', 'chatterkeet_bubble', 'jerboost',
] as const;
/** What lies about on the workbench at the foot of the page (build_workshop.py,
 *  scene/workshop). Painted in vertex colours too, and shown in them. */
const WORKSHOP_PARTS = [
  'board', 'lamp_base', 'lamp_low', 'lamp_high', 'lamp_head', 'pencil_city', 'pencil_room', 'pencil_chip',
  'pot', 'tape', 'rubber', 'ruler', 'knife', 'mug', 'offcuts',
] as const;
/** The mailbox in the contact section, the letter that goes in it, and what grows
 *  round its foot (build_mailbox.py, scene/mailbox). */
const MAILBOX_PARTS = [
  'mailbox_body', 'mailbox_inside', 'mailbox_door', 'mailbox_at', 'mailbox_flag', 'mailbox_post',
  'letter', 'mail', 'tuft_a', 'tuft_b', 'tuft_c', 'flower', 'stone_a', 'stone_b', 'bubble',
] as const;
export type ChipKit = Record<(typeof CHIP_PARTS)[number], BufferGeometry>;
export type TowerKit = Record<(typeof TOWER_PARTS)[number], BufferGeometry>;
export type BlocksKit = Record<string, BufferGeometry | undefined>;
export type MillKit = Record<(typeof MILL_PARTS)[number], BufferGeometry>;
export type TrafoKit = Record<(typeof TRAFO_PARTS)[number], BufferGeometry>;
export type RocketKit = Record<(typeof ROCKET_PARTS)[number], BufferGeometry>;
export type CarKit = Record<(typeof CAR_PARTS)[number], BufferGeometry>;
export type HeadsetKit = Record<(typeof HEADSET_PARTS)[number], BufferGeometry>;
export type TableKit = Record<(typeof TABLE_PARTS)[number], BufferGeometry>;
export type CameraKit = Record<(typeof CAMERA_PARTS)[number], BufferGeometry>;
export type PhoneKit = Record<(typeof PHONE_PARTS)[number], BufferGeometry>;
export type BooksKit = Record<(typeof BOOK_PARTS)[number], BufferGeometry>;
export type MonitorKit = Record<(typeof MONITOR_PARTS)[number], BufferGeometry>;
export type CreatureKit = Record<(typeof CREATURE_PARTS)[number], BufferGeometry>;
export type WorkshopKit = Record<(typeof WORKSHOP_PARTS)[number], BufferGeometry>;
export type MailboxKit = Record<(typeof MAILBOX_PARTS)[number], BufferGeometry>;

/** gltfpack stores positions and normals as quantized integers and parks the
 *  scale that undoes it on the piece's node. Bake that back into plain floats
 *  in the piece's authored (layer-local) coordinates: the JSX places the parts,
 *  not the file, and the lit pass and outlines want ordinary geometry. */
function toFloat(a: BufferAttribute | InterleavedBufferAttribute): BufferAttribute {
  const n = a.count;
  const s = a.itemSize;
  const out = new Float32Array(n * s);
  for (let i = 0; i < n; i++) {
    out[i * s] = a.getX(i);
    if (s > 1) out[i * s + 1] = a.getY(i);
    if (s > 2) out[i * s + 2] = a.getZ(i);
    if (s > 3) out[i * s + 3] = a.getW(i);
  }
  return new BufferAttribute(out, s);
}
function bake(mesh: Mesh): BufferGeometry {
  const src = mesh.geometry;
  const g = new BufferGeometry();
  for (const [name, attr] of Object.entries(src.attributes)) g.setAttribute(name, toFloat(attr as BufferAttribute));
  if (src.index) g.setIndex(src.index.clone());
  g.applyMatrix4(mesh.matrixWorld);
  if (g.attributes.normal) g.normalizeNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  src.dispose();
  return g;
}

function load<P extends string>(file: string, parts: readonly P[]): Promise<Record<P, BufferGeometry>> {
  return new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    loader.load(
      asset(`/models/${file}`),
      (gltf) => {
        gltf.scene.updateMatrixWorld(true);
        const found: Record<string, BufferGeometry> = {};
        gltf.scene.traverse((o) => {
          const m = o as Mesh;
          if (!m.isMesh) return;
          // A named node keeps its name in userData; gltfpack hangs the mesh on
          // an unnamed child of it (the loader calls that one 'mesh_N').
          let named: Object3D | null = m;
          while (named && !named.userData.name) named = named.parent;
          if (named) found[named.userData.name as string] = bake(m);
        });
        const missing = parts.filter((p) => !found[p]);
        if (missing.length) reject(new Error(`${file} is missing ${missing.join(', ')}`));
        else resolve(found as Record<P, BufferGeometry>);
      },
      undefined,
      reject,
    );
  });
}

/** One model file: loaded once for the page (a second caller gets the same
 *  promise), and a failed load clears itself so the next caller tries again. */
function modelFile<P extends string>(file: string, parts: readonly P[], what: string) {
  type Kit = Record<P, BufferGeometry>;
  let pending: Promise<Kit> | null = null;
  function get(): Promise<Kit> {
    if (!pending) {
      pending = load(file, parts).catch((e: unknown) => {
        pending = null;
        throw e;
      });
    }
    return pending;
  }
  /** The parts once they've arrived — null until then. One retry after a
   *  failure (a blip on the network), then the layer stays without them.
   *  `wanted` false holds the load off until something needs it. */
  function useKit(wanted = true): Kit | null {
    const [kit, setKit] = useState<Kit | null>(null);
    useEffect(() => {
      if (!wanted) return;
      let live = true;
      let timer = 0;
      const attempt = (retries: number) =>
        get().then(
          (k) => {
            if (live) setKit(k);
          },
          (e: unknown) => {
            if (!live) return;
            if (retries > 0) timer = window.setTimeout(() => attempt(retries - 1), 2000);
            else console.warn(`The ${what} models could not be loaded.`, e);
          },
        );
      attempt(1);
      return () => {
        live = false;
        clearTimeout(timer);
      };
    }, [wanted]);
    return kit;
  }
  return { get, useKit };
}

const chip = modelFile('chip.glb', CHIP_PARTS, 'chip layer');
const tower = modelFile('tower.glb', TOWER_PARTS, "city's tower");
const blocks = modelFile('blocks.glb', BLOCK_PARTS, "city's blocks");
const mill = modelFile('mill.glb', MILL_PARTS, "city's windmill");
const trafo = modelFile('trafo.glb', TRAFO_PARTS, "city's transformer house");
const rocket = modelFile('rocket.glb', ROCKET_PARTS, 'launch vehicle');
const car = modelFile('car.glb', CAR_PARTS, 'race cars');
const headset = modelFile('headset.glb', HEADSET_PARTS, 'VR headset');
const table = modelFile('table.glb', TABLE_PARTS, 'AR table');
const camera = modelFile('camera.glb', CAMERA_PARTS, 'CV camera');
const phone = modelFile('phone.glb', PHONE_PARTS, 'phone');
const books = modelFile('books.glb', BOOK_PARTS, 'books');
const monitor = modelFile('monitor.glb', MONITOR_PARTS, 'monitor');
// not part of maquetteLoaded(): nobody sees them before ARCam's close-up asks
const creatures = modelFile('creatures.glb', CREATURE_PARTS, 'park creatures');
// (nor these: they're at the foot of the page)
const workshop = modelFile('workshop.glb', WORKSHOP_PARTS, "workshop's tools");
const mailbox = modelFile('mailbox.glb', MAILBOX_PARTS, 'mailbox');

/** The park's AR viewer (city.tsx): one self-contained glTF scene, loaded once.
 *  Each user takes a clone, since it re-materials and re-scales what it gets. */
let binoculars: Promise<Group> | null = null;
export function loadBinoculars(): Promise<Group> {
  if (!binoculars) {
    binoculars = new Promise<Group>((resolve, reject) => {
      new GLTFLoader().load(asset('/models/binoculars.gltf'), (g) => resolve(g.scene), undefined, reject);
    }).catch((e: unknown) => {
      binoculars = null;
      throw e;
    });
  }
  return binoculars;
}

/** Every model the maquette draws, arrived (or failed: a missing file is its
 *  layer's problem, not the camera's). Asking starts any load not yet begun. */
export function maquetteLoaded(): Promise<void> {
  return Promise.allSettled([chip.get(), tower.get(), blocks.get(), mill.get(), trafo.get(), rocket.get(), car.get(), headset.get(), table.get(), camera.get(), phone.get(), books.get(), monitor.get(), loadBinoculars()]).then(() => undefined);
}

export const useChipKit = chip.useKit;
export const loadTowerKit = tower.get;
export const useTowerKit = tower.useKit;
export const loadBlocksKit = blocks.get;
export const useBlocksKit: () => BlocksKit | null = blocks.useKit;
export const loadMillKit = mill.get;
export const useMillKit = mill.useKit;
export const loadTrafoKit = trafo.get;
export const useTrafoKit = trafo.useKit;
export const loadRocketKit = rocket.get;
export const useRocketKit = rocket.useKit;
export const useCarKit = car.useKit;
export const useHeadsetKit = headset.useKit;
export const useTableKit = table.useKit;
export const useCameraKit = camera.useKit;
export const usePhoneKit = phone.useKit;
export const useBooksKit = books.useKit;
export const useMonitorKit = monitor.useKit;
export const useCreatureKit = creatures.useKit;
export const useWorkshopKit = workshop.useKit;
export const useMailboxKit = mailbox.useKit;
