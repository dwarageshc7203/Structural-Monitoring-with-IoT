"use client";

import { type RefObject, useRef, useState } from "react";

import { Html } from "@react-three/drei";
import { type ThreeEvent, useFrame } from "@react-three/fiber";
import { cn } from "cn";
import type { Group, Mesh, MeshStandardMaterial, PointLight } from "three";

import type { NodeId } from "@/lib/bridge-telemetry/schema";
import { useBridgeTelemetryStore } from "@/stores/bridge-telemetry/bridge-telemetry-store";

import { type BridgeMotion, DECK_WIDTH, nodeX } from "./bridge-geometry";
import { DeckFollower } from "./bridge-structure";
import { useHtmlPortal } from "./html-portal-context";
import { statusMeta } from "./status-meta";

const PCB = {
  esp32: "#111827",
  shield: "#d4d4d8",
  antenna: "#ca8a04",
  header: "#0a0a0a",
  usb: "#a1a1aa",
  accel: "#1d4ed8",
  chip: "#18181b",
  mount: "#e7e5e4",
  gold: "#eab308",
};

function Box({
  args,
  position,
  color,
  metalness = 0.2,
  roughness = 0.6,
}: {
  args: [number, number, number];
  position: [number, number, number];
  color: string;
  metalness?: number;
  roughness?: number;
}) {
  return (
    <mesh position={position}>
      <boxGeometry args={args} />
      <meshStandardMaterial color={color} metalness={metalness} roughness={roughness} />
    </mesh>
  );
}

/** ESP32 DevKit board: dark PCB, metal RF shield, PCB antenna, USB port and pin headers. */
function Esp32Board() {
  return (
    <group position={[-0.14, 0.06, 0]}>
      <Box args={[0.6, 0.035, 0.3]} position={[0, 0, 0]} color={PCB.esp32} roughness={0.7} />
      {/* RF shield can (WROOM module) */}
      <Box args={[0.25, 0.05, 0.2]} position={[0.12, 0.04, 0]} color={PCB.shield} metalness={0.95} roughness={0.25} />
      {/* PCB antenna trace */}
      <Box args={[0.06, 0.004, 0.2]} position={[0.27, 0.02, 0]} color={PCB.antenna} metalness={0.8} roughness={0.3} />
      {/* Micro-USB */}
      <Box args={[0.07, 0.035, 0.09]} position={[-0.29, 0.035, 0]} color={PCB.usb} metalness={0.9} roughness={0.3} />
      {/* Pin headers */}
      <Box args={[0.46, 0.04, 0.025]} position={[-0.02, -0.035, 0.13]} color={PCB.header} />
      <Box args={[0.46, 0.04, 0.025]} position={[-0.02, -0.035, -0.13]} color={PCB.header} />
      {/* EN / BOOT buttons */}
      <Box args={[0.035, 0.025, 0.035]} position={[-0.2, 0.03, 0.09]} color={PCB.usb} metalness={0.6} />
      <Box args={[0.035, 0.025, 0.035]} position={[-0.2, 0.03, -0.09]} color={PCB.usb} metalness={0.6} />
    </group>
  );
}

/** Accelerometer breakout (MPU6050 / ADXL345 style): small blue PCB, QFN chip, header and gold holes. */
function AccelerometerBreakout() {
  const holes: [number, number][] = [
    [-0.075, -0.065],
    [0.075, -0.065],
    [-0.075, 0.065],
    [0.075, 0.065],
  ];
  return (
    <group position={[0.3, 0.05, 0]}>
      <Box args={[0.2, 0.025, 0.18]} position={[0, 0, 0]} color={PCB.accel} roughness={0.5} />
      <Box args={[0.06, 0.018, 0.06]} position={[0.01, 0.02, 0]} color={PCB.chip} roughness={0.4} />
      <Box args={[0.025, 0.03, 0.15]} position={[-0.085, 0.025, 0]} color={PCB.header} />
      {holes.map(([x, z]) => (
        <mesh key={`hole-${x}-${z}`} position={[x, 0.014, z]} rotation={[0, 0, 0]}>
          <cylinderGeometry args={[0.012, 0.012, 0.004, 12]} />
          <meshStandardMaterial color={PCB.gold} metalness={0.9} roughness={0.3} />
        </mesh>
      ))}
    </group>
  );
}

/** I²C jumper wires from the ESP32 header to the breakout. */
function JumperWires() {
  const colors = ["#ef4444", "#18181b", "#eab308", "#22c55e"];
  return (
    <group position={[0.17, 0.06, 0]}>
      {colors.map((color, i) => (
        <mesh key={color} position={[0, 0, -0.045 + i * 0.03]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.008, 0.008, 0.14, 6]} />
          <meshStandardMaterial color={color} roughness={0.6} />
        </mesh>
      ))}
    </group>
  );
}

