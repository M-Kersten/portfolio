import { MeshPhysicalMaterial, MeshStandardMaterial } from 'three';

// What the models are painted with that carry their own colours (the tools on
// the workbench, the mailbox): each corner's colour is in the model, and its
// alpha is how much that part glows (scripts/models/creature_kit.py).
function glows<M extends MeshStandardMaterial>(m: M, all = 0): M {
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#ifdef USE_COLOR_ALPHA\n\ttotalEmissiveRadiance += vColor.rgb * min( 1.0, vColor.a + ${all.toFixed(3)} );\n#endif`);
  };
  m.customProgramCacheKey = () => `glows${all}`;
  return m;
}

/** Matt: wood, card, paper, primer. `all` is how much the whole of it glows, for
 *  what has to be seen outside the light. */
export const paint = (all = 0) => glows(new MeshStandardMaterial({ vertexColors: true, roughness: 0.62 }), all);

/** Enamel: the same colours under a coat of lacquer, for something to reflect in. */
export const enamel = () => glows(new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, clearcoat: 0.85, clearcoatRoughness: 0.22 }));
