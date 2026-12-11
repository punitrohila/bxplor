import * as THREE from "three";

export interface TownshipTextures {
  asphaltMap: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  grassMap: THREE.CanvasTexture;
  grassBump: THREE.CanvasTexture;
  paverMap: THREE.CanvasTexture;
  paverBump: THREE.CanvasTexture;
  limestoneMap: THREE.CanvasTexture;
  limestoneBump: THREE.CanvasTexture;
  timberMap: THREE.CanvasTexture;
  glassFacadeMap: THREE.CanvasTexture;
  glassRoughnessMap: THREE.CanvasTexture;
  glassEmissiveMap: THREE.CanvasTexture;
  villaWindowMap: THREE.CanvasTexture;
  villaEmissiveMap: THREE.CanvasTexture;
}

let cachedTextures: TownshipTextures | null = null;

function createCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  return [canvas, ctx];
}

function makeRepeatTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  srgb = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function hash2d(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Generates and caches high-resolution 512px procedural PBR Canvas2D textures
 * (albedo, roughness, bump, and night emissive maps) for realistic architectural rendering.
 */
export function getTownshipTextures(): TownshipTextures {
  if (cachedTextures) return cachedTextures;

  // 1. Detailed Asphalt + Roughness + Micro-aggregate Bump
  const [asphaltC, asphaltCtx] = createCanvas(512);
  const [asphaltRC, asphaltRCtx] = createCanvas(512);
  const [asphaltBC, asphaltBCtx] = createCanvas(512);
  asphaltCtx.fillStyle = "#222831";
  asphaltCtx.fillRect(0, 0, 512, 512);
  asphaltRCtx.fillStyle = "#d0d0d0";
  asphaltRCtx.fillRect(0, 0, 512, 512);
  asphaltBCtx.fillStyle = "#808080";
  asphaltBCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 24000; i++) {
    const x = (i * 73) % 512;
    const y = (i * 137) % 512;
    const n = hash2d(x, y);
    const v = 26 + Math.floor(n * 30);
    asphaltCtx.fillStyle = `rgb(${v},${v + 4},${v + 10})`;
    asphaltCtx.fillRect(x, y, 2, 2);

    const rv = 175 + Math.floor(n * 65);
    asphaltRCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    asphaltRCtx.fillRect(x, y, 2, 2);

    const bv = 95 + Math.floor(n * 65);
    asphaltBCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    asphaltBCtx.fillRect(x, y, 2, 2);
  }
  const asphaltMap = makeRepeatTexture(asphaltC, 36, 36, true);
  const asphaltRoughness = makeRepeatTexture(asphaltRC, 36, 36, false);
  const asphaltBump = makeRepeatTexture(asphaltBC, 36, 36, false);

  // 2. Lush Manicured Turf + Grass Micro-Bump
  const [grassC, grassCtx] = createCanvas(512);
  const [grassBC, grassBCtx] = createCanvas(512);
  grassCtx.fillStyle = "#487c45";
  grassCtx.fillRect(0, 0, 512, 512);
  grassBCtx.fillStyle = "#808080";
  grassBCtx.fillRect(0, 0, 512, 512);

  // Subtle lawn mowing stripes
  for (let s = 0; s < 8; s++) {
    grassCtx.fillStyle = s % 2 === 0 ? "rgba(255,255,255,0.025)" : "rgba(0,0,0,0.03)";
    grassCtx.fillRect(s * 64, 0, 64, 512);
  }
  for (let i = 0; i < 26000; i++) {
    const x = (i * 61) % 512;
    const y = (i * 113) % 512;
    const n = hash2d(x, y);
    const g = 92 + Math.floor(n * 48);
    const r = Math.floor(g * 0.56);
    const b = Math.floor(g * 0.52);
    grassCtx.fillStyle = `rgb(${r},${g},${b})`;
    grassCtx.fillRect(x, y, 2, 4);

    const bv = 95 + Math.floor(n * 70);
    grassBCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    grassBCtx.fillRect(x, y, 2, 3);
  }
  const grassMap = makeRepeatTexture(grassC, 54, 54, true);
  const grassBump = makeRepeatTexture(grassBC, 54, 54, false);

  // 3. Travertine / Cobblestone Plaza Pavers + Mortar Joint Bump
  const [paverC, paverCtx] = createCanvas(512);
  const [paverBC, paverBCtx] = createCanvas(512);
  paverCtx.fillStyle = "#cfc6b8";
  paverCtx.fillRect(0, 0, 512, 512);
  paverBCtx.fillStyle = "#d8d8d8";
  paverBCtx.fillRect(0, 0, 512, 512);

  for (let row = 0; row < 16; row++) {
    const y = row * 32;
    const offset = (row % 2) * 32;
    for (let col = 0; col < 9; col++) {
      const x = col * 64 + offset - 64;
      const n = hash2d(col, row);
      const tone = 196 + Math.floor(n * 24);
      paverCtx.fillStyle = `rgb(${tone},${tone - 7},${tone - 18})`;
      paverCtx.fillRect(x + 2, y + 2, 60, 28);
      paverBCtx.fillStyle = "#ededed";
      paverBCtx.fillRect(x + 2, y + 2, 60, 28);
    }
  }
  paverCtx.strokeStyle = "#91897d";
  paverCtx.lineWidth = 2;
  paverBCtx.strokeStyle = "#4a4a4a";
  paverBCtx.lineWidth = 3;
  for (let row = 0; row <= 16; row++) {
    const y = row * 32;
    paverCtx.beginPath();
    paverCtx.moveTo(0, y);
    paverCtx.lineTo(512, y);
    paverCtx.stroke();
    paverBCtx.beginPath();
    paverBCtx.moveTo(0, y);
    paverBCtx.lineTo(512, y);
    paverBCtx.stroke();
  }
  const paverMap = makeRepeatTexture(paverC, 16, 16, true);
  const paverBump = makeRepeatTexture(paverBC, 16, 16, false);

  // 4. Warm Limestone & Architectural Stucco + Subtle Plaster Bump
  const [limeC, limeCtx] = createCanvas(512);
  const [limeBC, limeBCtx] = createCanvas(512);
  limeCtx.fillStyle = "#ede6da";
  limeCtx.fillRect(0, 0, 512, 512);
  limeBCtx.fillStyle = "#888888";
  limeBCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 12000; i++) {
    const x = (i * 89) % 512;
    const y = (i * 151) % 512;
    const n = hash2d(x, y);
    const v = 224 + Math.floor(n * 22);
    limeCtx.fillStyle = `rgb(${v},${v - 7},${v - 18})`;
    limeCtx.fillRect(x, y, 2, 2);
    const bv = 115 + Math.floor(n * 35);
    limeBCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    limeBCtx.fillRect(x, y, 2, 2);
  }
  const limestoneMap = makeRepeatTexture(limeC, 2, 2, true);
  const limestoneBump = makeRepeatTexture(limeBC, 2, 2, false);

  // 5. Warm Architectural Teak Timber Slats
  const [timberC, timberCtx] = createCanvas(512);
  timberCtx.fillStyle = "#7c5030";
  timberCtx.fillRect(0, 0, 512, 512);
  for (let s = 0; s < 32; s++) {
    const x = s * 16;
    const n = hash2d(s, 7);
    const r = 118 + Math.floor(n * 34);
    const g = 74 + Math.floor(n * 24);
    const b = 42 + Math.floor(n * 16);
    timberCtx.fillStyle = `rgb(${r},${g},${b})`;
    timberCtx.fillRect(x + 1, 0, 14, 512);
    timberCtx.fillStyle = "#3a2313";
    timberCtx.fillRect(x, 0, 1, 512);
  }
  const timberMap = makeRepeatTexture(timberC, 2, 2, true);

  // 6. G+2 High-Street Commercial SCO Curtain-Wall (Ground Shopfront + Upper Glazing)
  const [glassC, glassCtx] = createCanvas(512);
  const [glassRC, glassRCtx] = createCanvas(512);
  const [emissiveC, emissiveCtx] = createCanvas(512);
  glassCtx.fillStyle = "#1f2937";
  glassCtx.fillRect(0, 0, 512, 512);
  glassRCtx.fillStyle = "#707070";
  glassRCtx.fillRect(0, 0, 512, 512);
  emissiveCtx.fillStyle = "#060a10";
  emissiveCtx.fillRect(0, 0, 512, 512);

  const cols = 4;
  const rows = 3;
  const cellW = 512 / cols;
  const cellH = 512 / rows;

  for (let r = 0; r < rows; r++) {
    const isGround = r === rows - 1;
    for (let c = 0; c < cols; c++) {
      const px = c * cellW + 9;
      const py = r * cellH + 14;
      const pw = cellW - 18;
      const ph = cellH - 22;

      const grad = glassCtx.createLinearGradient(px, py, px, py + ph);
      if (isGround) {
        grad.addColorStop(0, "#6fa3c7");
        grad.addColorStop(0.55, "#365f7d");
        grad.addColorStop(1, "#1e374a");
      } else {
        grad.addColorStop(0, "#5c8fb3");
        grad.addColorStop(0.5, "#2b506c");
        grad.addColorStop(1, "#183044");
      }
      glassCtx.fillStyle = grad;
      glassCtx.fillRect(px, py, pw, ph);

      // Glossy glass roughness vs matte mullions
      glassRCtx.fillStyle = "#1d1d1d";
      glassRCtx.fillRect(px, py, pw, ph);

      // Architectural spandrel stone band
      glassCtx.fillStyle = "#d9d0c1";
      glassCtx.fillRect(c * cellW, r * cellH, cellW, 12);

      // Subtle interior retail shelf/ceiling glow
      const lit = isGround || (r * 5 + c * 11) % 7 > 1;
      if (lit) {
        const eGrad = emissiveCtx.createLinearGradient(px, py, px, py + ph);
        eGrad.addColorStop(0, isGround ? "#ffe6ba" : "#ffd28c");
        eGrad.addColorStop(1, isGround ? "#f5aa56" : "#df8e3c");
        emissiveCtx.fillStyle = eGrad;
        emissiveCtx.fillRect(px + 3, py + 3, pw - 6, ph - 6);
      }
    }
  }
  const glassFacadeMap = makeRepeatTexture(glassC, 2, 1, true);
  const glassRoughnessMap = makeRepeatTexture(glassRC, 2, 1, false);
  const glassEmissiveMap = makeRepeatTexture(emissiveC, 2, 1, true);

  // 7. Residential Villa Glazed Sliding Door & Window Texture
  const [vwC, vwCtx] = createCanvas(256);
  const [vwEC, vwECtx] = createCanvas(256);
  vwCtx.fillStyle = "#1e293b";
  vwCtx.fillRect(0, 0, 256, 256);
  vwECtx.fillStyle = "#080c14";
  vwECtx.fillRect(0, 0, 256, 256);
  for (let c = 0; c < 2; c++) {
    const px = c * 124 + 10;
    const grad = vwCtx.createLinearGradient(px, 10, px, 246);
    grad.addColorStop(0, "#75aacf");
    grad.addColorStop(0.55, "#365f7a");
    grad.addColorStop(1, "#1e3747");
    vwCtx.fillStyle = grad;
    vwCtx.fillRect(px, 10, 112, 236);

    const eGrad = vwECtx.createLinearGradient(px, 10, px, 246);
    eGrad.addColorStop(0, "#ffe4b5");
    eGrad.addColorStop(1, "#e89f4c");
    vwECtx.fillStyle = eGrad;
    vwECtx.fillRect(px + 4, 14, 104, 228);
  }
  const villaWindowMap = makeRepeatTexture(vwC, 1, 1, true);
  const villaEmissiveMap = makeRepeatTexture(vwEC, 1, 1, true);

  cachedTextures = {
    asphaltMap,
    asphaltRoughness,
    asphaltBump,
    grassMap,
    grassBump,
    paverMap,
    paverBump,
    limestoneMap,
    limestoneBump,
    timberMap,
    glassFacadeMap,
    glassRoughnessMap,
    glassEmissiveMap,
    villaWindowMap,
    villaEmissiveMap,
  };
  return cachedTextures;
}
