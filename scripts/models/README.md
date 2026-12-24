# Blender models

Some of the maquette's models are built in Blender from a script, one file per
model, with the shared helpers in `modelkit.py`:

- `build_chip.py`: the chip layer's parts (the board and its silkscreen, the
  accelerator package, the projector chip the Philips heart rises out of, the
  heatsink and fan, and the small parts). They ship as
  `public/models/chip.glb`, and `chip.tsx` dresses them; the heart itself is
  built in code (`heart.tsx`, `heartShape.ts`).
- `build_tower.py`: the city's Alliander tower, a stepped setback tower with a
  lit lantern and a spire. It ships as `public/models/tower.glb`, and
  `city.tsx` dresses it.
- `build_blocks.py`: the six blocks round the tower, each at its exact size.
  It replays the seeded plan in `city.tsx` (CityRig's cluster), so a change to
  that plan has to be made in both; in dev the site warns when the file and
  the plan disagree. It ships as `public/models/blocks.glb`.
- `build_mill.py`: the windmill at the city's edge, a stage mill with a
  railed stage and a boat-shaped cap. It holds one sail's cloth, which the
  site draws four times and sets across the sails when the mill is engaged.
  It ships as `public/models/mill.glb`.
- `build_trafo.py`: the transformer house in front of the tower, a Dutch
  compact substation with the blocks' rounded corners and plinth, an
  overhanging roof, a louvred double door with the high-voltage sign, and a
  vent in each flank. Its cables run underground (the site draws them), so
  its roof is bare. It ships as `public/models/trafo.glb`.
- `build_rocket.py`: the launch vehicle on the city's pad, a Starship stack:
  Super Heavy (33 engines in its skirt, chines, grid fins, the vented
  hot-staging ring) under Starship (its heat-shield half, forward and aft
  flaps tiled on the same side, six engines). The pad stacks its parts in
  order as projects wake,
  the launch separates the booster's `sh_` parts from the ship's `ss_` parts,
  and the asteroids game flies the ship alone. It ships as
  `public/models/rocket.glb`, and `rocket.tsx` dresses it.
- `build_car.py`: the Lightship Drive cars on the Room's AR table, after the
  game's own: a low wedge with a dark glass cabin, a beltline stripe, fat
  tyres with rim faces, and the flat crown that floats over the leader. It
  ships as `public/models/car.glb`; `room.tsx` (RaceCar, LeaderCrown) gives
  the parts the game's colours, with the stripe's gradient painted on in code.
- `build_headset.py`: the VR headset on the Room's desk, the Virtuele
  Brigade's own kit, after a Meta Quest 3: a soft, pillow-shaped white visor
  with three dark sensor pills down its front, a foam face pad notched for the
  nose, short white arms, and a grey fabric strap put down behind it (a loop
  that drops from the arms to the desk, and a top strap). It ships as
  `public/models/headset.glb`; `room.tsx` (Headset, VRPlayers) gives the parts their
  glass, and plays two of them in a session when the project is opened.
- `build_table.py`: the Lightship Drive table in the Room, after the show-floor
  setup in the project's film: a low mid-century table (a rounded top with an
  eased edge, an apron, four tapered legs splayed out to the floor), and the
  light-blue faceted kicker set out on its mat for the cars to jump off. It
  ships as `public/models/table.glb`; `room.tsx` (CoffeeTableAR) lays out the
  mat, the course (two kickers, neon arrows down its middle) and the race on
  it. The cars and the arrows ride over the kicker's face, so a change to its
  size or facets has to be made in `RAMP_FACE` there too.
- `build_books.py`: the books on the Room's bookcase, as hardcovers: two
  cover boards standing a little proud of the page block, a rounded spine
  with a groove at each joint, and two raised bands across it. It holds one
  book at a typical size (5 × 17 × 17 cm), which `room.tsx` (ShelvedBooks)
  places along the shelves at each book's own size and merges by tone; and
  the halves of the Zwijsen picture book (a board with rounded outer corners,
  its page block), which OpenBook hinges open. It ships as
  `public/models/books.glb`.
