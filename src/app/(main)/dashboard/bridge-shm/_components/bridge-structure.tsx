"use client";

import { type ReactNode, type RefObject, useRef } from "react";

import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import type { BufferAttribute, BufferGeometry, Group } from "three";

import {
  ABUTMENT_X,
  type BridgeMotion,
  DECK_THICKNESS,
  DECK_WIDTH,
  deflectionAt,
  SPAN,
  TRUSS_HEIGHT,
} from "./bridge-geometry";
import { useHtmlPortal } from "./html-portal-context";

const COLORS = {
  asphalt: "#3f3f46",
  concrete: "#a8a29e",
  concreteDark: "#78716c",
  steel: "#64748b",
  steelLight: "#94a3b8",
  marking: "#fafaf9",
  ground: "#57534e",
  water: "#0ea5e9",
};

type Vec3 = [number, number, number];

interface MotionProps {
  motion: RefObject<BridgeMotion>;
}

/** A box whose vertices follow the deck's bending shape every frame. */
function DeflectingBox({
  size,
  position,
  segments = 48,
  color,
  metalness = 0.1,
  roughness = 0.8,
  motion,
}: MotionProps & {
  size: Vec3;
  position: Vec3;
  segments?: number;
  color: string;
  metalness?: number;
  roughness?: number;
}) {
  const geometry = useRef<BufferGeometry>(null);
  const base = useRef<Float32Array | null>(null);

  useFrame(() => {
    const geo = geometry.current;
    if (!geo) return;
    const attr = geo.getAttribute("position") as BufferAttribute;
    base.current ??= Float32Array.from(attr.array as Float32Array);
    const original = base.current;
    for (let i = 0; i < attr.count; i++) {
      attr.setY(i, original[i * 3 + 1] + deflectionAt(original[i * 3] + position[0], motion.current));
    }
    attr.needsUpdate = true;
  });

  return (
    <mesh position={position}>
      <boxGeometry ref={geometry} args={[size[0], size[1], size[2], segments, 1, 1]} />
      <meshStandardMaterial color={color} metalness={metalness} roughness={roughness} />
    </mesh>
  );
}

/** A rigid group that rides up and down with the deck at its x position. */
export function DeckFollower({
  x,
  baseY = 0,
  z = 0,
  motion,
  children,
}: MotionProps & { x: number; baseY?: number; z?: number; children: ReactNode }) {
  const group = useRef<Group>(null);

  useFrame(() => {
    if (group.current) group.current.position.y = baseY + deflectionAt(x, motion.current);
  });

  return (
    <group ref={group} position={[x, baseY, z]}>
      {children}
    </group>
  );
}

function SideTruss({ z, motion }: MotionProps & { z: number }) {
  const bays = 12;
  const bay = SPAN / bays;
  const diagonalLength = Math.hypot(bay, TRUSS_HEIGHT);
  const diagonalAngle = Math.atan2(TRUSS_HEIGHT, bay);
  const posts = Array.from({ length: bays + 1 }, (_, i) => -SPAN / 2 + i * bay);

  return (
    <group>
      {/* Top chord / handrail and mid rail */}
      <DeflectingBox
        motion={motion}
        size={[SPAN, 0.12, 0.12]}
        position={[0, TRUSS_HEIGHT, z]}
        color={COLORS.steel}
        metalness={0.6}
        roughness={0.4}
      />
      <DeflectingBox
        motion={motion}
        size={[SPAN, 0.05, 0.05]}
        position={[0, TRUSS_HEIGHT * 0.5, z]}
        color={COLORS.steelLight}
        metalness={0.6}
        roughness={0.4}
      />
      {posts.map((x) => (
        <DeckFollower key={`post-${x}`} motion={motion} x={x} baseY={TRUSS_HEIGHT / 2} z={z}>
          <mesh>
            <boxGeometry args={[0.1, TRUSS_HEIGHT, 0.1]} />
            <meshStandardMaterial color={COLORS.steel} metalness={0.6} roughness={0.4} />
          </mesh>
        </DeckFollower>
      ))}
      {posts.slice(0, -1).map((x, i) => (
        <DeckFollower key={`diag-${x}`} motion={motion} x={x + bay / 2} baseY={TRUSS_HEIGHT / 2} z={z}>
          <mesh rotation={[0, 0, (i < bays / 2 ? 1 : -1) * diagonalAngle]}>
            <boxGeometry args={[diagonalLength, 0.06, 0.06]} />
            <meshStandardMaterial color={COLORS.steelLight} metalness={0.6} roughness={0.4} />
          </mesh>
        </DeckFollower>
      ))}
    </group>
  );
}

