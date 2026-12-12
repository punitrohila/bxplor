"use client";

import React, { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import type { BuildAnimClock, MasterplanData, TimeOfDayPreset } from "./types";
import { type BuildSchedule, getBuildingRiseProgress } from "./buildSequence";
import { getSignageTexture } from "./textures";

interface Props {
  data: MasterplanData;
  timeOfDay: TimeOfDayPreset;
  nightMixRef: React.MutableRefObject<number>;
  buildClockRef?: React.MutableRefObject<BuildAnimClock>;
  buildSchedule?: BuildSchedule;
}

interface WindowSlot {
  unitId: string;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  rotY: number;
  thresh: number;
  color: string;
}

interface WallWasherSlot {
  unitId: string;
  wx: number;
  wy: number;
  wz: number;
  cx: number;
  cz: number;
  px: number;
  pz: number;
  rotY: number;
}

function pointToSegDistXZ(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz;
  if (l2 < 1e-6) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}

// Deterministic pseudo-random helper soSSR & client match identically
function hashRand(seed: number): number {
  const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

const NIGHT_WINDOW_PALETTE = [
  "#fde68a", // warm amber incandescent
  "#ffcf87", // warm golden tungsten
  "#fed7aa", // soft peach lamp
  "#fef3c7", // soft ivory interior
  "#dbeafe", // cool crisp office accent (sparse)
];

function signedAreaXZ(poly: [number, number][]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x0, z0] = poly[i];
    const [x1, z1] = poly[(i + 1) % poly.length];
    s += x0 * z1 - x1 * z0;
  }
  return s * 0.5;
}

/**
 * 60 FPS Night Atmosphere & Dynamic Lighting Engine:
 * - Animated 3.0-second Sky Fade: Pale Blue -> Warm Pink Dusk -> Deep Midnight Blue
 * - 1,400+ Warm Staggered Illuminated Windows in ONE GPU InstancedMesh (few hundred first -> ~1,400+ settled, with adaptive FPS throttling)
 * - 36 Road & Driveway Streetlight Poles with Warm Ground Light Pools
 * - Pulsing Red Aviation Beacons on Top of Tallest Towers (A1, B11, A6, B5) + Soft Center Glow
 * - 5 Bright Animated Digital LED Screens across Flagship Complex Facades
 */