export function Esp32Node({ nodeId, motion }: { nodeId: NodeId; motion: RefObject<BridgeMotion> }) {
  const status = useBridgeTelemetryStore((state) => state.nodes[nodeId].status);
  const selected = useBridgeTelemetryStore((state) => state.selectedNodeId === nodeId);
  const selectNode = useBridgeTelemetryStore((state) => state.selectNode);
  const [hovered, setHovered] = useState(false);
  const portal = useHtmlPortal();

  const body = useRef<Group>(null);
  const led = useRef<Mesh>(null);
  const halo = useRef<Mesh>(null);
  const light = useRef<PointLight>(null);
  const ring = useRef<Mesh>(null);
  const ledHex = statusMeta[status].ledHex;

  useFrame(({ clock }) => {
    const pulse = motion.current.pulse[nodeId];
    const t = clock.getElapsedTime();
    const blink = status === "Critical" ? 0.55 + 0.45 * Math.sin(t * 10) : 1;
    const intensity = status === "Offline" ? 0.05 : (0.8 + Math.min(pulse * 25, 2.5)) * blink;

    if (body.current) {
      // Boards jitter with the measured vibration amplitude.
      const jitter = Math.min(pulse * 0.6, 0.05) * Math.sin(t * 40);
      body.current.position.y = 0.02 + jitter;
    }
    if (led.current) (led.current.material as MeshStandardMaterial).emissiveIntensity = intensity * 2;
    if (halo.current) {
      const scale = 1 + Math.min(pulse * 8, 1.2) * blink;
      halo.current.scale.setScalar(scale);
      (halo.current.material as MeshStandardMaterial).opacity = status === "Offline" ? 0 : 0.18 + 0.12 * blink;
    }
    if (light.current) light.current.intensity = intensity * 1.2;
    if (ring.current) ring.current.rotation.z = t * 0.8;
  });

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    selectNode(nodeId);
  };

  return (
    <DeckFollower motion={motion} x={nodeX(nodeId)} z={DECK_WIDTH / 2 - 0.85}>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: three.js scene graph node, not a DOM element; the DOM badge below is the accessible control */}
      <group
        scale={1.8}
        onClick={handleClick}
        onPointerOver={(event) => {
          event.stopPropagation();
          setHovered(true);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = "";
        }}
      >
        {/* Mounting plate bolted to the deck */}
        <Box args={[0.95, 0.03, 0.46]} position={[0.02, 0.015, 0]} color={PCB.mount} roughness={0.8} />
        <group ref={body}>
          <Esp32Board />
          <JumperWires />
          <AccelerometerBreakout />
          {/* Status LED */}
          <mesh ref={led} position={[-0.3, 0.1, 0.1]}>
            <sphereGeometry args={[0.03, 16, 16]} />
            <meshStandardMaterial color={ledHex} emissive={ledHex} emissiveIntensity={2} toneMapped={false} />
          </mesh>
          <mesh ref={halo} position={[-0.3, 0.1, 0.1]}>
            <sphereGeometry args={[0.08, 16, 16]} />
            <meshStandardMaterial color={ledHex} emissive={ledHex} transparent opacity={0.25} depthWrite={false} />
          </mesh>
          <pointLight ref={light} position={[-0.3, 0.25, 0.1]} color={ledHex} distance={2.5} decay={2} />
        </group>

        {/* Selection ring */}
        <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} position={[0.02, 0.005, 0]} visible={selected || hovered}>
          <ringGeometry args={[0.56, 0.62, 48, 1, 0, Math.PI * 1.7]} />
          <meshBasicMaterial color={selected ? "#3b82f6" : "#94a3b8"} transparent opacity={0.9} />
        </mesh>

        <Html position={[0, 0.5, 0]} center portal={portal} zIndexRange={[20, 0]}>
          <button
            type="button"
            onClick={() => selectNode(nodeId)}
            className={cn(
              "bg-background/90 text-foreground flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold whitespace-nowrap shadow-sm backdrop-blur-sm transition-colors select-none",
              selected && "border-primary ring-primary/30 ring-2",
            )}
          >
            <span
              className={cn(
                "size-2 rounded-full",
                statusMeta[status].dotClass,
                status === "Critical" && "animate-pulse",
              )}
            />
            {nodeId}
          </button>
        </Html>
      </group>
    </DeckFollower>
  );
}