- `build_monitor.py`: the Virtuele Brigade monitor on the Room's desk, a
  current slim monitor: the picture almost to the edge in a thin bezel, a
  shallow housing on its back, on an L stand (a flat base plate and one
  upright leaning up to a hinge). It ships as `public/models/monitor.glb`;
  `room.tsx` (Desk) lays the screen into its bezel.
- `build_camera.py`: the Custom AR framework's camera on the chip layer, a
  bullet CCTV camera made in the chip kit's idiom (rounded housings, the kit
  bevel, deep bodies with pale fittings and a glass stand): a housing under a
  sun visor, a dark front panel with a ring of IR LEDs round the lens, a cable
  gland and pigtail on the back, on a post with a ball joint. It ships as
  `public/models/camera.glb`; `chip.tsx` (SecurityCamera) nods and pans the
  head on the ball, racks the lens, lights the IR ring and throws the beam.
- `build_phone.py`: the Popcore phone on the Room's couch, a current handset
  with soft edges, side keys and a three-lens camera island on its back. It
  lies face down, so the island is what reads as a phone from across the room.
  It ships as `public/models/phone.glb`; `room.tsx` (Phone) draws the screen
  over its front and turns it over when it's opened.
- `build_creatures.py`, with its own kit in `creature_kit.py`: the creatures
  of the ARCam park's scavenger hunt, each made out of one of the projects. They
  are soft toys rather than the kit's bevelled parts: metaball bodies, tubes
  for limbs and tails, big glossy eyes. Each one is painted instead of given a
  material, its colours baked into the mesh as vertex colours (the site reads
  them as light and dark; their alpha is how much a part glows). Three bring a
  prop, a piece apart: Pinboo's dot on the map (`pinboo_dot`), Moletage's
  molehill and its street works (`moletage_hill`; the mole sits down the
  hole) and Driftnot's anchor (`driftnot_anchor`); and Chatterkeet's speech
  bubble is apart too (`chatterkeet_bubble`), so the site can show it over a
  pine before the parakeet comes out, and keep it turned to you. It ships as
  `public/models/creatures.glb`, which loads when the ARCam close-up first
  opens; `critters.tsx` runs the game. Name creatures after the script to
  build only those while you work on them (`build_creatures.py pinboo`), but
  ship the file with all seven.

- `build_workshop.py`, with the creatures' kit: what lies on the workbench at
  the foot of the page. A drawing board with a clip, a balanced-arm lamp in
  four pieces (the site poses them, so the arms' lengths, `ARM`, are in
  `Tools.tsx` too), a pencil for each floor, and the odds and ends round them.
  Greys apart from the pencils, painted in vertex colours that are shown as
  they are. A unit is a tenth of the sheet of paper's width. It ships as
  `public/models/workshop.glb`, which loads as you get near the foot of a page;
  `src/scene/workshop` sets it out.

- `build_mailbox.py`, with the same kit: the mailbox in the contact section. A
  tin body with its lining, a door with the page's own @ on it, a flag, a post,
  a letter, the letters already in it, what grows round its foot, and a speech
  bubble. The door and the flag turn on their pins (`HINGE` and `FLAG`, in
  `scene/mailbox/plan.ts` too). It ships as `public/models/mailbox.glb`. If the
  letter changes, take its pictures again: `npm run og -- mailbox`.

`src/scene/maquette/kit.ts` loads the files, and the layers give every part
the site's own materials.

One model isn't part of the maquette, and has a kit of its own (`ar_kit.py`):