export function NightAtmosphereAndLights({
  data,
  timeOfDay,
  nightMixRef,
  buildClockRef,
  buildSchedule,
}: Props) {
  const { scene } = useThree();
  const isNightTarget = timeOfDay === "night";

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const colObj = useMemo(() => new THREE.Color(), []);

  // Refs for animated night components
  const winInstRef = useRef<THREE.InstancedMesh>(null);
  const poolsInstRef = useRef<THREE.InstancedMesh>(null);
  const washSconceRef = useRef<THREE.InstancedMesh>(null);
  const washConeRef = useRef<THREE.InstancedMesh>(null);
  const washPoolRef = useRef<THREE.InstancedMesh>(null);
  const beaconsGroupRef = useRef<THREE.Group>(null);
  const centerGlowMeshRef = useRef<THREE.Mesh>(null);
  const centerPointRef = useRef<THREE.PointLight>(null);
  const centerGlowMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const screensGroupRef = useRef<THREE.Group>(null);
  const rollingDtRef = useRef(0.016);
  const lastWinRatioRef = useRef(-1);

  // Radial Glow Texture for Streetlight Asphalt Pools, Aviation Beacons & Center Plaza Haze
  const glowTex = useMemo(() => {
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(0.32, "rgba(255,230,170,0.62)");
      g.addColorStop(1, "rgba(255,200,100,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);
  // Shared material singletons (one draw update drives ALL 36 streetlights & 4 beacons at zero cost!)
  const sharedMats = useMemo(() => {
    return {
      poleMat: new THREE.MeshStandardMaterial({ color: "#1f2937", roughness: 0.5, metalness: 0.6 }),
      armMat: new THREE.MeshStandardMaterial({ color: "#334155", roughness: 0.45, metalness: 0.7 }),
      bulbMat: new THREE.MeshStandardMaterial({
        color: "#fef3c7",
        emissive: new THREE.Color("#fbbf24"),
        emissiveIntensity: 0.25,
      }),
      poolMat: new THREE.MeshBasicMaterial({
        map: glowTex ?? undefined,
        color: "#ffd98e",
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      beaconCoreMat: new THREE.MeshBasicMaterial({
        color: new THREE.Color(3.4, 0.25, 0.2),
        toneMapped: false,
        transparent: true,
        opacity: 0,
      }),
      beaconHaloMat: new THREE.MeshBasicMaterial({
        color: "#ff2a2a",
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      washConeMat: new THREE.MeshBasicMaterial({
        color: "#ffcf7d",
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
      washPoolMat: new THREE.MeshBasicMaterial({
        map: glowTex ?? undefined,
        color: "#ffd98e",
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    };
  }, [glowTex]);

  // 1. Custom 3-Second Gradient Sky Dome Shader (Pale Blue -> Pink Dusk -> Deep Midnight Blue)
  const skyUniforms = useMemo(
    () => ({
      uZenith: { value: new THREE.Color("#7dd3fc") },
      uHorizon: { value: new THREE.Color("#e0f2fe") },
    }),
    []
  );

  // Scratch colors for zero-GC 3s sky transition
  const cZenPale = useMemo(() => new THREE.Color("#60a5fa"), []);
  const cHorPale = useMemo(() => new THREE.Color("#dbeafe"), []);
  const cZenPink = useMemo(() => new THREE.Color("#4c1d57"), []);
  const cHorPink = useMemo(() => new THREE.Color("#f472b6"), []);
  const cZenDeep = useMemo(() => new THREE.Color("#030712"), []);
  const cHorDeep = useMemo(() => new THREE.Color("#0f1e3d"), []);
  const tmpFog = useMemo(() => new THREE.Color(), []);

  // 2. Generate ~1,450+ Illuminated Window Panes & Building-Mounted Downward Wall Washers!
  const { windowSlots, washerSlots } = useMemo(() => {
    const slots: WindowSlot[] = [];
    const washers: WallWasherSlot[] = [];
    let seed = 17;

    const isSharedEdge = (
      unit: (typeof data.units)[number],
      midX: number,
      midZ: number,
      useUpper: boolean
    ): boolean => {
      for (const other of data.units) {
        if (other.id === unit.id) continue;
        const oPoly =
          useUpper && other.upperPolygon && other.upperPolygon.length >= 3
            ? other.upperPolygon
            : other.polygon;
        for (let j = 0; j < oPoly.length; j++) {
          const [ox0, oz0] = oPoly[j];
          const [ox1, oz1] = oPoly[(j + 1) % oPoly.length];
          if (Math.hypot(ox1 - ox0, oz1 - oz0) < 0.14) continue;
          if (pointToSegDistXZ(midX, midZ, ox0, oz0, ox1, oz1) < 0.4) return true;
        }
      }
      return false;
    };

    for (const u of data.units) {
      const gfPoly = u.polygon;
      const hasUpper = Boolean(u.upperPolygon && u.upperPolygon.length >= 3);
      const ffPoly = hasUpper && u.upperPolygon ? u.upperPolygon : u.polygon;
      const floorSpecs =
        u.heightM > 10.9
          ? [
              { fy: 2.15, poly: gfPoly, useUpper: false },
              { fy: 6.05, poly: ffPoly, useUpper: hasUpper },
              { fy: 9.20, poly: ffPoly, useUpper: hasUpper },
            ]
          : [
              { fy: 2.15, poly: gfPoly, useUpper: false },
              { fy: 6.75, poly: ffPoly, useUpper: hasUpper },
            ];

      for (const { fy, poly, useUpper } of floorSpecs) {
        if (fy > u.heightM - 0.85) continue;
        const area = signedAreaXZ(poly);
        const ccwSign = area > 0 ? 1 : -1;

        for (let eIdx = 0; eIdx < poly.length; eIdx++) {
          const [x0, z0] = poly[eIdx];
          const [x1, z1] = poly[(eIdx + 1) % poly.length];
          const edgeLen = Math.hypot(x1 - x0, z1 - z0);
          if (edgeLen < 2.2) continue;

          const midX = (x0 + x1) / 2;
          const midZ = (z0 + z1) / 2;
          if (isSharedEdge(u, midX, midZ, useUpper)) continue;

          const dx = (x1 - x0) / edgeLen;
          const dz = (z1 - z0) / edgeLen;
          const nx = ccwSign * dz;
          const nz = -ccwSign * dx;
          const rotY = Math.atan2(nx, nz);

          // Add Wall-Mounted Downward Sconces & Street Light Pools on exterior facade edges (y = 4.35m cornice!)
          if (fy > 4.0 && fy < 7.5 && edgeLen >= 3.2) {
            const wCount = Math.max(1, Math.round(edgeLen / 5.4));
            for (let wi = 0; wi < wCount; wi++) {
              const wf = (wi + 0.5) / wCount;
              const bx = x0 + (x1 - x0) * wf;
              const bz = z0 + (z1 - z0) * wf;
              washers.push({
                unitId: u.id,
                wx: bx + nx * 0.28,
                wy: 4.38,
                wz: bz + nz * 0.28,
                cx: bx + nx * 0.92,
                cz: bz + nz * 0.92,
                px: bx + nx * 1.65,
                pz: bz + nz * 1.65,
                rotY,
              });
            }
          }

          // Place illuminated window panes slightly INSET behind transparent glass & black steel mullions!
          const bays = Math.max(1, Math.round(edgeLen / 2.65));
          for (let b = 0; b < bays; b++) {
            const frac = (b + 0.5) / bays;
            const bx = x0 + (x1 - x0) * frac;
            const bz = z0 + (z1 - z0) * frac;
            for (const paneSubX of [-0.46, 0.46]) {
              for (const paneSubY of [-0.46, 0.46]) {
                seed++;
                const r1 = hashRand(seed);
                const thresh = 0.12 + Math.pow(r1, 1.35) * 0.80;
                const colIdx =
                  hashRand(seed + 1000) > 0.88
                    ? 4
                    : Math.floor(hashRand(seed + 2000) * 4);
                slots.push({
                  unitId: u.id,
                  x: bx + dx * paneSubX - nx * 0.05,
                  y: fy + paneSubY,
                  z: bz + dz * paneSubX - nz * 0.05,
                  w: Math.min(0.76, (edgeLen / bays) * 0.34),
                  h: 0.76,
                  rotY,
                  thresh,
                  color: NIGHT_WINDOW_PALETTE[colIdx],
                });
              }
            }
          }
        }
      }
    }
    return { windowSlots: slots, washerSlots: washers };
  }, [data.units]);

  // Set window instance colors once cleanly
  React.useEffect(() => {
    if (!winInstRef.current) return;
    for (let i = 0; i < windowSlots.length; i++) {
      colObj.set(windowSlots[i].color);
      winInstRef.current.setColorAt(i, colObj);
    }
    if (winInstRef.current.instanceColor) {
      winInstRef.current.instanceColor.needsUpdate = true;
    }
  }, [windowSlots, colObj]);

  // 3. Outer Road Streetlights ONLY on Grass Verges (ZERO poles in driveways, parking or drive-through!)
  const streetLights = useMemo(() => {
    const poles: { x: number; z: number; rotY: number }[] = [];
    // NH-344 Far-South Grass Shoulder (never blocks site IN/OUT gates or front parking plaza)
    const nh = data.nh344Polyline;
    if (nh.length >= 2) {
      const [hx0, hz0] = nh[0];
      const [hx1, hz1] = nh[nh.length - 1];
      const dx = hx1 - hx0;
      const dz = hz1 - hz0;
      const len = Math.hypot(dx, dz) || 1;
      const ux = dx / len;
      const uz = dz / len;
      // Normal pointing South (+Z away from site)
      const nx = -uz;
      const nz = ux;
      const rotToRoad = Math.atan2(-nx, -nz);
      for (let i = 1; i <= 10; i++) {
        const s = (i / 11) * len;
        const bx = hx0 + ux * s;
        const bz = hz0 + uz * s;
        poles.push({ x: bx + nx * 14.2, z: bz + nz * 14.2, rotY: rotToRoad });
      }
    }
    // 50' Wide Side Road Far-NW Grass Verge (away from Block A rear drive-through!)
    const sr = data.sideRoad50ft;
    if (sr?.start && sr?.end) {
      const [sx0, sz0] = sr.start;
      const [sx1, sz1] = sr.end;
      const dx = sx1 - sx0;
      const dz = sz1 - sz0;
      const len = Math.hypot(dx, dz) || 1;
      const ux = dx / len;
      const uz = dz / len;
      const nx = -uz;
      const nz = ux;
      const rotToRoad = Math.atan2(nx, nz);
      for (let i = 1; i <= 6; i++) {
        const s = (i / 7) * len;
        poles.push({ x: sx0 + ux * s - nx * 10.6, z: sz0 + uz * s - nz * 10.6, rotY: rotToRoad });
      }
    }
    return poles;
  }, [data.nh344Polyline, data.sideRoad50ft]);

  const streetPoleRef = useRef<THREE.InstancedMesh>(null);
  const streetArmRef = useRef<THREE.InstancedMesh>(null);
  const streetBulbRef = useRef<THREE.InstancedMesh>(null);

  React.useEffect(() => {
    if (!streetPoleRef.current || !streetArmRef.current || !streetBulbRef.current || !poolsInstRef.current) return;
    streetLights.forEach((sl, i) => {
      const ca = Math.cos(sl.rotY);
      const sa = Math.sin(sl.rotY);
      dummy.position.set(sl.x, 3.26, sl.z);
      dummy.rotation.set(0, sl.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      streetPoleRef.current!.setMatrixAt(i, dummy.matrix);

      dummy.position.set(sl.x + sa * 0.7, 6.48, sl.z + ca * 0.7);
      dummy.updateMatrix();
      streetArmRef.current!.setMatrixAt(i, dummy.matrix);

      dummy.position.set(sl.x + sa * 1.35, 6.38, sl.z + ca * 1.35);
      dummy.updateMatrix();
      streetBulbRef.current!.setMatrixAt(i, dummy.matrix);

      dummy.position.set(sl.x + sa * 1.4, 0.16, sl.z + ca * 1.4);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.updateMatrix();
      poolsInstRef.current!.setMatrixAt(i, dummy.matrix);
    });
    streetPoleRef.current.instanceMatrix.needsUpdate = true;
    streetArmRef.current.instanceMatrix.needsUpdate = true;
    streetBulbRef.current.instanceMatrix.needsUpdate = true;
    poolsInstRef.current.instanceMatrix.needsUpdate = true;
  }, [streetLights, dummy]);

  // Populate Building-Mounted Dropdown Wall Washers & Asphalt Light Cones/Pools
  React.useEffect(() => {
    if (!washSconceRef.current || !washConeRef.current || !washPoolRef.current) return;
    washerSlots.forEach((w, i) => {
      dummy.position.set(w.wx, w.wy, w.wz);
      dummy.rotation.set(0, w.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      washSconceRef.current!.setMatrixAt(i, dummy.matrix);

      // Sloped downward light wash cone from building facade down to street/driveway below
      dummy.position.set(w.cx, 2.25, w.cz);
      dummy.rotation.set(0, w.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      washConeRef.current!.setMatrixAt(i, dummy.matrix);

      dummy.position.set(w.px, 0.16, w.pz);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      washPoolRef.current!.setMatrixAt(i, dummy.matrix);
    });
    washSconceRef.current.instanceMatrix.needsUpdate = true;
    washConeRef.current.instanceMatrix.needsUpdate = true;
    washPoolRef.current.instanceMatrix.needsUpdate = true;
  }, [washerSlots, dummy]);

  // 5. Tallest Tower Red Aviation Beacon Anchors (A1 Dome, B11 Roof, A6 & B5 Peaks)
  const redBeacons = useMemo(() => {
    const a1 = data.units.find((u) => u.id === "A1");
    const b11 = data.units.find((u) => u.id === "B11");
    const a6 = data.colonnades.blockA[5];
    const b5 = data.colonnades.blockB[5];
    const list: [number, number, number][] = [];
    if (a1) list.push([a1.centroid[0], a1.heightM + 5.1, a1.centroid[1]]);
    if (b11) list.push([b11.centroid[0], b11.heightM + 3.85, b11.centroid[1]]);
    if (a6) list.push([a6[0], 14.8, a6[1]]);
    if (b5) list.push([b5[0], 14.8, b5[1]]);
    return list;
  }, [data.units, data.colonnades]);

  // 6. Five Bright Animated Digital LED Screens on Biggest Wing Crown Fascias (Zero D1/Signage Overlap!)
  const screenTextures = useMemo(
    () => [
      getSignageTexture("led-1", "NIK BAKER'S LIVE", "OPEN LATE NIGHT · BLOCK A1", "#0c1830", "#38bdf8", "#fde047"),
      getSignageTexture("led-2", "WEST WING GALLERIA", "SHOPPING PROMENADE · BLOCK A", "#1e1233", "#c084fc", "#ffffff"),
      getSignageTexture("led-3", "DEVYANI PLAZA B11", "LUXURY ANCHOR WING · NH-344", "#062019", "#34d399", "#ffffff"),
      getSignageTexture("led-4", "EAST WING COURTYARD", "BOUTIQUES & DINING · BLOCK B", "#1b1008", "#fb923c", "#fef3c7"),
      getSignageTexture("led-5", "SANTOSH PLAZA HUB", "30 PREMIUM OUTLETS · SARSAWA", "#130f2e", "#38bdf8", "#ffffff"),
    ],
    []
  );

  const screenAnchors = useMemo(() => {
    const pickUpperCourtyardFace = (unitId: string) => {
      const u = data.units.find((x) => x.id === unitId);
      if (!u) return null;
      const poly = u.upperPolygon && u.upperPolygon.length >= 3 ? u.upperPolygon : u.polygon;
      const area = signedAreaXZ(poly);
      const ccw = area > 0 ? 1 : -1;
      let best: { midX: number; midZ: number; nx: number; nz: number; rotY: number; score: number } | null = null;
      for (let i = 0; i < poly.length; i++) {
        const [x0, z0] = poly[i];
        const [x1, z1] = poly[(i + 1) % poly.length];
        const len = Math.hypot(x1 - x0, z1 - z0);
        if (len < 3.0) continue;
        const dx = (x1 - x0) / len;
        const dz = (z1 - z0) / len;
        const nx = ccw * dz;
        const nz = -ccw * dx;
        const midX = (x0 + x1) / 2;
        const midZ = (z0 + z1) / 2;
        // Pick exterior edge facing toward courtyard plaza hub [0, 8]
        const toPlazaX = 0 - midX;
        const toPlazaZ = 8 - midZ;
        const score = nx * toPlazaX + nz * toPlazaZ;
        if (!best || score > best.score) {
          best = { midX, midZ, nx, nz, rotY: Math.atan2(nx, nz), score };
        }
      }
      return best;
    };

    const fA4 = pickUpperCourtyardFace("A4");
    const fA9 = pickUpperCourtyardFace("A9");
    const fB3 = pickUpperCourtyardFace("B3");
    const fB8 = pickUpperCourtyardFace("B8");
    const e2 = data.units.find((u) => u.id === "E2");
    const sa = data.signageAnchors;

    const place = (
      id: string,
      face: ReturnType<typeof pickUpperCourtyardFace>,
      fbPos: [number, number, number],
      fbRot: number,
      tex: THREE.CanvasTexture,
      unitId: string
    ) => ({
      id,
      pos: (face
        ? [face.midX + face.nx * 0.30, 10.85, face.midZ + face.nz * 0.30]
        : fbPos) as [number, number, number],
      rotY: face ? face.rotY : fbRot,
      size: [4.2, 1.05] as [number, number],
      tex,
      unitId,
    });

    return [
      place("scr-a4", fA4, [-32, 10.85, -3], 0.69, screenTextures[0], "A4"),
      place("scr-a9", fA9, [-17, 10.85, -16], 0.69, screenTextures[1], "A9"),
      place("scr-b3", fB3, [10, 10.85, -15], -0.91, screenTextures[2], "B3"),
      place("scr-b8", fB8, [25, 10.85, 2], -0.91, screenTextures[3], "B8"),
      {
        id: "scr-c2",
        pos: [sa.d1to3South.mid[0] - 18.0, 9.58, sa.d1to3South.mid[1] + 0.34] as [number, number, number],
        rotY: 0,
        size: [4.2, 1.15] as [number, number],
        tex: screenTextures[4],
        unitId: e2 ? "C2" : "D1",
      },
    ];
  }, [data.units, data.signageAnchors, screenTextures]);

  // 7. Continuous 60 FPS Frame Loop for 3-Second Sky Fade, Adaptive Window Cascade, Streetlights & Beacons
  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(0.25, rawDelta);
    rollingDtRef.current = rollingDtRef.current * 0.9 + dt * 0.1;

    // 3.0-second transition toward or away from Night!
    const target = isNightTarget ? 1 : 0;
    const rate = 1 / 3.0;
    let p = nightMixRef.current;
    if (Math.abs(target - p) > 0.001) {
      if (target > p) p = Math.min(1, p + dt * rate);
      else p = Math.max(0, p - dt * rate * 1.4);
      nightMixRef.current = p;
    }

    // Keyframe 3-stop sky fade: p=0 Pale Blue -> p=0.45 Pink Dusk -> p=1 Deep Midnight Blue
    if (p > 0.005) {
      if (p < 0.45) {
        const k = p / 0.45;
        skyUniforms.uZenith.value.lerpColors(cZenPale, cZenPink, k);
        skyUniforms.uHorizon.value.lerpColors(cHorPale, cHorPink, k);
      } else {
        const k = (p - 0.45) / 0.55;
        skyUniforms.uZenith.value.lerpColors(cZenPink, cZenDeep, k);
        skyUniforms.uHorizon.value.lerpColors(cHorPink, cHorDeep, k);
      }
      tmpFog.copy(skyUniforms.uHorizon.value).lerp(cZenDeep, 0.25);
      if (scene.fog instanceof THREE.Fog) {
        scene.fog.color.copy(tmpFog);
      }
      if (scene.background instanceof THREE.Color) {
        scene.background.copy(tmpFog);
      }
    }

    // Center Soft Overhead Plaza Glow & Streetlights (completely invisible when not Night -> zero GTAO square patches!)
    const bc = buildClockRef?.current;
    const isWave = Boolean(bc?.active && !bc?.completed);
    const nightVisible = p > 0.02 && !isWave;
    if (washSconceRef.current) {
      washSconceRef.current.visible = !isWave;
    }
    if (centerPointRef.current) {
      centerPointRef.current.intensity = p * 26;
    }
    if (centerGlowMeshRef.current) {
      centerGlowMeshRef.current.visible = nightVisible;
    }
    if (centerGlowMatRef.current) {
      centerGlowMatRef.current.opacity = p * 0.48;
    }
    if (poolsInstRef.current) {
      poolsInstRef.current.visible = nightVisible;
    }
    if (washConeRef.current) {
      washConeRef.current.visible = nightVisible;
    }
    if (washPoolRef.current) {
      washPoolRef.current.visible = nightVisible;
    }
    if (beaconsGroupRef.current) {
      beaconsGroupRef.current.visible = nightVisible;
    }
    sharedMats.poolMat.opacity = p * 0.56;
    sharedMats.washConeMat.opacity = p * 0.075;
    sharedMats.washPoolMat.opacity = p * 0.42;
    sharedMats.bulbMat.emissiveIntensity = p * 3.0 + 0.15;
    if (screensGroupRef.current) {
      screensGroupRef.current.visible = p > 0.12;
    }

    // Red Aviation Beacons Pulse (~1 Hz sine glow)
    const tElapsed = clock.getElapsedTime();
    const pulse = 0.55 + 0.45 * Math.sin(tElapsed * Math.PI * 2.1);
    sharedMats.beaconCoreMat.opacity = p * (0.55 + 0.45 * pulse);
    sharedMats.beaconHaloMat.opacity = p * 0.36 * pulse;

    // Staggered Warm Windows Cascade (Adaptive FPS Safeguard!)
    if (winInstRef.current) {
      const bc = buildClockRef?.current;
      const isWave = Boolean(bc?.active && buildSchedule);
      // Adaptive performance throttle: if rolling FPS dips below ~35fps (dt > 0.028), cap lit window fraction!
      const fpsFactor = rollingDtRef.current > 0.028 ? 0.52 : 1.0;
      const winActive = p > 0.08;
      winInstRef.current.visible = winActive;

      if (winActive && (Math.abs(p - lastWinRatioRef.current) > 0.015 || isWave)) {
        lastWinRatioRef.current = p;
        for (let i = 0; i < windowSlots.length; i++) {
          const s = windowSlots[i];
          const bRise = isWave ? getBuildingRiseProgress(s.unitId, buildSchedule!, bc!) : 1;
          const lit = p >= s.thresh && bRise > 0.85 && (i % 10 < fpsFactor * 10);
          if (!lit) {
            dummy.position.set(0, -100, 0);
            dummy.scale.set(0.001, 0.001, 0.001);
          } else {
            dummy.position.set(s.x, s.y * bRise, s.z);
            dummy.rotation.set(0, s.rotY, 0);
            dummy.scale.set(s.w, s.h, 1);
          }
          dummy.updateMatrix();
          winInstRef.current.setMatrixAt(i, dummy.matrix);
        }
        winInstRef.current.instanceMatrix.needsUpdate = true;
      }
    }
  });

  const lmCenter = data.landmarks.centralIsland;

  return (
    <group name="SantoshNightAtmosphere">
      {/* 1. Animated 3s Sky Gradient Sphere (Active cleanly during Dusk -> Night!) */}
      <mesh visible={isNightTarget || nightMixRef.current > 0.02}>
        <sphereGeometry args={[950, 24, 16]} />
        <shaderMaterial
          side={THREE.BackSide}
          depthWrite={false}
          uniforms={skyUniforms}
          vertexShader={`
            varying float vH;
            void main() {
              vec4 wp = modelMatrix * vec4(position, 1.0);
              vH = clamp(normalize(position).y, 0.0, 1.0);
              gl_Position = projectionMatrix * viewMatrix * wp;
            }
          `}
          fragmentShader={`
            uniform vec3 uZenith;
            uniform vec3 uHorizon;
            varying float vH;
            void main() {
              float t = pow(vH, 0.55);
              gl_FragColor = vec4(mix(uHorizon, uZenith, t), 1.0);
            }
          `}
        />
      </mesh>

      {/* 2. Staggered Warm Glowing Window Panes (Single GPU InstancedMesh, Adaptive Budget) */}
      <instancedMesh
        ref={winInstRef}
        frustumCulled={false}
        args={[undefined, undefined, Math.max(1, windowSlots.length)]}
      >
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial color="#ffecc2" toneMapped={false} side={THREE.DoubleSide} />
      </instancedMesh>

      {/* 3. Road & Courtyard Streetlights (36 Instanced Poles, Arms, Bulbs & Soft Asphalt Pools = 4 Draw Calls!) */}
      <instancedMesh ref={streetPoleRef} frustumCulled={false} args={[undefined, undefined, Math.max(1, streetLights.length)]} material={sharedMats.poleMat}>
        <cylinderGeometry args={[0.07, 0.11, 6.4, 6]} />
      </instancedMesh>
      <instancedMesh ref={streetArmRef} frustumCulled={false} args={[undefined, undefined, Math.max(1, streetLights.length)]} material={sharedMats.armMat}>
        <boxGeometry args={[0.28, 0.1, 1.6]} />
      </instancedMesh>
      <instancedMesh ref={streetBulbRef} frustumCulled={false} args={[undefined, undefined, Math.max(1, streetLights.length)]} material={sharedMats.bulbMat}>
        <sphereGeometry args={[0.18, 8, 6]} />
      </instancedMesh>
      <instancedMesh ref={poolsInstRef} visible={false} frustumCulled={false} args={[undefined, undefined, Math.max(1, streetLights.length)]} material={sharedMats.poolMat}>
        <planeGeometry args={[8.8, 8.8]} />
      </instancedMesh>

      {/* 3b. Building-Mounted Architectural Downlights / Washers Shedding Warm Light Onto Driveways & Streets! */}
      <instancedMesh ref={washSconceRef} frustumCulled={false} args={[undefined, undefined, Math.max(1, washerSlots.length)]} material={sharedMats.bulbMat}>
        <boxGeometry args={[0.38, 0.12, 0.24]} />
      </instancedMesh>
      <instancedMesh ref={washConeRef} visible={false} frustumCulled={false} args={[undefined, undefined, Math.max(1, washerSlots.length)]} material={sharedMats.washConeMat}>
        <coneGeometry args={[1.95, 4.3, 12, 1, true]} />
      </instancedMesh>
      <instancedMesh ref={washPoolRef} visible={false} frustumCulled={false} args={[undefined, undefined, Math.max(1, washerSlots.length)]} material={sharedMats.washPoolMat}>
        <planeGeometry args={[5.6, 5.6]} />
      </instancedMesh>

      {/* 4. Red Pulsing Aviation Warning Beacons on Tallest Towers (Volumetric 3D Halos — zero square sprites!) */}
      <group ref={beaconsGroupRef} visible={false}>
        {redBeacons.map(([bx, by, bz], i) => (
          <group key={`beacon-${i}`} position={[bx, by, bz]}>
            <mesh material={sharedMats.beaconCoreMat}>
              <sphereGeometry args={[0.32, 12, 10]} />
            </mesh>
            <mesh material={sharedMats.beaconHaloMat}>
              <sphereGeometry args={[1.05, 14, 10]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* 5. Soft Warm Glow Over Central Courtyard Plaza */}
      <pointLight
        ref={centerPointRef}
        position={[lmCenter[0], 14, lmCenter[1] + 5]}
        color="#ffbe73"
        intensity={0}
        distance={68}
        decay={1.4}
      />
      {glowTex && (
        <mesh ref={centerGlowMeshRef} visible={false} position={[lmCenter[0], 0.25, lmCenter[1] + 4]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[48, 48]} />
          <meshBasicMaterial
            ref={centerGlowMatRef}
            map={glowTex}
            color="#ffbf69"
            transparent
            opacity={0}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      )}

      {/* 6. Five Bright Digital LED Media Screens on Biggest Complex Buildings */}
      <group ref={screensGroupRef} visible={false}>
        {screenAnchors.map((scr) => (
          <group key={scr.id} position={scr.pos} rotation={[0, scr.rotY, 0]}>
            <mesh>
              <boxGeometry args={[scr.size[0] + 0.16, scr.size[1] + 0.16, 0.14]} />
              <meshStandardMaterial color="#090d16" roughness={0.35} metalness={0.8} />
            </mesh>
            <mesh position={[0, 0, 0.09]}>
              <planeGeometry args={scr.size} />
              <meshStandardMaterial
                map={scr.tex}
                emissive="#ffffff"
                emissiveMap={scr.tex}
                emissiveIntensity={1.65}
                roughness={0.22}
              />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}
