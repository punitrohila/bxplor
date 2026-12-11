import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * Normalizes a BufferGeometry to non-indexed with guaranteed position, normal,
 * and uv attributes so Three.js mergeGeometries never rejects mixed primitives.
 */
export function prepGeometry(raw: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = raw.index ? raw.toNonIndexed() : raw.clone();
  if (raw !== geo) raw.dispose();

  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  const count = geo.attributes.position.count;
  if (!geo.attributes.uv) {
    geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  for (const key of Object.keys(geo.attributes)) {
    if (key !== "position" && key !== "normal" && key !== "uv") {
      geo.deleteAttribute(key);
    }
  }
  return geo;
}

/**
 * Creates a THREE.Shape in (x, -z) space so rotating -PI/2 around X maps
 * every point cleanly to world (x, y, z) without mirroring.
 */
export function shapeFromXZ(
  points: [number, number][],
  center?: [number, number],
  scale = 1
): THREE.Shape {
  const shape = new THREE.Shape();
  if (points.length === 0) return shape;
  const cx = center ? center[0] : 0;
  const cz = center ? center[1] : 0;
  const tx = (x: number) => (center ? cx + (x - cx) * scale : x);
  const ty = (z: number) => -(center ? cz + (z - cz) * scale : z);

  shape.moveTo(tx(points[0][0]), ty(points[0][1]));
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(tx(points[i][0]), ty(points[i][1]));
  }
  shape.closePath();
  return shape;
}

/**
 * Creates a hollow perimeter ring shape (outer polygon minus inset inner hole)
 * for crisp recessed parapet roofs and perimeter masonry frames.
 */
export function ringShapeFromXZ(
  points: [number, number][],
  center: [number, number],
  outerScale: number,
  innerScale: number
): THREE.Shape {
  const outer = shapeFromXZ(points, center, outerScale);
  const hole = new THREE.Path();
  const [cx, cz] = center;
  if (points.length > 0) {
    // Wind hole opposite outer contour cleanly
    for (let i = points.length - 1; i >= 0; i--) {
      const x = cx + (points[i][0] - cx) * innerScale;
      const y = -(cz + (points[i][1] - cz) * innerScale);
      if (i === points.length - 1) hole.moveTo(x, y);
      else hole.lineTo(x, y);
    }
    hole.closePath();
    outer.holes.push(hole);
  }
  return outer;
}

const _mat = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3(1, 1, 1);
const _euler = new THREE.Euler();

/**
 * Appends an oriented architectural box into a geometry bucket with world-scaled UVs.
 */
export function pushBox(
  bucket: THREE.BufferGeometry[],
  w: number,
  h: number,
  d: number,
  cx: number,
  cy: number,
  cz: number,
  rotY = 0,
  uvTile = 0.25
): void {
  const box = new THREE.BoxGeometry(w, h, d);
  const uv = box.attributes.uv;
  if (uv && uvTile !== 1) {
    // Scale UVs loosely by average dimension for clean non-stretched architectural textures
    const sx = Math.max(0.5, Math.max(w, d) * uvTile);
    const sy = Math.max(0.5, h * uvTile);
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sy);
    }
  }
  _euler.set(0, rotY, 0);
  _quat.setFromEuler(_euler);
  _pos.set(cx, cy, cz);
  _mat.compose(_pos, _quat, _scale);
  box.applyMatrix4(_mat);
  bucket.push(prepGeometry(box));
}

/**
 * Appends an extruded XZ shape into a geometry bucket starting at world height yBase.
 */
export function pushExtrude(
  bucket: THREE.BufferGeometry[],
  shape: THREE.Shape,
  height: number,
  yBase: number,
  uvScale = 0.08
): void {
  const ext = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
  });
  ext.rotateX(-Math.PI / 2);
  ext.translate(0, yBase, 0);
  const uv = ext.attributes.uv;
  if (uv && uvScale !== 1) {
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * uvScale, uv.getY(i) * uvScale);
    }
  }
  bucket.push(prepGeometry(ext));
}

/**
 * Appends a vertical cylinder into a geometry bucket.
 */
export function pushCylinder(
  bucket: THREE.BufferGeometry[],
  rTop: number,
  rBot: number,
  height: number,
  cx: number,
  cy: number,
  cz: number,
  radialSegments = 8
): void {
  const cyl = new THREE.CylinderGeometry(rTop, rBot, height, radialSegments);
  cyl.translate(cx, cy, cz);
  bucket.push(prepGeometry(cyl));
}

/**
 * Merges a list of normalized geometries into one draw-call mesh and frees all intermediates.
 */
export function flushMergedBucket(bucket: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (bucket.length === 0) return null;
  const merged = mergeGeometries(bucket, false);
  bucket.forEach((g) => g.dispose());
  return merged;
}

/**
 * Standard 2D ray-casting point-in-polygon test in XZ coordinates.
 */
export function pointInPolygonXZ(x: number, z: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const zi = poly[i][1];
    const xj = poly[j][0];
    const zj = poly[j][1];
    const intersect = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}
