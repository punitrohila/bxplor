"use client";

import React, { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useLoader } from "@react-three/fiber";
import type {
  BuildAnimClock,
  CommercialUnit,
  InteriorViewMode,
  MasterplanData,
  TimeOfDayPreset,
} from "./types";
import { type BuildSchedule, getBuildingRiseProgress } from "./buildSequence";
import { buildUnitHollowBundle } from "./centralHollowGeometry";
import {
  getFlutedWoodTexture,
  getPBRFacadeSet,
  getSignageTexture,
  getStripedAwningTexture,
  getTerracottaTileTexture,
  getTravertineTextures,
  getUnitBadgeTexture,
  type PBRTextureSet,
} from "./textures";

interface Props {
  data: MasterplanData;
  selectedId: string | null;
  hoveredId: string | null;
  onSelectUnit: (unit: CommercialUnit) => void;
  onHoverUnit: (id: string | null) => void;
  showBuildings: boolean;
  showLabels: boolean;
  interiorViewMode: InteriorViewMode;
  timeOfDay: TimeOfDayPreset;
  buildClockRef?: React.MutableRefObject<BuildAnimClock>;
  buildSchedule?: BuildSchedule;
  highlightedUnitIds?: Set<string>;
  nightMixRef?: React.MutableRefObject<number>;
}