- `build_globe.py`: the toy globe in the gift shop (`/ar`), the whole maquette
  as a thing to stand on your own table. Outside it's the City, on a racing
  track; it opens like a flower, each petal is a room, and in the middle is the
  Chip with a heart on it. The creatures live on it, in their own colours. It's
  put together out of the other models, so they have to be built first, and it
  carries its own colours, shade and movement, because a phone shows it without
  the site. One 28-second act, going round (`GO`, `SHUT` and `LAND` are its
  moments; `GlobeView.tsx` knows them too).

  Five files come out: `globe-ar.usdz` for an iPhone, `globe-ar.glb` for an
  Android phone, both unpacked because their viewers can't unpack anything, and
  `globe.glb`, compressed like the rest, for the page; and `globe-ar-still` of
  each, open and without the moves. The page's has everything on it (99,868
  triangles); the phones' has its small round shapes thinned (`PHONE`) to
  64,913, because a phone's viewer has the camera to run as well. Google's limits
  are the tight ones: 100,000 triangles, 10 materials, 10 MB, one animation.
  Everything has a place at rest and nothing is ever no size at all (`LEAST`). It's about 31 cm tall on a
  table; that's `SIZE`.

## Rebuilding

You need Python 3.11 with Blender as a module, and Node for `gltfpack`:

```sh
python3.11 -m venv .venv-bpy && .venv-bpy/bin/pip install "bpy==4.5.*"
.venv-bpy/bin/pip install usd-core pillow                    # only for the globe
PYTHON=.venv-bpy/bin/python scripts/models/build.sh          # all of them
PYTHON=.venv-bpy/bin/python scripts/models/build.sh tower    # just one
```

Each script writes its raw export to `scripts/models/out/` (not committed), and
`build.sh` then compresses it with meshopt into `public/models/`. Add
`--preview` to a script for a clay render in `out/` (all but the creatures').
`build_chip.py` also takes
part names to build only those (`build_chip.py pkg mon`); `--board` lays every
part out on its slot, and `--cam=x,y,z --target=x,y,z --lens=mm` aim the render.

## Rules the parts follow

- **Site coordinates.** Everything is authored in its layer's own space (Y up):
  the chip's parts with the board's top face at y 0.02, the tower on its plaza
  at the origin with the spire's tip at y 1.0, each block on its own plot's
  origin, the mill on its own with its sails in the hub's space, the
  transformer house on its own plot's origin, the rocket on its axis with its
  skirt on the launch mount at y 0.09, the car on its wheels at y 0 nose to
  +Z, the crown standing on y 0, the headset resting on y 0 with its
  visor facing +Z, the table on the floor with its top's surface at y 0.19,
  and the kicker standing on y 0, rising toward +Z;
  the camera's mount on the board's top at y 0 with its head in the ball
  joint's own frame, the phone centred on its own origin with its screen
  facing +Z, the shelved book standing centred on its origin with its spine
  facing +Z, the Zwijsen book's half lying in its hinge's frame, and the
  monitor in the desk's frame with its screen facing +Z, and each creature
  centred on its body's footprint with its feet at y 0, facing +X. Each is
  authored around the
  origin its JSX group already uses, and exported without axis conversion, so
  a part drops onto its slot with no offsets in code.
- **One bevel.** Every hard edge gets the same round two-segment bevel. That
  splits a 90° corner into 22.5° + 45° + 22.5°, so the site's 35° outline
  (`<Crease threshold={35}>`, materials.tsx) draws exactly one line per corner,
  on its ridge. The outline only draws folds that turn outward: an inward
  crease (a wall meeting the ledge it stands on) can't be on a silhouette.
- **Bands aren't drawn.** An edge that only traces a band (a podium's or a
  plinth's top, the ledge under the mill's stage) gets `soften()` instead:
  a four-step round the outline passes over, so a ground floor is shaded by
  the glass rather than drawn as a line.
- **Names, not materials.** Each piece is named for what it is
  (`pkg_hbm`, `tower_ribs`, `block3_trim`); the site decides how it's drawn.
  Rename a piece and `kit.ts` and its layer have to follow. The creatures
  carry colours, but only as values: the site draws them in its own accent or
  stock, light where they're light, dark where they're dark.
