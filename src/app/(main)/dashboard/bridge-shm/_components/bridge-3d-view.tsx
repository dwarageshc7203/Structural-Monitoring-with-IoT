"use client";

import { type ComponentRef, type RefObject, useEffect, useRef } from "react";

import { OrbitControls } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";

import { NODE_IDS } from "@/lib/bridge-telemetry/schema";
import { useBridgeTelemetryStore } from "@/stores/bridge-telemetry/bridge-telemetry-store";

import { type BridgeMotion, createBridgeMotion, DEFLECTION_SCALE } from "./bridge-geometry";
import { BridgeStructure } from "./bridge-structure";
import { Esp32Node } from "./esp32-node";
import { HtmlPortalContext } from "./html-portal-context";

const CAMERA_POSITION: [number, number, number] = [7, 8.5, 11.5];

/** Reads the latest Z-axis samples from the store every frame (no React re-render) and updates shared motion. */
function MotionDriver({ motion }: { motion: RefObject<BridgeMotion> }) {
  useFrame((_, delta) => {
    const { nodes } = useBridgeTelemetryStore.getState();
    const m = motion.current;
    const smoothing = 1 - Math.exp(-delta * 18);

    const mid = nodes["NODE-2"];
    const midDz = mid.online ? mid.dz : 0;
    const target = Math.max(-0.45, Math.min(0.45, -midDz * DEFLECTION_SCALE));
    m.mid += (target - m.mid) * smoothing;

    for (const id of NODE_IDS) {
      const node = nodes[id];
      const value = node.online ? Math.abs(node.dz) : 0;
      m.pulse[id] += (value - m.pulse[id]) * smoothing;
    }
  });
  return null;
}

function CameraRig() {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const resetToken = useBridgeTelemetryStore((state) => state.cameraResetToken);

  useEffect(() => {
    if (resetToken > 0) controls.current?.reset();
  }, [resetToken]);

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={5}
      maxDistance={32}
      maxPolarAngle={Math.PI / 2 - 0.05}
      target={[0, -0.4, 0]}
    />
  );
}

export function Bridge3DView() {
  const motion = useRef<BridgeMotion>(createBridgeMotion());
  const overlay = useRef<HTMLDivElement>(null);

  return (
    <div ref={overlay} className="relative size-full">
      <Canvas
        dpr={[1, 2]}
        camera={{ position: CAMERA_POSITION, fov: 40, near: 0.1, far: 200 }}
        gl={{ antialias: true, alpha: true }}
        onPointerMissed={() => {
          document.body.style.cursor = "";
        }}
      >
        {/* Built-in lights only: no remote HDRI / environment maps, works fully offline. */}
        <ambientLight intensity={0.45} />
        <hemisphereLight args={["#e0f2fe", "#44403c", 0.7]} />
        <directionalLight position={[8, 12, 6]} intensity={1.6} />
        <directionalLight position={[-6, 4, -8]} intensity={0.4} />

        <HtmlPortalContext value={overlay as RefObject<HTMLElement>}>
          <MotionDriver motion={motion} />
          <BridgeStructure motion={motion} />
          {NODE_IDS.map((id) => (
            <Esp32Node key={id} nodeId={id} motion={motion} />
          ))}
        </HtmlPortalContext>

        <CameraRig />
      </Canvas>
    </div>
  );
}
