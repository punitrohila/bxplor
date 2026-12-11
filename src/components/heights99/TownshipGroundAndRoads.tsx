"use client";

import React, { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { Html, Sky, useTexture } from "@react-three/drei";
import { getTownshipTextures } from "./textures";
import { shapeFromXZ } from "./geometryBuilder";
import type { MasterplanData, TimeOfDayPreset } from "./types";

interface Props {
  data: MasterplanData;
  blueprintOpacity: number;
  showPlotNumbers: boolean;
  timeOfDay: TimeOfDayPreset;
  showLabels: boolean;
}

/**
 * Renders atmospheric Sky, surrounding greenbelt treeline, CAD asphalt road network,
 * Chakroads, Drive-Through lane canopy, 70' Boulevard palms & hedges & twin-arm lamps,
 * 44 residential avenue trees, Ambala-Sarsawa Highway with animated traffic & Sarsawa Toll,
 * 70' Grand Entry Arch, Plot Number ground overlay, and 2D Blueprint CAD overlay.
 */
export function TownshipGroundAndRoads({
  data,
  blueprintOpacity,
  showPlotNumbers,
  timeOfDay,
  showLabels,
}: Props) {
  const textures = useMemo(() => getTownshipTextures(), []);
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  const [blueprintTex, labelsTex] = useTexture([
    `${basePath}/99-heights-blueprint.png`,
    `${basePath}/99-heights-labels.png`,
  ]);
  const isDuskOrNight = timeOfDay === "sunset" || timeOfDay === "night";

  useMemo(() => {
    blueprintTex.colorSpace = THREE.SRGBColorSpace;
    blueprintTex.anisotropy = 8;
    labelsTex.colorSpace = THREE.SRGBColorSpace;
    labelsTex.anisotropy = 8;
  }, [blueprintTex, labelsTex]);

  // 1. Extruded outer asphalt site slab (gaps between raised pads reveal exact CAD roads)
  const siteSlabGeo = useMemo(() => {
    const shape = shapeFromXZ(data.siteBoundary);
    return new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false });
  }, [data.siteBoundary]);

  useEffect(() => () => siteSlabGeo.dispose(), [siteSlabGeo]);

  // 2. Boulevard geometry parameters
  const blvd = useMemo(() => {
    const [p0, p1] = data.boulevardSpine;
    const x = data.boulevardX;
    const zStart = Math.min(p0[1], p1[1]);
    const zEnd = Math.max(p0[1], p1[1]);
    return { x, zStart, zEnd, length: zEnd - zStart, centerZ: (zStart + zEnd) / 2 };
  }, [data.boulevardSpine, data.boulevardX]);

  // 3. Boulevard median Royal Palms + Ornamental Shade Trees + Residential Avenue Trees + Perimeter Trees
  const foliageSets = useMemo(() => {
    const allMedian: [number, number][] = [...data.trees];
    const minTreeZ = Math.min(...data.trees.map((t) => t[1]));
    for (let z = minTreeZ - 14; z > blvd.zStart + 18; z -= 14) {
      allMedian.push([blvd.x, z]);
    }
    allMedian.sort((a, b) => a[1] - b[1]);

    const palms: [number, number][] = [];
    const medianShade: [number, number][] = [];
    allMedian.forEach((pt, idx) => {
      if (idx % 2 === 0) palms.push(pt);
      else medianShade.push(pt);
    });

    const avenue = data.avenueTrees ?? [];
    const perimeter: [number, number][] = [];
    // Add soft greenbelt trees neatly outside perimeter compound wall
    const bPts = data.siteBoundary;
    for (let i = 0; i < bPts.length; i++) {
      const a = bPts[i];
      const b = bPts[(i + 1) % bPts.length];
      const cx = (a[0] + b[0]) / 2;
      const cz = (a[1] + b[1]) / 2;
      if (cz < blvd.zStart + 25 && Math.abs(cx - blvd.x) < 28) continue;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 12) continue;
      // Outward normal
      const nx = -(b[1] - a[1]) / len;
      const nz = (b[0] - a[0]) / len;
      // Push outward from site center (0, -45)
      const sign = nx * cx + nz * (cz + 45) >= 0 ? 1 : -1;
      const steps = Math.max(1, Math.floor(len / 22));
      for (let s = 1; s <= steps; s++) {
        const t = s / (steps + 1);
        const px = a[0] + (b[0] - a[0]) * t + nx * sign * 9.5;
        const pz = a[1] + (b[1] - a[1]) * t + nz * sign * 9.5;
        if (pz > data.highway.center[1] + 22) {
          perimeter.push([px, pz]);
        }
      }
    }

    return { palms, medianShade, avenue, perimeter };
  }, [data.trees, data.avenueTrees, data.siteBoundary, data.highway.center, blvd]);

  const shadePositions = useMemo(
    () => [...foliageSets.medianShade, ...foliageSets.avenue, ...foliageSets.perimeter],
    [foliageSets]
  );

  const shadeTrunkRef = useRef<THREE.InstancedMesh>(null);
  const shadeLowRef = useRef<THREE.InstancedMesh>(null);
  const shadeHighRef = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    if (!shadeTrunkRef.current || !shadeLowRef.current || !shadeHighRef.current) return;
    const dummy = new THREE.Object3D();
    shadePositions.forEach(([tx, tz], i) => {
      const s = 0.85 + ((i * 37) % 6) * 0.08;
      dummy.position.set(tx, 1.45 * s, tz);
      dummy.rotation.set(0, (i * 1.1) % Math.PI, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      shadeTrunkRef.current!.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tx, 3.35 * s, tz);
      dummy.scale.set(s, s * 0.92, s);
      dummy.updateMatrix();
      shadeLowRef.current!.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tx, 4.65 * s, tz);
      dummy.scale.set(s * 0.72, s * 0.76, s * 0.72);
      dummy.updateMatrix();
      shadeHighRef.current!.setMatrixAt(i, dummy.matrix);
    });
    shadeTrunkRef.current.instanceMatrix.needsUpdate = true;
    shadeLowRef.current.instanceMatrix.needsUpdate = true;
    shadeHighRef.current.instanceMatrix.needsUpdate = true;
  }, [shadePositions]);

  // Royal Palm Instances (tall slender trunk + 4 radiating frond tiers)
  const palmTrunkRef = useRef<THREE.InstancedMesh>(null);
  const palmCrownRef = useRef<THREE.InstancedMesh>(null);
  const palmTopRef = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    if (!palmTrunkRef.current || !palmCrownRef.current || !palmTopRef.current) return;
    const dummy = new THREE.Object3D();
    foliageSets.palms.forEach(([px, pz], i) => {
      const s = 0.95 + (i % 3) * 0.12;
      dummy.position.set(px, 4.2 * s, pz);
      dummy.rotation.set(0, i * 0.8, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      palmTrunkRef.current!.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px, 8.3 * s, pz);
      dummy.scale.set(s * 1.35, s * 0.45, s * 1.35);
      dummy.updateMatrix();
      palmCrownRef.current!.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px, 8.9 * s, pz);
      dummy.scale.set(s * 0.95, s * 0.55, s * 0.95);
      dummy.updateMatrix();
      palmTopRef.current!.setMatrixAt(i, dummy.matrix);
    });
    palmTrunkRef.current.instanceMatrix.needsUpdate = true;
    palmCrownRef.current.instanceMatrix.needsUpdate = true;
    palmTopRef.current.instanceMatrix.needsUpdate = true;
  }, [foliageSets.palms]);

  // 4. Boulevard lane dashes + crosswalks + twin-arm streetlamps
  const dashPositions = useMemo(() => {
    const dashes: [number, number][] = [];
    for (let z = blvd.zStart + 6; z < blvd.zEnd - 4; z += 7.5) {
      dashes.push([blvd.x - 4.8, z]);
      dashes.push([blvd.x + 4.8, z]);
    }
    return dashes;
  }, [blvd]);

  const dashRef = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    if (!dashRef.current) return;
    const dummy = new THREE.Object3D();
    dashPositions.forEach(([dx, dz], i) => {
      dummy.position.set(dx, 0.055, dz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      dashRef.current!.setMatrixAt(i, dummy.matrix);
    });
    dashRef.current.instanceMatrix.needsUpdate = true;
  }, [dashPositions]);

  const lampPositions = useMemo(() => {
    const lamps: [number, number][] = [];
    for (let z = blvd.zStart + 16; z < blvd.zEnd - 8; z += 22) {
      lamps.push([blvd.x, z]);
    }
    return lamps;
  }, [blvd]);

  const lampPoleRef = useRef<THREE.InstancedMesh>(null);
  const lampHeadRef = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    if (!lampPoleRef.current || !lampHeadRef.current) return;
    const dummy = new THREE.Object3D();
    lampPositions.forEach(([lx, lz], i) => {
      dummy.position.set(lx, 3.2, lz);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      lampPoleRef.current!.setMatrixAt(i, dummy.matrix);

      dummy.position.set(lx, 6.4, lz);
      dummy.updateMatrix();
      lampHeadRef.current!.setMatrixAt(i, dummy.matrix);
    });
    lampPoleRef.current.instanceMatrix.needsUpdate = true;
    lampHeadRef.current.instanceMatrix.needsUpdate = true;
  }, [lampPositions]);

  // 5. Perimeter compound wall segments (leaving 70' Entry throat open)
  const wallSegments = useMemo(() => {
    const pts = data.siteBoundary;
    const segs: { cx: number; cz: number; len: number; rotY: number }[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const cx = (a[0] + b[0]) / 2;
      const cz = (a[1] + b[1]) / 2;
      if (cz < blvd.zStart + 18 && Math.abs(cx - blvd.x) < 16) continue;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.8) continue;
      const rotY = -Math.atan2(b[1] - a[1], b[0] - a[0]);
      segs.push({ cx, cz, len, rotY });
    }
    return segs;
  }, [data.siteBoundary, blvd]);

  // 6. Animated moving traffic along Ambala-Sarsawa Highway & Central 70' Boulevard
  const TRAFFIC_COUNT = 10;
  const trafficBodyRef = useRef<THREE.InstancedMesh>(null);
  const trafficCabinRef = useRef<THREE.InstancedMesh>(null);
  const trafficDummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    if (!trafficBodyRef.current) return;
    const color = new THREE.Color();
    const palette = ["#f8fafc", "#dc2626", "#1d4ed8", "#f59e0b", "#334155", "#0d9488"];
    for (let i = 0; i < TRAFFIC_COUNT; i++) {
      trafficBodyRef.current.setColorAt(i, color.set(palette[i % palette.length]));
    }
    if (trafficBodyRef.current.instanceColor) {
      trafficBodyRef.current.instanceColor.needsUpdate = true;
    }
  }, []);

  useFrame(({ clock }) => {
    if (!trafficBodyRef.current || !trafficCabinRef.current) return;
    const t = clock.getElapsedTime();
    const hwX = data.highway.center[0];
    const hwZ = data.highway.center[1];
    const cosH = Math.cos(data.highway.angleRad);
    const sinH = Math.sin(data.highway.angleRad);

    for (let i = 0; i < TRAFFIC_COUNT; i++) {
      let wx = 0;
      let wz = 0;
      let rotY = 0;
      if (i < 6) {
        // Highway traffic (3 lanes each direction)
        const dir = i % 2 === 0 ? 1 : -1;
        const speed = 18 + (i % 3) * 4;
        const offset = ((t * speed * dir + i * 75 + 220) % 440 + 440) % 440 - 220;
        const laneZ = dir > 0 ? -5.8 : 5.8;
        wx = hwX + offset * cosH - laneZ * sinH;
        wz = hwZ + offset * sinH + laneZ * cosH;
        rotY = -data.highway.angleRad + (dir > 0 ? Math.PI / 2 : -Math.PI / 2);
      } else {
        // 70' Boulevard traffic cruising past Food Courts & Showrooms
        const j = i - 6;
        const dir = j % 2 === 0 ? 1 : -1;
        const span = blvd.length - 30;
        const raw = ((t * 11 * dir + j * 85) % span + span) % span;
        wx = blvd.x + (dir > 0 ? -4.8 : 4.8);
        wz = blvd.zStart + 15 + raw;
        rotY = dir > 0 ? 0 : Math.PI;
      }
      trafficDummy.position.set(wx, 0.44, wz);
      trafficDummy.rotation.set(0, rotY, 0);
      trafficDummy.updateMatrix();
      trafficBodyRef.current.setMatrixAt(i, trafficDummy.matrix);

      trafficDummy.position.set(wx, 0.9, wz);
      trafficDummy.updateMatrix();
      trafficCabinRef.current.setMatrixAt(i, trafficDummy.matrix);
    }
    trafficBodyRef.current.instanceMatrix.needsUpdate = true;
    trafficCabinRef.current.instanceMatrix.needsUpdate = true;
  });

  // 7. Blueprint & Labels UV bounds
  const bp = useMemo(() => {
    const w = data.blueprintBounds.maxX - data.blueprintBounds.minX;
    const h = data.blueprintBounds.maxZ - data.blueprintBounds.minZ;
    const cx = (data.blueprintBounds.minX + data.blueprintBounds.maxX) / 2;
    const cz = (data.blueprintBounds.minZ + data.blueprintBounds.maxZ) / 2;
    return { w, h, cx, cz };
  }, [data.blueprintBounds]);

  const entryArchZ = blvd.zStart + 26;

  return (
    <group name="TownshipGroundAndRoads">
      {/* Physical Atmospheric Sky (Morning / Noon / Golden Hour) */}
      {timeOfDay === "morning" && (
        <Sky
          distance={450000}
          sunPosition={[180, 72, -140]}
          turbidity={4.2}
          rayleigh={1.15}
          mieCoefficient={0.004}
          mieDirectionalG={0.82}
        />
      )}
      {timeOfDay === "noon" && (
        <Sky
          distance={450000}
          sunPosition={[110, 220, -70]}
          turbidity={2.6}
          rayleigh={0.85}
          mieCoefficient={0.003}
          mieDirectionalG={0.8}
        />
      )}
      {timeOfDay === "sunset" && (
        <Sky
          distance={450000}
          sunPosition={[-220, 14, -95]}
          turbidity={9.0}
          rayleigh={3.0}
          mieCoefficient={0.008}
          mieDirectionalG={0.88}
        />
      )}

      {/* Vast Green Countryside Ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.09, -40]} receiveShadow>
        <planeGeometry args={[1800, 1800]} />
        <meshStandardMaterial
          map={textures.grassMap}
          bumpMap={textures.grassBump}
          bumpScale={0.06}
          color={isDuskOrNight ? "#243b2a" : "#628f5b"}
          roughness={0.94}
          metalness={0.02}
        />
      </mesh>

      {/* Township Asphalt Site Base */}
      <mesh
        geometry={siteSlabGeo}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.04, 0]}
        receiveShadow
      >
        <meshStandardMaterial
          map={textures.asphaltMap}
          roughnessMap={textures.asphaltRoughness}
          bumpMap={textures.asphaltBump}
          bumpScale={0.05}
          color="#2c333e"
          roughness={0.84}
          metalness={0.06}
        />
      </mesh>

      {/* Central 70' Boulevard Landscaped Median Strip & Hedge */}
      <mesh position={[blvd.x, 0.14, blvd.centerZ]} receiveShadow castShadow>
        <boxGeometry args={[2.5, 0.22, blvd.length - 6]} />
        <meshStandardMaterial map={textures.grassMap} color="#4d8f4d" roughness={0.9} />
      </mesh>
      <mesh position={[blvd.x, 0.42, blvd.centerZ]} castShadow receiveShadow>
        <boxGeometry args={[0.75, 0.42, blvd.length - 12]} />
        <meshStandardMaterial color="#346b38" roughness={0.92} />
      </mesh>
      <mesh position={[blvd.x, 0.16, blvd.centerZ]} receiveShadow>
        <boxGeometry args={[2.85, 0.14, blvd.length - 5.6]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.75} />
      </mesh>

      {/* Boulevard Lane Dashes */}
      <instancedMesh ref={dashRef} args={[undefined, undefined, dashPositions.length]}>
        <boxGeometry args={[0.2, 0.02, 2.8]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.5} />
      </instancedMesh>

      {/* Shade Trees (Median + 44 Residential Avenues + Perimeter Greenbelt) */}
      <instancedMesh ref={shadeTrunkRef} args={[undefined, undefined, shadePositions.length]} castShadow>
        <cylinderGeometry args={[0.17, 0.27, 2.9, 7]} />
        <meshStandardMaterial color="#593f2b" roughness={0.92} />
      </instancedMesh>
      <instancedMesh
        ref={shadeLowRef}
        args={[undefined, undefined, shadePositions.length]}
        castShadow
        receiveShadow
      >
        <dodecahedronGeometry args={[1.65, 1]} />
        <meshStandardMaterial color="#3a7943" roughness={0.85} />
      </instancedMesh>
      <instancedMesh ref={shadeHighRef} args={[undefined, undefined, shadePositions.length]} castShadow>
        <dodecahedronGeometry args={[1.28, 1]} />
        <meshStandardMaterial color="#4c9653" roughness={0.82} />
      </instancedMesh>

      {/* Royal Palms along 70' Central Boulevard */}
      {foliageSets.palms.length > 0 && (
        <group name="BoulevardRoyalPalms">
          <instancedMesh
            ref={palmTrunkRef}
            args={[undefined, undefined, foliageSets.palms.length]}
            castShadow
          >
            <cylinderGeometry args={[0.13, 0.26, 8.4, 7]} />
            <meshStandardMaterial color="#8c7a68" roughness={0.9} />
          </instancedMesh>
          <instancedMesh
            ref={palmCrownRef}
            args={[undefined, undefined, foliageSets.palms.length]}
            castShadow
            receiveShadow
          >
            <dodecahedronGeometry args={[1.85, 1]} />
            <meshStandardMaterial color="#347a3f" roughness={0.78} />
          </instancedMesh>
          <instancedMesh
            ref={palmTopRef}
            args={[undefined, undefined, foliageSets.palms.length]}
            castShadow
          >
            <dodecahedronGeometry args={[1.35, 1]} />
            <meshStandardMaterial color="#4ca154" roughness={0.75} />
          </instancedMesh>
        </group>
      )}

      {/* Boulevard Streetlamps */}
      <instancedMesh ref={lampPoleRef} args={[undefined, undefined, lampPositions.length]} castShadow>
        <cylinderGeometry args={[0.09, 0.14, 6.4, 6]} />
        <meshStandardMaterial color="#334155" metalness={0.68} roughness={0.32} />
      </instancedMesh>
      <instancedMesh ref={lampHeadRef} args={[undefined, undefined, lampPositions.length]}>
        <boxGeometry args={[1.8, 0.16, 0.36]} />
        <meshStandardMaterial
          color="#fff4d6"
          emissive={isDuskOrNight ? "#ffbe55" : "#fff4d6"}
          emissiveIntensity={isDuskOrNight ? 2.6 : 0.25}
          toneMapped={false}
        />
      </instancedMesh>

      {/* Perimeter Compound Wall */}
      <group name="CompoundWall">
        {wallSegments.map((seg, idx) => (
          <mesh
            key={idx}
            position={[seg.cx, 0.9, seg.cz]}
            rotation={[0, seg.rotY, 0]}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[seg.len, 1.8, 0.32]} />
            <meshStandardMaterial map={textures.limestoneMap} color="#dfd7c9" roughness={0.85} />
          </mesh>
        ))}
      </group>

      {/* West & South Chakroad Perimeter Strips */}
      {(data.chakroads ?? []).map(([cx, cz], idx) => (
        <mesh
          key={`chak-${idx}`}
          position={[cx, -0.05, cz]}
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow
        >
          <planeGeometry args={[18, 12]} />
          <meshStandardMaterial map={textures.asphaltMap} color="#3a404a" roughness={0.9} />
        </mesh>
      ))}

      {/* Drive-Through Commercial Lane Canopy */}
      <group
        position={[data.landmarks.driveThrough[0], 0, data.landmarks.driveThrough[1]]}
        name="DriveThroughCanopy"
      >
        <mesh position={[0, 0.06, 0]} receiveShadow>
          <boxGeometry args={[8.5, 0.1, 22]} />
          <meshStandardMaterial map={textures.asphaltMap} color="#272e38" roughness={0.85} />
        </mesh>
        <mesh position={[-3.2, 2.5, 0]} castShadow>
          <boxGeometry args={[0.35, 5.0, 0.35]} />
          <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.35} />
        </mesh>
        <mesh position={[3.2, 2.5, 0]} castShadow>
          <boxGeometry args={[0.35, 5.0, 0.35]} />
          <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.35} />
        </mesh>
        <mesh position={[0, 5.15, 0]} castShadow>
          <boxGeometry args={[8.2, 0.45, 7.0]} />
          <meshStandardMaterial color="#0f172a" metalness={0.55} roughness={0.35} />
        </mesh>
        <mesh position={[0, 5.15, -3.52]}>
          <boxGeometry args={[6.4, 0.24, 0.08]} />
          <meshStandardMaterial color="#f59e0b" emissive="#f59e0b" emissiveIntensity={isDuskOrNight ? 1.8 : 0.7} />
        </mesh>
        {showLabels && (
          <Html position={[0, 6.8, 0]} center zIndexRange={[10, 0]}>
            <div className="pointer-events-none whitespace-nowrap rounded-full border border-amber-400/50 bg-slate-950/85 px-2.5 py-0.5 text-[10px] font-semibold tracking-wider text-amber-200 backdrop-blur-md">
              DRIVE-THROUGH LANE
            </div>
          </Html>
        )}
      </group>

      {/* Grand 70' Entry Entrance Gate Arch */}
      <group position={[blvd.x, 0, entryArchZ]} name="EntryArchGate">
        <mesh position={[-10.2, 3.8, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.4, 7.6, 3.0]} />
          <meshStandardMaterial map={textures.limestoneMap} color="#e5dccd" roughness={0.68} />
        </mesh>
        <mesh position={[10.2, 3.8, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.4, 7.6, 3.0]} />
          <meshStandardMaterial map={textures.limestoneMap} color="#e5dccd" roughness={0.68} />
        </mesh>
        <mesh position={[0, 2.0, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.2, 4.0, 4.0]} />
          <meshStandardMaterial color="#1e293b" metalness={0.4} roughness={0.4} />
        </mesh>
        <mesh position={[0, 7.6, 0]} castShadow>
          <boxGeometry args={[24.0, 1.45, 3.6]} />
          <meshStandardMaterial color="#0f172a" metalness={0.58} roughness={0.32} />
        </mesh>
        <mesh position={[0, 7.6, -1.84]}>
          <boxGeometry args={[15.5, 0.75, 0.08]} />
          <meshStandardMaterial
            color="#38bdf8"
            emissive="#12a8f6"
            emissiveIntensity={isDuskOrNight ? 2.2 : 1.0}
          />
        </mesh>
        <mesh position={[0, 7.6, 1.84]}>
          <boxGeometry args={[15.5, 0.75, 0.08]} />
          <meshStandardMaterial
            color="#38bdf8"
            emissive="#12a8f6"
            emissiveIntensity={isDuskOrNight ? 2.2 : 1.0}
          />
        </mesh>
        {showLabels && (
          <Html position={[0, 9.8, 0]} center zIndexRange={[10, 0]}>
            <div className="pointer-events-none whitespace-nowrap rounded-full border border-sky-400/50 bg-slate-950/85 px-3 py-1 text-[11px] font-bold tracking-wider text-sky-300 shadow-lg backdrop-blur-md">
              70&apos; GRAND ENTRY · 99 HEIGHTS
            </div>
          </Html>
        )}
      </group>

      {/* Sign Board Pylon at Entry */}
      <group position={[data.landmarks.signBoard[0], 0, data.landmarks.signBoard[1]]}>
        <mesh position={[0, 4.2, 0]} castShadow>
          <boxGeometry args={[1.5, 8.4, 0.75]} />
          <meshStandardMaterial color="#0f172a" metalness={0.55} roughness={0.32} />
        </mesh>
        <mesh position={[0, 6.0, 0]}>
          <boxGeometry args={[1.65, 2.8, 0.9]} />
          <meshStandardMaterial
            color="#f59e0b"
            emissive="#f59e0b"
            emissiveIntensity={isDuskOrNight ? 1.7 : 0.5}
          />
        </mesh>
      </group>

      {/* Ambala - Sarsawa 4-Lane Highway & Toll Plaza */}
      <group
        position={[data.highway.center[0], 0.01, data.highway.center[1]]}
        rotation={[0, -data.highway.angleRad, 0]}
        name="AmbalaSarsawaHighway"
      >
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[520, 28]} />
          <meshStandardMaterial
            map={textures.asphaltMap}
            bumpMap={textures.asphaltBump}
            bumpScale={0.05}
            color="#1e242d"
            roughness={0.84}
            metalness={0.05}
          />
        </mesh>
        {/* Highway median barrier */}
        <mesh position={[0, 0.42, 0]} castShadow>
          <boxGeometry args={[520, 0.75, 0.8]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.78} />
        </mesh>
        {/* Sarsawa Toll Gantry & Booths */}
        <group position={[55, 0, 0]}>
          {[-13, -4.5, 4.5, 13].map((tz, i) => (
            <mesh key={i} position={[0, 2.2, tz]} castShadow>
              <boxGeometry args={[2.2, 4.4, 1.3]} />
              <meshStandardMaterial color="#334155" metalness={0.45} roughness={0.45} />
            </mesh>
          ))}
          <mesh position={[0, 6.9, 0]} castShadow>
            <boxGeometry args={[6.2, 1.25, 29.0]} />
            <meshStandardMaterial color="#1e293b" metalness={0.52} roughness={0.32} />
          </mesh>
          <mesh position={[0, 6.9, 0]}>
            <boxGeometry args={[6.4, 0.36, 20]} />
            <meshStandardMaterial
              color="#f59e0b"
              emissive="#f59e0b"
              emissiveIntensity={isDuskOrNight ? 1.5 : 0.45}
            />
          </mesh>
          {showLabels && (
            <Html position={[0, 9.4, 0]} center zIndexRange={[10, 0]}>
              <div className="pointer-events-none whitespace-nowrap rounded-full border border-amber-400/50 bg-slate-950/85 px-2.5 py-0.5 text-[10px] font-semibold tracking-wider text-amber-300 backdrop-blur-md">
                SARSAWA TOLL · AMBALA HWY
              </div>
            </Html>
          )}
        </group>
      </group>

      {/* Animated Moving Traffic */}
      <group name="MovingTraffic">
        <instancedMesh ref={trafficBodyRef} args={[undefined, undefined, TRAFFIC_COUNT]} castShadow>
          <boxGeometry args={[1.85, 0.72, 4.2]} />
          <meshStandardMaterial roughness={0.28} metalness={0.55} />
        </instancedMesh>
        <instancedMesh ref={trafficCabinRef} args={[undefined, undefined, TRAFFIC_COUNT]} castShadow>
          <boxGeometry args={[1.55, 0.52, 2.15]} />
          <meshStandardMaterial color="#0f172a" roughness={0.18} metalness={0.68} />
        </instancedMesh>
      </group>

      {/* UV-Aligned On-Ground Plot & Road Number Overlay */}
      {showPlotNumbers && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[bp.cx, 0.34, bp.cz]} renderOrder={5}>
          <planeGeometry args={[bp.w, bp.h]} />
          <meshBasicMaterial map={labelsTex} transparent depthWrite={false} />
        </mesh>
      )}

      {/* UV-Aligned 2D CAD Blueprint Overlay Plane */}
      {blueprintOpacity > 0.01 && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[bp.cx, 0.32, bp.cz]} renderOrder={4}>
          <planeGeometry args={[bp.w, bp.h]} />
          <meshBasicMaterial
            map={blueprintTex}
            transparent
            opacity={blueprintOpacity}
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  );
}
