"use client";

import React, { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, ThreeEvent } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { getTownshipTextures } from "./textures";
import {
  flushMergedBucket,
  pointInPolygonXZ,
  pushBox,
  pushCylinder,
  pushExtrude,
  ringShapeFromXZ,
  shapeFromXZ,
} from "./geometryBuilder";
import type { MasterplanData, Parcel, ParcelType, TimeOfDayPreset } from "./types";

interface Props {
  data: MasterplanData;
  selectedId: string | null;
  hoveredId: string | null;
  onSelectParcel: (parcel: Parcel) => void;
  onHoverParcel: (id: string | null) => void;
  showBuildings: boolean;
  showVillas: boolean;
  showLabels: boolean;
  timeOfDay: TimeOfDayPreset;
}

const PAD_HEIGHT: Record<ParcelType, number> = {
  plot: 0.24,
  showroom: 0.28,
  food_court: 0.32,
  parking: 0.18,
  office: 0.30,
  anchor_plot: 0.30,
};

const PAD_COLORS: Record<ParcelType, string> = {
  plot: "#4d8a55",
  showroom: "#cfc3b0",
  food_court: "#d6b9a7",
  parking: "#737f8f",
  office: "#bcb5ce",
  anchor_plot: "#cca6b8",
};

interface InteractivePadEntry {
  parcel: Parcel;
  padGeo: THREE.ExtrudeGeometry;
  outlineGeo: THREE.BufferGeometry;
}

/**
 * Renders all 255 interactive CAD parcel pads along with merged 60fps PBR architecture
 * across the entire township: 114 Luxury Duplex Villas (with compound walls & driveways),
 * 134 G+2 Commercial SCOs, 4 Food Court Pavilions, Site Office, 1224 Sq.Yd. Anchor Plaza,
 * and Open Parking with Flag Plaza & instanced vehicles.
 */
