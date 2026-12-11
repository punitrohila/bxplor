"use client";

import React, { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useLoader } from "@react-three/fiber";
import type { CommercialUnit, MasterplanData, TimeOfDayPreset } from "./types";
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
  timeOfDay: TimeOfDayPreset;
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
          new THREE.Vector2(ax * 0.08, ay * 0.08),
          new THREE.Vector2(bx * 0.08, by * 0.08),
          new THREE.Vector2(cx * 0.08, cy * 0.08),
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
        return [
          new THREE.Vector2(0, az / height),
          new THREE.Vector2(uSpan, bz / height),
          new THREE.Vector2(uSpan, cz / height),
          new THREE.Vector2(0, dz / height),
        ];
      },
    },
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/**
 * True Smooth-Sloped Terracotta Hipped Roof BufferGeometry (NO Minecraft stairs!)
 * Connects every outer vertex P_i of B11's CAD polygon at y = 0 directly to an inset
 * ridge point Q_i (pulled 62% toward centroid) at y = roofHeight with smooth sloped faces!
 */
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

    // Quad slope face (2 triangles)
    positions.push(
      x0, 0, z0,
      x1, 0, z1,
      rx1, roofHeight, rz1,
      x0, 0, z0,
      rx1, roofHeight, rz1,
      rx0, roofHeight, rz0
    );
    uvs.push(
      0, 0,
      edgeLen * 0.35, 0,
      edgeLen * 0.35, slopeLen * 0.35,
      0, 0,
      edgeLen * 0.35, slopeLen * 0.35,
      0, slopeLen * 0.35
    );
  }

  // Flat top cap closing the ridge
  for (let i = 1; i < n - 1; i++) {
    const [a0, a1] = ridge[0];
    const [b0, b1] = ridge[i];
    const [c0, c1] = ridge[i + 1];
    positions.push(a0, roofHeight, a1, c0, roofHeight, c1, b0, roofHeight, b1);
    uvs.push(a0 * 0.2, a1 * 0.2, c0 * 0.2, c1 * 0.2, b0 * 0.2, b1 * 0.2);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  return g;
}

/**
 * Multi-blade tropical agave cluster geometry for black-marble Central Island planters
 */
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
      px, 0, pz,
      -px, 0, -pz,
      ca * tipR, tipY, sa * tipR
    );
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

