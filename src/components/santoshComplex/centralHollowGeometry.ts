import * as THREE from "three";
import type { CommercialUnit } from "./types";

export interface UnitHollowBundle {
  masonryGeo: THREE.BufferGeometry;
  glassGeo: THREE.BufferGeometry;
  mullionGeo: THREE.BufferGeometry;
  signTrimGeo: THREE.BufferGeometry;
}

function appendBox(
  pos: number[],
  norms: number[],
  uvs: number[],
  cx: number,
  cy: number,
  cz: number,
  w: number,
  h: number,
  d: number,
  rotY: number
) {
  const hw = w / 2;
  const hh = h / 2;
  const hd = d / 2;
  const cr = Math.cos(rotY);
  const sr = Math.sin(rotY);

  // Local box faces: [normal], [4 vertices]
  const faces: { n: [number, number, number]; v: [number, number, number][] }[] = [
    { n: [0, 0, 1], v: [[-hw, -hh, hd], [hw, -hh, hd], [hw, hh, hd], [-hw, hh, hd]] },
    { n: [0, 0, -1], v: [[hw, -hh, -hd], [-hw, -hh, -hd], [-hw, hh, -hd], [hw, hh, -hd]] },
    { n: [1, 0, 0], v: [[hw, -hh, hd], [hw, -hh, -hd], [hw, hh, -hd], [hw, hh, hd]] },
    { n: [-1, 0, 0], v: [[-hw, -hh, -hd], [-hw, -hh, hd], [-hw, hh, hd], [-hw, hh, -hd]] },
    { n: [0, 1, 0], v: [[-hw, hh, hd], [hw, hh, hd], [hw, hh, -hd], [-hw, hh, -hd]] },
    { n: [0, -1, 0], v: [[-hw, -hh, -hd], [hw, -hh, -hd], [hw, -hh, hd], [-hw, -hh, hd]] },
  ];

  const txPoint = (lx: number, ly: number, lz: number): [number, number, number] => [
    cx + lx * cr + lz * sr,
    cy + ly,
    cz - lx * sr + lz * cr,
  ];
  const txNorm = (nx: number, ny: number, nz: number): [number, number, number] => [
    nx * cr + nz * sr,
    ny,
    -nx * sr + nz * cr,
  ];

  for (const f of faces) {
    const [nnx, nny, nnz] = txNorm(f.n[0], f.n[1], f.n[2]);
    const p0 = txPoint(f.v[0][0], f.v[0][1], f.v[0][2]);
    const p1 = txPoint(f.v[1][0], f.v[1][1], f.v[1][2]);
    const p2 = txPoint(f.v[2][0], f.v[2][1], f.v[2][2]);
    const p3 = txPoint(f.v[3][0], f.v[3][1], f.v[3][2]);
    const tri = [p0, p1, p2, p0, p2, p3];
    const uvTri = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
      [1, 1],
      [0, 1],
    ];
    for (let i = 0; i < 6; i++) {
      pos.push(tri[i][0], tri[i][1], tri[i][2]);
      norms.push(nnx, nny, nnz);
      uvs.push(uvTri[i][0], uvTri[i][1]);
    }
  }
}

function makeBuf(pos: number[], norms: number[], uvs: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(norms, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  return g;
}

function signedArea(poly: [number, number][]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x0, z0] = poly[i];
    const [x1, z1] = poly[(i + 1) % poly.length];
    s += x0 * z1 - x1 * z0;
  }
  return s * 0.5;
}

function pointToSegDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz;
  if (l2 < 1e-6) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}

