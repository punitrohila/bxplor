"use client";

import React, { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useLoader } from "@react-three/fiber";
import { Sky } from "@react-three/drei";
import type { BuildAnimClock, MasterplanData, TimeOfDayPreset } from "./types";
import {
  type BuildSchedule,
  getBuildingRiseProgress,
  getRoadDrawProgress,
} from "./buildSequence";
import {
  getAsphaltTextures,
  getMonumentSignTexture,
  getPlazaPaverTextures,
  getSignageTexture,
} from "./textures";

interface Props {
  data: MasterplanData;
  blueprintOpacity: number;
  timeOfDay: TimeOfDayPreset;
  buildClockRef?: React.MutableRefObject<BuildAnimClock>;
  buildSchedule?: BuildSchedule;
}

function makeShapeFromPoly(poly: [number, number][]): THREE.Shape {
  const shape = new THREE.Shape();
  poly.forEach(([x, z], idx) => {
    // Shape is in XY, rotated -PI/2 around X so shape Y maps to -Z
    if (idx === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  });
  shape.closePath();
  return shape;
}

/**
 * Complete site, NH-344 highway, 50' Wide Road, smooth dark asphalt loop with crisp white
 * directional arrows & dual zebra walkways, dark granite SANTOSH COMPLEX monument wall,
 * 4 flanking Date Palms, East pocket garden with jhoola swing & bench, instanced lush
 * forest backdrop, and 1:1 UV-aligned CAD blueprint overlay.
 */
export function SiteAndRoads({
  data,
  blueprintOpacity,
  timeOfDay,
  buildClockRef,
  buildSchedule,
}: Props) {
  const highwaySweepRef = useRef<THREE.Group>(null);
  const sideRoadSweepRef = useRef<THREE.Group>(null);
  const sitePadGroupRef = useRef<THREE.Group>(null);
  const monumentGroupRef = useRef<THREE.Group>(null);
  const eastGardenGroupRef = useRef<THREE.Group>(null);
  const foliageGroupRef = useRef<THREE.Group>(null);
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  const [blueprintTex, settsTex, realGrassTex, gravelTex] = useLoader(THREE.TextureLoader, [
    `${basePath}${data.blueprint.image}`,
    `${basePath}/tex/setts.jpg`,
    `${basePath}/tex/grass.jpg`,
    `${basePath}/tex/gravel.jpg`,
  ]);
  useEffect(() => {
    blueprintTex.colorSpace = THREE.SRGBColorSpace;
    blueprintTex.anisotropy = 4;

    settsTex.colorSpace = THREE.SRGBColorSpace;
    settsTex.wrapS = settsTex.wrapT = THREE.RepeatWrapping;
    settsTex.repeat.set(9, 2.2);
    settsTex.anisotropy = 8;

    realGrassTex.colorSpace = THREE.SRGBColorSpace;
    realGrassTex.wrapS = realGrassTex.wrapT = THREE.RepeatWrapping;
    realGrassTex.repeat.set(85, 85);
    realGrassTex.anisotropy = 8;

    gravelTex.colorSpace = THREE.SRGBColorSpace;
    gravelTex.wrapS = gravelTex.wrapT = THREE.RepeatWrapping;
    gravelTex.repeat.set(24, 2);
    gravelTex.anisotropy = 8;
  }, [blueprintTex, settsTex, realGrassTex, gravelTex]);

  const isEvening = timeOfDay === "twilight" || timeOfDay === "golden";
  const lampEmissive = timeOfDay === "twilight" ? 2.6 : timeOfDay === "golden" ? 1.5 : 0.25;

  // Shared PBR textures
  const paverTex = useMemo(() => getPlazaPaverTextures(), []);
  const asphaltTex = useMemo(() => getAsphaltTextures(), []);
  const monumentTex = useMemo(() => getMonumentSignTexture(), []);
  const inSignTex = useMemo(
    () => getSignageTexture("gate-in", "IN", "ENTRY DRIVE", "#18202c", "#38bdf8"),
    []
  );
  const outSignTex = useMemo(
    () => getSignageTexture("gate-out", "OUT", "EXIT TO NH-344", "#18202c", "#f59e0b"),
    []
  );

  // Site asphalt/paver base slab extruded from exact CAD siteBoundary
  const siteSlabGeo = useMemo(() => {
    const shape = makeShapeFromPoly(data.siteBoundary);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    return geo;
  }, [data.siteBoundary]);

  // Planter island geometries from CAD plantation layer
  const planterGeos = useMemo(() => {
    return data.planters.map((poly) => {
      const shape = makeShapeFromPoly(poly);
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.28, bevelEnabled: false });
      geo.rotateX(-Math.PI / 2);
      return geo;
    });
  }, [data.planters]);

  // NH-344 Highway geometry (straightened ribbon matching CAD polyline)
  const highwayInfo = useMemo(() => {
    const pts = data.nh344Polyline;
    const first = pts[0];
    const last = pts[pts.length - 1];
    const dx = last[0] - first[0];
    const dz = last[1] - first[1];
    const len = Math.hypot(dx, dz) + 180;
    const cx = (first[0] + last[0]) / 2;
    const cz = (first[1] + last[1]) / 2 + 9.5;
    const angle = Math.atan2(dz, dx);
    return { cx, cz, len, angle };
  }, [data.nh344Polyline]);

  // 50' Wide Road geometry along NW boundary
  const sideRoadInfo = useMemo(() => {
    const { start, end, widthM, angleRad } = data.sideRoad50ft;
    const cx = (start[0] + end[0]) / 2;
    const cz = (start[1] + end[1]) / 2;
    const len = Math.hypot(end[0] - start[0], end[1] - start[1]) + 35;
    return { cx, cz, len, widthM, angleRad };
  }, [data.sideRoad50ft]);

  // Front stone-paver parking deck pads (3 clean parking islands matching the render)
  const parkingPads = useMemo(() => {
    const pylonZ = data.landmarks.pylon[1];
    const cx = data.landmarks.centralIsland[0];
    return [
      { pos: [cx - 8, 0.155, pylonZ - 6.5] as [number, number, number], size: [54, 7.6] as [number, number] },
      { pos: [cx - 8, 0.155, pylonZ - 16.5] as [number, number, number], size: [54, 10.5] as [number, number] },
      { pos: [cx - 8, 0.155, pylonZ - 26.5] as [number, number, number], size: [54, 8.2] as [number, number] },
    ];
  }, [data.landmarks]);

  // Directional white road arrows (IN driveway up, courtyard loop, OUT driveway down)
  const roadArrows = useMemo(() => {
    const loop = data.circulationLoop;
    const items: { x: number; z: number; yaw: number }[] = [];
    for (let i = 0; i < loop.length - 1; i++) {
      const [x1, z1] = loop[i];
      const [x2, z2] = loop[i + 1];
      const mx = (x1 + x2) / 2;
      const mz = (z1 + z2) / 2;
      const yaw = Math.atan2(x2 - x1, z2 - z1);
      items.push({ x: mx, z: mz, yaw });
    }
    return items;
  }, [data.circulationLoop]);

  // Dual pedestrian zebra-crossing walkways (from front parking straight to Central Island)
  const zebraStripes = useMemo(() => {
    const cx = data.landmarks.centralIsland[0];
    const pylonZ = data.landmarks.pylon[1];
    const stripes: [number, number][] = [];
    for (const laneX of [cx - 17, cx + 2.5]) {
      for (let z = pylonZ - 31; z <= pylonZ - 9; z += 1.35) {
        stripes.push([laneX, z]);
      }
    }
    return stripes;
  }, [data.landmarks]);

  // Dense Instanced Lush Green Forest Backdrop behind Block A, North Apex, and Block B (210 trees!)
  const forestTrees = useMemo(() => {
    const list: { x: number; z: number; scale: number; tint: number }[] = [];
    // Sample arc behind NW wing (Block A), North Apex, and NE wing (Block B)
    const cx = 0;
    const cz = -22;
    let seed = 42;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    // Behind Block A (NW)
    for (let i = 0; i < 75; i++) {
      const t = i / 74;
      const baseX = -78 + t * 88;
      const baseZ = -2 - t * 68;
      const depth = 16 + rand() * 38;
      const nx = -0.58;
      const nz = -0.81;
      list.push({
        x: baseX + nx * depth + (rand() - 0.5) * 6,
        z: baseZ + nz * depth + (rand() - 0.5) * 6,
        scale: 0.85 + rand() * 0.75,
        tint: rand(),
      });
    }

    // Behind North Apex & Block B (NE)
    for (let i = 0; i < 85; i++) {
      const t = i / 84;
      const baseX = 6 + t * 76;
      const baseZ = -70 + t * 78;
      const depth = 13 + rand() * 38;
      const nx = 0.78;
      const nz = -0.62;
      list.push({
        x: baseX + nx * depth + (rand() - 0.5) * 6,
        z: baseZ + nz * depth + (rand() - 0.5) * 6,
        scale: 0.85 + rand() * 0.78,
        tint: rand(),
      });
    }

    // Far West perimeter trees along 50' road edge
    for (let i = 0; i < 24; i++) {
      const t = i / 23;
      list.push({
        x: -74 - rand() * 14,
        z: 6 + t * 44,
        scale: 0.75 + rand() * 0.55,
        tint: rand(),
      });
    }

    // Additional deep horizon trees north of apex
    for (let i = 0; i < 28; i++) {
      list.push({
        x: cx + (rand() - 0.5) * 190,
        z: cz - 65 - rand() * 42,
        scale: 1.0 + rand() * 0.85,
        tint: rand(),
      });
    }
    return list;
  }, []);

  // 4 Iconic Date Palms flanking the SANTOSH COMPLEX monument wall + 4 accent palms in East pocket garden
  const palmPositions = useMemo(() => {
    const [px, pz] = data.landmarks.pylon;
    const [egX, egZ] = data.landmarks.eastGarden;
    return [
      [px - 15.5, pz - 1.2],
      [px - 10.2, pz - 1.2],
      [px + 10.2, pz - 1.2],
      [px + 15.5, pz - 1.2],
      // East pocket garden palms
      [egX - 7.5, egZ - 5.5],
      [egX + 7.5, egZ - 4.0],
      [egX + 6.5, egZ + 6.5],
      [px - 34, pz - 15.0],
    ] as [number, number][];
  }, [data.landmarks]);

  // Warm plaza & hedge bollard positions
  const bollards = useMemo(() => {
    const [px, pz] = data.landmarks.pylon;
    const list: [number, number][] = [];
    for (let i = -3; i <= 3; i++) {
      list.push([px + i * 7.5, pz - 11.2]);
      list.push([px + i * 7.5, pz - 21.8]);
    }
    // Along monument wall
    list.push([px - 7.4, pz - 0.6], [px + 7.4, pz - 0.6]);
    return list;
  }, [data.landmarks]);

  // InstancedMesh refs for zero-lag forest, palms, bollards, arrows, zebra stripes
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const crownARef = useRef<THREE.InstancedMesh>(null);
  const crownBRef = useRef<THREE.InstancedMesh>(null);
  const palmTrunkRef = useRef<THREE.InstancedMesh>(null);
  const palmCrownRef = useRef<THREE.InstancedMesh>(null);
  const bollardBodyRef = useRef<THREE.InstancedMesh>(null);
  const bollardGlowRef = useRef<THREE.InstancedMesh>(null);
  const zebraRef = useRef<THREE.InstancedMesh>(null);
  const arrowRef = useRef<THREE.InstancedMesh>(null);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tmpColor = useMemo(() => new THREE.Color(), []);

  // Populate static instanced meshes ONCE
  useEffect(() => {
    // Forest trees
    if (trunkRef.current && crownARef.current && crownBRef.current) {
      forestTrees.forEach((t, i) => {
        const s = t.scale;
        dummy.position.set(t.x, 2.2 * s, t.z);
        dummy.rotation.set(0, t.tint * Math.PI * 2, 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        trunkRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, 5.4 * s, t.z);
        dummy.scale.set(s * 1.15, s * 1.05, s * 1.15);
        dummy.updateMatrix();
        crownARef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x + 0.9 * s, 6.8 * s, t.z - 0.7 * s);
        dummy.scale.set(s * 0.88, s * 0.9, s * 0.88);
        dummy.updateMatrix();
        crownBRef.current!.setMatrixAt(i, dummy.matrix);

        // Natural forest foliage variation
        const hue = 0.25 + t.tint * 0.07;
        const sat = 0.42 + t.tint * 0.16;
        const lum = 0.22 + t.tint * 0.12;
        tmpColor.setHSL(hue, sat, lum);
        crownARef.current!.setColorAt(i, tmpColor);
        tmpColor.setHSL(hue + 0.02, sat, lum + 0.06);
        crownBRef.current!.setColorAt(i, tmpColor);
      });
      trunkRef.current.instanceMatrix.needsUpdate = true;
      crownARef.current.instanceMatrix.needsUpdate = true;
      crownBRef.current.instanceMatrix.needsUpdate = true;
      if (crownARef.current.instanceColor) crownARef.current.instanceColor.needsUpdate = true;
      if (crownBRef.current.instanceColor) crownBRef.current.instanceColor.needsUpdate = true;
    }

    // Bollards
    if (bollardBodyRef.current && bollardGlowRef.current) {
      bollards.forEach(([x, z], i) => {
        dummy.position.set(x, 0.55, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bollardBodyRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(x, 0.96, z);
        dummy.updateMatrix();
        bollardGlowRef.current!.setMatrixAt(i, dummy.matrix);
      });
      bollardBodyRef.current.instanceMatrix.needsUpdate = true;
      bollardGlowRef.current.instanceMatrix.needsUpdate = true;
    }

    // Zebra stripes
    if (zebraRef.current) {
      zebraStripes.forEach(([x, z], i) => {
        dummy.position.set(x, 0.17, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        zebraRef.current!.setMatrixAt(i, dummy.matrix);
      });
      zebraRef.current.instanceMatrix.needsUpdate = true;
    }

    // Directional road arrows
    if (arrowRef.current) {
      roadArrows.forEach((a, i) => {
        dummy.position.set(a.x, 0.175, a.z);
        dummy.rotation.set(-Math.PI / 2, 0, a.yaw - Math.PI / 2);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        arrowRef.current!.setMatrixAt(i, dummy.matrix);
      });
      arrowRef.current.instanceMatrix.needsUpdate = true;
    }

    // Initial palm trunks
    if (palmTrunkRef.current) {
      palmPositions.forEach(([x, z], i) => {
        dummy.position.set(x, 3.1, z);
        dummy.rotation.set(0, i * 0.9, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        palmTrunkRef.current!.setMatrixAt(i, dummy.matrix);
      });
      palmTrunkRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [forestTrees, bollards, zebraStripes, roadArrows, palmPositions, dummy, tmpColor]);

  // Subtle wind sway ONLY on the 8 hero Date Palms + Play/Replay road-drawing sweep
  useFrame(({ clock }) => {
    const bc = buildClockRef?.current;
    if (bc && buildSchedule) {
      const road = getRoadDrawProgress(bc);
      if (highwaySweepRef.current) {
        highwaySweepRef.current.visible = road.nh344 > 0.002;
        highwaySweepRef.current.scale.set(Math.max(0.001, road.nh344), 1, 1);
      }
      if (sideRoadSweepRef.current) {
        sideRoadSweepRef.current.visible = road.sideRoad50ft > 0.002;
        sideRoadSweepRef.current.scale.set(Math.max(0.001, road.sideRoad50ft), 1, 1);
      }
      if (sitePadGroupRef.current) {
        sitePadGroupRef.current.visible = road.sitePad > 0.002;
        sitePadGroupRef.current.scale.set(1, Math.max(0.001, road.sitePad), 1);
        sitePadGroupRef.current.position.y = (1 - road.sitePad) * -0.08;
      }
      if (monumentGroupRef.current) {
        const mScale = getBuildingRiseProgress("MONUMENT_SIGN", buildSchedule, bc);
        monumentGroupRef.current.visible = mScale > 0.002;
        monumentGroupRef.current.scale.set(1, Math.max(0.001, mScale), 1);
      }
      if (eastGardenGroupRef.current) {
        const egScale = getBuildingRiseProgress("EAST_GARDEN_PAVILION", buildSchedule, bc);
        eastGardenGroupRef.current.visible = egScale > 0.002;
        eastGardenGroupRef.current.scale.set(1, Math.max(0.001, egScale), 1);
      }
      if (foliageGroupRef.current) {
        foliageGroupRef.current.visible = road.foliage > 0.002;
        foliageGroupRef.current.scale.set(1, Math.max(0.001, road.foliage), 1);
      }
    }

    if (!palmCrownRef.current) return;
    const t = clock.getElapsedTime();
    for (let i = 0; i < palmPositions.length; i++) {
      const [x, z] = palmPositions[i];
      const swayX = Math.sin(t * 1.15 + i * 1.3) * 0.06;
      const swayZ = Math.cos(t * 0.9 + i * 0.8) * 0.05;
      dummy.position.set(x + swayX * 2.5, 6.3, z + swayZ * 2.5);
      dummy.rotation.set(swayZ, i * 0.7, swayX);
      dummy.scale.set(1.25, 0.72, 1.25);
      dummy.updateMatrix();
      palmCrownRef.current.setMatrixAt(i, dummy.matrix);
    }
    palmCrownRef.current.instanceMatrix.needsUpdate = true;
  });

  // Custom 18-Frond Curved Feather 3D Date Palm Crown Geometry (1 draw call, lush tropical silhouette!)
  const palmCrownGeo = useMemo(() => {
    const positions: number[] = [];
    const normals: number[] = [];
    const frondCount = 18;

    for (let f = 0; f < frondCount; f++) {
      const tier = f % 3;
      const ang = (f / frondCount) * Math.PI * 2 + tier * 0.19;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const px = -sa;
      const pz = ca;
      const pitchBoost = tier === 0 ? 0.85 : tier === 1 ? 0.25 : -0.28;
      const segs = 7;
      const len = 3.2 + tier * 0.32;

      for (let s = 0; s < segs; s++) {
        const t0 = s / segs;
        const t1 = (s + 1) / segs;
        const r0 = t0 * len;
        const r1 = t1 * len;
        const y0 = Math.sin(t0 * Math.PI * 0.72) * (1.35 + pitchBoost) - t0 * t0 * 1.35;
        const y1 = Math.sin(t1 * Math.PI * 0.72) * (1.35 + pitchBoost) - t1 * t1 * 1.35;
        const w0 = Math.sin(t0 * Math.PI) * 0.42 + 0.05;
        const w1 = Math.sin(t1 * Math.PI) * 0.42 + 0.02;

        const c0x = ca * r0, c0z = sa * r0;
        const c1x = ca * r1, c1z = sa * r1;

        const pA = [c0x - px * w0, y0, c0z - pz * w0];
        const pB = [c0x + px * w0, y0, c0z + pz * w0];
        const pC = [c1x + px * w1, y1, c1z + pz * w1];
        const pD = [c1x - px * w1, y1, c1z - pz * w1];

        positions.push(...pA, ...pB, ...pC, ...pA, ...pC, ...pD);
        for (let k = 0; k < 6; k++) normals.push(0, 1, 0);
      }
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    g.computeVertexNormals();
    return g;
  }, []);

  // Arrow geometry (extruded flat triangle+stem)
  const arrowGeo = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-1.3, -0.25);
    s.lineTo(0.2, -0.25);
    s.lineTo(0.2, -0.75);
    s.lineTo(1.5, 0);
    s.lineTo(0.2, 0.75);
    s.lineTo(0.2, 0.25);
    s.lineTo(-1.3, 0.25);
    s.closePath();
    return new THREE.ShapeGeometry(s);
  }, []);

  const [pylonX, pylonZ] = data.landmarks.pylon;
  const [inX, inZ] = data.gates.in;
  const [outX, outZ] = data.gates.out;
  const [egX, egZ] = data.landmarks.eastGarden;

  return (
    <group name="SantoshComplexSiteAndRoads">
      {/* Physical Atmospheric Sky (Crisp Clear Daylight / GTA-6 Vice-City Golden Hour!) */}
      {timeOfDay !== "twilight" && timeOfDay !== "night" && (
        <Sky
          distance={4500}
          sunPosition={timeOfDay === "golden" ? [-115, 16, 78] : [85, 130, 95]}
          turbidity={timeOfDay === "golden" ? 4.8 : 0.85}
          rayleigh={timeOfDay === "golden" ? 2.1 : 0.55}
          mieCoefficient={timeOfDay === "golden" ? 0.005 : 0.0008}
          mieDirectionalG={timeOfDay === "golden" ? 0.82 : 0.7}
        />
      )}

      {/* Rich Photographic Grass Terrain */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]} receiveShadow>
        <planeGeometry args={[1200, 1200]} />
        <meshStandardMaterial map={realGrassTex} color="#8ba375" roughness={0.94} />
      </mesh>

      {/* Site Road Loop Slab, Cobblestone Bays, Zebra Walkways & Planters (Phase 1c: 1.0->2.0s) */}
      <group ref={sitePadGroupRef}>
        <mesh geometry={siteSlabGeo} receiveShadow>
          <meshStandardMaterial
            map={asphaltTex.map}
            roughnessMap={asphaltTex.roughnessMap}
            color="#3a4049"
            roughness={0.85}
            metalness={0.08}
          />
        </mesh>

        {/* Real Photographic European Granite Cobblestone Parking Bays (3-Tier Front Plaza) */}
        {parkingPads.map((pad, idx) => (
          <mesh
            key={idx}
            position={pad.pos}
            rotation={[-Math.PI / 2, 0, 0]}
            receiveShadow
          >
            <planeGeometry args={pad.size} />
            <meshStandardMaterial
              map={settsTex}
              bumpMap={paverTex.bumpMap}
              bumpScale={0.05}
              color="#d8dde4"
              roughness={0.82}
            />
          </mesh>
        ))}

        {/* Dual Pedestrian Zebra-Crossing Walkways (InstancedMesh) */}
        <instancedMesh ref={zebraRef} args={[undefined, undefined, zebraStripes.length]}>
          <boxGeometry args={[3.2, 0.03, 0.55]} />
          <meshStandardMaterial color="#f1f5f9" roughness={0.6} />
        </instancedMesh>

        {/* Crisp White Directional Asphalt Loop Arrows (InstancedMesh) */}
        <instancedMesh ref={arrowRef} args={[arrowGeo, undefined, roadArrows.length]}>
          <meshStandardMaterial color="#f8fafc" roughness={0.5} side={THREE.DoubleSide} />
        </instancedMesh>

        {/* CAD Planter & Hedge Islands (drawn with Site Pad after main roads) */}
        {planterGeos.map((geo, i) => (
          <group key={i}>
            <mesh geometry={geo} receiveShadow>
              <meshStandardMaterial color="#3c6b36" roughness={0.9} />
            </mesh>
          </group>
        ))}
      </group>

      {/* NH-344 SARSAWA TOLL PLAZA 4-Lane Divided Highway (Phase 1a: 0.0->1.15s Left-to-Right Sweep) */}
      <group
        position={[highwayInfo.cx, 0.06, highwayInfo.cz]}
        rotation={[0, -highwayInfo.angle, 0]}
      >
        <group ref={highwaySweepRef} position={[-highwayInfo.len / 2, 0, 0]}>
          <group position={[highwayInfo.len / 2, 0, 0]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
              <planeGeometry args={[highwayInfo.len, 18.5]} />
              <meshStandardMaterial
                map={asphaltTex.map}
                roughnessMap={asphaltTex.roughnessMap}
                color="#303640"
                roughness={0.85}
                metalness={0.08}
              />
            </mesh>
            {/* Central Raised Median */}
            <mesh position={[0, 0.16, 0]} receiveShadow>
              <boxGeometry args={[highwayInfo.len, 0.28, 1.3]} />
              <meshStandardMaterial color="#c8c2b6" roughness={0.8} />
            </mesh>
            {/* Photographic Gravel Highway Shoulders */}
            <mesh position={[0, -0.01, -11.4]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
              <planeGeometry args={[highwayInfo.len, 4.4]} />
              <meshStandardMaterial map={gravelTex} color="#9fa39b" roughness={0.94} />
            </mesh>
            <mesh position={[0, -0.01, 11.4]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
              <planeGeometry args={[highwayInfo.len, 4.4]} />
              <meshStandardMaterial map={gravelTex} color="#9fa39b" roughness={0.94} />
            </mesh>
            {/* Crisp Highway Edge Lines */}
            <mesh position={[0, 0.03, -8.5]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[highwayInfo.len, 0.22]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.5} />
            </mesh>
            <mesh position={[0, 0.03, 8.5]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[highwayInfo.len, 0.22]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.5} />
            </mesh>
          </group>
        </group>
      </group>

      {/* 50' WIDE ROAD (Northwest Angled Boundary — Phase 1b: 0.5->1.55s) */}
      <group
        position={[sideRoadInfo.cx, 0.05, sideRoadInfo.cz]}
        rotation={[0, -sideRoadInfo.angleRad, 0]}
      >
        <group ref={sideRoadSweepRef} position={[-sideRoadInfo.len / 2, 0, 0]}>
          <group position={[sideRoadInfo.len / 2, 0, 0]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
              <planeGeometry args={[sideRoadInfo.len, sideRoadInfo.widthM]} />
              <meshStandardMaterial
                map={asphaltTex.map}
                roughnessMap={asphaltTex.roughnessMap}
                color="#3a404a"
                roughness={0.85}
                metalness={0.08}
              />
            </mesh>
            {/* Centerline */}
            <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[sideRoadInfo.len, 0.18]} />
              <meshStandardMaterial color="#e2e8f0" roughness={0.5} />
            </mesh>
          </group>
        </group>
      </group>

      {/* ICONIC FRONT GRANITE MONUMENT WALL & GATES (Rise in building wave) */}
      <group ref={monumentGroupRef}>
      <group position={[pylonX, 0.14, pylonZ + 1.0]}>
        {/* Landscaped flanking planter bed */}
        <mesh position={[0, 0.18, 0]} receiveShadow castShadow>
          <boxGeometry args={[36.0, 0.36, 3.2]} />
          <meshStandardMaterial color="#d8cfc0" roughness={0.78} />
        </mesh>
        <mesh position={[0, 0.38, 0]}>
          <boxGeometry args={[35.2, 0.14, 2.5]} />
          <meshStandardMaterial color="#355e2c" roughness={0.92} />
        </mesh>
        {/* Dark Charcoal Granite Monument Wall */}
        <mesh position={[0, 1.35, 0.2]} castShadow receiveShadow>
          <boxGeometry args={[12.8, 2.1, 0.65]} />
          <meshStandardMaterial color="#23262b" roughness={0.35} metalness={0.25} />
        </mesh>
        {/* Front & Back Illuminated Gold-Serif Inscription Panels */}
        <mesh position={[0, 1.38, 0.54]}>
          <planeGeometry args={[12.2, 1.9]} />
          <meshStandardMaterial
            map={monumentTex}
            emissive="#ffdfa0"
            emissiveMap={monumentTex}
            emissiveIntensity={isEvening ? 0.55 : 0.12}
            roughness={0.3}
          />
        </mesh>
        <mesh position={[0, 1.38, -0.14]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[12.2, 1.9]} />
          <meshStandardMaterial
            map={monumentTex}
            emissive="#ffdfa0"
            emissiveMap={monumentTex}
            emissiveIntensity={isEvening ? 0.45 : 0.1}
            roughness={0.3}
          />
        </mesh>
        {/* Flanking Warm-Lit Classical Stone Piers */}
        {[-6.8, 6.8].map((ox, idx) => (
          <group key={idx} position={[ox, 1.45, 0.2]}>
            <mesh castShadow>
              <boxGeometry args={[0.9, 2.4, 0.9]} />
              <meshStandardMaterial color="#e5dac7" roughness={0.65} />
            </mesh>
            <mesh position={[0, 1.28, 0]}>
              <boxGeometry args={[1.06, 0.18, 1.06]} />
              <meshStandardMaterial color="#c4b296" roughness={0.55} />
            </mesh>
          </group>
        ))}
        {/* Manicured Spherical Boxwood Shrubs along the front bed */}
        {[-13, -8.5, 8.5, 13].map((ox, idx) => (
          <mesh key={idx} position={[ox, 0.78, 0.4]} castShadow>
            <sphereGeometry args={[0.68, 10, 8]} />
            <meshStandardMaterial color="#487c33" roughness={0.85} />
          </mesh>
        ))}
      </group>

      {/* IN & OUT GATE PYLONS (Exact CAD coordinates) */}
      <group position={[inX - 2.2, 0.14, inZ]}>
        <mesh position={[0, 1.8, 0]} castShadow>
          <boxGeometry args={[0.45, 3.6, 1.8]} />
          <meshStandardMaterial color="#1e293b" roughness={0.4} metalness={0.4} />
        </mesh>
        <mesh position={[0.25, 2.6, 0]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[1.65, 0.7]} />
          <meshStandardMaterial
            map={inSignTex}
            emissive="#38bdf8"
            emissiveMap={inSignTex}
            emissiveIntensity={isEvening ? 0.9 : 0.25}
          />
        </mesh>
      </group>
      <group position={[outX + 2.2, 0.14, outZ]}>
        <mesh position={[0, 1.8, 0]} castShadow>
          <boxGeometry args={[0.45, 3.6, 1.8]} />
          <meshStandardMaterial color="#1e293b" roughness={0.4} metalness={0.4} />
        </mesh>
        <mesh position={[-0.25, 2.6, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[1.65, 0.7]} />
          <meshStandardMaterial
            map={outSignTex}
            emissive="#f59e0b"
            emissiveMap={outSignTex}
            emissiveIntensity={isEvening ? 0.9 : 0.25}
          />
        </mesh>
      </group>
      </group>

      {/* EAST POCKET GARDEN (Open Landscaped SE Corner: Grounded Lawn Pad, Jhoola Swing & Bench) */}
      <group ref={eastGardenGroupRef}>
      <group position={[egX, 0.04, egZ]}>
        <mesh position={[0, 0.02, 0]} receiveShadow>
          <boxGeometry args={[18.0, 0.24, 14.0]} />
          <meshStandardMaterial map={realGrassTex} color="#588e3d" roughness={0.92} />
        </mesh>
        {/* Garden Swing (Jhoola) A-Frame */}
        <group position={[0, 0.14, 0]}>
          <mesh position={[-1.4, 1.4, 0]} castShadow>
            <cylinderGeometry args={[0.07, 0.09, 2.8, 8]} />
            <meshStandardMaterial color="#4a3122" roughness={0.7} />
          </mesh>
          <mesh position={[1.4, 1.4, 0]} castShadow>
            <cylinderGeometry args={[0.07, 0.09, 2.8, 8]} />
            <meshStandardMaterial color="#4a3122" roughness={0.7} />
          </mesh>
          <mesh position={[0, 2.75, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.07, 0.07, 3.1, 8]} />
            <meshStandardMaterial color="#4a3122" roughness={0.7} />
          </mesh>
          {/* Swing Seat */}
          <mesh position={[0, 0.78, 0]} castShadow>
            <boxGeometry args={[1.8, 0.12, 0.65]} />
            <meshStandardMaterial color="#9a6439" roughness={0.65} />
          </mesh>
        </group>
        {/* Park Bench */}
        <group position={[3.6, 0.14, 2.0]} rotation={[0, -0.5, 0]}>
          <mesh position={[0, 0.45, 0]} castShadow>
            <boxGeometry args={[2.0, 0.1, 0.6]} />
            <meshStandardMaterial color="#8c5830" roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.82, -0.25]} castShadow>
            <boxGeometry args={[2.0, 0.45, 0.08]} />
            <meshStandardMaterial color="#8c5830" roughness={0.7} />
          </mesh>
        </group>
      </group>
      </group>

      {/* INSTANCED LUSH FOREST BACKDROP + DATE PALMS + BOLLARDS (Bloom softly after wave) */}
      <group ref={foliageGroupRef}>
      <instancedMesh ref={trunkRef} args={[undefined, undefined, forestTrees.length]}>
        <cylinderGeometry args={[0.28, 0.44, 4.4, 6]} />
        <meshStandardMaterial color="#4a3727" roughness={0.92} />
      </instancedMesh>
      <instancedMesh ref={crownARef} args={[undefined, undefined, forestTrees.length]}>
        <icosahedronGeometry args={[3.35, 2]} />
        <meshStandardMaterial roughness={0.88} flatShading />
      </instancedMesh>
      <instancedMesh ref={crownBRef} args={[undefined, undefined, forestTrees.length]}>
        <icosahedronGeometry args={[2.55, 2]} />
        <meshStandardMaterial roughness={0.88} flatShading />
      </instancedMesh>

      {/* INSTANCED HERO DATE PALMS (Real Multi-Frond 3D Crowns — 4 Flanking Monument Wall + Pocket Garden) */}
      <instancedMesh
        ref={palmTrunkRef}
        args={[undefined, undefined, palmPositions.length]}
        castShadow
      >
        <cylinderGeometry args={[0.24, 0.42, 6.2, 8]} />
        <meshStandardMaterial color="#6e533c" roughness={0.9} />
      </instancedMesh>
      <instancedMesh
        ref={palmCrownRef}
        args={[palmCrownGeo, undefined, palmPositions.length]}
        castShadow
      >
        <meshStandardMaterial color="#467c30" roughness={0.78} side={THREE.DoubleSide} />
      </instancedMesh>

      {/* INSTANCED WARM BOLLARD LIGHTS */}
      <instancedMesh ref={bollardBodyRef} args={[undefined, undefined, bollards.length]}>
        <cylinderGeometry args={[0.12, 0.14, 0.85, 8]} />
        <meshStandardMaterial color="#27272a" roughness={0.45} metalness={0.6} />
      </instancedMesh>
      <instancedMesh ref={bollardGlowRef} args={[undefined, undefined, bollards.length]}>
        <cylinderGeometry args={[0.11, 0.11, 0.22, 8]} />
        <meshStandardMaterial
          color="#fef3c7"
          emissive="#fbbf24"
          emissiveIntensity={lampEmissive}
        />
      </instancedMesh>
      </group>

      {/* 1:1 UV-ALIGNED CAD BLUEPRINT OVERLAY PLANE */}
      {blueprintOpacity > 0.01 && (
        <mesh
          position={[data.blueprint.center[0], 0.22, data.blueprint.center[1]]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <planeGeometry args={[data.blueprint.widthM, data.blueprint.heightM]} />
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