function makeShapeFromPoly(poly: [number, number][]): THREE.Shape {
  const shape = new THREE.Shape();
  poly.forEach(([x, z], idx) => {
    if (idx === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  });
  shape.closePath();
  return shape;
}

function createFacadeExtrudeGeometry(poly: [number, number][], height: number): THREE.ExtrudeGeometry {
  const shape = makeShapeFromPoly(poly);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
    UVGenerator: {
      generateTopUV(_geometry, vertices, indexA, indexB, indexC) {
        const ax = vertices[indexA * 3];
        const ay = vertices[indexA * 3 + 1];
        const bx = vertices[indexB * 3];
        const by = vertices[indexB * 3 + 1];
        const cx = vertices[indexC * 3];
        const cy = vertices[indexC * 3 + 1];
        return [
          new THREE.Vector2(ax * 0.05, ay * 0.05),
          new THREE.Vector2(bx * 0.05, by * 0.05),
          new THREE.Vector2(cx * 0.05, cy * 0.05),
        ];
      },
      generateSideWallUV(_geometry, vertices, indexA, indexB, indexC, indexD) {
        const ax = vertices[indexA * 3];
        const ay = vertices[indexA * 3 + 1];
        const az = vertices[indexA * 3 + 2];
        const bx = vertices[indexB * 3];
        const by = vertices[indexB * 3 + 1];
        const bz = vertices[indexB * 3 + 2];
        const cx = vertices[indexC * 3];
        const cy = vertices[indexC * 3 + 1];
        const cz = vertices[indexC * 3 + 2];
        const dx = vertices[indexD * 3];
        const dy = vertices[indexD * 3 + 1];
        const dz = vertices[indexD * 3 + 2];

        const edgeLen = Math.hypot(bx - ax, by - ay);
        const uSpan = Math.max(0.5, Math.round(edgeLen / 5.48) * 0.5);
        const hDiv = height > 0.1 ? height : 1;

        return [
          new THREE.Vector2(0, az / hDiv),
          new THREE.Vector2(uSpan, bz / hDiv),
          new THREE.Vector2(uSpan, cz / hDiv),
          new THREE.Vector2(0, dz / hDiv),
        ];
      },
    },
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createSmoothHippedRoofGeo(poly: [number, number][], roofHeight: number): THREE.BufferGeometry {
  const n = poly.length;
  let cx = 0;
  let cz = 0;
  for (const [x, z] of poly) {
    cx += x;
    cz += z;
  }
  cx /= n;
  cz /= n;

  const ridge: [number, number][] = poly.map(([x, z]) => [
    x + (cx - x) * 0.62,
    z + (cz - z) * 0.62,
  ]);

  const positions: number[] = [];
  const uvs: number[] = [];

  for (let i = 0; i < n; i++) {
    const [x0, z0] = poly[i];
    const [x1, z1] = poly[(i + 1) % n];
    const [rx0, rz0] = ridge[i];
    const [rx1, rz1] = ridge[(i + 1) % n];
    const edgeLen = Math.hypot(x1 - x0, z1 - z0);
    const slopeLen = Math.hypot(rx0 - x0, rz0 - z0, roofHeight);

    positions.push(
      x0, 0, z0,
      x1, 0, z1,
      rx1, roofHeight, rz1,
      x0, 0, z0,
      rx1, roofHeight, rz1,
      rx0, roofHeight, rz0
    );
    const uMax = edgeLen * 0.45;
    const vMax = slopeLen * 0.45;
    uvs.push(0, 0, uMax, 0, uMax * 0.65, vMax, 0, 0, uMax * 0.65, vMax, uMax * 0.35, vMax);
  }

  for (let i = 1; i < n - 1; i++) {
    const [a0, a1] = ridge[0];
    const [b0, b1] = ridge[i];
    const [c0, c1] = ridge[i + 1];
    positions.push(a0, roofHeight, a1, c0, roofHeight, c1, b0, roofHeight, b1);
    uvs.push(0, 0, 0.8, 0.3, 0.3, 0.8);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  return g;
}

function createAgaveClusterGeo(): THREE.BufferGeometry {
  const pos: number[] = [];
  const blades = 10;
  for (let i = 0; i < blades; i++) {
    const ang = (i / blades) * Math.PI * 2;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const px = -sa * 0.14;
    const pz = ca * 0.14;
    const tipR = 0.45 + (i % 2) * 0.16;
    const tipY = 0.65 + (i % 3) * 0.14;
    pos.push(
      ca * 0.08 + px, 0, sa * 0.08 + pz,
      ca * 0.08 - px, 0, sa * 0.08 - pz,
      ca * tipR, tipY, sa * tipR
    );
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * CAD-Verified Neo-Classical Architecture + Perforated Walkable Central Complex +
 * 10-Second Center-to-Edges Construction Wave (Small Buildings -> Tallest Towers A1/B11 Last).
 */
export function ComplexArchitecture({
  data,
  selectedId,
  hoveredId,
  onSelectUnit,
  onHoverUnit,
  showBuildings,
  showLabels,
  interiorViewMode,
  timeOfDay,
  buildClockRef,
  buildSchedule,
  highlightedUnitIds,
  nightMixRef,
}: Props) {
  const isEvening = timeOfDay === "twilight" || timeOfDay === "golden" || timeOfDay === "night";
  const facadeEmissiveIntensity =
    timeOfDay === "night"
      ? 0.0
      : timeOfDay === "twilight"
      ? 0.58
      : timeOfDay === "golden"
      ? 0.18
      : 0.06;
  const signEmissiveIntensity =
    timeOfDay === "night"
      ? 1.48
      : timeOfDay === "twilight"
      ? 1.15
      : timeOfDay === "golden"
      ? 0.42
      : 0.14;

  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  const oakTex = useLoader(THREE.TextureLoader, `${basePath}/tex/oak.jpg`);
  useEffect(() => {
    oakTex.wrapS = THREE.RepeatWrapping;
    oakTex.wrapT = THREE.RepeatWrapping;
    oakTex.colorSpace = THREE.SRGBColorSpace;
    oakTex.repeat.set(0.25, 0.25);
  }, [oakTex]);

  const travertine = useMemo(() => getTravertineTextures(), []);
  const centralPBR = useMemo(() => getPBRFacadeSet("central_cream"), []);
  const redBrickPBR = useMemo(() => getPBRFacadeSet("red_brick"), []);
  const sageGreenPBR = useMemo(() => getPBRFacadeSet("sage_green"), []);
  const blockEPBR = useMemo(() => getPBRFacadeSet("block_e_charcoal"), []);
  const wingCreamPBR = useMemo(() => getPBRFacadeSet("wing_cream"), []);
  const wingPeachPBR = useMemo(() => getPBRFacadeSet("wing_peach"), []);
  const wingSagePBR = useMemo(() => getPBRFacadeSet("wing_sage"), []);
  const recessedShopPBR = useMemo(() => getPBRFacadeSet("recessed_ground"), []);
  const woodTex = useMemo(() => getFlutedWoodTexture(), []);
  const terracottaTex = useMemo(() => getTerracottaTileTexture(), []);
  const stripedAwningTex = useMemo(() => getStripedAwningTexture(), []);

  // Crisp Brand Signage + CAD Elevation "SIGNAGE" Cornice Panels
  const nikSignTex = useMemo(
    () => getSignageTexture("nik-bakers", "NIK BAKER'S", "FLAGSHIP BAKERY & CAFE · A1", "#f3ece0", "#9a2a1e", "#9a2a1e"),
    []
  );
  const bikanerSignTex = useMemo(
    () => getSignageTexture("bikanervala", "BIKANERVALA", "TRADITIONAL INDIAN SWEETS & SNACKS", "#cc1b1b", "#fde047", "#ffffff"),
    []
  );
  const bbqCompanyTex = useMemo(
    () => getSignageTexture("the-bbq-company", "The BBQ Company", "FIRST FLOOR · ABOVE BIKANERVALA", "#121417", "#e5d7be", "#ffffff"),
    []
  );
  const timHortonsTex = useMemo(
    () => getSignageTexture("tim-hortons", "Tim Hortons", "CAFE & BAKERY · C1", "#ede4d4", "#b91c1c", "#b91c1c"),
    []
  );
  const devyaniSignTex = useMemo(
    () => getSignageTexture("devyani-intl", "DEVYANI INTERNATIONAL", "FLAGSHIP ANCHOR · B11", "#1b2419", "#e5c583", "#ffffff"),
    []
  );
  const genericSignageTex = useMemo(
    () => getSignageTexture("generic-signage", "SIGNAGE", "", "#efe6d8", "#b91c1c", "#b91c1c"),
    []
  );

  const materials = useMemo(() => {
    const makePBRFacadeMat = (pbr: PBRTextureSet) =>
      new THREE.MeshStandardMaterial({
        map: pbr.map,
        bumpMap: pbr.bumpMap,
        bumpScale: 0.06,
        roughnessMap: pbr.roughnessMap,
        roughness: 1.0,
        metalness: 0.15,
        emissive: new THREE.Color("#ffdca8"),
        emissiveIntensity: 0.08,
      });

    const roofMat = new THREE.MeshStandardMaterial({ color: "#dad4c9", roughness: 0.85 });
    const facadeMat = makePBRFacadeMat(centralPBR);
    const redBrickMat = makePBRFacadeMat(redBrickPBR);
    const sageGreenMat = makePBRFacadeMat(sageGreenPBR);
    const blockECharcoalMat = makePBRFacadeMat(blockEPBR);
    const wingCreamMat = makePBRFacadeMat(wingCreamPBR);
    const wingPeachMat = makePBRFacadeMat(wingPeachPBR);
    const wingSageMat = makePBRFacadeMat(wingSagePBR);
    const recessedShopMat = makePBRFacadeMat(recessedShopPBR);

    const selectedFacadeMat = new THREE.MeshStandardMaterial({
      map: centralPBR.map,
      color: "#fff4d6",
      emissive: new THREE.Color("#f59e0b"),
      emissiveIntensity: 0.55,
      roughness: 0.35,
    });
    const listingYellowMat = new THREE.MeshStandardMaterial({
      color: "#facc15",
      emissive: new THREE.Color("#eab308"),
      emissiveIntensity: 0.44,
      roughness: 0.34,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    const hoverFacadeMat = new THREE.MeshStandardMaterial({
      map: centralPBR.map,
      color: "#e0f2fe",
      emissive: new THREE.Color("#38bdf8"),
      emissiveIntensity: 0.45,
      roughness: 0.38,
    });
    const limestoneMat = new THREE.MeshStandardMaterial({
      map: travertine.map,
      bumpMap: travertine.bumpMap,
      bumpScale: 0.04,
      color: "#ede4d5",
      roughness: 0.72,
      side: THREE.DoubleSide,
    });
    const centralMasonryCreamMat = new THREE.MeshStandardMaterial({
      map: travertine.map,
      bumpMap: travertine.bumpMap,
      bumpScale: 0.035,
      color: "#eee4d4",
      roughness: 0.74,
      side: THREE.DoubleSide,
    });
    const centralMasonryCharcoalMat = new THREE.MeshStandardMaterial({
      color: "#3f3b37",
      roughness: 0.76,
      side: THREE.DoubleSide,
    });
    const wingMasonryBrickMat = new THREE.MeshStandardMaterial({
      map: travertine.map,
      bumpMap: travertine.bumpMap,
      bumpScale: 0.04,
      color: "#a85241",
      roughness: 0.72,
      side: THREE.DoubleSide,
    });
    const wingMasonryGreenMat = new THREE.MeshStandardMaterial({
      map: travertine.map,
      bumpMap: travertine.bumpMap,
      bumpScale: 0.04,
      color: "#738867",
      roughness: 0.72,
      side: THREE.DoubleSide,
    });
    const wingMasonryPeachMat = new THREE.MeshStandardMaterial({
      map: travertine.map,
      bumpMap: travertine.bumpMap,
      bumpScale: 0.035,
      color: "#e2bfaa",
      roughness: 0.74,
      side: THREE.DoubleSide,
    });
    const wingMasonrySageMat = new THREE.MeshStandardMaterial({
      map: travertine.map,
      bumpMap: travertine.bumpMap,
      bumpScale: 0.035,
      color: "#c6d1bf",
      roughness: 0.74,
      side: THREE.DoubleSide,
    });
    const centralStorefrontGlassMat = new THREE.MeshPhysicalMaterial({
      color: "#152538",
      metalness: 0.12,
      roughness: 0.14,
      transparent: true,
      opacity: 0.34,
      clearcoat: 0.5,
      clearcoatRoughness: 0.15,
      envMapIntensity: 0.9,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const darkMullionMat = new THREE.MeshStandardMaterial({
      color: "#1c2026",
      roughness: 0.38,
      metalness: 0.55,
    });
    const interiorGhostShellMat = new THREE.MeshPhysicalMaterial({
      color: "#e8dfd0",
      transparent: true,
      opacity: 0.22,
      roughness: 0.65,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const invisibleCapMat = new THREE.MeshBasicMaterial({ visible: false });
    const sageCrownMat = new THREE.MeshStandardMaterial({ color: "#728561", roughness: 0.72 });
    const mintAwningMat = new THREE.MeshStandardMaterial({ map: stripedAwningTex, roughness: 0.75 });
    const corniceMat = new THREE.MeshStandardMaterial({ color: "#e4d9c7", roughness: 0.62 });
    const copperMat = new THREE.MeshPhysicalMaterial({
      color: "#b9643a",
      metalness: 0.88,
      roughness: 0.18,
      clearcoat: 0.6,
      envMapIntensity: 2.2,
    });
    const slateRoofMat = new THREE.MeshStandardMaterial({ color: "#28303b", roughness: 0.68, metalness: 0.18 });
    const terracottaMat = new THREE.MeshStandardMaterial({
      map: terracottaTex,
      roughness: 0.64,
      side: THREE.DoubleSide,
    });
    const woodSoffitMat = new THREE.MeshStandardMaterial({
      map: oakTex,
      bumpMap: woodTex,
      bumpScale: 0.04,
      color: "#b98a60",
      roughness: 0.62,
    });
    const oculusGlassMat = new THREE.MeshPhysicalMaterial({
      color: "#09111f",
      metalness: 0.25,
      roughness: 0.22,
      clearcoat: 0.3,
      envMapIntensity: 0.6,
    });

    return {
      roofMat,
      facadeMat,
      redBrickMat,
      sageGreenMat,
      blockECharcoalMat,
      wingCreamMat,
      wingPeachMat,
      wingSageMat,
      recessedShopMat,
      selectedFacadeMat,
      listingYellowMat,
      hoverFacadeMat,
      limestoneMat,
      centralMasonryCreamMat,
      centralMasonryCharcoalMat,
      wingMasonryBrickMat,
      wingMasonryGreenMat,
      wingMasonryPeachMat,
      wingMasonrySageMat,
      centralStorefrontGlassMat,
      darkMullionMat,
      interiorGhostShellMat,
      invisibleCapMat,
      sageCrownMat,
      mintAwningMat,
      corniceMat,
      copperMat,
      slateRoofMat,
      terracottaMat,
      woodSoffitMat,
      oculusGlassMat,
    };
  }, [
    centralPBR,
    redBrickPBR,
    sageGreenPBR,
    blockEPBR,
    wingCreamPBR,
    wingPeachPBR,
    wingSagePBR,
    recessedShopPBR,
    travertine,
    stripedAwningTex,
    terracottaTex,
    woodTex,
    oakTex,
  ]);

  useEffect(() => {
    materials.facadeMat.emissiveIntensity = facadeEmissiveIntensity;
    materials.redBrickMat.emissiveIntensity = facadeEmissiveIntensity;
    materials.sageGreenMat.emissiveIntensity = facadeEmissiveIntensity;
    materials.blockECharcoalMat.emissiveIntensity = facadeEmissiveIntensity * 1.1;
    materials.wingCreamMat.emissiveIntensity = facadeEmissiveIntensity;
    materials.wingPeachMat.emissiveIntensity = facadeEmissiveIntensity;
    materials.wingSageMat.emissiveIntensity = facadeEmissiveIntensity;
    materials.recessedShopMat.emissiveIntensity = facadeEmissiveIntensity * 1.25;
  }, [materials, facadeEmissiveIntensity]);

  const centralUnitsList = useMemo(
    () => data.units.filter((u) => u.block === "C" || u.block === "D" || u.block === "E"),
    [data.units]
  );

  const blockAUnitsList = useMemo(() => data.units.filter((u) => u.block === "A"), [data.units]);
  const blockBUnitsList = useMemo(() => data.units.filter((u) => u.block === "B"), [data.units]);

  // Per-unit hollow glazed geometries across ALL 30 units (Block A, B, C, D, E front & back elevations!)
  const unitGeometries = useMemo(() => {
    const makeRoofSlice = (poly: [number, number][], thickness: number) => {
      const s = makeShapeFromPoly(poly);
      const g = new THREE.ExtrudeGeometry(s, { depth: thickness, bevelEnabled: false });
      g.rotateX(-Math.PI / 2);
      return g;
    };

    return data.units.map((u) => {
      const isCentral = u.block === "C" || u.block === "D" || u.block === "E";
      const peers =
        u.block === "A" ? blockAUnitsList : u.block === "B" ? blockBUnitsList : centralUnitsList;
      const hollowBundle = buildUnitHollowBundle(u, peers);
      const capPoly = u.upperPolygon && u.upperPolygon.length >= 3 ? u.upperPolygon : u.polygon;
      const roofCapGeo = makeRoofSlice(capPoly, 0.42);
      const beltCapGeo =
        u.block === "A" || u.block === "B" ? makeRoofSlice(capPoly, 0.24) : null;

      return {
        unit: u,
        isCentral,
        hasIntegratedCorridor: Boolean(!isCentral && u.upperPolygon && u.upperPolygon.length >= 3),
        groundGeo: null as THREE.BufferGeometry | null,
        upperGeo: null as THREE.BufferGeometry | null,
        hollowBundle,
        roofCapGeo,
        beltCapGeo,
      };
    });
  }, [data.units, centralUnitsList, blockAUnitsList, blockBUnitsList]);

  const b11Unit = useMemo(() => data.units.find((u) => u.id === "B11"), [data.units]);
  const a1Unit = useMemo(() => data.units.find((u) => u.id === "A1"), [data.units]);
  const b11Roofs = useMemo(() => {
    if (!b11Unit) return null;
    const s = makeShapeFromPoly(b11Unit.polygon);
    const eave = new THREE.ExtrudeGeometry(s, { depth: 0.28, bevelEnabled: false });
    eave.rotateX(-Math.PI / 2);
    return {
      eave,
      hipped: createSmoothHippedRoofGeo(b11Unit.polygon, 3.2),
    };
  }, [b11Unit]);

  const coreGeometries = useMemo(() => {
    return data.coreBlocks.map((cb) => {
      if (cb.kind === "corridor") {
        const s = makeShapeFromPoly(cb.polygon);
        const floorGeo = new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: false });
        floorGeo.rotateX(-Math.PI / 2);
        const soffitGeo = new THREE.ExtrudeGeometry(s, { depth: 0.18, bevelEnabled: false });
        soffitGeo.rotateX(-Math.PI / 2);
        return { cb, floorGeo, soffitGeo, bodyGeo: null, yBase: 0.14 };
      }
      if (cb.kind === "apex_upper") {
        return {
          cb,
          floorGeo: null,
          soffitGeo: null,
          bodyGeo: createFacadeExtrudeGeometry(cb.polygon, 6.72),
          yBase: 4.48,
        };
      }
      return {
        cb,
        floorGeo: null,
        soffitGeo: null,
        bodyGeo: createFacadeExtrudeGeometry(cb.polygon, cb.heightM),
        yBase: 0.14,
      };
    });
  }, [data.coreBlocks]);

  // Nearest wing unit for each corridor column so corridor colonnade rises seamlessly with adjacent shops!
  const nearestWingUnitId = useMemo(() => {
    const wings = data.units.filter((u) => u.block === "A" || u.block === "B");
    return (x: number, z: number): string => {
      let bestId = "FOYER_CORRIDORS";
      let bestD = Infinity;
      for (const w of wings) {
        const d = Math.hypot(w.centroid[0] - x, w.centroid[1] - z);
        if (d < bestD) {
          bestD = d;
          bestId = w.id;
        }
      }
      return bestId;
    };
  }, [data.units]);

  const allColumns = useMemo(
    () =>
      [...data.colonnades.blockA, ...data.colonnades.blockB].map(([x, z]) => ({
        x,
        z,
        unitId: nearestWingUnitId(x, z),
      })),
    [data.colonnades, nearestWingUnitId]
  );

  const archSpandrelGeo = useMemo(() => {
    const halfW = 2.75;
    const archH = 1.95;
    const archR = 2.15;
    const s = new THREE.Shape();
    s.moveTo(-halfW, archH);
    s.lineTo(-halfW, 0);
    s.lineTo(-archR, 0);
    s.absarc(0, -0.32, archR, Math.PI - 0.15, 0.15, true);
    s.lineTo(halfW, 0);
    s.lineTo(halfW, archH);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.48, bevelEnabled: false });
    g.translate(0, 0, -0.24);
    g.computeVertexNormals();
    return g;
  }, []);

  const agaveGeo = useMemo(() => createAgaveClusterGeo(), []);

  const archBays = useMemo(() => {
    const bays: { x: number; z: number; rotY: number; scaleX: number; unitId: string }[] = [];
    for (const wing of [data.colonnades.blockA, data.colonnades.blockB]) {
      for (let i = 0; i < wing.length - 1; i++) {
        const [x1, z1] = wing[i];
        const [x2, z2] = wing[i + 1];
        const dx = x2 - x1;
        const dz = z2 - z1;
        const mx = (x1 + x2) / 2;
        const mz = (z1 + z2) / 2;
        bays.push({
          x: mx,
          z: mz,
          rotY: -Math.atan2(dz, dx),
          scaleX: Math.hypot(dx, dz) / 5.5,
          unitId: nearestWingUnitId(mx, mz),
        });
      }
    }
    return bays;
  }, [data.colonnades, nearestWingUnitId]);

  // Integral structural pilasters are now cleanly unified inside buildUnitHollowBundle for ALL blocks A-E!
  const pilasterSlots = useMemo(
    () => [] as { x: number; y: number; z: number; h: number; rotY: number; isDark: boolean; unitId: string }[],
    []
  );

  const creamPilasters = useMemo(() => pilasterSlots.filter((p) => !p.isDark), [pilasterSlots]);
  const darkPilasters = useMemo(() => pilasterSlots.filter((p) => p.isDark), [pilasterSlots]);

  const pottedPlanters = useMemo(() => {
    const cUnits = data.units.filter((u) => u.block === "C" || u.block === "D");
    const southZ = data.signageAnchors.c2to5South.mid[1];
    return cUnits.map((u) => ({ x: u.centroid[0], z: southZ + 0.95, unitId: u.id }));
  }, [data.units, data.signageAnchors]);

  // Refs for GPU Animation Wave
  const unitGroupRefs = useRef<Record<string, THREE.Group | null>>({});
  const coreGroupRefs = useRef<Record<string, THREE.Group | null>>({});
  const colShaftRef = useRef<THREE.InstancedMesh>(null);
  const colCapRef = useRef<THREE.InstancedMesh>(null);
  const archRef = useRef<THREE.InstancedMesh>(null);
  const downlightRef = useRef<THREE.InstancedMesh>(null);
  const creamPilasterRef = useRef<THREE.InstancedMesh>(null);
  const darkPilasterRef = useRef<THREE.InstancedMesh>(null);
  const pottedPlanterRef = useRef<THREE.InstancedMesh>(null);
  const pottedAgaveRef = useRef<THREE.InstancedMesh>(null);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const wasActiveRef = useRef<boolean | null>(null);
  const lastNightMixRef = useRef<number>(-1);
  const colorTmpDay = useMemo(() => new THREE.Color(), []);
  const colorTmpNight = useMemo(() => new THREE.Color(), []);

  // Sync static instances cleanly on mount / prop change AND dynamically during Play/Replay wave!
  const applyInstanceWave = React.useCallback(
    (bc: BuildAnimClock | undefined) => {
      const bs = buildSchedule;
      const isWave = Boolean(bc?.active && bs);

      if (colShaftRef.current && colCapRef.current && downlightRef.current) {
        allColumns.forEach(({ x, z, unitId }, i) => {
          const p = isWave ? getBuildingRiseProgress(unitId, bs!, bc!) : 1;
          if (p <= 0.002) {
            dummy.position.set(0, -50, 0);
            dummy.scale.set(0.001, 0.001, 0.001);
            dummy.updateMatrix();
            colShaftRef.current!.setMatrixAt(i, dummy.matrix);
            colCapRef.current!.setMatrixAt(i, dummy.matrix);
            downlightRef.current!.setMatrixAt(i, dummy.matrix);
            return;
          }
          dummy.rotation.set(0, 0, 0);
          dummy.position.set(x, 2.35 * p, z);
          dummy.scale.set(1, p, 1);
          dummy.updateMatrix();
          colShaftRef.current!.setMatrixAt(i, dummy.matrix);

          dummy.position.set(x, 4.44 * p, z);
          dummy.updateMatrix();
          colCapRef.current!.setMatrixAt(i, dummy.matrix);

          dummy.position.set(x, 4.26 * p, z);
          dummy.updateMatrix();
          downlightRef.current!.setMatrixAt(i, dummy.matrix);
        });
        colShaftRef.current.instanceMatrix.needsUpdate = true;
        colCapRef.current.instanceMatrix.needsUpdate = true;
        downlightRef.current.instanceMatrix.needsUpdate = true;
      }

      if (archRef.current) {
        archBays.forEach((b, i) => {
          const p = isWave ? getBuildingRiseProgress(b.unitId, bs!, bc!) : 1;
          if (p <= 0.002) {
            dummy.position.set(0, -50, 0);
            dummy.scale.set(0.001, 0.001, 0.001);
          } else {
            dummy.position.set(b.x, 2.55 * p, b.z);
            dummy.rotation.set(0, b.rotY, 0);
            dummy.scale.set(b.scaleX, p, 1);
          }
          dummy.updateMatrix();
          archRef.current!.setMatrixAt(i, dummy.matrix);
        });
        archRef.current.instanceMatrix.needsUpdate = true;
      }

      if (pottedPlanterRef.current && pottedAgaveRef.current) {
        pottedPlanters.forEach(({ x, z, unitId }, i) => {
          const p = isWave ? getBuildingRiseProgress(unitId, bs!, bc!) : 1;
          if (p <= 0.002) {
            dummy.position.set(0, -50, 0);
            dummy.scale.set(0.001, 0.001, 0.001);
            dummy.updateMatrix();
            pottedPlanterRef.current!.setMatrixAt(i, dummy.matrix);
            pottedAgaveRef.current!.setMatrixAt(i, dummy.matrix);
          } else {
            dummy.position.set(x, 0.45 * p, z);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1, p, 1);
            dummy.updateMatrix();
            pottedPlanterRef.current!.setMatrixAt(i, dummy.matrix);

            dummy.position.set(x, 0.72 * p, z);
            dummy.rotation.set(0, i * 0.7, 0);
            dummy.scale.set(1, p, 1);
            dummy.updateMatrix();
            pottedAgaveRef.current!.setMatrixAt(i, dummy.matrix);
          }
        });
        pottedPlanterRef.current.instanceMatrix.needsUpdate = true;
        pottedAgaveRef.current.instanceMatrix.needsUpdate = true;
      }

      if (creamPilasterRef.current) {
        creamPilasters.forEach((slot, i) => {
          const p = isWave ? getBuildingRiseProgress(slot.unitId, bs!, bc!) : 1;
          if (p <= 0.002) {
            dummy.position.set(0, -50, 0);
            dummy.scale.set(0.001, 0.001, 0.001);
          } else {
            dummy.position.set(slot.x, slot.y * p, slot.z);
            dummy.rotation.set(0, slot.rotY, 0);
            dummy.scale.set(1, slot.h * p, 1);
          }
          dummy.updateMatrix();
          creamPilasterRef.current!.setMatrixAt(i, dummy.matrix);
        });
        creamPilasterRef.current.instanceMatrix.needsUpdate = true;
      }

      if (darkPilasterRef.current) {
        darkPilasters.forEach((slot, i) => {
          const p = isWave ? getBuildingRiseProgress(slot.unitId, bs!, bc!) : 1;
          if (p <= 0.002) {
            dummy.position.set(0, -50, 0);
            dummy.scale.set(0.001, 0.001, 0.001);
          } else {
            dummy.position.set(slot.x, slot.y * p, slot.z);
            dummy.rotation.set(0, slot.rotY, 0);
            dummy.scale.set(1, slot.h * p, 1);
          }
          dummy.updateMatrix();
          darkPilasterRef.current!.setMatrixAt(i, dummy.matrix);
        });
        darkPilasterRef.current.instanceMatrix.needsUpdate = true;
      }
    },
    [allColumns, archBays, pottedPlanters, creamPilasters, darkPilasters, dummy, buildSchedule]
  );

  useEffect(() => {
    if (showBuildings) {
      applyInstanceWave(buildClockRef?.current);
    }
  }, [applyInstanceWave, showBuildings, buildClockRef]);

  useFrame(() => {
    // 1. Dynamic 3s Night Darkening on Building Envelopes (runs only when nightMix changes)
    const targetNm = THREE.MathUtils.clamp(
      nightMixRef?.current ?? (timeOfDay === "night" ? 1 : 0),
      0,
      1
    );
    if (Math.abs(targetNm - lastNightMixRef.current) > 0.002) {
      lastNightMixRef.current = targetNm;
      const lerpTint = (mat: THREE.MeshStandardMaterial, dayHex: string, nightHex: string) => {
        colorTmpDay.set(dayHex);
        colorTmpNight.set(nightHex);
        mat.color.copy(colorTmpDay).lerp(colorTmpNight, targetNm);
      };
      lerpTint(materials.facadeMat, "#ffffff", "#252c3f");
      lerpTint(materials.redBrickMat, "#ffffff", "#3a272b");
      lerpTint(materials.sageGreenMat, "#ffffff", "#28322c");
      lerpTint(materials.blockECharcoalMat, "#ffffff", "#1d222f");
      lerpTint(materials.wingCreamMat, "#ffffff", "#2b3246");
      lerpTint(materials.wingPeachMat, "#ffffff", "#382c32");
      lerpTint(materials.wingSageMat, "#ffffff", "#26332e");
      lerpTint(materials.recessedShopMat, "#ffffff", "#2e3549");
      lerpTint(materials.centralMasonryCreamMat, "#eee4d4", "#283044");
      lerpTint(materials.centralMasonryCharcoalMat, "#3f3b37", "#181d2a");
      lerpTint(materials.wingMasonryBrickMat, "#a85241", "#3a2528");
      lerpTint(materials.wingMasonryGreenMat, "#738867", "#232e27");
      lerpTint(materials.wingMasonryPeachMat, "#e2bfaa", "#362a2e");
      lerpTint(materials.wingMasonrySageMat, "#c6d1bf", "#25302c");
      lerpTint(materials.corniceMat, "#e4d9c7", "#232a3b");
      lerpTint(materials.roofMat, "#dad4c9", "#181f2e");
      lerpTint(materials.limestoneMat, "#ede4d5", "#2c3448");
      lerpTint(materials.sageCrownMat, "#728561", "#202b24");
    }

    if (!showBuildings) return;
    const bc = buildClockRef?.current;
    const bs = buildSchedule;
    const active = Boolean(bc?.active && bs);

    // Avoid wasting CPU when animation is settled/idle
    if (!active && wasActiveRef.current === false) return;
    wasActiveRef.current = active;

    for (const u of data.units) {
      const grp = unitGroupRefs.current[u.id];
      if (!grp) continue;
      const p = active ? getBuildingRiseProgress(u.id, bs!, bc!) : 1;
      grp.visible = p > 0.002;
      grp.scale.set(1, Math.max(0.001, p), 1);
    }
    for (const cb of data.coreBlocks) {
      const grp = coreGroupRefs.current[cb.id];
      if (!grp) continue;
      const p = active ? getBuildingRiseProgress(cb.id, bs!, bc!) : 1;
      grp.visible = p > 0.002;
      grp.scale.set(1, Math.max(0.001, p), 1);
    }

    applyInstanceWave(bc);
  });

  const a6Col = data.colonnades.blockA[5];
  const b5Col = data.colonnades.blockB[5];
  const sa = data.signageAnchors;

  const unitBadges = useMemo(
    () => data.units.map((u) => ({ unit: u, tex: getUnitBadgeTexture(u.id, u.isAnchor) })),
    [data.units]
  );

  const { pedimentTympanumGeo, pedimentCopingGeo } = useMemo(() => {
    const tympShape = new THREE.Shape();
    tympShape.moveTo(-5.8, 0);
    tympShape.lineTo(5.8, 0);
    tympShape.lineTo(0, 2.25);
    tympShape.closePath();
    const tympGeo = new THREE.ExtrudeGeometry(tympShape, { depth: 2.0, bevelEnabled: false });
    tympGeo.translate(0, 0, -2.0);
    tympGeo.computeVertexNormals();

    const trimShape = new THREE.Shape();
    trimShape.moveTo(-6.35, -0.05);
    trimShape.lineTo(0, 2.65);
    trimShape.lineTo(6.35, -0.05);
    trimShape.lineTo(5.85, -0.18);
    trimShape.lineTo(0, 2.28);
    trimShape.lineTo(-5.85, -0.18);
    trimShape.closePath();
    const trimGeo = new THREE.ExtrudeGeometry(trimShape, { depth: 2.24, bevelEnabled: false });
    trimGeo.translate(0, 0, -2.08);
    trimGeo.computeVertexNormals();

    return { pedimentTympanumGeo: tympGeo, pedimentCopingGeo: trimGeo };
  }, []);

  const renderPedimentCrown = (pos: [number, number, number], rotY: number) => (
    <group position={pos} rotation={[0, rotY, 0]}>
      <mesh position={[0, 1.0, -1.0]} castShadow material={materials.sageCrownMat}>
        <boxGeometry args={[11.4, 2.0, 2.0]} />
      </mesh>
      <mesh position={[0, 2.1, -0.96]} material={materials.corniceMat}>
        <boxGeometry args={[12.4, 0.24, 2.22]} />
      </mesh>
      <mesh position={[0, 2.22, 0]} castShadow material={materials.sageCrownMat} geometry={pedimentTympanumGeo} />
      <mesh position={[0, 2.22, 0]} castShadow material={materials.corniceMat} geometry={pedimentCopingGeo} />
      {[-4.6, 4.6].map((sx, idx) => (
        <mesh key={idx} position={[sx, 0.9, -0.9]} material={materials.corniceMat}>
          <boxGeometry args={[0.42, 1.85, 2.14]} />
        </mesh>
      ))}
      <mesh position={[0, 1.05, 0.04]} rotation={[Math.PI / 2, 0, 0]} material={materials.corniceMat}>
        <cylinderGeometry args={[0.78, 0.78, 0.16, 20]} />
      </mesh>
      <mesh position={[0, 1.05, 0.08]} rotation={[Math.PI / 2, 0, 0]} material={materials.oculusGlassMat}>
        <cylinderGeometry args={[0.62, 0.62, 0.14, 20]} />
      </mesh>
    </group>
  );

  const hideRoofsForCutaway = interiorViewMode === "cutaway";
  const ghostWings = interiorViewMode !== "exterior";

  return (
    <group name="SantoshComplexArchitecture">
      {/* ALL 30 ARCHITECTURAL UNITS (Block A/B Wings + Perforated Hollow Walkable Central Complex) */}
      {showBuildings &&
        unitGeometries.map(
          ({ unit, isCentral, hasIntegratedCorridor, groundGeo, upperGeo, hollowBundle, roofCapGeo, beltCapGeo }) => {
            const isSel = selectedId === unit.id;
            const isListed = Boolean(highlightedUnitIds?.has(unit.id));
            const isHov = hoveredId === unit.id;

            let baseWallMat = materials.centralMasonryCreamMat;
            if (unit.id === "A1") {
              baseWallMat = materials.wingMasonryBrickMat;
            } else if (unit.id === "B11") {
              baseWallMat = materials.wingMasonryGreenMat;
            } else if (unit.block === "E") {
              baseWallMat = materials.centralMasonryCharcoalMat;
            } else if (unit.id === "A5" || unit.id === "A8" || unit.id === "B4" || unit.id === "B7") {
              baseWallMat = materials.wingMasonryPeachMat;
            } else if (unit.id === "A6" || unit.id === "A7" || unit.id === "B5" || unit.id === "B6") {
              baseWallMat = materials.wingMasonrySageMat;
            }

            const wallMat = isSel
              ? materials.selectedFacadeMat
              : isListed
              ? materials.listingYellowMat
              : isHov
              ? materials.hoverFacadeMat
              : ghostWings
              ? materials.interiorGhostShellMat
              : baseWallMat;

            const clickHandlers = {
              onClick: (e: { stopPropagation: () => void }) => {
                e.stopPropagation();
                onSelectUnit(unit);
              },
              onPointerOver: (e: { stopPropagation: () => void }) => {
                e.stopPropagation();
                onHoverUnit(unit.id);
                document.body.style.cursor = "pointer";
              },
              onPointerOut: () => {
                onHoverUnit(null);
                document.body.style.cursor = "auto";
              },
            };

            return (
              <group
                key={unit.id}
                ref={(el) => {
                  unitGroupRefs.current[unit.id] = el;
                }}
              >
                {/* 1. Hollow Perforated Architectural Bays across ALL Blocks A, B, C, D & E (Front, Side & Back Glass + Arches!) */}
                {hollowBundle ? (
                  <group position={[0, 0.14, 0]} {...clickHandlers}>
                    <mesh
                      geometry={hollowBundle.masonryGeo}
                      material={wallMat}
                      castShadow={!ghostWings}
                      receiveShadow
                    />
                    <mesh
                      geometry={hollowBundle.glassGeo}
                      material={materials.centralStorefrontGlassMat}
                    />
                    <mesh
                      geometry={hollowBundle.mullionGeo}
                      material={materials.darkMullionMat}
                    />
                    <mesh
                      geometry={hollowBundle.signTrimGeo}
                      material={ghostWings ? materials.interiorGhostShellMat : materials.corniceMat}
                      castShadow={!ghostWings}
                    />
                  </group>
                ) : hasIntegratedCorridor && groundGeo && upperGeo ? (
                  <>
                    <mesh
                      geometry={groundGeo}
                      material={[
                        hideRoofsForCutaway
                          ? materials.invisibleCapMat
                          : ghostWings
                          ? materials.interiorGhostShellMat
                          : isListed
                          ? materials.listingYellowMat
                          : materials.roofMat,
                        isSel
                          ? materials.selectedFacadeMat
                          : isListed
                          ? materials.listingYellowMat
                          : ghostWings
                          ? materials.interiorGhostShellMat
                          : materials.recessedShopMat,
                      ]}
                      position={[0, 0.18, 0]}
                      castShadow={!ghostWings}
                      receiveShadow
                      {...clickHandlers}
                    />
                    <mesh
                      geometry={upperGeo}
                      material={[
                        hideRoofsForCutaway
                          ? materials.invisibleCapMat
                          : ghostWings
                          ? materials.interiorGhostShellMat
                          : isListed
                          ? materials.listingYellowMat
                          : materials.roofMat,
                        wallMat,
                      ]}
                      position={[0, 4.48, 0]}
                      castShadow={!ghostWings}
                      receiveShadow
                      {...clickHandlers}
                    />
                  </>
                ) : groundGeo ? (
                  <mesh
                    geometry={groundGeo}
                    material={[
                      hideRoofsForCutaway
                        ? materials.invisibleCapMat
                        : ghostWings
                        ? materials.interiorGhostShellMat
                        : materials.roofMat,
                      wallMat,
                    ]}
                    position={[0, 0.14, 0]}
                    castShadow={!ghostWings}
                    receiveShadow
                    {...clickHandlers}
                  />
                ) : null}

                {/* 2. Per-Unit Belt Course & Top Cornice Cap (Hidden in Dollhouse Cutaway!) */}
                {beltCapGeo && !hideRoofsForCutaway && !ghostWings && (
                  <mesh geometry={beltCapGeo} material={materials.corniceMat} position={[0, 7.82, 0]} />
                )}
                {!hideRoofsForCutaway && (
                  <mesh
                    geometry={roofCapGeo}
                    material={isListed ? materials.listingYellowMat : materials.corniceMat}
                    position={[0, unit.heightM + 0.14, 0]}
                    receiveShadow
                  />
                )}

                {/* 3. Unit-Specific Crowns, Roofs & Signage (Rises together cleanly inside unit group!) */}
                {unit.id === "A1" && a1Unit && (
                  <>
                    {!hideRoofsForCutaway && (
                      <group
                        position={[a1Unit.centroid[0], a1Unit.heightM + 0.3, a1Unit.centroid[1]]}
                        rotation={[0, -a1Unit.facingAngleRad + Math.PI / 2, 0]}
                      >
                        <mesh position={[0, 0.65, 0]} castShadow material={materials.limestoneMat}>
                          <cylinderGeometry args={[2.8, 3.0, 1.3, 20]} />
                        </mesh>
                        <mesh position={[0, 1.25, 0]} castShadow material={materials.copperMat}>
                          <sphereGeometry args={[2.8, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.54]} />
                        </mesh>
                        <mesh position={[0, 4.35, 0]} material={materials.corniceMat}>
                          <coneGeometry args={[0.2, 1.1, 8]} />
                        </mesh>
                        <mesh position={[-4.2, 0.75, 0]} rotation={[0, Math.PI / 4, 0]} castShadow material={materials.slateRoofMat}>
                          <coneGeometry args={[3.4, 1.8, 4]} />
                        </mesh>
                        <mesh position={[4.2, 0.75, 0]} rotation={[0, Math.PI / 4, 0]} castShadow material={materials.slateRoofMat}>
                          <coneGeometry args={[3.4, 1.8, 4]} />
                        </mesh>
                      </group>
                    )}
                    <mesh
                      position={[
                        sa.a1Front.mid[0] + (sa.a1Front.normal?.[0] ?? 0) * 0.24,
                        8.45,
                        sa.a1Front.mid[1] + (sa.a1Front.normal?.[1] ?? 0) * 0.24,
                      ]}
                      rotation={[0, sa.a1Front.rotY, 0]}
                    >
                      <boxGeometry args={[Math.min(9.5, sa.a1Front.length * 0.72), 1.75, 0.22]} />
                      <meshStandardMaterial
                        map={nikSignTex}
                        emissive="#ffe2b0"
                        emissiveMap={nikSignTex}
                        emissiveIntensity={signEmissiveIntensity}
                        roughness={0.35}
                      />
                    </mesh>
                  </>
                )}

                {unit.id === "B11" && b11Roofs && (
                  <>
                    {!hideRoofsForCutaway && (
                      <>
                        <mesh geometry={b11Roofs.eave} material={materials.corniceMat} position={[0, 9.94, 0]} />
                        <mesh
                          geometry={b11Roofs.hipped}
                          material={materials.terracottaMat}
                          position={[0, 10.22, 0]}
                          castShadow
                          receiveShadow
                        />
                      </>
                    )}
                    <mesh
                      position={[
                        sa.b11Front.mid[0] + (sa.b11Front.normal?.[0] ?? 0) * 0.26,
                        9.35,
                        sa.b11Front.mid[1] + (sa.b11Front.normal?.[1] ?? 0) * 0.26,
                      ]}
                      rotation={[0, sa.b11Front.rotY, 0]}
                    >
                      <boxGeometry args={[Math.min(11.8, sa.b11Front.length * 0.84), 1.45, 0.26]} />
                      <meshStandardMaterial
                        map={devyaniSignTex}
                        emissive="#f5d998"
                        emissiveMap={devyaniSignTex}
                        emissiveIntensity={signEmissiveIntensity * 0.85}
                        roughness={0.32}
                      />
                    </mesh>
                  </>
                )}

                {unit.id === "A6" && a6Col && !hideRoofsForCutaway &&
                  renderPedimentCrown([a6Col[0], 11.9, a6Col[1]], -data.colonnades.blockAAngleRad + Math.PI / 2)}
                {unit.id === "B5" && b5Col && !hideRoofsForCutaway &&
                  renderPedimentCrown([b5Col[0], 11.9, b5Col[1]], -data.colonnades.blockBAngleRad + Math.PI / 2)}

                {/* C1 — Tim Hortons South & West Modular Curtain Signage (9.66m Stepped-Down Wing) */}
                {unit.id === "C1" && (
                  <>
                    <mesh position={[sa.c1South.mid[0], 4.54, sa.c1South.mid[1] + 0.24]}>
                      <boxGeometry args={[sa.c1South.length * 0.9, 0.90, 0.2]} />
                      <meshStandardMaterial map={timHortonsTex} emissive="#ffe4c4" emissiveMap={timHortonsTex} emissiveIntensity={signEmissiveIntensity * 0.7} />
                    </mesh>
                    <mesh position={[sa.c1South.mid[0], 9.02, sa.c1South.mid[1] + 0.24]}>
                      <boxGeometry args={[sa.c1South.length * 0.9, 0.96, 0.2]} />
                      <meshStandardMaterial map={timHortonsTex} emissive="#ffe4c4" emissiveMap={timHortonsTex} emissiveIntensity={signEmissiveIntensity * 0.7} />
                    </mesh>
                    <mesh position={[sa.c1West.mid[0] - 0.24, 9.02, sa.c1West.mid[1]]} rotation={[0, -Math.PI / 2, 0]}>
                      <boxGeometry args={[sa.c1West.length * 0.82, 0.96, 0.2]} />
                      <meshStandardMaterial map={timHortonsTex} emissive="#ffe4c4" emissiveMap={timHortonsTex} emissiveIntensity={signEmissiveIntensity * 0.7} />
                    </mesh>
                    <mesh position={[sa.c1West.mid[0] - 0.75, 0.55, sa.c1West.mid[1]]} castShadow>
                      <boxGeometry args={[1.1, 0.82, sa.c1West.length * 0.88]} />
                      <meshStandardMaterial color="#14171c" roughness={0.22} metalness={0.35} />
                    </mesh>
                  </>
                )}

                {/* C2..C5 — GF & 7'-3" Crown "SIGNAGE" Panels (C5 steps -2'-6" back cleanly!) */}
                {unit.block === "C" && unit.id !== "C1" && unit.facadeEdge && (
                  <>
                    <mesh position={[unit.facadeEdge.mid[0], 4.28, unit.facadeEdge.mid[1] + 0.24]}>
                      <boxGeometry args={[unit.facadeEdge.length * 0.80, 1.04, 0.2]} />
                      <meshStandardMaterial map={genericSignageTex} emissive="#ffe4c4" emissiveMap={genericSignageTex} emissiveIntensity={signEmissiveIntensity * 0.45} />
                    </mesh>
                    <mesh position={[unit.facadeEdge.mid[0], 9.30, unit.facadeEdge.mid[1] + 0.24]}>
                      <boxGeometry args={[unit.facadeEdge.length * 0.82, 1.72, 0.22]} />
                      <meshStandardMaterial map={genericSignageTex} emissive="#ffe4c4" emissiveMap={genericSignageTex} emissiveIntensity={signEmissiveIntensity * 0.45} />
                    </mesh>
                  </>
                )}

                {/* D1 — GF Continuous "BIKANERVALA" + FF Directly Above: "The BBQ Company" (South & East Return) */}
                {unit.id === "D1" && (
                  <>
                    <mesh position={[sa.d1to3South.mid[0], 4.28, sa.d1to3South.mid[1] + 0.24]}>
                      <boxGeometry args={[sa.d1to3South.length * 0.92, 1.14, 0.24]} />
                      <meshStandardMaterial map={bikanerSignTex} emissive="#ff7b6b" emissiveMap={bikanerSignTex} emissiveIntensity={signEmissiveIntensity} />
                    </mesh>
                    <mesh position={[sa.d3East.mid[0] + 0.24, 4.28, sa.d3East.mid[1]]} rotation={[0, Math.PI / 2, 0]}>
                      <boxGeometry args={[sa.d3East.length * 0.90, 1.14, 0.24]} />
                      <meshStandardMaterial map={bikanerSignTex} emissive="#ff7b6b" emissiveMap={bikanerSignTex} emissiveIntensity={signEmissiveIntensity} />
                    </mesh>
                    <mesh position={[sa.d1to3South.mid[0], 9.30, sa.d1to3South.mid[1] + 0.24]}>
                      <boxGeometry args={[sa.d1to3South.length * 0.93, 1.82, 0.24]} />
                      <meshStandardMaterial map={bbqCompanyTex} emissive="#ffffff" emissiveMap={bbqCompanyTex} emissiveIntensity={signEmissiveIntensity * 0.85} />
                    </mesh>
                    <mesh position={[sa.d3East.mid[0] + 0.24, 9.30, sa.d3East.mid[1]]} rotation={[0, Math.PI / 2, 0]}>
                      <boxGeometry args={[sa.d3East.length * 0.90, 1.82, 0.24]} />
                      <meshStandardMaterial map={bbqCompanyTex} emissive="#ffffff" emissiveMap={bbqCompanyTex} emissiveIntensity={signEmissiveIntensity * 0.85} />
                    </mesh>
                  </>
                )}

                {/* E1 & E2 — Striped Cafe Awning & Architectural SIGNAGE Crown Trim */}
                {unit.block === "E" && unit.facadeEdge && (
                  <>
                    <mesh
                      position={[
                        unit.facadeEdge.mid[0] + (unit.facadeEdge.normal?.[0] ?? 0) * 0.65,
                        unit.heightM - 0.55,
                        unit.facadeEdge.mid[1] + (unit.facadeEdge.normal?.[1] ?? -1) * 0.65,
                      ]}
                      rotation={[0, unit.facadeEdge.rotY, 0]}
                      material={materials.mintAwningMat}
                    >
                      <boxGeometry args={[unit.facadeEdge.length * 0.84, 0.22, 1.38]} />
                    </mesh>
                    <mesh
                      position={[
                        unit.facadeEdge.mid[0] + (unit.facadeEdge.normal?.[0] ?? 0) * 0.24,
                        8.35,
                        unit.facadeEdge.mid[1] + (unit.facadeEdge.normal?.[1] ?? -1) * 0.24,
                      ]}
                      rotation={[0, unit.facadeEdge.rotY, 0]}
                    >
                      <boxGeometry args={[Math.min(9.2, unit.facadeEdge.length * 0.68), 1.05, 0.2]} />
                      <meshStandardMaterial map={genericSignageTex} emissive="#ffe4c4" emissiveMap={genericSignageTex} emissiveIntensity={signEmissiveIntensity * 0.45} />
                    </mesh>
                  </>
                )}
              </group>
            );
          }
        )}

      {/* INSTANCED 3D PROJECTING CLASSICAL PILASTERS (Block A/B) */}
      {showBuildings && (
        <>
          <instancedMesh
            ref={creamPilasterRef}
            args={[undefined, undefined, Math.max(1, creamPilasters.length)]}
            castShadow
            receiveShadow
            material={materials.limestoneMat}
          >
            <boxGeometry args={[0.42, 1, 0.3]} />
          </instancedMesh>
          <instancedMesh
            ref={darkPilasterRef}
            args={[undefined, undefined, Math.max(1, darkPilasters.length)]}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[0.44, 1, 0.3]} />
            <meshStandardMaterial color="#3c3733" roughness={0.78} />
          </instancedMesh>
        </>
      )}

      {/* CORE BLOCKS (13' Corridor Soffits, North Apex HE/SHE Toilets, Lift Cores & STP Utility) */}
      {showBuildings &&
        coreGeometries.map(({ cb, floorGeo, soffitGeo, bodyGeo, yBase }) => {
          if (cb.id === "APEX_UPPER_SLAB") return null; // avoid double overlap with HE_TOILET
          if (cb.kind === "corridor" && floorGeo && soffitGeo) {
            return (
              <group
                key={cb.id}
                ref={(el) => {
                  coreGroupRefs.current[cb.id] = el;
                }}
              >
                <mesh geometry={floorGeo} position={[0, 0.16, 0]} receiveShadow>
                  <meshStandardMaterial map={travertine.map} color="#e5ded2" roughness={0.55} />
                </mesh>
                {!hideRoofsForCutaway && (
                  <mesh geometry={soffitGeo} position={[0, 4.34, 0]} material={materials.woodSoffitMat} />
                )}
              </group>
            );
          }
          if (cb.kind === "utility" && bodyGeo) {
            const [sx, sz] = cb.centroid;
            return (
              <group
                key={cb.id}
                ref={(el) => {
                  coreGroupRefs.current[cb.id] = el;
                }}
              >
                <mesh geometry={bodyGeo} position={[0, -0.06, 0]} scale={[1, 1.65, 1]} receiveShadow>
                  <meshStandardMaterial color="#475569" roughness={0.88} />
                </mesh>
                <mesh position={[sx - 2.2, 1.04, sz]} castShadow material={materials.limestoneMat}>
                  <boxGeometry args={[4.0, 1.45, 2.4]} />
                </mesh>
                <mesh position={[sx + 2.4, 1.2, sz - 0.9]} castShadow>
                  <cylinderGeometry args={[1.05, 1.05, 1.8, 16]} />
                  <meshStandardMaterial color="#cbd5e1" roughness={0.48} metalness={0.32} />
                </mesh>
                <mesh position={[sx + 2.4, 1.2, sz + 1.5]} castShadow>
                  <cylinderGeometry args={[0.92, 0.92, 1.65, 16]} />
                  <meshStandardMaterial color="#94a3b8" roughness={0.48} metalness={0.32} />
                </mesh>
              </group>
            );
          }
          if (!bodyGeo) return null;

          // Make HE/SHE toilets & lifts transparent/hollow in Interior & Cutaway views so C-5/C-6 & cubicles show!
          const isRestroomOrLift = cb.kind === "toilet" || cb.kind === "lift";
          const mat =
            isRestroomOrLift && ghostWings
              ? materials.interiorGhostShellMat
              : cb.kind === "lift"
              ? materials.slateRoofMat
              : materials.limestoneMat;

          return (
            <group
              key={cb.id}
              ref={(el) => {
                coreGroupRefs.current[cb.id] = el;
              }}
            >
              <mesh
                geometry={bodyGeo}
                material={mat}
                position={[0, yBase, 0]}
                castShadow={!ghostWings}
                receiveShadow
              />
            </group>
          );
        })}

      {/* INSTANCED COLONNADE COLUMNS, ARCH SPANDRELS & DOWNLIGHTS */}
      {showBuildings && (
        <>
          <instancedMesh
            ref={colShaftRef}
            args={[undefined, undefined, Math.max(1, allColumns.length)]}
            castShadow
            material={materials.limestoneMat}
          >
            <boxGeometry args={[0.58, 4.3, 0.58]} />
          </instancedMesh>
          <instancedMesh
            ref={colCapRef}
            args={[undefined, undefined, Math.max(1, allColumns.length)]}
            material={materials.corniceMat}
          >
            <boxGeometry args={[0.78, 0.26, 0.78]} />
          </instancedMesh>
          <instancedMesh
            ref={archRef}
            args={[archSpandrelGeo, materials.limestoneMat, Math.max(1, archBays.length)]}
            castShadow
          />
          <instancedMesh ref={downlightRef} args={[undefined, undefined, Math.max(1, allColumns.length)]}>
            <sphereGeometry args={[0.16, 8, 6]} />
            <meshStandardMaterial
              color="#fff7ed"
              emissive="#fbbf24"
              emissiveIntensity={isEvening ? 2.4 : 0.35}
            />
          </instancedMesh>
        </>
      )}

      {/* SLEEK BLACK-MARBLE PLANTERS WITH AGAVE CLUSTERS */}
      {showBuildings && (
        <>
          <instancedMesh ref={pottedPlanterRef} args={[undefined, undefined, Math.max(1, pottedPlanters.length)]}>
            <boxGeometry args={[1.05, 0.62, 0.85]} />
            <meshStandardMaterial color="#171a20" roughness={0.22} metalness={0.35} />
          </instancedMesh>
          <instancedMesh ref={pottedAgaveRef} args={[agaveGeo, undefined, Math.max(1, pottedPlanters.length)]}>
            <meshStandardMaterial color="#3c7330" roughness={0.75} side={THREE.DoubleSide} />
          </instancedMesh>
        </>
      )}

      {/* UNIT BADGE SPRITES (Only shown once wave finishes / idle) */}
      {showLabels &&
        unitBadges.map(({ unit, tex }) => (
          <sprite
            key={`lbl-${unit.id}`}
            position={[unit.centroid[0], unit.heightM + 2.4, unit.centroid[1]]}
            scale={[4.2, 2.1, 1]}
          >
            <spriteMaterial map={tex} transparent depthTest={false} />
          </sprite>
        ))}
    </group>
  );
}