function appendSharedWallSection(
  mPos: number[],
  mNorm: number[],
  mUv: number[],
  midX: number,
  midZ: number,
  dx: number,
  dz: number,
  edgeLen: number,
  rotY: number,
  yBase: number,
  H: number,
  hasPortal: boolean
) {
  if (hasPortal) {
    const portalW = Math.min(3.2, edgeLen * 0.42);
    const sideW = (edgeLen - portalW) / 2;
    const pH = 3.5;
    appendBox(
      mPos,
      mNorm,
      mUv,
      midX - dx * (portalW / 2 + sideW / 2),
      yBase + H / 2,
      midZ - dz * (portalW / 2 + sideW / 2),
      sideW,
      H,
      0.22,
      rotY
    );
    appendBox(
      mPos,
      mNorm,
      mUv,
      midX + dx * (portalW / 2 + sideW / 2),
      yBase + H / 2,
      midZ + dz * (portalW / 2 + sideW / 2),
      sideW,
      H,
      0.22,
      rotY
    );
    if (H > pH) {
      appendBox(mPos, mNorm, mUv, midX, yBase + pH + (H - pH) / 2, midZ, portalW, H - pH, 0.22, rotY);
    }
  } else {
    appendBox(mPos, mNorm, mUv, midX, yBase + H / 2, midZ, edgeLen, H, 0.22, rotY);
  }
}

interface ExteriorEdgeStyle {
  yBase: number;
  floorHeight: number;
  floorCount: 1 | 2;
  wallT: number;
  isArchedFirstFloor: boolean;
  isArchedSecondFloor?: boolean;
  hasDoorOnFirstFloor: boolean;
  hasSlopedCanopy?: boolean;
  isD1ThreeBay?: boolean;
  tallPedestalPiers?: boolean;
  customTiers?: { lowerWinTop: number; midBandH: number; upperWinTop: number };
}

