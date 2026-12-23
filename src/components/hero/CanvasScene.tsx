import { useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import { Stage } from '../../scene/Stage';
import { type Hotspot } from '../../scene/framing';
import { useSceneSelector } from '../../scene/store';
import { MAQUETTE_HOME } from '../../scene/views';
import { watchContext } from '../../lib/watchContext';

/** The close-up that plays at 1× (see below). */
const GAME_AT_1X = 'lightship-drive';

// Lazy-loaded boundary for the whole WebGL stack. Splitting three/R3F behind a
// dynamic import lets the HTML hero text paint first (§12) and keeps three off
// the wire entirely when WebGL is unavailable.
export default function CanvasScene({
  frameloop,
  onActivate,
  onLost,
}: {
  frameloop: 'always' | 'demand' | 'never';
  onActivate: (hotspot: Hotspot) => void;
  onLost: () => void;
}) {
  // Adaptive resolution: everything downstream (MSAA, the composer passes,
  // transparent overdraw) scales with pixel count, so on a device that can't
  // hold frame-rate we drop the device-pixel-ratio toward 1 rather than
  // rendering millions of extra pixels. We cap the *ceiling* at 1.5 — a full 2×
  // on a Retina panel quadruples the pixels of 1× and was the main reason even
  // fast machines dropped frames; 1.5 is visually near-identical here for ~44%
  // fewer pixels. The flip-flop guard locks to the low tier if a device sits on
  // the fence, so it never oscillates.
  const [dpr, setDpr] = useState(1.25);
  // While the Lightship table's crown tag is on, steering wants every frame it
  // can get more than it wants sharpness, so the game plays at 1×.
  const game = useSceneSelector((s) => s.selectedSlug === GAME_AT_1X);
  return (
    <Canvas
      dpr={game ? Math.min(dpr, 1) : dpr}
      frameloop={frameloop}
      // No `shadows`: three would compile shadow sampling into every material
      // in the scene. The hover light's shadows are its own depth pass, drawn
      // only while something is lit (scene/maquette/lit.tsx).
      // No `antialias`: the EffectComposer resolves its own MSAA (see its
      // `multisampling` prop in Stage), so a multisampled default framebuffer is
      // pure wasted memory + a redundant resolve every frame.
      gl={{ antialias: false, powerPreference: 'high-performance' }}
      camera={{
        position: [MAQUETTE_HOME.pos.x, MAQUETTE_HOME.pos.y, MAQUETTE_HOME.pos.z],
        fov: 42,
        near: 0.1,
        far: 2000,
      }}
      onCreated={({ gl }) => watchContext(gl.domElement, onLost)}
    >
      <PerformanceMonitor
        onIncline={() => setDpr(1.5)}
        onDecline={() => setDpr(1)}
        flipflops={3}
        onFallback={() => setDpr(1)}
      />
      <Stage onActivate={onActivate} />
    </Canvas>
  );
}
