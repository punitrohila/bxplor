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

/**
 * Builds true hollow perforated architectural facades & walkable interiors for any Central Island unit:
 * - Exterior street/courtyard facades get masonry piers, plinths, fascia bands, semi-circular arch spandrels
 *   (on C2..C5 & D1 BIKANERVALA South/East) or modular curtain grids (on C1 & E1/E2), open 2.5m entrance doors,
 *   transparent dark-bronze glass panes, and top parapet cornices.
 * - Shared internal party walls render neatly once with wide open connecting walkthrough arches/doors.
 */
export function buildCentralUnitHollowBundle(
  unit: CommercialUnit,
  allCentralUnits: CommercialUnit[]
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

  const poly = unit.polygon;
  const area = signedArea(poly);
  // In screen/XZ (x right, z down), area > 0 is clockwise -> outward normal is (dz, -dx); area < 0 -> (-dz, dx)
  const ccwSign = area > 0 ? 1 : -1;
  const H = unit.heightM;
  const wallT = 0.28;

  for (let i = 0; i < poly.length; i++) {
    const [x0, z0] = poly[i];
    const [x1, z1] = poly[(i + 1) % poly.length];
    const edgeLen = Math.hypot(x1 - x0, z1 - z0);
    if (edgeLen < 0.85) continue;

    const midX = (x0 + x1) / 2;
    const midZ = (z0 + z1) / 2;

    // Outward unit normal in XZ
    const dx = (x1 - x0) / edgeLen;
    const dz = (z1 - z0) / edgeLen;
    const nx = ccwSign * dz;
    const nz = -ccwSign * dx;
    const rotY = -Math.atan2(dz, dx); // local +X aligns strictly along edge direction (dx, dz)

    // Check if this edge is shared internally with another Central Island unit
    let sharedPartner: CommercialUnit | null = null;
    for (const other of allCentralUnits) {
      if (other.id === unit.id) continue;
      for (let j = 0; j < other.polygon.length; j++) {
        const [ox0, oz0] = other.polygon[j];
        const [ox1, oz1] = other.polygon[(j + 1) % other.polygon.length];
        if (Math.hypot(ox1 - ox0, oz1 - oz0) < 0.85) continue;
        if (pointToSegDist(midX, midZ, ox0, oz0, ox1, oz1) < 0.35) {
          sharedPartner = other;
          break;
        }
      }
      if (sharedPartner) break;
    }

    if (sharedPartner) {
      // Avoid duplicate geometry: only smaller unit id emits the shared party wall
      if (unit.id > sharedPartner.id) continue;

      // Determine whether internal walkthrough opening should be carved into party wall
      const openConnections = new Set([
        "C5:D1",
        "D1:C5",
        "D1:E2",
        "E2:D1",
        "E1:E2",
        "E2:E1",
        "C2:C3",
        "C3:C2",
      ]);
      const pairKey = `${unit.id}:${sharedPartner.id}`;
      const hasPortal = openConnections.has(pairKey) && edgeLen > 3.6;

      if (hasPortal) {
        const portalW = Math.min(3.2, edgeLen * 0.42);
        const sideW = (edgeLen - portalW) / 2;
        const pH = 3.5;
        // Left & right wing segments
        appendBox(mPos, mNorm, mUv, midX - dx * (portalW / 2 + sideW / 2), H / 2, midZ - dz * (portalW / 2 + sideW / 2), sideW, H, 0.22, rotY);
        appendBox(mPos, mNorm, mUv, midX + dx * (portalW / 2 + sideW / 2), H / 2, midZ + dz * (portalW / 2 + sideW / 2), sideW, H, 0.22, rotY);
        // Header wall above doorway
        appendBox(mPos, mNorm, mUv, midX, pH + (H - pH) / 2, midZ, portalW, H - pH, 0.22, rotY);
      } else {
        // Solid interior plaster partition wall (leaves rear 2.2m passage on E1/C2 if >10m? Keep clean divider with small back service pass)
        appendBox(mPos, mNorm, mUv, midX, H / 2, midZ, edgeLen, H, 0.22, rotY);
      }
      continue;
    }

    // Check if this exterior edge has open double entrance portal nearby
    const hasPortalOnEdge =
      (unit.doorPortals ?? []).some((dp) => pointToSegDist(dp.mid[0], dp.mid[1], x0, z0, x1, z1) < 1.2) ||
      (edgeLen > 5.0 && (nz > 0.7 || (unit.id === "D1" && nx > 0.7)));

    // Determine architectural bay style from FOR CONSTRUCTION CAD Elevations:
    // - C2..C5 & D1 South (nz > 0.6) & D1 East (nx > 0.6): Triple/Single Arched Neo-Classical Bays!
    // - C1 & E1 & E2: Rectangular grid-mullioned curtain storefronts!
    const isArchedFace =
      (unit.block === "C" && unit.id !== "C1" && nz > 0.65) ||
      (unit.id === "D1" && (nz > 0.65 || nx > 0.65));

    // Exact bay count: 3 grand arches on D1 South & East; ~5.4m per bay elsewhere
    const bayCount =
      unit.id === "D1" && (nz > 0.65 || nx > 0.65)
        ? 3
        : edgeLen < 3.6
        ? 1
        : Math.max(1, Math.round(edgeLen / 5.35));
    const baySpan = edgeLen / bayCount;
    const centerBayIdx = Math.floor(bayCount / 2);

    // 1. Continuous Ground Plinth + Mid Signage Fascia Band + Top Cornice Parapet
    const gfFloorY = 0.26;
    const gfWinTop = 3.92;
    const midBandH = 1.28; // 3'-4" / 3'-7¾" middle signage fascia
    const ffSillY = gfWinTop + midBandH; // 5.20m
    const ffWinTop = unit.block === "E" ? H - 1.55 : H - 1.75; // leave top signage parapet
    const topBandH = Math.max(0.95, H - ffWinTop);

    // Mid spandrel band across entire edge (supports signage boards cleanly)
    appendBox(mPos, mNorm, mUv, midX, gfWinTop + midBandH / 2, midZ, edgeLen + 0.08, midBandH, wallT + 0.06, rotY);
    // Top parapet cornice band across entire edge
    appendBox(mPos, mNorm, mUv, midX, ffWinTop + topBandH / 2, midZ, edgeLen + 0.10, topBandH, wallT + 0.10, rotY);
    // Molded projecting upper & middle cornice ledges
    appendBox(tPos, tNorm, tUv, midX + nx * 0.14, H - 0.14, midZ + nz * 0.14, edgeLen + 0.28, 0.26, 0.28, rotY);
    appendBox(tPos, tNorm, tUv, midX + nx * 0.10, ffSillY - 0.06, midZ + nz * 0.10, edgeLen + 0.22, 0.18, 0.22, rotY);

    // BLOCK-E SECTION-A Sloped Cornice Gable Canopy along NW/Apex courtyard facade
    if (unit.block === "E" && nz < -0.35 && edgeLen > 5.0) {
      appendBox(tPos, tNorm, tUv, midX + nx * 0.55, H - 0.55, midZ + nz * 0.55, edgeLen * 0.92, 0.22, 1.15, rotY);
    }

    // 2. Subdivide edge into clean structural piers + glazed window / doorway bays!
    for (let b = 0; b < bayCount; b++) {
      const t0 = b / bayCount;
      const t1 = (b + 1) / bayCount;
      const tMid = (t0 + t1) / 2;
      const px = x0 + (x1 - x0) * t0;
      const pz = z0 + (z1 - z0) * t0;
      const bx = x0 + (x1 - x0) * tMid;
      const bz = z0 + (z1 - z0) * tMid;

      const pierW = Math.min(0.66, baySpan * 0.13);
      const clearSpan = Math.max(0.6, baySpan - pierW);
      const isDoorBay = hasPortalOnEdge && b === centerBayIdx && clearSpan > 1.8;

      // Start pier at t0 (plus final pier after last bay)
      appendBox(mPos, mNorm, mUv, px + nx * 0.05, H / 2, pz + nz * 0.05, pierW, H, wallT + 0.16, rotY);
      // Classical pilaster base & capital molding
      appendBox(tPos, tNorm, tUv, px + nx * 0.11, 0.42, pz + nz * 0.11, pierW + 0.14, 0.55, wallT + 0.24, rotY);
      appendBox(tPos, tNorm, tUv, px + nx * 0.11, ffSillY - 0.12, pz + nz * 0.11, pierW + 0.14, 0.26, wallT + 0.24, rotY);
      appendBox(tPos, tNorm, tUv, px + nx * 0.11, ffWinTop - 0.08, pz + nz * 0.11, pierW + 0.14, 0.26, wallT + 0.24, rotY);

      if (b === bayCount - 1) {
        appendBox(mPos, mNorm, mUv, x1 + nx * 0.05, H / 2, z1 + nz * 0.05, pierW, H, wallT + 0.16, rotY);
      }

      // Ground Floor: either OPEN central double entrance doorway + sidelights, OR clean low curb + glass curtain
      if (isDoorBay) {
        const doorW = Math.min(2.55, clearSpan * 0.58);
        const sideGlassW = (clearSpan - doorW) / 2;
        const doorH = 3.25;
        // Transom lintel & glass transom above open double doors
        appendBox(fPos, fNorm, fUv, bx, doorH + 0.05, bz, clearSpan, 0.09, 0.10, rotY);
        appendBox(gPos, gNorm, gUv, bx, (doorH + gfWinTop) / 2, bz, clearSpan, gfWinTop - doorH, 0.04, rotY);
        // Sidelight glazing left/right of open doorway (doorway center itself stays 100% hollow open!)
        if (sideGlassW > 0.25) {
          appendBox(gPos, gNorm, gUv, bx - dx * (doorW / 2 + sideGlassW / 2), gfWinTop / 2, bz - dz * (doorW / 2 + sideGlassW / 2), sideGlassW, gfWinTop - gfFloorY, 0.04, rotY);
          appendBox(gPos, gNorm, gUv, bx + dx * (doorW / 2 + sideGlassW / 2), gfWinTop / 2, bz + dz * (doorW / 2 + sideGlassW / 2), sideGlassW, gfWinTop - gfFloorY, 0.04, rotY);
        }
        // Brushed dark-bronze vertical door jamb mullions framing the open portal
        appendBox(fPos, fNorm, fUv, bx - dx * (doorW / 2), doorH / 2, bz - dz * (doorW / 2), 0.08, doorH, 0.14, rotY);
        appendBox(fPos, fNorm, fUv, bx + dx * (doorW / 2), doorH / 2, bz + dz * (doorW / 2), 0.08, doorH, 0.14, rotY);
      } else {
        // Storefront Plinth Curb + Transparent Dark Curtain Glass + Steel Mullions
        appendBox(mPos, mNorm, mUv, bx, gfFloorY / 2 + 0.04, bz, clearSpan, gfFloorY, wallT, rotY);
        appendBox(gPos, gNorm, gUv, bx, (gfFloorY + gfWinTop) / 2, bz, clearSpan, gfWinTop - gfFloorY, 0.04, rotY);
        // Crisp vertical mullions dividing storefront glass into 3 sleek panels
        for (const mf of [-0.25, 0.25]) {
          appendBox(fPos, fNorm, fUv, bx + dx * clearSpan * mf, (gfFloorY + gfWinTop) / 2, bz + dz * clearSpan * mf, 0.06, gfWinTop - gfFloorY, 0.09, rotY);
        }
        appendBox(fPos, fNorm, fUv, bx, gfFloorY + 2.85, bz, clearSpan, 0.06, 0.09, rotY);
      }

      // First Floor Glazed Window + Black Grid Mullions + Classical Arch Spandrels on C2..C5 & D1!
      const ffWinH = ffWinTop - ffSillY;
      appendBox(gPos, gNorm, gUv, bx, ffSillY + ffWinH / 2, bz, clearSpan, ffWinH, 0.04, rotY);
      // Black steel window mullions (2 vertical + 2 horizontal bars)
      for (const mf of [-0.18, 0.18]) {
        appendBox(fPos, fNorm, fUv, bx + dx * clearSpan * mf, ffSillY + ffWinH / 2, bz + dz * clearSpan * mf, 0.06, ffWinH, 0.09, rotY);
      }
      for (const hf of [0.35, 0.68]) {
        appendBox(fPos, fNorm, fUv, bx, ffSillY + ffWinH * hf, bz, clearSpan, 0.06, 0.09, rotY);
      }

      if (isArchedFace && clearSpan > 1.8) {
        // Smooth 14-segment curved semi-circular Roman arch masonry spandrel & arch rim mullion!
        const archR = clearSpan * 0.49;
        const archDrop = Math.min(ffWinH * 0.42, archR * 0.62);
        const springY = ffWinTop - archDrop;
        const nSeg = 14;
        const hd = (wallT + 0.05) * 0.5;
        const cr = Math.cos(rotY);
        const sr = Math.sin(rotY);
        const toW = (lx: number, ly: number, lz: number): [number, number, number] => [
          bx + lx * cr + lz * sr,
          ly,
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

          // Front & back curved spandrel fascia panels (between arch curve and ffWinTop)
          for (const zSide of [-hd, hd]) {
            const nn: [number, number, number] = [
              Math.sin(rotY) * (zSide > 0 ? 1 : -1),
              0,
              Math.cos(rotY) * (zSide > 0 ? 1 : -1),
            ];
            const b0 = toW(lx0, ay0, zSide);
            const b1 = toW(lx1, ay1, zSide);
            const t1w = toW(lx1, ffWinTop + 0.02, zSide);
            const t0w = toW(lx0, ffWinTop + 0.02, zSide);
            if (zSide > 0) {
              pushTriW(b0, b1, t1w, nn);
              pushTriW(b0, t1w, t0w, nn);
            } else {
              pushTriW(b1, b0, t0w, nn);
              pushTriW(b1, t0w, t1w, nn);
            }
          }
          // Underside soffit of arch intrados connecting front (-hd) to back (+hd)
          const uN: [number, number, number] = [0, -1, 0];
          const f0 = toW(lx0, ay0, hd);
          const f1 = toW(lx1, ay1, hd);
          const r1 = toW(lx1, ay1, -hd);
          const r0 = toW(lx0, ay0, -hd);
          pushTriW(f0, r0, r1, uN);
          pushTriW(f0, r1, f1, uN);

          // Black steel arched rim mullion hugging curve
          const segMidX = (lx0 + lx1) * 0.5;
          const segMidY = (ay0 + ay1) * 0.5;
          appendBox(
            fPos,
            fNorm,
            fUv,
            bx + dx * segMidX,
            segMidY,
            bz + dz * segMidX,
            Math.hypot(lx1 - lx0, ay1 - ay0) * 0.92,
            0.08,
            0.09,
            rotY
          );
        }
        // Sculpted projecting limestone keystone ornament at arch crown
        appendBox(tPos, tNorm, tUv, bx + nx * 0.14, ffWinTop - 0.12, bz + nz * 0.14, 0.28, 0.36, 0.16, rotY);
      }
    }
  }

  return {
    masonryGeo: makeBuf(mPos, mNorm, mUv),
    glassGeo: makeBuf(gPos, gNorm, gUv),
    mullionGeo: makeBuf(fPos, fNorm, fUv),
    signTrimGeo: makeBuf(tPos, tNorm, tUv),
  };
}