function appendExteriorGlazedEdge(
  mPos: number[],
  mNorm: number[],
  mUv: number[],
  gPos: number[],
  gNorm: number[],
  gUv: number[],
  fPos: number[],
  fNorm: number[],
  fUv: number[],
  tPos: number[],
  tNorm: number[],
  tUv: number[],
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  dx: number,
  dz: number,
  nx: number,
  nz: number,
  edgeLen: number,
  rotY: number,
  style: ExteriorEdgeStyle
) {
  const midX = (x0 + x1) / 2;
  const midZ = (z0 + z1) / 2;
  const { yBase, floorHeight: H, floorCount, wallT } = style;
  const isCurvedFacet = edgeLen < 1.35;

  const bayCount = style.isD1ThreeBay
    ? 3
    : edgeLen < 3.6
    ? 1
    : Math.max(1, Math.round(edgeLen / 5.25));
  const baySpan = edgeLen / bayCount;
  const centerBayIdx = Math.floor(bayCount / 2);

  // Story vertical splits relative to yBase (supports exact BLOCK-C FRONT ELEVATION-1 proportions!)
  const gfFloorY = 0.24;
  const topBandH = floorCount === 1 ? 0.52 : 0.74;
  const topWinTop = H - topBandH;
  const lowerWinTop =
    floorCount === 1
      ? topWinTop
      : style.customTiers?.lowerWinTop ?? Math.min(3.65, H * 0.44);
  const midBandH =
    floorCount === 2 ? style.customTiers?.midBandH ?? Math.max(0.86, H * 0.13) : 0;
  const upperSillY = lowerWinTop + midBandH;
  const upperWinTop =
    floorCount === 2
      ? style.customTiers?.upperWinTop ?? H - Math.max(0.95, H * 0.14)
      : topWinTop;

  if (floorCount === 1) {
    // Single-story GF glazed curtain storefront (Wing ground floor)
    appendBox(
      mPos,
      mNorm,
      mUv,
      midX,
      yBase + topWinTop + topBandH / 2,
      midZ,
      edgeLen + (isCurvedFacet ? 0.06 : 0.08),
      topBandH,
      wallT + 0.08,
      rotY
    );
    appendBox(
      tPos,
      tNorm,
      tUv,
      midX + nx * 0.12,
      yBase + H - 0.12,
      midZ + nz * 0.12,
      edgeLen + (isCurvedFacet ? 0.08 : 0.22),
      0.20,
      0.22,
      rotY
    );
  } else {
    // Mid spandrel band across entire edge
    appendBox(
      mPos,
      mNorm,
      mUv,
      midX,
      yBase + lowerWinTop + midBandH / 2,
      midZ,
      edgeLen + (isCurvedFacet ? 0.06 : 0.08),
      midBandH,
      wallT + 0.06,
      rotY
    );
    // Top parapet cornice band across entire edge (supports 7'-3" + 11.5" CAD signage crowns!)
    const uTopH = Math.max(0.65, H - upperWinTop);
    appendBox(
      mPos,
      mNorm,
      mUv,
      midX,
      yBase + upperWinTop + uTopH / 2,
      midZ,
      edgeLen + (isCurvedFacet ? 0.06 : 0.10),
      uTopH,
      wallT + 0.10,
      rotY
    );
    // Molded projecting upper & middle cornice ledges
    appendBox(
      tPos,
      tNorm,
      tUv,
      midX + nx * 0.16,
      yBase + H - 0.14,
      midZ + nz * 0.16,
      edgeLen + (isCurvedFacet ? 0.08 : 0.30),
      0.28,
      0.28,
      rotY
    );
    appendBox(
      tPos,
      tNorm,
      tUv,
      midX + nx * 0.12,
      yBase + upperSillY - 0.06,
      midZ + nz * 0.12,
      edgeLen + (isCurvedFacet ? 0.07 : 0.24),
      0.18,
      0.24,
      rotY
    );
    appendBox(
      tPos,
      tNorm,
      tUv,
      midX + nx * 0.12,
      yBase + upperWinTop + 0.08,
      midZ + nz * 0.12,
      edgeLen + (isCurvedFacet ? 0.07 : 0.24),
      0.18,
      0.24,
      rotY
    );
  }

  if (style.hasSlopedCanopy) {
    appendBox(
      tPos,
      tNorm,
      tUv,
      midX + nx * 0.55,
      yBase + H - 0.55,
      midZ + nz * 0.55,
      edgeLen * 0.92,
      0.22,
      1.15,
      rotY
    );
  }

  const appendSemiCircularArch = (
    bx: number,
    bz: number,
    archBottomY: number,
    archTopY: number,
    clearSpan: number
  ) => {
    const winH = archTopY - archBottomY;
    const archR = clearSpan * 0.49;
    const archDrop = Math.min(winH * 0.42, archR * 0.62);
    const springY = archTopY - archDrop;
    const nSeg = 14;
    const hd = (wallT + 0.05) * 0.5;
    const cr = Math.cos(rotY);
    const sr = Math.sin(rotY);
    const toW = (lx: number, ly: number, lz: number): [number, number, number] => [
      bx + lx * cr + lz * sr,
      yBase + ly,
      bz - lx * sr + lz * cr,
    ];
    const pushTriW = (
      pA: [number, number, number],
      pB: [number, number, number],
      pC: [number, number, number],
      nn: [number, number, number]
    ) => {
      mPos.push(...pA, ...pB, ...pC);
      mNorm.push(...nn, ...nn, ...nn);
      mUv.push(0, 0, 1, 0, 0.5, 1);
    };

    for (let s = 0; s < nSeg; s++) {
      const a0 = (s / nSeg) * Math.PI;
      const a1 = ((s + 1) / nSeg) * Math.PI;
      const lx0 = -Math.cos(a0) * (clearSpan * 0.5);
      const lx1 = -Math.cos(a1) * (clearSpan * 0.5);
      const ay0 = springY + Math.sin(a0) * archDrop;
      const ay1 = springY + Math.sin(a1) * archDrop;

      for (const zSide of [-hd, hd]) {
        const nn: [number, number, number] = [
          Math.sin(rotY) * (zSide > 0 ? 1 : -1),
          0,
          Math.cos(rotY) * (zSide > 0 ? 1 : -1),
        ];
        const b0 = toW(lx0, ay0, zSide);
        const b1 = toW(lx1, ay1, zSide);
        const t1w = toW(lx1, archTopY + 0.02, zSide);
        const t0w = toW(lx0, archTopY + 0.02, zSide);
        if (zSide > 0) {
          pushTriW(b0, b1, t1w, nn);
          pushTriW(b0, t1w, t0w, nn);
        } else {
          pushTriW(b1, b0, t0w, nn);
          pushTriW(b1, t0w, t1w, nn);
        }
      }
      const uN: [number, number, number] = [0, -1, 0];
      const f0 = toW(lx0, ay0, hd);
      const f1 = toW(lx1, ay1, hd);
      const r1 = toW(lx1, ay1, -hd);
      const r0 = toW(lx0, ay0, -hd);
      pushTriW(f0, r0, r1, uN);
      pushTriW(f0, r1, f1, uN);

      const segMidX = (lx0 + lx1) * 0.5;
      const segMidY = (ay0 + ay1) * 0.5;
      appendBox(
        fPos,
        fNorm,
        fUv,
        bx + dx * segMidX,
        yBase + segMidY,
        bz + dz * segMidX,
        Math.hypot(lx1 - lx0, ay1 - ay0) * 0.92,
        0.08,
        0.09,
        rotY
      );
    }
    appendBox(
      tPos,
      tNorm,
      tUv,
      bx + nx * 0.14,
      yBase + archTopY - 0.12,
      bz + nz * 0.14,
      0.26,
      0.34,
      0.16,
      rotY
    );
  };

  for (let b = 0; b < bayCount; b++) {
    const t0 = b / bayCount;
    const t1 = (b + 1) / bayCount;
    const tMid = (t0 + t1) / 2;
    const px = x0 + (x1 - x0) * t0;
    const pz = z0 + (z1 - z0) * t0;
    const bx = x0 + (x1 - x0) * tMid;
    const bz = z0 + (z1 - z0) * tMid;

    const pierW = isCurvedFacet
      ? 0.0
      : style.tallPedestalPiers
      ? Math.min(0.76, baySpan * 0.15)
      : Math.min(0.64, baySpan * 0.13);
    const clearSpan = isCurvedFacet ? edgeLen + 0.04 : Math.max(0.6, baySpan - pierW);
    const isDoorBay =
      style.hasDoorOnFirstFloor && b === centerBayIdx && clearSpan > 1.8 && !isCurvedFacet;

    const emitPierDecor = (epx: number, epz: number) => {
      const pierOut = style.tallPedestalPiers ? 0.10 : 0.05;
      const pierDepth = style.tallPedestalPiers ? wallT + 0.26 : wallT + 0.16;
      appendBox(mPos, mNorm, mUv, epx + nx * pierOut, yBase + H / 2, epz + nz * pierOut, pierW, H, pierDepth, rotY);
      if (style.tallPedestalPiers) {
        // 3'-4" Classical Stepped Pedestal Base + Square Capital Block at arch top!
        appendBox(tPos, tNorm, tUv, epx + nx * 0.15, yBase + 0.52, epz + nz * 0.15, pierW + 0.16, 1.02, pierDepth + 0.14, rotY);
        appendBox(tPos, tNorm, tUv, epx + nx * 0.16, yBase + upperWinTop - 0.32, epz + nz * 0.16, pierW + 0.14, 0.56, pierDepth + 0.12, rotY);
        appendBox(tPos, tNorm, tUv, epx + nx * 0.14, yBase + upperSillY - 0.10, epz + nz * 0.14, pierW + 0.14, 0.24, pierDepth + 0.10, rotY);
      } else {
        appendBox(tPos, tNorm, tUv, epx + nx * 0.11, yBase + 0.36, epz + nz * 0.11, pierW + 0.14, 0.50, wallT + 0.24, rotY);
        if (floorCount === 2) {
          appendBox(tPos, tNorm, tUv, epx + nx * 0.11, yBase + upperSillY - 0.10, epz + nz * 0.11, pierW + 0.14, 0.24, wallT + 0.24, rotY);
          appendBox(tPos, tNorm, tUv, epx + nx * 0.11, yBase + upperWinTop - 0.08, epz + nz * 0.11, pierW + 0.14, 0.24, wallT + 0.24, rotY);
        } else {
          appendBox(tPos, tNorm, tUv, epx + nx * 0.11, yBase + topWinTop - 0.06, epz + nz * 0.11, pierW + 0.14, 0.22, wallT + 0.24, rotY);
        }
      }
    };

    if (!isCurvedFacet) {
      emitPierDecor(px, pz);
      if (b === bayCount - 1) {
        emitPierDecor(x1, z1);
      }
    } else {
      appendBox(fPos, fNorm, fUv, px, yBase + H / 2, pz, 0.05, H - 0.1, wallT + 0.02, rotY);
    }

    // Lower Tier Window or Open Doorway
    if (isDoorBay) {
      const doorW = Math.min(2.55, clearSpan * 0.58);
      const sideGlassW = (clearSpan - doorW) / 2;
      const doorH = Math.min(3.25, lowerWinTop - 0.25);
      appendBox(fPos, fNorm, fUv, bx, yBase + doorH + 0.05, bz, clearSpan, 0.09, 0.10, rotY);
      appendBox(gPos, gNorm, gUv, bx, yBase + (doorH + lowerWinTop) / 2, bz, clearSpan, lowerWinTop - doorH, 0.04, rotY);
      if (sideGlassW > 0.25) {
        appendBox(gPos, gNorm, gUv, bx - dx * (doorW / 2 + sideGlassW / 2), yBase + lowerWinTop / 2, bz - dz * (doorW / 2 + sideGlassW / 2), sideGlassW, lowerWinTop - gfFloorY, 0.04, rotY);
        appendBox(gPos, gNorm, gUv, bx + dx * (doorW / 2 + sideGlassW / 2), yBase + lowerWinTop / 2, bz + dz * (doorW / 2 + sideGlassW / 2), sideGlassW, lowerWinTop - gfFloorY, 0.04, rotY);
      }
      appendBox(fPos, fNorm, fUv, bx - dx * (doorW / 2), yBase + doorH / 2, bz - dz * (doorW / 2), 0.08, doorH, 0.14, rotY);
      appendBox(fPos, fNorm, fUv, bx + dx * (doorW / 2), yBase + doorH / 2, bz + dz * (doorW / 2), 0.08, doorH, 0.14, rotY);
    } else {
      appendBox(mPos, mNorm, mUv, bx, yBase + gfFloorY / 2 + 0.03, bz, clearSpan, gfFloorY, wallT, rotY);
      appendBox(gPos, gNorm, gUv, bx, yBase + (gfFloorY + lowerWinTop) / 2, bz, clearSpan, lowerWinTop - gfFloorY, 0.04, rotY);
      if (!isCurvedFacet) {
        for (const mf of [-0.22, 0.22]) {
          appendBox(fPos, fNorm, fUv, bx + dx * clearSpan * mf, yBase + (gfFloorY + lowerWinTop) / 2, bz + dz * clearSpan * mf, 0.06, lowerWinTop - gfFloorY, 0.09, rotY);
        }
      }
      appendBox(fPos, fNorm, fUv, bx, yBase + gfFloorY + (lowerWinTop - gfFloorY) * 0.65, bz, clearSpan, 0.06, 0.09, rotY);
      if (floorCount === 2 && style.isArchedFirstFloor && clearSpan > 1.8 && !isCurvedFacet && style.hasDoorOnFirstFloor === false) {
        appendSemiCircularArch(bx, bz, gfFloorY, lowerWinTop, clearSpan);
      }
    }

    // Upper Tier Glazed Windows (only if floorCount === 2)
    if (floorCount === 2) {
      const upperWinH = upperWinTop - upperSillY;
      appendBox(gPos, gNorm, gUv, bx, yBase + upperSillY + upperWinH / 2, bz, clearSpan, upperWinH, 0.04, rotY);
      if (!isCurvedFacet) {
        for (const mf of [-0.18, 0.18]) {
          appendBox(fPos, fNorm, fUv, bx + dx * clearSpan * mf, yBase + upperSillY + upperWinH / 2, bz + dz * clearSpan * mf, 0.06, upperWinH, 0.09, rotY);
        }
      }
      for (const hf of [0.35, 0.68]) {
        appendBox(fPos, fNorm, fUv, bx, yBase + upperSillY + upperWinH * hf, bz, clearSpan, 0.06, 0.09, rotY);
      }
      if ((style.isArchedSecondFloor ?? style.isArchedFirstFloor) && clearSpan > 1.8 && !isCurvedFacet) {
        appendSemiCircularArch(bx, bz, upperSillY, upperWinTop, clearSpan);
      }
    }
  }
}