function Abutment({ side, label }: { side: -1 | 1; label: string }) {
  const portal = useHtmlPortal();
  const height = 2.6;
  return (
    <group position={[side * ABUTMENT_X, -DECK_THICKNESS - height / 2, 0]}>
      <mesh>
        <boxGeometry args={[1.4, height, DECK_WIDTH + 0.8]} />
        <meshStandardMaterial color={COLORS.concrete} roughness={0.9} />
      </mesh>
      {/* Bearing seat */}
      <mesh position={[-side * 0.45, height / 2 + 0.06, 0]}>
        <boxGeometry args={[0.4, 0.12, DECK_WIDTH]} />
        <meshStandardMaterial color={COLORS.concreteDark} roughness={0.9} />
      </mesh>
      {/* Approach embankment */}
      <mesh position={[side * 2.2, 0.15, 0]}>
        <boxGeometry args={[3.2, height + 0.3, DECK_WIDTH + 2]} />
        <meshStandardMaterial color={COLORS.ground} roughness={1} />
      </mesh>
      <Html position={[0, -height / 2 - 0.2, DECK_WIDTH / 2 + 0.5]} center portal={portal} zIndexRange={[10, 0]}>
        <div className="text-muted-foreground bg-background/80 rounded-sm border px-1.5 py-0.5 text-[10px] whitespace-nowrap select-none">
          {label}
        </div>
      </Html>
    </group>
  );
}

export function BridgeStructure({ motion }: MotionProps) {
  const dashes = Array.from({ length: 10 }, (_, i) => -SPAN / 2 + 0.9 + i * 1.15);

  return (
    <group>
      {/* Deck roadway */}
      <DeflectingBox
        motion={motion}
        size={[SPAN, DECK_THICKNESS, DECK_WIDTH]}
        position={[0, -DECK_THICKNESS / 2, 0]}
        color={COLORS.asphalt}
      />
      {/* Curbs / sidewalks */}
      {[-1, 1].map((side) => (
        <DeflectingBox
          key={`curb-${side}`}
          motion={motion}
          size={[SPAN, 0.12, 0.35]}
          position={[0, 0.06, side * (DECK_WIDTH / 2 - 0.175)]}
          color={COLORS.concrete}
        />
      ))}
      {/* Longitudinal girders */}
      {[-1, 1].map((side) => (
        <DeflectingBox
          key={`girder-${side}`}
          motion={motion}
          size={[SPAN, 0.5, 0.3]}
          position={[0, -DECK_THICKNESS - 0.25, side * 1.05]}
          color={COLORS.steel}
          metalness={0.5}
          roughness={0.5}
        />
      ))}
      {/* Centre-line markings */}
      {dashes.map((x) => (
        <DeckFollower key={`dash-${x}`} motion={motion} x={x} baseY={0.005}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.55, 0.07]} />
            <meshStandardMaterial color={COLORS.marking} roughness={0.6} />
          </mesh>
        </DeckFollower>
      ))}
      {/* Side truss beams / railings */}
      <SideTruss motion={motion} z={DECK_WIDTH / 2 - 0.05} />
      <SideTruss motion={motion} z={-(DECK_WIDTH / 2 - 0.05)} />

      <Abutment side={-1} label="Left Abutment (A)" />
      <Abutment side={1} label="Right Abutment (B)" />

      {/* River */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -3.1, 0]}>
        <planeGeometry args={[SPAN + 1.6, 14]} />
        <meshStandardMaterial color={COLORS.water} transparent opacity={0.35} roughness={0.2} metalness={0.1} />
      </mesh>
    </group>
  );
}
