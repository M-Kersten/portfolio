import { BackSide, BoxGeometry, Mesh, MeshBasicMaterial, PMREMGenerator, Scene, type Texture, type WebGLRenderer } from 'three';

// Something for the enamel to reflect: a dark room with a long soft light over
// it, a lower one by the words and a cyan one behind. Lit by hand rather than a
// photograph, so it costs a few boxes and no download.
const LIGHTS: [size: [number, number, number], at: [number, number, number], color: string, much: number][] = [
  [[9, 0.1, 3.2], [-2, 7, 2.5], '#fff6ea', 7],
  [[0.1, 4.5, 3], [-8, 2.6, 3.5], '#ffffff', 3.2],
  [[5, 3, 0.1], [4, 2, 9], '#dbeaf0', 0.9],
  [[0.1, 5, 5], [8, 2, -4], '#27d6e2', 1.8],
];

export function studio(gl: WebGLRenderer): Texture {
  const room = new Scene();
  const box = new BoxGeometry();
  const walls = new Mesh(box, new MeshBasicMaterial({ color: '#10171c', side: BackSide }));
  walls.scale.setScalar(20);
  room.add(walls);
  for (const [size, at, color, much] of LIGHTS) {
    const m = new Mesh(box, new MeshBasicMaterial({ color }));
    m.material.color.multiplyScalar(much);
    m.scale.set(...size);
    m.position.set(...at);
    room.add(m);
  }
  const gen = new PMREMGenerator(gl);
  const { texture } = gen.fromScene(room, 0.03);
  gen.dispose();
  room.traverse((o) => void (o instanceof Mesh && o.material.dispose()));
  box.dispose();
  return texture;
}