/**
 * Builds true hollow perforated architectural facades & walkable interiors for Block A, B, C, D & E:
 * - Front, Side & Back exterior elevations receive genuine 3D recessed dark glass panels, black steel mullions,
 *   semi-circular classical arch spandrels, limestone pilasters, and open entrance portals.
 * - Shared internal party walls render cleanly once without duplicate z-fighting faces.
 */
export function buildUnitHollowBundle(
  unit: CommercialUnit,
  peerUnits: CommercialUnit[]
): UnitHollowBundle {
  const mPos: number[] = [];
  const mNorm: number[] = [];
  const mUv: number[] = [];

  const gPos: number[] = [];
  const gNorm: number[] = [];
  const gUv: number[] = [];

  const fPos: number[] = [];
  const fNorm: number[] = [];
  const fUv: number[] = [];

  const tPos: number[] = [];
  const tNorm: number[] = [];
  const tUv: number[] = [];

  const isCentral = unit.block === "C" || unit.block === "D" || unit.block === "E";
  const hasIntegratedCorridor = Boolean(!isCentral && unit.upperPolygon && unit.upperPolygon.length >= 3);
  const gfHeight = hasIntegratedCorridor ? 4.34 : unit.heightM;

  const findSharedSpans = (
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    dx: number,
    dz: number,
    edgeLen: number,
    useUpper: boolean
  ): { partner: CommercialUnit; u0: number; u1: number }[] => {
    const matches: { partner: CommercialUnit; u0: number; u1: number }[] = [];
    for (const other of peerUnits) {
      if (other.id === unit.id) continue;
      const oPoly =
        useUpper && other.upperPolygon && other.upperPolygon.length >= 3
          ? other.upperPolygon
          : other.polygon;
      for (let j = 0; j < oPoly.length; j++) {
        const [ox0, oz0] = oPoly[j];
        const [ox1, oz1] = oPoly[(j + 1) % oPoly.length];
        const oLen = Math.hypot(ox1 - ox0, oz1 - oz0);
        if (oLen < 0.14) continue;
        const odx = (ox1 - ox0) / oLen;
        const odz = (oz1 - oz0) / oLen;
        if (Math.abs(dx * odx + dz * odz) < 0.92) continue;
        // Perpendicular distance between collinear segments
        const perp = Math.abs((ox0 - x0) * -dz + (oz0 - z0) * dx);
        if (perp > 0.35) continue;
        const tA = ((ox0 - x0) * dx + (oz0 - z0) * dz) / edgeLen;
        const tB = ((ox1 - x0) * dx + (oz1 - z0) * dz) / edgeLen;
        const u0 = Math.max(0, Math.min(tA, tB));
        const u1 = Math.min(1, Math.max(tA, tB));
        if (u1 - u0 > 0.03) {
          matches.push({ partner: other, u0, u1 });
        }
      }
    }
    matches.sort((a, b) => a.u0 - b.u0);
    return matches;
  };

  // Pass 1: Ground Floor (or Full Building when no integrated corridor overhang)
  {
    const poly = unit.polygon;
    const ccwSign = signedArea(poly) > 0 ? 1 : -1;
    const openCentralConns = new Set([
      "C5:D1", "D1:C5", "D1:E2", "E2:D1", "E1:E2", "E2:E1", "C2:C3", "C3:C2",
    ]);

    for (let i = 0; i < poly.length; i++) {
      const [x0, z0] = poly[i];
      const [x1, z1] = poly[(i + 1) % poly.length];
      const edgeLen = Math.hypot(x1 - x0, z1 - z0);
      if (edgeLen < 0.14) continue;

      const dx = (x1 - x0) / edgeLen;
      const dz = (z1 - z0) / edgeLen;
      const nx = ccwSign * dz;
      const nz = -ccwSign * dx;
      const rotY = -Math.atan2(dz, dx);

      const spans = findSharedSpans(x0, z0, x1, z1, dx, dz, edgeLen, false);
      if (spans.length > 0) {
        // Partition edge into exact shared interior overlaps + uncovered exterior setback returns (fixes C1/C2 & C5/D1 2'-6" steps!)
        let cursor = 0;
        for (const sp of spans) {
          if (sp.u0 - cursor > 0.02) {
            const subLen = (sp.u0 - cursor) * edgeLen;
            if (subLen >= 0.14) {
              const sx = x0 + dx * ((cursor + sp.u0) * 0.5 * edgeLen);
              const sz = z0 + dz * ((cursor + sp.u0) * 0.5 * edgeLen);
              appendSharedWallSection(mPos, mNorm, mUv, sx, sz, dx, dz, subLen, rotY, 0, gfHeight, false);
              if (subLen < 1.5) {
                appendBox(tPos, tNorm, tUv, sx, gfHeight - 0.14, sz, subLen + 0.18, 0.28, 0.36, rotY);
              }
            }
          }
          const ov0 = Math.max(cursor, sp.u0);
          if (sp.u1 > ov0) {
            const ovLen = (sp.u1 - ov0) * edgeLen;
            if (ovLen >= 0.14 && unit.id < sp.partner.id) {
              const omx = x0 + dx * ((ov0 + sp.u1) * 0.5 * edgeLen);
              const omz = z0 + dz * ((ov0 + sp.u1) * 0.5 * edgeLen);
              const sharedH = Math.min(gfHeight, sp.partner.heightM);
              const hasPortal = openCentralConns.has(`${unit.id}:${sp.partner.id}`) && ovLen > 3.6;
              appendSharedWallSection(mPos, mNorm, mUv, omx, omz, dx, dz, ovLen, rotY, 0, sharedH, hasPortal);
            }
            cursor = Math.max(cursor, sp.u1);
          }
        }
        if (1 - cursor > 0.02) {
          const tailLen = (1 - cursor) * edgeLen;
          if (tailLen >= 0.14) {
            const tx = x0 + dx * ((cursor + 1) * 0.5 * edgeLen);
            const tz = z0 + dz * ((cursor + 1) * 0.5 * edgeLen);
            appendSharedWallSection(mPos, mNorm, mUv, tx, tz, dx, dz, tailLen, rotY, 0, gfHeight, false);
            if (tailLen < 1.5) {
              appendBox(tPos, tNorm, tUv, tx, gfHeight - 0.14, tz, tailLen + 0.18, 0.28, 0.36, rotY);
            }
          }
        }
        continue;
      }

      const nearPortal =
        (unit.doorPortals ?? []).some((dp) => pointToSegDist(dp.mid[0], dp.mid[1], x0, z0, x1, z1) < 1.2) ||
        (isCentral && edgeLen > 5.0 && (nz > 0.7 || (unit.id === "D1" && nx > 0.7))) ||
        (hasIntegratedCorridor && unit.facadeEdge && nx * (unit.facadeEdge.normal?.[0] ?? 0) + nz * (unit.facadeEdge.normal?.[1] ?? 0) > 0.6);

      const isArchedCentral =
        (unit.block === "C" && unit.id !== "C1" && nz > 0.65) ||
        (unit.id === "D1" && (nz > 0.65 || nx > 0.65));
      const isWingFull = !isCentral && !hasIntegratedCorridor; // A1, B11 -> Full 2-tier glazed facade on all Front/Back/Side faces!
      const isC1Elev = unit.id === "C1";
      const isC25D1SouthEast =
        (unit.block === "C" && unit.id !== "C1" && nz > 0.65) ||
        (unit.id === "D1" && (nz > 0.65 || nx > 0.65));

      appendExteriorGlazedEdge(
        mPos, mNorm, mUv, gPos, gNorm, gUv, fPos, fNorm, fUv, tPos, tNorm, tUv,
        x0, z0, x1, z1, dx, dz, nx, nz, edgeLen, rotY,
        {
          yBase: 0,
          floorHeight: gfHeight,
          floorCount: hasIntegratedCorridor ? 1 : 2,
          wallT: 0.28,
          isArchedFirstFloor: isCentral ? isArchedCentral : isWingFull,
          isArchedSecondFloor: isCentral ? isArchedCentral : isWingFull,
          hasDoorOnFirstFloor: Boolean(nearPortal),
          hasSlopedCanopy: unit.block === "E" && nz < -0.35 && edgeLen > 5.0,
          isD1ThreeBay: unit.id === "D1" && (nz > 0.65 || nx > 0.65),
          tallPedestalPiers: isC25D1SouthEast,
          customTiers: isC1Elev
            ? { lowerWinTop: 4.10, midBandH: 0.88, upperWinTop: 8.38 }
            : isC25D1SouthEast
            ? { lowerWinTop: 3.66, midBandH: 1.24, upperWinTop: 8.10 }
            : undefined,
        }
      );
    }
  }

  // Pass 2: Block A & B Integrated Upper Stories (First Floor + Second Floor across BOTH Front & Back!)
  if (hasIntegratedCorridor && unit.upperPolygon) {
    const uPoly = unit.upperPolygon;
    const ccwSign = signedArea(uPoly) > 0 ? 1 : -1;
    const upperH = Math.max(4.5, unit.heightM - 4.34);

    for (let i = 0; i < uPoly.length; i++) {
      const [x0, z0] = uPoly[i];
      const [x1, z1] = uPoly[(i + 1) % uPoly.length];
      const edgeLen = Math.hypot(x1 - x0, z1 - z0);
      if (edgeLen < 0.14) continue;

      const midX = (x0 + x1) / 2;
      const midZ = (z0 + z1) / 2;
      const dx = (x1 - x0) / edgeLen;
      const dz = (z1 - z0) / edgeLen;
      const nx = ccwSign * dz;
      const nz = -ccwSign * dx;
      const rotY = -Math.atan2(dz, dx);

      const spans = findSharedSpans(x0, z0, x1, z1, dx, dz, edgeLen, true);
      if (spans.length > 0) {
        if (unit.id < spans[0].partner.id) {
          appendSharedWallSection(mPos, mNorm, mUv, midX, midZ, dx, dz, edgeLen, rotY, 4.34, upperH, false);
        }
        continue;
      }

      // BOTH Front (Courtyard) and Back (NH-344 / East Drive-Thru) + Side end elevations get crisp Arched Glazed Bays!
      appendExteriorGlazedEdge(
        mPos, mNorm, mUv, gPos, gNorm, gUv, fPos, fNorm, fUv, tPos, tNorm, tUv,
        x0, z0, x1, z1, dx, dz, nx, nz, edgeLen, rotY,
        {
          yBase: 4.34,
          floorHeight: upperH,
          floorCount: 2,
          wallT: 0.28,
          isArchedFirstFloor: true,
          isArchedSecondFloor: true,
          hasDoorOnFirstFloor: false,
        }
      );
    }
  }

  return {
    masonryGeo: makeBuf(mPos, mNorm, mUv),
    glassGeo: makeBuf(gPos, gNorm, gUv),
    mullionGeo: makeBuf(fPos, fNorm, fUv),
    signTrimGeo: makeBuf(tPos, tNorm, tUv),
  };
}

// Keep backward-compatible named export
export const buildCentralUnitHollowBundle = buildUnitHollowBundle;