export function ComplexArchitecture({
  data,
  selectedId,
  hoveredId,
  onSelectUnit,
  onHoverUnit,
  showBuildings,
  showLabels,
  timeOfDay,
}: Props) {
  const isEvening = timeOfDay === "twilight" || timeOfDay === "golden";
  const facadeEmissiveIntensity =
    timeOfDay === "twilight" ? 0.72 : timeOfDay === "golden" ? 0.34 : 0.08;
  const signEmissiveIntensity =
    timeOfDay === "twilight" ? 1.1 : timeOfDay === "golden" ? 0.55 : 0.15;

  // Real photographic oak wood grain for 13' Wide Corridor soffit ceilings
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  const oakTex = useLoader(THREE.TextureLoader, `${basePath}/tex/oak.jpg`);
  useEffect(() => {
    oakTex.colorSpace = THREE.SRGBColorSpace;
    oakTex.wrapS = oakTex.wrapT = THREE.RepeatWrapping;
    oakTex.repeat.set(0.35, 0.35);
    oakTex.anisotropy = 8;
  }, [oakTex]);

  // Per-pixel PBR 1024x1024 facade texture sets (glass roughness 0.07, stone roughness 0.82!)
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

  // Crisp 1024x256 Signage Textures with guaranteed horizontal padding (ZERO clipping!)
  const nikSignTex = useMemo(
    () => getSignageTexture("nik-bakers", "NIK BAKER'S", "FLAGSHIP BAKERY & CAFE · A1", "#f3ece0", "#9a2a1e", "#9a2a1e"),
    []
  );
  const bikanerSignTex = useMemo(
    () => getSignageTexture("bikanervala", "BIKANERVALA", "TRADITIONAL INDIAN SWEETS & SNACKS", "#cc1b1b", "#fde047", "#ffffff"),
    []
  );
  const bbqCompanyTex = useMemo(
    () => getSignageTexture("the-bbq-company", "The BBQ Company", "", "#121417", "#e5d7be", "#ffffff"),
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

  // Shared PBR materials (ZERO per-unit allocations!)
  const materials = useMemo(() => {
    const makePBRFacadeMat = (pbr: PBRTextureSet) =>
      new THREE.MeshStandardMaterial({
        map: pbr.map,
        roughnessMap: pbr.roughnessMap,
        bumpMap: pbr.bumpMap,
        bumpScale: 0.06,
        roughness: 1.0,
        metalness: 0.12,
        envMapIntensity: 0.65,
        emissive: new THREE.Color("#ffdca3"),
        emissiveMap: pbr.map,
        emissiveIntensity: 0.34,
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
    });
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
      hoverFacadeMat,
      limestoneMat,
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

  // Unit geometries (integrated 13' corridors!)
  const unitGeometries = useMemo(() => {
    const CORRIDOR_H = 4.32;
    return data.units.map((u) => {
      if (u.upperPolygon && u.upperPolygon.length >= 3) {
        const upperH = u.heightM - CORRIDOR_H;
        return {
          unit: u,
          hasIntegratedCorridor: true,
          groundGeo: createFacadeExtrudeGeometry(u.polygon, CORRIDOR_H),
          upperGeo: createFacadeExtrudeGeometry(u.upperPolygon, upperH),
        };
      }
      return {
        unit: u,
        hasIntegratedCorridor: false,
        groundGeo: createFacadeExtrudeGeometry(u.polygon, u.heightM),
        upperGeo: null,
      };
    });
  }, [data.units]);

  // Seamless Monolithic Roof Caps (ZERO z-fighting!) + Smooth-Sloped B11 Hipped Roof!
  const b11Unit = useMemo(() => data.units.find((u) => u.id === "B11"), [data.units]);
  const monolithicRoofs = useMemo(() => {
    const makeRoofCap = (poly: [number, number][], thickness: number) => {
      const s = makeShapeFromPoly(poly);
      const g = new THREE.ExtrudeGeometry(s, { depth: thickness, bevelEnabled: false });
      g.rotateX(-Math.PI / 2);
      return g;
    };
    return {
      vWingCap: makeRoofCap(data.vWingRoofPolygon, 0.56),
      centralCap: makeRoofCap(data.centralIslandRoofPolygon, 0.50),
      b11EaveCap: b11Unit ? makeRoofCap(b11Unit.polygon, 0.28) : null,
      b11SmoothHippedRoof: b11Unit ? createSmoothHippedRoofGeo(b11Unit.polygon, 3.2) : null,
    };
  }, [data.vWingRoofPolygon, data.centralIslandRoofPolygon, b11Unit]);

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

  const allColumns = useMemo(
    () => [...data.colonnades.blockA, ...data.colonnades.blockB],
    [data.colonnades]
  );

  const archSpandrelGeo = useMemo(() => {
    const halfW = 2.75;
    const archH = 1.95;
    const archR = 2.15;
    const s = new THREE.Shape();
    s.moveTo(-halfW, 0);
    s.lineTo(-archR, 0);
    s.absarc(0, -0.35, archR, Math.PI - 0.16, 0.16, true);
    s.lineTo(halfW, 0);
    s.lineTo(halfW, archH);
    s.lineTo(-halfW, archH);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.48, bevelEnabled: false });
    g.translate(0, 0, -0.24);
    return g;
  }, []);

  const agaveGeo = useMemo(() => createAgaveClusterGeo(), []);

  const archBays = useMemo(() => {
    const bays: { x: number; z: number; rotY: number; scaleX: number }[] = [];
    for (const wing of [data.colonnades.blockA, data.colonnades.blockB]) {
      for (let i = 0; i < wing.length - 1; i++) {
        const [x1, z1] = wing[i];
        const [x2, z2] = wing[i + 1];
        const dx = x2 - x1;
        const dz = z2 - z1;
        bays.push({
          x: (x1 + x2) / 2,
          z: (z1 + z2) / 2,
          rotY: -Math.atan2(dz, dx),
          scaleX: Math.hypot(dx, dz) / 5.5,
        });
      }
    }
    return bays;
  }, [data.colonnades]);

  // REAL 3D PROJECTING CLASSICAL STONE PILASTERS (gives true GTA-6 3D relief & GTAO shadows!)
  const pilasterSlots = useMemo(() => {
    const slots: { x: number; y: number; z: number; h: number; rotY: number; isDark: boolean }[] = [];

    // 1. Upper-floor projecting pilasters flush above every colonnade column (Block A & Block B)
    for (const [x, z] of data.colonnades.blockA) {
      slots.push({
        x,
        y: 4.48 + 3.45,
        z,
        h: 6.9,
        rotY: -data.colonnades.blockAAngleRad + Math.PI / 2,
        isDark: false,
      });
    }
    for (const [x, z] of data.colonnades.blockB) {
      slots.push({
        x,
        y: 4.48 + 3.45,
        z,
        h: 6.9,
        rotY: -data.colonnades.blockBAngleRad + Math.PI / 2,
        isDark: false,
      });
    }

    // 2. Central Island (C1..C5, D1..D3, E1..E4) + A1 + B11 exterior facade pilasters!
    for (const u of data.units) {
      if (u.upperPolygon || !u.facadeEdge) continue;
      const e = u.facadeEdge;
      const nx = e.normal?.[0] ?? 0;
      const nz = e.normal?.[1] ?? 1;
      const tx = -nz;
      const tz = nx;
      const count = Math.max(2, Math.round(e.length / 5.48) + 1);
      for (let i = 0; i < count; i++) {
        const s = (i / (count - 1) - 0.5) * e.length;
        slots.push({
          x: e.mid[0] + tx * s + nx * 0.14,
          y: 0.14 + u.heightM / 2,
          z: e.mid[1] + tz * s + nz * 0.14,
          h: u.heightM,
          rotY: e.rotY,
          isDark: u.block === "E",
        });
      }
    }
    return slots;
  }, [data.colonnades, data.units]);

  const creamPilasters = useMemo(() => pilasterSlots.filter((p) => !p.isDark), [pilasterSlots]);
  const darkPilasters = useMemo(() => pilasterSlots.filter((p) => p.isDark), [pilasterSlots]);

  const colShaftRef = useRef<THREE.InstancedMesh>(null);
  const colCapRef = useRef<THREE.InstancedMesh>(null);
  const archRef = useRef<THREE.InstancedMesh>(null);
  const downlightRef = useRef<THREE.InstancedMesh>(null);
  const creamPilasterRef = useRef<THREE.InstancedMesh>(null);
  const darkPilasterRef = useRef<THREE.InstancedMesh>(null);
  const pottedPlanterRef = useRef<THREE.InstancedMesh>(null);
  const pottedAgaveRef = useRef<THREE.InstancedMesh>(null);

  const pottedPlanters = useMemo(() => {
    const cUnits = data.units.filter((u) => u.block === "C" || u.block === "D");
    const southZ = data.signageAnchors.c2to5South.mid[1];
    return cUnits.map((u) => [u.centroid[0], southZ + 0.95] as [number, number]);
  }, [data.units, data.signageAnchors]);

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    if (colShaftRef.current && colCapRef.current && downlightRef.current) {
      allColumns.forEach(([x, z], i) => {
        dummy.position.set(x, 2.35, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        colShaftRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(x, 4.44, z);
        dummy.updateMatrix();
        colCapRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(x, 4.26, z);
        dummy.updateMatrix();
        downlightRef.current!.setMatrixAt(i, dummy.matrix);
      });
      colShaftRef.current.instanceMatrix.needsUpdate = true;
      colCapRef.current.instanceMatrix.needsUpdate = true;
      downlightRef.current.instanceMatrix.needsUpdate = true;
    }

    if (archRef.current) {
      archBays.forEach((b, i) => {
        dummy.position.set(b.x, 2.55, b.z);
        dummy.rotation.set(0, b.rotY, 0);
        dummy.scale.set(b.scaleX, 1, 1);
        dummy.updateMatrix();
        archRef.current!.setMatrixAt(i, dummy.matrix);
      });
      archRef.current.instanceMatrix.needsUpdate = true;
    }

    if (pottedPlanterRef.current && pottedAgaveRef.current) {
      pottedPlanters.forEach(([x, z], i) => {
        dummy.position.set(x, 0.44, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        pottedPlanterRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(x, 0.72, z);
        dummy.rotation.set(0, i * 0.7, 0);
        dummy.updateMatrix();
        pottedAgaveRef.current!.setMatrixAt(i, dummy.matrix);
      });
      pottedPlanterRef.current.instanceMatrix.needsUpdate = true;
      pottedAgaveRef.current.instanceMatrix.needsUpdate = true;
    }

    if (creamPilasterRef.current) {
      creamPilasters.forEach((p, i) => {
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.rotY, 0);
        dummy.scale.set(1, p.h, 1);
        dummy.updateMatrix();
        creamPilasterRef.current!.setMatrixAt(i, dummy.matrix);
      });
      creamPilasterRef.current.instanceMatrix.needsUpdate = true;
    }

    if (darkPilasterRef.current) {
      darkPilasters.forEach((p, i) => {
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.rotY, 0);
        dummy.scale.set(1, p.h, 1);
        dummy.updateMatrix();
        darkPilasterRef.current!.setMatrixAt(i, dummy.matrix);
      });
      darkPilasterRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [allColumns, archBays, pottedPlanters, creamPilasters, darkPilasters, dummy, showBuildings]);

  const a1Unit = useMemo(() => data.units.find((u) => u.id === "A1"), [data.units]);
  const a6Col = data.colonnades.blockA[5];
  const b5Col = data.colonnades.blockB[5];
  const sa = data.signageAnchors;

  const unitBadges = useMemo(
    () => data.units.map((u) => ({ unit: u, tex: getUnitBadgeTexture(u.id, u.isAnchor) })),
    [data.units]
  );

  // Upright Neo-Classical Triangular Pediment Tympanum & Cream Gable Coping (Zero upside-down cones!)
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

  // Reusable Sculpted Neo-Classical Pediment Crown (Matching Official Views 01, 03 & 05!)
  const renderPedimentCrown = (pos: [number, number, number], rotY: number) => (
    <group position={pos} rotation={[0, rotY, 0]}>
      {/* Sage-Olive Classical Attic Pedestal */}
      <mesh position={[0, 1.0, -1.0]} castShadow material={materials.sageCrownMat}>
        <boxGeometry args={[11.4, 2.0, 2.0]} />
      </mesh>
      {/* Cream Molded Horizontal Cornice */}
      <mesh position={[0, 2.1, -0.96]} material={materials.corniceMat}>
        <boxGeometry args={[12.4, 0.24, 2.22]} />
      </mesh>
      {/* Upright Sage-Olive Triangular Tympanum + Cream Gable Coping */}
      <mesh position={[0, 2.22, 0]} castShadow material={materials.sageCrownMat} geometry={pedimentTympanumGeo} />
      <mesh position={[0, 2.22, 0]} castShadow material={materials.corniceMat} geometry={pedimentCopingGeo} />
      {/* Classical Side Coping Brackets */}
      {[-4.6, 4.6].map((sx, idx) => (
        <mesh key={idx} position={[sx, 0.9, -0.9]} material={materials.corniceMat}>
          <boxGeometry args={[0.42, 1.85, 2.14]} />
        </mesh>
      ))}
      {/* Recessed Dark-Glass Circular Oculus Window with White Stone Ring */}
      <mesh position={[0, 1.05, 0.04]} rotation={[Math.PI / 2, 0, 0]} material={materials.corniceMat}>
        <cylinderGeometry args={[0.78, 0.78, 0.16, 20]} />
      </mesh>
      <mesh position={[0, 1.05, 0.08]} rotation={[Math.PI / 2, 0, 0]} material={materials.oculusGlassMat}>
        <cylinderGeometry args={[0.62, 0.62, 0.14, 20]} />
      </mesh>
    </group>
  );

  return (
    <group name="SantoshComplexArchitecture">
      {/* ALL 34 COMMERCIAL UNITS (Per-Pixel PBR Glass/Stone + Integrated 13' Corridors) */}
      {showBuildings &&
        unitGeometries.map(({ unit, hasIntegratedCorridor, groundGeo, upperGeo }) => {
          const isSel = selectedId === unit.id;
          const isHov = hoveredId === unit.id;

          let baseWallMat = materials.facadeMat;
          if (unit.id === "A1") {
            baseWallMat = materials.redBrickMat;
          } else if (unit.id === "B11") {
            baseWallMat = materials.sageGreenMat;
          } else if (unit.block === "E") {
            baseWallMat = materials.blockECharcoalMat;
          } else if (unit.id === "A5" || unit.id === "A8" || unit.id === "B4" || unit.id === "B7") {
            baseWallMat = materials.wingPeachMat;
          } else if (unit.id === "A6" || unit.id === "A7" || unit.id === "B5" || unit.id === "B6") {
            baseWallMat = materials.wingSageMat;
          } else if (unit.block === "A" || unit.block === "B") {
            baseWallMat = materials.wingCreamMat;
          }

          const wallMat = isSel
            ? materials.selectedFacadeMat
            : isHov
            ? materials.hoverFacadeMat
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
            <group key={unit.id}>
              {hasIntegratedCorridor && upperGeo ? (
                <>
                  <mesh
                    geometry={groundGeo}
                    material={[materials.roofMat, isSel ? materials.selectedFacadeMat : materials.recessedShopMat]}
                    position={[0, 0.18, 0]}
                    castShadow
                    receiveShadow
                    {...clickHandlers}
                  />
                  <mesh
                    geometry={upperGeo}
                    material={[materials.roofMat, wallMat]}
                    position={[0, 4.48, 0]}
                    castShadow
                    receiveShadow
                    {...clickHandlers}
                  />
                </>
              ) : (
                <mesh
                  geometry={groundGeo}
                  material={[materials.roofMat, wallMat]}
                  position={[0, 0.14, 0]}
                  castShadow
                  receiveShadow
                  {...clickHandlers}
                />
              )}

              {/* Flush CAD-Aligned Mint-and-Ivory Striped Cafe Awning on Block E */}
              {unit.block === "E" && unit.facadeEdge && (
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
              )}
            </group>
          );
        })}

      {/* SEAMLESS MONOLITHIC ROOF CAPS & 3D PROJECTING BELT-COURSE CORNICES */}
      {showBuildings && (
        <>
          <mesh
            geometry={monolithicRoofs.vWingCap}
            material={materials.corniceMat}
            position={[0, 11.38, 0]}
            receiveShadow
          />
          <mesh
            geometry={monolithicRoofs.vWingCap}
            material={materials.corniceMat}
            position={[0, 7.82, 0]}
            scale={[1.004, 0.42, 1.004]}
          />
          <mesh
            geometry={monolithicRoofs.centralCap}
            material={materials.corniceMat}
            position={[0, 9.38, 0]}
            receiveShadow
          />
          <mesh
            geometry={monolithicRoofs.centralCap}
            material={materials.corniceMat}
            position={[0, 4.62, 0]}
            scale={[1.012, 0.48, 1.012]}
          />
        </>
      )}

      {/* INSTANCED 3D PROJECTING CLASSICAL PILASTERS (True 3D architectural relief + GTAO!) */}
      {showBuildings && (
        <>
          <instancedMesh
            ref={creamPilasterRef}
            args={[undefined, undefined, creamPilasters.length]}
            castShadow
            receiveShadow
            material={materials.limestoneMat}
          >
            <boxGeometry args={[0.42, 1, 0.30]} />
          </instancedMesh>
          <instancedMesh
            ref={darkPilasterRef}
            args={[undefined, undefined, darkPilasters.length]}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[0.44, 1, 0.30]} />
            <meshStandardMaterial color="#3c3733" roughness={0.78} />
          </instancedMesh>
        </>
      )}

      {/* A1 — NIK BAKER'S: Burnished Copper Dome on Classical Drum + Slate Gable Wings */}
      {showBuildings && a1Unit && (
        <group
          position={[a1Unit.centroid[0], a1Unit.heightM + 0.16, a1Unit.centroid[1]]}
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

      {/* A1 Flush NIK BAKER'S Signage */}
      {showBuildings && (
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
      )}

      {/* SCULPTED MID-WING NEO-CLASSICAL PEDIMENT CROWNS */}
      {showBuildings && a6Col && renderPedimentCrown([a6Col[0], 11.9, a6Col[1]], -data.colonnades.blockAAngleRad + Math.PI / 2)}
      {showBuildings && b5Col && renderPedimentCrown([b5Col[0], 11.9, b5Col[1]], -data.colonnades.blockBAngleRad + Math.PI / 2)}

      {/* B11 SMOOTH-SLOPED TERRACOTTA HIPPED ROOF (Zero Minecraft stairs!) + DEVYANI INTERNATIONAL */}
      {showBuildings && monolithicRoofs.b11EaveCap && monolithicRoofs.b11SmoothHippedRoof && (
        <>
          <mesh
            geometry={monolithicRoofs.b11EaveCap}
            material={materials.corniceMat}
            position={[0, 9.94, 0]}
          />
          <mesh
            geometry={monolithicRoofs.b11SmoothHippedRoof}
            material={materials.terracottaMat}
            position={[0, 10.22, 0]}
            castShadow
            receiveShadow
          />
        </>
      )}

      {/* B11 Flush Luxury Upper Cornice Fascia: DEVYANI INTERNATIONAL (NEVER blocks a glass window!) */}
      {showBuildings && (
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
      )}

      {/* CENTRAL ISLAND FLUSH EXTERIOR SIGNAGE (Zero Clipping!) */}
      {showBuildings && (
        <>
          <mesh position={[sa.c1South.mid[0], 8.55, sa.c1South.mid[1] + 0.24]}>
            <boxGeometry args={[sa.c1South.length * 0.92, 1.25, 0.22]} />
            <meshStandardMaterial
              map={timHortonsTex}
              emissive="#ffe4c4"
              emissiveMap={timHortonsTex}
              emissiveIntensity={signEmissiveIntensity * 0.7}
            />
          </mesh>
          <mesh position={[sa.c1West.mid[0] - 0.24, 8.55, sa.c1West.mid[1]]} rotation={[0, -Math.PI / 2, 0]}>
            <boxGeometry args={[sa.c1West.length * 0.86, 1.25, 0.22]} />
            <meshStandardMaterial
              map={timHortonsTex}
              emissive="#ffe4c4"
              emissiveMap={timHortonsTex}
              emissiveIntensity={signEmissiveIntensity * 0.7}
            />
          </mesh>
          <mesh position={[sa.c1West.mid[0] - 0.75, 0.55, sa.c1West.mid[1]]} castShadow>
            <boxGeometry args={[1.1, 0.82, sa.c1West.length * 0.88]} />
            <meshStandardMaterial color="#14171c" roughness={0.22} metalness={0.35} />
          </mesh>

          <mesh position={[sa.d1to3South.mid[0], 4.75, sa.d1to3South.mid[1] + 0.24]}>
            <boxGeometry args={[sa.d1to3South.length + 0.35, 1.38, 0.26]} />
            <meshStandardMaterial
              map={bikanerSignTex}
              emissive="#ff7b6b"
              emissiveMap={bikanerSignTex}
              emissiveIntensity={signEmissiveIntensity}
            />
          </mesh>
          <mesh position={[sa.d3East.mid[0] + 0.24, 4.75, sa.d3East.mid[1]]} rotation={[0, Math.PI / 2, 0]}>
            <boxGeometry args={[sa.d3East.length + 0.35, 1.38, 0.26]} />
            <meshStandardMaterial
              map={bikanerSignTex}
              emissive="#ff7b6b"
              emissiveMap={bikanerSignTex}
              emissiveIntensity={signEmissiveIntensity}
            />
          </mesh>

          <mesh position={[sa.d1to3South.mid[0], 8.55, sa.d1to3South.mid[1] + 0.26]}>
            <boxGeometry args={[sa.d1to3South.length + 0.38, 1.85, 0.28]} />
            <meshStandardMaterial
              map={bbqCompanyTex}
              emissive="#ffffff"
              emissiveMap={bbqCompanyTex}
              emissiveIntensity={signEmissiveIntensity * 0.65}
              roughness={0.32}
            />
          </mesh>
          <mesh position={[sa.d3East.mid[0] + 0.26, 8.55, sa.d3East.mid[1]]} rotation={[0, Math.PI / 2, 0]}>
            <boxGeometry args={[sa.d3East.length + 0.38, 1.85, 0.28]} />
            <meshStandardMaterial
              map={bbqCompanyTex}
              emissive="#ffffff"
              emissiveMap={bbqCompanyTex}
              emissiveIntensity={signEmissiveIntensity * 0.65}
              roughness={0.32}
            />
          </mesh>
        </>
      )}

      {/* CORE & ANCILLARY BLOCKS */}
      {showBuildings &&
        coreGeometries.map(({ cb, floorGeo, soffitGeo, bodyGeo, yBase }) => {
          if (cb.kind === "corridor" && floorGeo && soffitGeo) {
            return (
              <group key={cb.id}>
                <mesh geometry={floorGeo} position={[0, 0.16, 0]} receiveShadow>
                  <meshStandardMaterial color="#c99375" roughness={0.74} />
                </mesh>
                <mesh geometry={soffitGeo} position={[0, 4.34, 0]} material={materials.woodSoffitMat} />
              </group>
            );
          }
          if (cb.kind === "utility" && bodyGeo) {
            const [sx, sz] = cb.centroid;
            return (
              <group key={cb.id}>
                {/* Grounded Service Pad (y = -0.06..+0.34m so ZERO air gap over grass or asphalt!) */}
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

          const mat =
            cb.kind === "apex_upper"
              ? materials.wingCreamMat
              : cb.kind === "lift"
              ? materials.slateRoofMat
              : materials.limestoneMat;

          return (
            <mesh
              key={cb.id}
              geometry={bodyGeo}
              material={cb.kind === "apex_upper" ? [materials.roofMat, mat] : mat}
              position={[0, yBase, 0]}
              castShadow
              receiveShadow
            />
          );
        })}

      {/* INSTANCED COLONNADE COLUMNS, REAL 3D HOLLOW OPEN ARCHES & CORRIDOR DOWNLIGHTS */}
      {showBuildings && (
        <>
          <instancedMesh
            ref={colShaftRef}
            args={[undefined, undefined, allColumns.length]}
            castShadow
            material={materials.limestoneMat}
          >
            <boxGeometry args={[0.58, 4.3, 0.58]} />
          </instancedMesh>
          <instancedMesh
            ref={colCapRef}
            args={[undefined, undefined, allColumns.length]}
            material={materials.corniceMat}
          >
            <boxGeometry args={[0.78, 0.26, 0.78]} />
          </instancedMesh>
          <instancedMesh
            ref={archRef}
            args={[archSpandrelGeo, materials.limestoneMat, archBays.length]}
            castShadow
          />
          <instancedMesh ref={downlightRef} args={[undefined, undefined, allColumns.length]}>
            <sphereGeometry args={[0.16, 8, 6]} />
            <meshStandardMaterial
              color="#fff7ed"
              emissive="#fbbf24"
              emissiveIntensity={isEvening ? 2.4 : 0.35}
            />
          </instancedMesh>
        </>
      )}

      {/* SLEEK BLACK-MARBLE PLANTERS WITH MULTI-BLADE TROPICAL AGAVE CLUSTERS */}
      {showBuildings && (
        <>
          <instancedMesh ref={pottedPlanterRef} args={[undefined, undefined, pottedPlanters.length]}>
            <boxGeometry args={[1.05, 0.62, 0.85]} />
            <meshStandardMaterial color="#171a20" roughness={0.22} metalness={0.35} />
          </instancedMesh>
          <instancedMesh ref={pottedAgaveRef} args={[agaveGeo, undefined, pottedPlanters.length]}>
            <meshStandardMaterial color="#3c7330" roughness={0.75} side={THREE.DoubleSide} />
          </instancedMesh>
        </>
      )}

      {/* CRISP LIGHTWEIGHT 3D UNIT BADGE SPRITES */}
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
