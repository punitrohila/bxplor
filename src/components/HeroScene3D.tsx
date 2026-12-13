"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Float, Environment, Sparkles } from "@react-three/drei";
import * as THREE from "three";

interface HeroScene3DProps {
  scrollProgressRef: React.MutableRefObject<number>;
}

function createTaperedBladeGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 1.72);
  shape.quadraticCurveTo(0.26, 0.62, 0.22, 0);
  shape.quadraticCurveTo(0.26, -0.62, 0, -1.72);
  shape.quadraticCurveTo(-0.26, -0.62, -0.22, 0);
  shape.quadraticCurveTo(-0.26, 0.62, 0, 1.72);

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.26,
    bevelEnabled: true,
    bevelSegments: 4,
    steps: 1,
    bevelSize: 0.06,
    bevelThickness: 0.06,
  });
  geom.center();
  return geom;
}

function createChevronGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.56, 0.74);
  shape.lineTo(-0.15, 0.74);
  shape.lineTo(0.56, 0);
  shape.lineTo(-0.15, -0.74);
  shape.lineTo(-0.56, -0.74);
  shape.lineTo(0.15, 0);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.18,
    bevelEnabled: true,
    bevelSegments: 4,
    steps: 1,
    bevelSize: 0.04,
    bevelThickness: 0.04,
  });
  geom.center();
  return geom;
}

function BxplorEmblem({
  scrollProgressRef,
}: {
  scrollProgressRef: React.MutableRefObject<number>;
}) {
  const rootRef = useRef<THREE.Group>(null);
  const outerRingRef = useRef<THREE.Mesh>(null);
  const innerRingRef = useRef<THREE.Mesh>(null);
  const spinAngleRef = useRef(0);
  const pointerRef = useRef({ x: 0, y: 0 });
  const { size } = useThree();

  const isMobile = size.width < 640;
  const responsiveScale = isMobile ? 0.72 : size.width < 1024 ? 0.96 : 1.18;

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (window.innerWidth === 0 || window.innerHeight === 0) return;
      pointerRef.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointerRef.current.y = -((e.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    return () => window.removeEventListener("pointermove", handlePointerMove);
  }, []);

  const bladeGeom = useMemo(() => createTaperedBladeGeometry(), []);
  const chevronGeom = useMemo(() => createChevronGeometry(), []);

  useFrame((state, delta) => {
    const root = rootRef.current;
    if (!root) return;

    const dt = Math.min(delta, 0.05);
    const scroll = scrollProgressRef.current;

    // Silky continuous 360° spin across the entire scrolling experience
    spinAngleRef.current += dt * 0.38;

    const targetRotY =
      spinAngleRef.current + pointerRef.current.x * 0.28 + scroll * Math.PI * 1.4;
    const targetRotX =
      -pointerRef.current.y * 0.15 +
      Math.sin(state.clock.elapsedTime * 0.45) * 0.07 +
      scroll * 0.22;

    root.rotation.y = THREE.MathUtils.lerp(root.rotation.y, targetRotY, dt * 4);
    root.rotation.x = THREE.MathUtils.lerp(root.rotation.x, targetRotX, dt * 4);

    if (outerRingRef.current) {
      outerRingRef.current.rotation.z += dt * 0.16;
    }
    if (innerRingRef.current) {
      innerRingRef.current.rotation.z -= dt * 0.22;
    }
  });

  return (
    <Float speed={1.25} rotationIntensity={0.08} floatIntensity={0.28}>
      <group ref={rootRef} position={[0, 0.16, 0]} scale={responsiveScale}>
        {/* Sculptural electric-blue X from Bxplor logo */}
        <group position={[0.34, 0, 0]}>
          <mesh geometry={bladeGeom} rotation={[0, 0, 0.58]}>
            <meshPhysicalMaterial
              color="#12A8F6"
              emissive="#0E84C7"
              emissiveIntensity={0.58}
              roughness={0.14}
              metalness={0.82}
              clearcoat={1}
              clearcoatRoughness={0.1}
            />
          </mesh>
          <mesh geometry={bladeGeom} rotation={[0, 0, -0.58]} position={[0, 0, 0.03]}>
            <meshPhysicalMaterial
              color="#12A8F6"
              emissive="#0E84C7"
              emissiveIntensity={0.58}
              roughness={0.14}
              metalness={0.82}
              clearcoat={1}
              clearcoatRoughness={0.1}
            />
          </mesh>
        </group>

        {/* Brushed white-silver forward chevron > */}
        <mesh geometry={chevronGeom} position={[-0.94, 0, 0.1]}>
          <meshPhysicalMaterial
            color="#F8FAFC"
            roughness={0.22}
            metalness={0.55}
            clearcoat={0.85}
          />
        </mesh>

        {/* Architectural orbital rings */}
        <mesh ref={outerRingRef} rotation={[1.15, 0.22, 0]}>
          <torusGeometry args={[2.35, 0.011, 14, 112]} />
          <meshStandardMaterial
            color="#38BDF8"
            emissive="#12A8F6"
            emissiveIntensity={0.55}
            transparent
            opacity={0.42}
          />
        </mesh>

        <mesh ref={innerRingRef} rotation={[0.72, -0.45, 0]}>
          <torusGeometry args={[1.88, 0.008, 12, 88]} />
          <meshStandardMaterial
            color="#E2E8F0"
            emissive="#12A8F6"
            emissiveIntensity={0.25}
            transparent
            opacity={0.28}
          />
        </mesh>
      </group>
    </Float>
  );
}

export default function HeroScene3D({ scrollProgressRef }: HeroScene3DProps) {
  return (
    <Canvas
      dpr={[1, 1.5]}
      camera={{ position: [0, 0.1, 6.4], fov: 42 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      className="h-full w-full"
    >
      <ambientLight intensity={0.48} />
      <directionalLight position={[5, 6, 6]} intensity={2.4} color="#FFFFFF" />
      <directionalLight position={[-5, -3, 4]} intensity={1.4} color="#12A8F6" />
      <pointLight position={[0, 0.4, 3.6]} intensity={3} distance={12} color="#38BDF8" />
      <Environment preset="city" environmentIntensity={0.6} />
      <BxplorEmblem scrollProgressRef={scrollProgressRef} />
      <Sparkles
        count={30}
        scale={[8.5, 5, 3.5]}
        size={1.4}
        speed={0.24}
        opacity={0.34}
        color="#38BDF8"
      />
    </Canvas>
  );
}