export function ParcelsAndArchitecture({
  data,
  selectedId,
  hoveredId,
  onSelectParcel,
  onHoverParcel,
  showBuildings,
  showVillas,
  showLabels,
  timeOfDay,
}: Props) {
  const textures = useMemo(() => getTownshipTextures(), []);
  const isDuskOrNight = timeOfDay === "sunset" || timeOfDay === "night";

  // 1. Interactive clickable CAD parcel pads + highlight perimeter rings
  const padEntries = useMemo<InteractivePadEntry[]>(() => {
    return data.parcels.map((parcel) => {
      const padShape = shapeFromXZ(parcel.polygon);
      const padGeo = new THREE.ExtrudeGeometry(padShape, {
        depth: PAD_HEIGHT[parcel.type],
        bevelEnabled: false,
      });
      const pts = parcel.polygon.map(
        ([x, z]) => new THREE.Vector3(x, PAD_HEIGHT[parcel.type] + 0.12, z)
      );
      if (pts.length > 0) pts.push(pts[0].clone());
      const outlineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      return { parcel, padGeo, outlineGeo };
    });
  }, [data.parcels]);

  useEffect(() => {
    return () => {
      padEntries.forEach((e) => {
        e.padGeo.dispose();
        e.outlineGeo.dispose();
      });
    };
  }, [padEntries]);

  // 2. Merged Commercial Architecture (Showrooms 5..138, 4 Food Courts, Site Office, Anchor Plaza)
  const commercialGeos = useMemo(() => {
    const limestoneBucket: THREE.BufferGeometry[] = [];
    const glassBucket: THREE.BufferGeometry[] = [];
    const foodGlassBucket: THREE.BufferGeometry[] = [];
    const darkTrimBucket: THREE.BufferGeometry[] = [];
    const timberBucket: THREE.BufferGeometry[] = [];
    const waterBucket: THREE.BufferGeometry[] = [];
    const umbrellaCanopies: [number, number, number][] = [];

    for (const p of data.parcels) {
      const baseH = PAD_HEIGHT[p.type];

      if (p.type === "showroom") {
        const num = Number(p.number ?? 0);
        const roofH = 10.8 + (num % 3) * 0.45;

        // Ground plinth frame + Floor cornices + Recessed rooftop parapet
        pushExtrude(limestoneBucket, shapeFromXZ(p.polygon, p.centroid, 0.94), 0.34, baseH, 0.12);
        pushExtrude(limestoneBucket, shapeFromXZ(p.polygon, p.centroid, 0.94), 0.36, baseH + 4.1, 0.12);
        pushExtrude(limestoneBucket, shapeFromXZ(p.polygon, p.centroid, 0.94), 0.36, baseH + 7.45, 0.12);
        pushExtrude(
          limestoneBucket,
          ringShapeFromXZ(p.polygon, p.centroid, 0.94, 0.82),
          0.95,
          baseH + roofH,
          0.12
        );

        // Dark signage fascia band above ground retail & dark recessed roof deck
        pushExtrude(darkTrimBucket, shapeFromXZ(p.polygon, p.centroid, 0.95), 0.62, baseH + 3.48, 0.15);
        pushExtrude(darkTrimBucket, shapeFromXZ(p.polygon, p.centroid, 0.83), 0.18, baseH + roofH, 0.12);
        if (num % 3 === 0) {
          pushExtrude(limestoneBucket, shapeFromXZ(p.polygon, p.centroid, 0.42), 1.6, baseH + roofH, 0.15);
        }

        // Glazed retail & upper SCO curtain walls
        pushExtrude(glassBucket, shapeFromXZ(p.polygon, p.centroid, 0.88), roofH - 0.34, baseH + 0.34, 0.09);
      } else if (p.type === "food_court") {
        // Stepped travertine dining terrace
        pushExtrude(limestoneBucket, shapeFromXZ(p.polygon, p.centroid, 0.96), 0.32, baseH, 0.1);
        // Double-height glowing food hall atrium
        pushExtrude(foodGlassBucket, shapeFromXZ(p.polygon, p.centroid, 0.72), 7.6, baseH + 0.32, 0.08);
        // Projecting architectural timber pergola collar at y = 4.4 m
        pushExtrude(
          timberBucket,
          ringShapeFromXZ(p.polygon, p.centroid, 0.92, 0.72),
          0.26,
          baseH + 4.35,
          0.16
        );
        // Twin-tier sculptural roof overhang + skylight crown
        pushExtrude(darkTrimBucket, shapeFromXZ(p.polygon, p.centroid, 0.88), 0.48, baseH + 7.9, 0.1);
        pushExtrude(limestoneBucket, shapeFromXZ(p.polygon, p.centroid, 0.84), 0.35, baseH + 8.38, 0.1);
        pushExtrude(foodGlassBucket, shapeFromXZ(p.polygon, p.centroid, 0.42), 0.9, baseH + 8.73, 0.12);

        // Perimeter pergola steel columns + outdoor cafe umbrellas around plaza
        const [cx, cz] = p.centroid;
        const rad = (-p.angleDeg * Math.PI) / 180;
        const cosA = Math.cos(rad);
        const sinA = Math.sin(rad);
        const halfD = p.depthFt * 0.3048 * 0.43;
        const halfW = p.widthFt * 0.3048 * 0.43;
        for (const sx of [-1, 0, 1]) {
          for (const sz of [-1, 1]) {
            const lx = sx * halfD;
            const lz = sz * halfW;
            const wx = cx + lx * cosA + lz * sinA;
            const wz = cz - lx * sinA + lz * cosA;
            pushCylinder(darkTrimBucket, 0.14, 0.16, 4.35, wx, baseH + 2.2, wz, 6);
          }
        }
        for (const offset of [-7.5, -2.5, 2.5, 7.5]) {
          const lx = offset;
          const lz = p.widthFt * 0.3048 * 0.44;
          umbrellaCanopies.push([
            cx + lx * cosA + lz * sinA,
            baseH + 2.75,
            cz - lx * sinA + lz * cosA,
          ]);
        }
      } else if (p.type === "office") {
        // Contemporary glass Sales Pavilion + reflection pool
        pushExtrude(limestoneBucket, shapeFromXZ(p.polygon, p.centroid, 0.88), 0.3, baseH, 0.12);
        pushExtrude(foodGlassBucket, shapeFromXZ(p.polygon, p.centroid, 0.56), 6.8, baseH + 0.3, 0.08);
        pushExtrude(timberBucket, shapeFromXZ(p.polygon, p.centroid, 0.72), 0.32, baseH + 7.1, 0.16);
        pushExtrude(darkTrimBucket, shapeFromXZ(p.polygon, p.centroid, 0.76), 0.45, baseH + 7.42, 0.12);
        pushBox(
          waterBucket,
          7.2,
          0.16,
          3.4,
          p.centroid[0] - 5.2,
          baseH + 0.32,
          p.centroid[1] - 4.2,
          0,
          0.2
        );
      } else if (p.type === "anchor_plot") {
        // Flagship stepped commercial clubhouse / corner plaza
        pushExtrude(limestoneBucket, shapeFromXZ(p.polygon, p.centroid, 0.9), 0.36, baseH, 0.12);
        pushExtrude(glassBucket, shapeFromXZ(p.polygon, p.centroid, 0.64), 5.2, baseH + 0.36, 0.08);
        pushExtrude(limestoneBucket, shapeFromXZ(p.polygon, p.centroid, 0.7), 0.42, baseH + 5.56, 0.12);
        pushExtrude(foodGlassBucket, shapeFromXZ(p.polygon, p.centroid, 0.46), 4.8, baseH + 5.98, 0.08);
        pushExtrude(darkTrimBucket, shapeFromXZ(p.polygon, p.centroid, 0.54), 0.55, baseH + 10.78, 0.12);
        pushExtrude(timberBucket, shapeFromXZ(p.polygon, p.centroid, 0.35), 0.4, baseH + 11.33, 0.15);
      }
    }

    return {
      limestoneGeo: flushMergedBucket(limestoneBucket),
      glassGeo: flushMergedBucket(glassBucket),
      foodGlassGeo: flushMergedBucket(foodGlassBucket),
      darkTrimGeo: flushMergedBucket(darkTrimBucket),
      timberGeo: flushMergedBucket(timberBucket),
      waterGeo: flushMergedBucket(waterBucket),
      umbrellaCanopies,
    };
  }, [data.parcels]);

  useEffect(() => {
    return () => {
      commercialGeos.limestoneGeo?.dispose();
      commercialGeos.glassGeo?.dispose();
      commercialGeos.foodGlassGeo?.dispose();
      commercialGeos.darkTrimGeo?.dispose();
      commercialGeos.timberGeo?.dispose();
      commercialGeos.waterGeo?.dispose();
    };
  }, [commercialGeos]);

  // 3. ALL 114 Residential Luxury Villas + Compound Walls + Driveways + Garden Trees (merged for 60fps!)
  const residentialGeos = useMemo(() => {
    const plots = data.parcels.filter((p) => p.type === "plot");
    const whiteBucket: THREE.BufferGeometry[] = [];
    const sandBucket: THREE.BufferGeometry[] = [];
    const darkBucket: THREE.BufferGeometry[] = [];
    const woodBucket: THREE.BufferGeometry[] = [];
    const glassBucket: THREE.BufferGeometry[] = [];
    const drivewayBucket: THREE.BufferGeometry[] = [];
    const gardenTrees: [number, number, number][] = [];

    // Helper: checks if a point falls inside any OTHER plot (to identify shared rear party walls vs open street frontage)
    const insideOtherPlot = (x: number, z: number, selfId: string) => {
      for (const other of plots) {
        if (other.id === selfId) continue;
        if (Math.abs(other.centroid[0] - x) > 45 || Math.abs(other.centroid[1] - z) > 45) continue;
        if (pointInPolygonXZ(x, z, other.polygon)) return true;
      }
      return false;
    };

    for (let idx = 0; idx < plots.length; idx++) {
      const plot = plots[idx];
      const [cx, cz] = plot.centroid;
      const baseH = PAD_HEIGHT.plot;
      const depthM = Math.max(8.5, plot.depthFt * 0.3048);
      const widthM = Math.max(5.5, plot.widthFt * 0.3048);

      // angleDeg in JSON is atan2(dz, dx) along long axis
      let aRad = (plot.angleDeg * Math.PI) / 180;
      let fx = Math.cos(aRad);
      let fz = Math.sin(aRad);

      // Probe both ends along long axis to pick the street-facing front
      const probeDist = depthM * 0.68;
      const posOccupied = insideOtherPlot(cx + fx * probeDist, cz + fz * probeDist, plot.id);
      const negOccupied = insideOtherPlot(cx - fx * probeDist, cz - fz * probeDist, plot.id);
      if (posOccupied && !negOccupied) {
        fx = -fx;
        fz = -fz;
        aRad += Math.PI;
      }

      // Three.js rotateY(rotY) maps +X to (cos(rotY), 0, -sin(rotY)) => rotY = -aRad aligns +X with (fx, fz)!
      const rotY = -aRad;
      const rx = -fz; // right-hand lateral vector perpendicular to front (fx, fz)
      const rz = fx;

      // Shrink villa box cleanly until all 4 corners + front portico stay strictly inside plot.polygon
      let vd = Math.min(12.2, depthM * 0.6);
      let vw = Math.min(8.4, widthM * 0.72);
      for (let step = 0; step < 6; step++) {
        const hd = vd * 0.56;
        const hw = vw * 0.54;
        const corners = [
          [cx + fx * hd + rx * hw, cz + fz * hd + rz * hw],
          [cx + fx * hd - rx * hw, cz + fz * hd - rz * hw],
          [cx - fx * hd + rx * hw, cz - fz * hd + rz * hw],
          [cx - fx * hd - rx * hw, cz - fz * hd - rz * hw],
        ];
        if (corners.every(([px, pz]) => pointInPolygonXZ(px, pz, plot.polygon))) break;
        vd *= 0.86;
        vw *= 0.86;
      }

      // Center the villa slightly back toward rear setback so front has an inviting driveway + garden
      const shiftBack = -Math.min(1.6, depthM * 0.08);
      const vx = cx + fx * shiftBack;
      const vz = cz + fz * shiftBack;

      const style = (Number(plot.number ?? idx) + idx) % 4;
      const primaryWallBucket = style % 2 === 0 ? whiteBucket : sandBucket;
      const accentWallBucket = style % 2 === 0 ? sandBucket : whiteBucket;

      // 1. Travertine Plinth + Paved Front Driveway
      pushBox(sandBucket, vd + 0.8, 0.36, vw + 0.8, vx, baseH + 0.18, vz, rotY, 0.25);
      const driveDist = vd * 0.5 + Math.min(2.6, depthM * 0.14);
      pushBox(
        drivewayBucket,
        Math.min(4.6, depthM * 0.26),
        0.1,
        Math.min(vw * 0.65, 3.8),
        vx + fx * driveDist - rx * (vw * 0.14),
        baseH + 0.05,
        vz + fz * driveDist - rz * (vw * 0.14),
        rotY,
        0.35
      );

      // 2. Ground Floor Living Volume (3.4m) + Shaded Front Portico + Patio Glazing
      const gH = 3.35;
      pushBox(primaryWallBucket, vd, gH, vw, vx, baseH + 0.36 + gH / 2, vz, rotY, 0.22);
      // Ground floor front sliding glass doors & corner glass
      pushBox(
        glassBucket,
        0.16,
        2.5,
        vw * 0.54,
        vx + fx * (vd * 0.5 + 0.04) - rx * (vw * 0.12),
        baseH + 0.36 + 1.35,
        vz + fz * (vd * 0.5 + 0.04) - rz * (vw * 0.12),
        rotY,
        0.4
      );
      // Ground porch overhang slab + twin columns
      pushBox(
        darkBucket,
        2.1,
        0.24,
        vw * 0.72,
        vx + fx * (vd * 0.5 + 0.85),
        baseH + 0.36 + gH - 0.15,
        vz + fz * (vd * 0.5 + 0.85),
        rotY,
        0.3
      );

      // 3. Upper Floor Cantilevered Master Suite (3.1m) + Balcony + Timber Louvers
      const uH = 3.05;
      const uD = vd * 0.84;
      const uW = vw * 0.92;
      const ux = vx + fx * (vd * 0.08);
      const uz = vz + fz * (vd * 0.08);
      pushBox(
        accentWallBucket,
        uD,
        uH,
        uW,
        ux,
        baseH + 0.36 + gH + uH / 2,
        uz,
        rotY,
        0.22
      );
      // Upper front glass bay + side timber slat screen
      pushBox(
        glassBucket,
        0.16,
        2.35,
        uW * 0.62,
        ux + fx * (uD * 0.5 + 0.04),
        baseH + 0.36 + gH + 1.4,
        uz + fz * (uD * 0.5 + 0.04),
        rotY,
        0.4
      );
      pushBox(
        woodBucket,
        1.1,
        uH * 0.88,
        0.22,
        ux + fx * (uD * 0.42) + rx * (uW * 0.49),
        baseH + 0.36 + gH + uH * 0.48,
        uz + fz * (uD * 0.42) + rz * (uW * 0.49),
        rotY,
        0.3
      );
      // Front balcony glass railing + cantilevered roof chajja slab
      pushBox(
        glassBucket,
        0.1,
        0.95,
        vw * 0.7,
        vx + fx * (vd * 0.5 + 1.65),
        baseH + 0.36 + gH + 0.5,
        vz + fz * (vd * 0.5 + 1.65),
        rotY,
        0.5
      );
      pushBox(
        darkBucket,
        uD + 1.35,
        0.28,
        uW + 0.75,
        ux + fx * 0.35,
        baseH + 0.36 + gH + uH + 0.14,
        uz + fz * 0.35,
        rotY,
        0.25
      );

      // 4. Rooftop Parapet Wall + Stair Mumty Tower + Terrace Pergola
      const roofY = baseH + 0.36 + gH + uH + 0.28;
      // Mumty stair tower on rear half
      pushBox(
        primaryWallBucket,
        uD * 0.34,
        2.05,
        uW * 0.38,
        ux - fx * (uD * 0.22) - rx * (uW * 0.18),
        roofY + 1.0,
        uz - fz * (uD * 0.22) - rz * (uW * 0.18),
        rotY,
        0.25
      );
      pushBox(
        darkBucket,
        uD * 0.38,
        0.2,
        uW * 0.42,
        ux - fx * (uD * 0.22) - rx * (uW * 0.18),
        roofY + 2.1,
        uz - fz * (uD * 0.22) - rz * (uW * 0.18),
        rotY,
        0.25
      );
      // Warm rooftop timber pergola overhang on front terrace
      if (style === 0 || style === 2) {
        pushBox(
          woodBucket,
          1.6,
          0.14,
          uW * 0.55,
          ux + fx * (uD * 0.38),
          roofY + 2.0,
          uz + fz * (uD * 0.38),
          rotY,
          0.3
        );
      }

      // 5. Low Compound Boundary Walls (rear + two sides inside plot inset) + Gate Pillars
      const wallSpanD = Math.min(depthM * 0.88, vd + 3.8);
      const wallSpanW = Math.min(widthM * 0.9, vw + 1.4);
      const wallH = 1.15;
      // Rear wall
      const rearDist = wallSpanD * 0.48;
      if (pointInPolygonXZ(cx - fx * rearDist, cz - fz * rearDist, plot.polygon)) {
        pushBox(
          sandBucket,
          0.22,
          wallH,
          wallSpanW,
          cx - fx * rearDist,
          baseH + wallH / 2,
          cz - fz * rearDist,
          rotY,
          0.25
        );
      }
      // Left & Right side walls
      for (const side of [-1, 1]) {
        const sx = cx + rx * (side * wallSpanW * 0.48);
        const sz = cz + rz * (side * wallSpanW * 0.48);
        if (pointInPolygonXZ(sx, sz, plot.polygon)) {
          pushBox(sandBucket, wallSpanD * 0.92, wallH, 0.2, sx, baseH + wallH / 2, sz, rotY, 0.25);
        }
        // Front gate pillar pair
        const gx = cx + fx * (wallSpanD * 0.44) + rx * (side * wallSpanW * 0.36);
        const gz = cz + fz * (wallSpanD * 0.44) + rz * (side * wallSpanW * 0.36);
        if (pointInPolygonXZ(gx, gz, plot.polygon)) {
          pushBox(darkBucket, 0.48, 1.75, 0.48, gx, baseH + 0.87, gz, rotY, 0.4);
        }
      }

      // 6. Front garden tree positioned safely inside front lawn setback
      const treeX = cx + fx * (vd * 0.5 + 1.9) + rx * (vw * 0.34);
      const treeZ = cz + fz * (vd * 0.5 + 1.9) + rz * (vw * 0.34);
      if (pointInPolygonXZ(treeX, treeZ, plot.polygon)) {
        gardenTrees.push([treeX, baseH, treeZ]);
      }
    }

    return {
      villaWhiteGeo: flushMergedBucket(whiteBucket),
      villaSandGeo: flushMergedBucket(sandBucket),
      villaDarkGeo: flushMergedBucket(darkBucket),
      villaWoodGeo: flushMergedBucket(woodBucket),
      villaGlassGeo: flushMergedBucket(glassBucket),
      drivewayGeo: flushMergedBucket(drivewayBucket),
      gardenTrees,
    };
  }, [data.parcels]);

  useEffect(() => {
    return () => {
      residentialGeos.villaWhiteGeo?.dispose();
      residentialGeos.villaSandGeo?.dispose();
      residentialGeos.villaDarkGeo?.dispose();
      residentialGeos.villaWoodGeo?.dispose();
      residentialGeos.villaGlassGeo?.dispose();
      residentialGeos.drivewayGeo?.dispose();
    };
  }, [residentialGeos]);

  // 4. Shared PBR Materials
  const materials = useMemo(() => {
    const padMats: Record<ParcelType, THREE.MeshStandardMaterial> = {
      plot: new THREE.MeshStandardMaterial({
        map: textures.grassMap,
        bumpMap: textures.grassBump,
        bumpScale: 0.05,
        color: PAD_COLORS.plot,
        roughness: 0.9,
        metalness: 0.02,
      }),
      showroom: new THREE.MeshStandardMaterial({
        map: textures.paverMap,
        bumpMap: textures.paverBump,
        bumpScale: 0.04,
        color: PAD_COLORS.showroom,
        roughness: 0.78,
        metalness: 0.05,
      }),
      food_court: new THREE.MeshStandardMaterial({
        map: textures.paverMap,
        bumpMap: textures.paverBump,
        bumpScale: 0.04,
        color: PAD_COLORS.food_court,
        roughness: 0.76,
        metalness: 0.05,
      }),
      parking: new THREE.MeshStandardMaterial({
        map: textures.paverMap,
        bumpMap: textures.paverBump,
        bumpScale: 0.05,
        color: PAD_COLORS.parking,
        roughness: 0.85,
        metalness: 0.04,
      }),
      office: new THREE.MeshStandardMaterial({
        map: textures.paverMap,
        color: PAD_COLORS.office,
        roughness: 0.75,
        metalness: 0.06,
      }),
      anchor_plot: new THREE.MeshStandardMaterial({
        map: textures.paverMap,
        color: PAD_COLORS.anchor_plot,
        roughness: 0.76,
        metalness: 0.05,
      }),
    };

    const showroomGlassMat = new THREE.MeshStandardMaterial({
      map: textures.glassFacadeMap,
      roughnessMap: textures.glassRoughnessMap,
      emissiveMap: textures.glassEmissiveMap,
      emissive: new THREE.Color("#ffd089"),
      emissiveIntensity: isDuskOrNight ? 1.45 : 0.14,
      roughness: 0.35,
      metalness: 0.45,
    });

    const foodCourtGlassMat = new THREE.MeshStandardMaterial({
      map: textures.glassFacadeMap,
      roughnessMap: textures.glassRoughnessMap,
      emissiveMap: textures.glassEmissiveMap,
      color: "#ffe8d6",
      emissive: new THREE.Color("#ffb263"),
      emissiveIntensity: isDuskOrNight ? 1.65 : 0.24,
      roughness: 0.28,
      metalness: 0.4,
    });

    const limestoneMat = new THREE.MeshStandardMaterial({
      map: textures.limestoneMap,
      bumpMap: textures.limestoneBump,
      bumpScale: 0.03,
      color: "#ece5d8",
      roughness: 0.68,
      metalness: 0.08,
    });

    const darkTrimMat = new THREE.MeshStandardMaterial({
      color: "#1e2733",
      roughness: 0.42,
      metalness: 0.55,
    });

    const timberMat = new THREE.MeshStandardMaterial({
      map: textures.timberMap,
      color: "#a86b3e",
      roughness: 0.72,
      metalness: 0.05,
    });

    const waterMat = new THREE.MeshStandardMaterial({
      color: "#0ea5e9",
      roughness: 0.12,
      metalness: 0.65,
    });

    const villaWhiteMat = new THREE.MeshStandardMaterial({
      map: textures.limestoneMap,
      bumpMap: textures.limestoneBump,
      bumpScale: 0.025,
      color: "#f5f2eb",
      roughness: 0.72,
      metalness: 0.04,
    });

    const villaSandMat = new THREE.MeshStandardMaterial({
      map: textures.limestoneMap,
      bumpMap: textures.limestoneBump,
      bumpScale: 0.03,
      color: "#ded2be",
      roughness: 0.76,
      metalness: 0.04,
    });

    const villaGlassMat = new THREE.MeshStandardMaterial({
      map: textures.villaWindowMap,
      emissiveMap: textures.villaEmissiveMap,
      emissive: new THREE.Color("#ffd38d"),
      emissiveIntensity: isDuskOrNight ? 1.45 : 0.12,
      roughness: 0.18,
      metalness: 0.55,
    });

    const drivewayMat = new THREE.MeshStandardMaterial({
      map: textures.paverMap,
      bumpMap: textures.paverBump,
      bumpScale: 0.04,
      color: "#9aa3ad",
      roughness: 0.82,
      metalness: 0.05,
    });

    const hoverPadMat = new THREE.MeshStandardMaterial({
      color: "#38bdf8",
      emissive: new THREE.Color("#0284c7"),
      emissiveIntensity: 0.45,
      roughness: 0.5,
    });

    const selectedPadMat = new THREE.MeshStandardMaterial({
      color: "#f59e0b",
      emissive: new THREE.Color("#d97706"),
      emissiveIntensity: 0.6,
      roughness: 0.45,
    });

    return {
      padMats,
      showroomGlassMat,
      foodCourtGlassMat,
      limestoneMat,
      darkTrimMat,
      timberMat,
      waterMat,
      villaWhiteMat,
      villaSandMat,
      villaGlassMat,
      drivewayMat,
      hoverPadMat,
      selectedPadMat,
    };
  }, [textures, isDuskOrNight]);

  useEffect(() => {
    return () => {
      Object.values(materials.padMats).forEach((m) => m.dispose());
      materials.showroomGlassMat.dispose();
      materials.foodCourtGlassMat.dispose();
      materials.limestoneMat.dispose();
      materials.darkTrimMat.dispose();
      materials.timberMat.dispose();
      materials.waterMat.dispose();
      materials.villaWhiteMat.dispose();
      materials.villaSandMat.dispose();
      materials.villaGlassMat.dispose();
      materials.drivewayMat.dispose();
      materials.hoverPadMat.dispose();
      materials.selectedPadMat.dispose();
    };
  }, [materials]);

  // 5. Open Parking Cars + Stripes filtered strictly inside parking.polygon
  const parkingParcel = useMemo(
    () => data.parcels.find((p) => p.type === "parking"),
    [data.parcels]
  );

  const parkingItems = useMemo(() => {
    if (!parkingParcel) return { cars: [], stripes: [] };
    const [cx, cz] = parkingParcel.centroid;
    const cars: { x: number; z: number; rotY: number; color: string }[] = [];
    const stripes: { x: number; z: number }[] = [];
    const palette = ["#f1f5f9", "#334155", "#1d4ed8", "#991b1b", "#475569", "#0f766e", "#d97706"];

    for (let row = -2; row <= 2; row++) {
      const z = cz + row * 5.4;
      for (let col = -8; col <= 8; col++) {
        const x = cx + col * 3.1;
        if (!pointInPolygonXZ(x, z, parkingParcel.polygon)) continue;
        // Leave clear center aisle around Flag Plaza
        if (Math.hypot(x - data.landmarks.flagPlaza[0], z - data.landmarks.flagPlaza[1]) < 8.5) continue;
        stripes.push({ x: x - 1.5, z });
        if ((col + row * 3) % 4 !== 0) {
          cars.push({
            x,
            z,
            rotY: row % 2 === 0 ? 0 : Math.PI,
            color: palette[Math.abs(col * 3 + row * 5) % palette.length],
          });
        }
      }
    }
    return { cars, stripes };
  }, [parkingParcel, data.landmarks.flagPlaza]);

  const carBodyRef = useRef<THREE.InstancedMesh>(null);
  const carCabinRef = useRef<THREE.InstancedMesh>(null);
  const stripeRef = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    if (carBodyRef.current && carCabinRef.current) {
      parkingItems.cars.forEach((car, i) => {
        dummy.position.set(car.x, PAD_HEIGHT.parking + 0.42, car.z);
        dummy.rotation.set(0, car.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        carBodyRef.current!.setMatrixAt(i, dummy.matrix);
        carBodyRef.current!.setColorAt(i, color.set(car.color));

        dummy.position.set(car.x, PAD_HEIGHT.parking + 0.88, car.z);
        dummy.updateMatrix();
        carCabinRef.current!.setMatrixAt(i, dummy.matrix);
      });
      carBodyRef.current.instanceMatrix.needsUpdate = true;
      if (carBodyRef.current.instanceColor) carBodyRef.current.instanceColor.needsUpdate = true;
      carCabinRef.current.instanceMatrix.needsUpdate = true;
    }
    if (stripeRef.current) {
      parkingItems.stripes.forEach((st, i) => {
        dummy.position.set(st.x, PAD_HEIGHT.parking + 0.02, st.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        stripeRef.current!.setMatrixAt(i, dummy.matrix);
      });
      stripeRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [parkingItems]);

  // 6. Plot Front-Garden Trees + Food Court Umbrellas (InstancedMesh)
  const gardenTrunkRef = useRef<THREE.InstancedMesh>(null);
  const gardenCrownRef = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    if (!gardenTrunkRef.current || !gardenCrownRef.current) return;
    const dummy = new THREE.Object3D();
    residentialGeos.gardenTrees.forEach(([x, y, z], i) => {
      const s = 0.78 + (i % 4) * 0.08;
      dummy.position.set(x, y + 0.85 * s, z);
      dummy.rotation.set(0, i * 0.7, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      gardenTrunkRef.current!.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, y + 1.85 * s, z);
      dummy.updateMatrix();
      gardenCrownRef.current!.setMatrixAt(i, dummy.matrix);
    });
    gardenTrunkRef.current.instanceMatrix.needsUpdate = true;
    gardenCrownRef.current.instanceMatrix.needsUpdate = true;
  }, [residentialGeos.gardenTrees]);

  const umbrellaRef = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    if (!umbrellaRef.current || commercialGeos.umbrellaCanopies.length === 0) return;
    const dummy = new THREE.Object3D();
    commercialGeos.umbrellaCanopies.forEach(([x, y, z], i) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      umbrellaRef.current!.setMatrixAt(i, dummy.matrix);
    });
    umbrellaRef.current.instanceMatrix.needsUpdate = true;
  }, [commercialGeos.umbrellaCanopies]);

  // Animated Flag on Flag Plaza
  const flagRef = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!flagRef.current) return;
    const t = clock.getElapsedTime();
    flagRef.current.rotation.y = Math.sin(t * 2.1) * 0.14 + 0.35;
  });

  const hoveredParcel = useMemo(
    () =>
      hoveredId && hoveredId !== selectedId
        ? data.parcels.find((p) => p.id === hoveredId) ?? null
        : null,
    [data.parcels, selectedId, hoveredId]
  );

  const handlePointerOver = (e: ThreeEvent<PointerEvent>, id: string) => {
    e.stopPropagation();
    document.body.style.cursor = "pointer";
    onHoverParcel(id);
  };

  const handlePointerOut = () => {
    document.body.style.cursor = "auto";
    onHoverParcel(null);
  };

  const handleClick = (e: ThreeEvent<MouseEvent>, parcel: Parcel) => {
    e.stopPropagation();
    onSelectParcel(parcel);
  };

  return (
    <group name="ParcelsAndArchitecture">
      {/* All 255 Interactive CAD Parcel Pads */}
      {padEntries.map(({ parcel, padGeo, outlineGeo }) => {
        const isSelected = parcel.id === selectedId;
        const isHovered = parcel.id === hoveredId;
        const padMat = isSelected
          ? materials.selectedPadMat
          : isHovered
            ? materials.hoverPadMat
            : materials.padMats[parcel.type];

        return (
          <group key={parcel.id}>
            <mesh
              geometry={padGeo}
              material={padMat}
              rotation={[-Math.PI / 2, 0, 0]}
              position={[0, 0.01, 0]}
              receiveShadow
              castShadow
              onPointerOver={(e) => handlePointerOver(e, parcel.id)}
              onPointerOut={handlePointerOut}
              onClick={(e) => handleClick(e, parcel)}
            />
            {(isSelected || isHovered) && (
              <lineLoop geometry={outlineGeo}>
                <lineBasicMaterial color={isSelected ? "#fbbf24" : "#38bdf8"} />
              </lineLoop>
            )}
          </group>
        );
      })}

      {/* Merged G+2 Commercial SCOs, 4 Food Courts, Site Office & Anchor Plaza */}
      {showBuildings && (
        <group name="CommercialBuildings">
          {commercialGeos.limestoneGeo && (
            <mesh
              geometry={commercialGeos.limestoneGeo}
              material={materials.limestoneMat}
              castShadow
              receiveShadow
            />
          )}
          {commercialGeos.glassGeo && (
            <mesh
              geometry={commercialGeos.glassGeo}
              material={materials.showroomGlassMat}
              castShadow
              receiveShadow
            />
          )}
          {commercialGeos.foodGlassGeo && (
            <mesh
              geometry={commercialGeos.foodGlassGeo}
              material={materials.foodCourtGlassMat}
              castShadow
              receiveShadow
            />
          )}
          {commercialGeos.darkTrimGeo && (
            <mesh
              geometry={commercialGeos.darkTrimGeo}
              material={materials.darkTrimMat}
              castShadow
              receiveShadow
            />
          )}
          {commercialGeos.timberGeo && (
            <mesh
              geometry={commercialGeos.timberGeo}
              material={materials.timberMat}
              castShadow
              receiveShadow
            />
          )}
          {commercialGeos.waterGeo && (
            <mesh geometry={commercialGeos.waterGeo} material={materials.waterMat} receiveShadow />
          )}
          {commercialGeos.umbrellaCanopies.length > 0 && (
            <instancedMesh
              ref={umbrellaRef}
              args={[undefined, undefined, commercialGeos.umbrellaCanopies.length]}
              castShadow
            >
              <coneGeometry args={[1.6, 0.65, 8]} />
              <meshStandardMaterial color="#f59e0b" roughness={0.65} />
            </instancedMesh>
          )}
        </group>
      )}

      {/* ALL 114 Residential Luxury Villas + Compound Walls + Driveways + Garden Shrubs */}
      {showVillas && (
        <group name="All114ResidentialVillas">
          {residentialGeos.villaWhiteGeo && (
            <mesh
              geometry={residentialGeos.villaWhiteGeo}
              material={materials.villaWhiteMat}
              castShadow
              receiveShadow
            />
          )}
          {residentialGeos.villaSandGeo && (
            <mesh
              geometry={residentialGeos.villaSandGeo}
              material={materials.villaSandMat}
              castShadow
              receiveShadow
            />
          )}
          {residentialGeos.villaDarkGeo && (
            <mesh
              geometry={residentialGeos.villaDarkGeo}
              material={materials.darkTrimMat}
              castShadow
              receiveShadow
            />
          )}
          {residentialGeos.villaWoodGeo && (
            <mesh
              geometry={residentialGeos.villaWoodGeo}
              material={materials.timberMat}
              castShadow
              receiveShadow
            />
          )}
          {residentialGeos.villaGlassGeo && (
            <mesh
              geometry={residentialGeos.villaGlassGeo}
              material={materials.villaGlassMat}
              castShadow
              receiveShadow
            />
          )}
          {residentialGeos.drivewayGeo && (
            <mesh
              geometry={residentialGeos.drivewayGeo}
              material={materials.drivewayMat}
              receiveShadow
            />
          )}
          {residentialGeos.gardenTrees.length > 0 && (
            <>
              <instancedMesh
                ref={gardenTrunkRef}
                args={[undefined, undefined, residentialGeos.gardenTrees.length]}
                castShadow
              >
                <cylinderGeometry args={[0.1, 0.15, 1.7, 6]} />
                <meshStandardMaterial color="#5c402c" roughness={0.9} />
              </instancedMesh>
              <instancedMesh
                ref={gardenCrownRef}
                args={[undefined, undefined, residentialGeos.gardenTrees.length]}
                castShadow
                receiveShadow
              >
                <dodecahedronGeometry args={[1.05, 1]} />
                <meshStandardMaterial color="#3f8548" roughness={0.82} />
              </instancedMesh>
            </>
          )}
        </group>
      )}

      {/* Flag Plaza Monument & Parked Vehicles inside Open Parking */}
      <group position={[data.landmarks.flagPlaza[0], PAD_HEIGHT.parking, data.landmarks.flagPlaza[1]]}>
        <mesh position={[0, 0.25, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[4.4, 4.9, 0.5, 12]} />
          <meshStandardMaterial map={textures.paverMap} color="#dcd4c6" roughness={0.75} />
        </mesh>
        <mesh position={[0, 0.65, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[2.5, 3.0, 0.45, 12]} />
          <meshStandardMaterial color="#334155" roughness={0.5} />
        </mesh>
        <mesh position={[0, 8.4, 0]} castShadow>
          <cylinderGeometry args={[0.12, 0.22, 16, 12]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.85} roughness={0.2} />
        </mesh>
        <mesh ref={flagRef} position={[1.75, 15.2, 0]} castShadow>
          <boxGeometry args={[3.5, 2.0, 0.06]} />
          <meshStandardMaterial
            color="#12a8f6"
            emissive="#0284c7"
            emissiveIntensity={isDuskOrNight ? 0.9 : 0.35}
            roughness={0.55}
          />
        </mesh>
      </group>

      {parkingItems.stripes.length > 0 && (
        <instancedMesh ref={stripeRef} args={[undefined, undefined, parkingItems.stripes.length]}>
          <boxGeometry args={[0.12, 0.02, 4.2]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.6} />
        </instancedMesh>
      )}

      {parkingItems.cars.length > 0 && (
        <group name="ParkedCars">
          <instancedMesh ref={carBodyRef} args={[undefined, undefined, parkingItems.cars.length]} castShadow>
            <boxGeometry args={[1.85, 0.72, 4.15]} />
            <meshStandardMaterial roughness={0.32} metalness={0.5} />
          </instancedMesh>
          <instancedMesh ref={carCabinRef} args={[undefined, undefined, parkingItems.cars.length]} castShadow>
            <boxGeometry args={[1.55, 0.52, 2.15]} />
            <meshStandardMaterial color="#1e293b" roughness={0.2} metalness={0.65} />
          </instancedMesh>
        </group>
      )}

      {/* Hovered Parcel Floating Badge */}
      {hoveredParcel && (
        <Html
          position={[
            hoveredParcel.centroid[0],
            hoveredParcel.type === "plot" ? (showVillas ? 9.5 : 3.5) : showBuildings ? 14.5 : 3.8,
            hoveredParcel.centroid[1],
          ]}
          center
          zIndexRange={[30, 0]}
        >
          <div className="pointer-events-none whitespace-nowrap rounded-xl border border-sky-400/60 bg-slate-950/92 px-3 py-1.5 text-center shadow-2xl backdrop-blur-md">
            <div className="text-xs font-bold text-white">{hoveredParcel.label}</div>
            <div className="text-[10px] font-medium text-sky-300">
              {hoveredParcel.sqYards} Sq.Yd. · {hoveredParcel.widthFt}&apos; × {hoveredParcel.depthFt}&apos;
            </div>
          </div>
        </Html>
      )}

      {/* Major Zone Landmarks */}
      {showLabels && (
        <group name="ZoneLandmarks">
          {[
            { pos: data.landmarks.foodCourts, label: "4 FOOD COURTS (50'×91')", color: "border-rose-400/50 text-rose-200" },
            { pos: data.landmarks.parking, label: "OPEN PARKING · 2,056 SQ.YD.", color: "border-sky-400/50 text-sky-200" },
            { pos: data.landmarks.office, label: "SITE OFFICE · 765 SQ.YD.", color: "border-violet-400/50 text-violet-200" },
            { pos: data.landmarks.anchorPlot, label: "ANCHOR PLOT · 1,224 SQ.YD.", color: "border-pink-400/50 text-pink-200" },
            { pos: data.landmarks.resWest, label: "RESIDENTIAL WEST SECTOR", color: "border-emerald-400/50 text-emerald-200" },
            { pos: data.landmarks.resSouth, label: "RESIDENTIAL SOUTH SECTOR", color: "border-emerald-400/50 text-emerald-200" },
          ].map((lm) => (
            <Html
              key={lm.label}
              position={[lm.pos[0], showBuildings ? 16.5 : 7, lm.pos[1]]}
              center
              zIndexRange={[10, 0]}
            >
              <div
                className={`pointer-events-none whitespace-nowrap rounded-full border bg-slate-950/85 px-2.5 py-0.5 text-[10px] font-semibold tracking-wider shadow-lg backdrop-blur-md ${lm.color}`}
              >
                {lm.label}
              </div>
            </Html>
          ))}
        </group>
      )}
    </group>
  );
}
