"use client";

import * as THREE from "three";

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

const textureCache = new Map<string, THREE.CanvasTexture>();

function createCachedTexture(
  key: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  options?: {
    repeatX?: number;
    repeatY?: number;
    srgb?: boolean;
    clamp?: boolean;
  }
): THREE.CanvasTexture {
  const existing = textureCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    draw(ctx, width, height);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = options?.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = options?.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if (options?.repeatX || options?.repeatY) {
    tex.repeat.set(options.repeatX ?? 1, options.repeatY ?? 1);
  }
  tex.colorSpace = options?.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Helper: paint rich architectural interior depth + subtle diagonal sky-reflection sheen
 * inside a clipped window region!
 */
function paintRichInteriorWindow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  warmTone: "cafe" | "boutique" | "dining"
) {
  // Deep warm architectural interior gradient
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  if (warmTone === "dining") {
    grad.addColorStop(0, "#1c1714");
    grad.addColorStop(0.22, "#4a3320");
    grad.addColorStop(0.55, "#f3c77c");
    grad.addColorStop(0.84, "#a86932");
    grad.addColorStop(1, "#2a1c12");
  } else if (warmTone === "boutique") {
    grad.addColorStop(0, "#1d222c");
    grad.addColorStop(0.25, "#5c4734");
    grad.addColorStop(0.58, "#f8dca0");
    grad.addColorStop(0.86, "#ba7e42");
    grad.addColorStop(1, "#2f231a");
  } else {
    grad.addColorStop(0, "#231c18");
    grad.addColorStop(0.28, "#6b4728");
    grad.addColorStop(0.56, "#ffe1a6");
    grad.addColorStop(0.86, "#be7736");
    grad.addColorStop(1, "#332014");
  }
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);

  // Warm recessed ceiling cove glow + pendant chandelier orbs
  for (let i = 0; i < 3; i++) {
    const lx = x + w * (0.22 + i * 0.28);
    const ly = y + h * 0.28;
    const rad = ctx.createRadialGradient(lx, ly, 3, lx, ly, w * 0.24);
    rad.addColorStop(0, "rgba(255, 250, 232, 0.92)");
    rad.addColorStop(0.35, "rgba(255, 212, 132, 0.42)");
    rad.addColorStop(1, "rgba(255, 180, 90, 0)");
    ctx.fillStyle = rad;
    ctx.fillRect(x, y, w, h);

    // Subtle hanging pendant cord & silhouette
    ctx.strokeStyle = "rgba(28, 22, 18, 0.55)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(lx, y);
    ctx.lineTo(lx, ly - 6);
    ctx.stroke();
  }

  // Interior architectural shelving / dining booth depth silhouettes
  ctx.fillStyle = "rgba(32, 22, 16, 0.42)";
  ctx.fillRect(x + w * 0.08, y + h * 0.68, w * 0.84, h * 0.06);
  ctx.fillRect(x + w * 0.14, y + h * 0.78, w * 0.22, h * 0.22);
  ctx.fillRect(x + w * 0.64, y + h * 0.76, w * 0.24, h * 0.24);

  // Subtle diagonal sky-reflection sheen across glass
  const sheen = ctx.createLinearGradient(x, y, x + w, y + h);
  sheen.addColorStop(0, "rgba(180, 220, 255, 0.20)");
  sheen.addColorStop(0.35, "rgba(255, 255, 255, 0.02)");
  sheen.addColorStop(0.52, "rgba(210, 235, 255, 0.16)");
  sheen.addColorStop(0.62, "rgba(255, 255, 255, 0.0)");
  sheen.addColorStop(1, "rgba(165, 205, 245, 0.08)");
  ctx.fillStyle = sheen;
  ctx.fillRect(x, y, w, h);
}

/**
 * Honed warm travertine stone ashlar texture (albedo + bump)
 */
export function getTravertineTextures() {
  const map = createCachedTexture(
    "travertine-map-v2",
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = "#e6dac6";
      ctx.fillRect(0, 0, w, h);
      const rows = 8;
      const cols = 4;
      const rh = h / rows;
      const cw = w / cols;
      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * (cw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const x = c * cw + offset;
          const y = r * rh;
          const seed = Math.sin(r * 17.3 + c * 31.7) * 0.5 + 0.5;
          const lum = Math.round(218 + seed * 16);
          ctx.fillStyle = `rgb(${lum + 8}, ${lum - 2}, ${lum - 20})`;
          ctx.fillRect(x + 1, y + 1, cw - 2, rh - 2);
          ctx.strokeStyle = `rgba(145, 126, 102, ${0.07 + seed * 0.08})`;
          ctx.lineWidth = 1;
          for (let v = 0; v < 4; v++) {
            const vy = y + ((v + 0.5) / 4) * rh;
            ctx.beginPath();
            ctx.moveTo(x + 2, vy);
            ctx.lineTo(x + cw - 2, vy + (seed - 0.5) * 4);
            ctx.stroke();
          }
        }
        ctx.fillStyle = "rgba(110, 96, 78, 0.22)";
        ctx.fillRect(0, r * rh, w, 1.5);
      }
    },
    { repeatX: 0.22, repeatY: 0.22 }
  );

  const bumpMap = createCachedTexture(
    "travertine-bump-v2",
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = "#c8c8c8";
      ctx.fillRect(0, 0, w, h);
      const rows = 8;
      const rh = h / rows;
      ctx.fillStyle = "#585858";
      for (let r = 0; r < rows; r++) ctx.fillRect(0, r * rh, w, 2);
    },
    { repeatX: 0.22, repeatY: 0.22, srgb: false }
  );

  return { map, bumpMap };
}

/**
 * Fluted teakwood soffit texture for 13' Wide Corridors
 */
export function getFlutedWoodTexture(): THREE.CanvasTexture {
  return createCachedTexture(
    "fluted-wood-v2",
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = "#5a361e";
      ctx.fillRect(0, 0, w, h);
      const slats = 24;
      const sw = w / slats;
      for (let i = 0; i < slats; i++) {
        const x = i * sw;
        const grad = ctx.createLinearGradient(x, 0, x + sw, 0);
        grad.addColorStop(0, "#3a2010");
        grad.addColorStop(0.2, "#8c5733");
        grad.addColorStop(0.55, "#a66c41");
        grad.addColorStop(0.85, "#6b3e22");
        grad.addColorStop(1, "#2c170b");
        ctx.fillStyle = grad;
        ctx.fillRect(x, 0, sw, h);
      }
    },
    { repeatX: 0.35, repeatY: 0.35 }
  );
}

/**
 * European Fan-Pattern (Concentric Arc) Granite Cobblestone Pavers (albedo + bump)
 */
export function getPlazaPaverTextures() {
  const map = createCachedTexture(
    "plaza-cobble-fan-map-v2",
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = "#a5acb6";
      ctx.fillRect(0, 0, w, h);
      const fanSize = 128;
      for (let row = -1; row <= Math.ceil(h / (fanSize * 0.65)) + 1; row++) {
        const yOff = row * (fanSize * 0.65);
        const xShift = (row % 2) * (fanSize * 0.5);
        for (let col = -1; col <= Math.ceil(w / fanSize) + 1; col++) {
          const cx = col * fanSize + xShift;
          const cy = yOff + fanSize * 0.72;
          for (let ring = 1; ring <= 5; ring++) {
            const r = ring * 13.5;
            const stones = 4 + ring * 2;
            const startAng = Math.PI * 1.12;
            const endAng = Math.PI * 1.88;
            for (let s = 0; s < stones; s++) {
              const am = startAng + ((endAng - startAng) * (s + 0.43)) / stones;
              const sx = cx + Math.cos(am) * r;
              const sy = cy + Math.sin(am) * r;
              const seed = Math.sin(row * 17.1 + col * 31.3 + ring * 7.7 + s * 13.9) * 0.5 + 0.5;
              const v = Math.round(162 + seed * 42);
              ctx.save();
              ctx.translate(sx, sy);
              ctx.rotate(am + Math.PI / 2);
              ctx.fillStyle = `rgb(${v}, ${v + 2}, ${v + 6})`;
              ctx.fillRect(-5.2, -4.5, 10.4, 9.0);
              ctx.strokeStyle = "rgba(58, 66, 78, 0.48)";
              ctx.lineWidth = 1.2;
              ctx.strokeRect(-5.2, -4.5, 10.4, 9.0);
              ctx.restore();
            }
          }
        }
      }
    },
    { repeatX: 0.24, repeatY: 0.24 }
  );

  const bumpMap = createCachedTexture(
    "plaza-cobble-fan-bump-v2",
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = "#505050";
      ctx.fillRect(0, 0, w, h);
      const fanSize = 64;
      for (let row = -1; row <= 8; row++) {
        const yOff = row * (fanSize * 0.65);
        const xShift = (row % 2) * (fanSize * 0.5);
        for (let col = -1; col <= 6; col++) {
          const cx = col * fanSize + xShift;
          const cy = yOff + fanSize * 0.72;
          for (let ring = 1; ring <= 5; ring++) {
            const r = ring * 6.8;
            const stones = 4 + ring * 2;
            for (let s = 0; s < stones; s++) {
              const am = Math.PI * 1.12 + (Math.PI * 0.76 * (s + 0.43)) / stones;
              const sx = cx + Math.cos(am) * r;
              const sy = cy + Math.sin(am) * r;
              ctx.save();
              ctx.translate(sx, sy);
              ctx.rotate(am + Math.PI / 2);
              ctx.fillStyle = "#e0e0e0";
              ctx.fillRect(-2.4, -2.1, 4.8, 4.2);
              ctx.restore();
            }
          }
        }
      }
    },
    { repeatX: 0.24, repeatY: 0.24, srgb: false }
  );

  return { map, bumpMap };
}

/**
 * Specular Asphalt Albedo + Roughness Map (so golden-hour sun & headlights glint off blacktop!)
 */
export function getAsphaltTextures() {
  const map = createCachedTexture(
    "asphalt-map-v2",
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = "#262b33";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 6000; i++) {
        const px = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1) * w;
        const py = Math.abs((Math.sin(i * 78.233) * 43758.5453) % 1) * h;
        const shade = i % 3 === 0 ? 54 : i % 3 === 1 ? 30 : 42;
        ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
        ctx.fillRect(px, py, 2, 2);
      }
    },
    { repeatX: 16, repeatY: 2 }
  );

  const roughnessMap = createCachedTexture(
    "asphalt-rough-v2",
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = "#8a8a8a"; // ~0.54 base roughness
      ctx.fillRect(0, 0, w, h);
      // Subtle wheel-track sheen bands (smoother = darker)
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, "#a8a8a8");
      grad.addColorStop(0.28, "#5e5e5e");
      grad.addColorStop(0.5, "#9c9c9c");
      grad.addColorStop(0.72, "#5e5e5e");
      grad.addColorStop(1, "#a8a8a8");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 2000; i++) {
        const px = Math.abs((Math.sin(i * 45.12) * 19384.2) % 1) * w;
        const py = Math.abs((Math.sin(i * 91.77) * 19384.2) % 1) * h;
        ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.16)" : "rgba(40,40,40,0.2)";
        ctx.fillRect(px, py, 3, 3);
      }
    },
    { repeatX: 16, repeatY: 2, srgb: false }
  );

  return { map, roughnessMap };
}

/**
 * Rich natural surrounding landscape grass/earth texture (eliminates flat green plane!)
 */
export function getGrassTerrainTexture(): THREE.CanvasTexture {
  return createCachedTexture(
    "terrain-grass-v2",
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = "#485e3a";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 4500; i++) {
        const px = Math.abs((Math.sin(i * 19.13) * 43758.5) % 1) * w;
        const py = Math.abs((Math.sin(i * 63.71) * 43758.5) % 1) * h;
        const r = 4 + (i % 9);
        ctx.fillStyle =
          i % 4 === 0
            ? "rgba(88, 114, 62, 0.25)"
            : i % 4 === 1
            ? "rgba(54, 72, 42, 0.28)"
            : i % 4 === 2
            ? "rgba(104, 102, 70, 0.14)"
            : "rgba(62, 86, 48, 0.24)";
        ctx.fillRect(px, py, r, r);
      }
    },
    { repeatX: 28, repeatY: 28 }
  );
}

/**
 * Soft Radial Ambient-Occlusion Contact Shadow under every 3D vehicle (GTA 6 grounding!)
 */
export function getCarShadowTexture(): THREE.CanvasTexture {
  return createCachedTexture(
    "car-ao-shadow",
    256,
    128,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.scale(1, 0.5);
      const grad = ctx.createRadialGradient(w / 2, h, 14, w / 2, h, w * 0.48);
      grad.addColorStop(0, "rgba(5, 8, 14, 0.72)");
      grad.addColorStop(0.55, "rgba(5, 8, 14, 0.52)");
      grad.addColorStop(0.82, "rgba(5, 8, 14, 0.16)");
      grad.addColorStop(1, "rgba(5, 8, 14, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h * 2);
      ctx.restore();
    },
    { clamp: true }
  );
}

/**
 * Per-pixel PBR 1024x1024 Neo-Classical Facade Set (albedo + roughnessMap + bumpMap!)
 * Glass panes = roughness 0.07 (#121212) mirror-reflective; stone/brick/stucco = 0.82 (#d2d2d2) matte!
 */
export function getPBRFacadeSet(
  style: "central_cream" | "red_brick" | "sage_green" | "block_e_charcoal" | "wing_cream" | "wing_peach" | "wing_sage" | "recessed_ground"
): PBRTextureSet {
  const isUpperOnly = style.startsWith("wing_");
  const isGroundOnly = style === "recessed_ground";

  const drawWallAndWindows = (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    pass: "albedo" | "rough" | "bump"
  ) => {
    const isAlbedo = pass === "albedo";
    const isRough = pass === "rough";

    // 1. Base Wall Surface
    if (isAlbedo) {
      const bgMap: Record<typeof style, string> = {
        central_cream: "#ece3d3",
        red_brick: "#9b4834",
        sage_green: "#677a57",
        block_e_charcoal: "#4c4641",
        wing_cream: "#eae1d1",
        wing_peach: "#d68a68",
        wing_sage: "#728561",
        recessed_ground: "#e8dfd0",
      };
      ctx.fillStyle = bgMap[style];
      ctx.fillRect(0, 0, w, h);

      // Subtle masonry / ashlar courses
      ctx.strokeStyle =
        style === "red_brick"
          ? "rgba(235, 218, 198, 0.28)"
          : style === "block_e_charcoal"
          ? "rgba(25, 22, 20, 0.22)"
          : "rgba(155, 138, 114, 0.18)";
      ctx.lineWidth = style === "red_brick" ? 2 : 1.5;
      const step = style === "red_brick" ? 24 : 52;
      for (let y = 0; y < h; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    } else if (isRough) {
      ctx.fillStyle = "#d4d4d4"; // ~0.83 matte stone/stucco
      ctx.fillRect(0, 0, w, h);
    } else {
      ctx.fillStyle = "#b8b8b8";
      ctx.fillRect(0, 0, w, h);
    }

    // 2. Classical Pilasters & Horizontal Molded Cornices
    const trimColor = style === "block_e_charcoal" ? "#3b3632" : "#f4eee4";
    const aoShadow = "rgba(35, 28, 22, 0.24)";
    const pilW = 48;

    const drawTrimRect = (rx: number, ry: number, rw: number, rh: number) => {
      if (isAlbedo) {
        ctx.fillStyle = trimColor;
        ctx.fillRect(rx, ry, rw, rh);
        ctx.fillStyle = aoShadow;
        ctx.fillRect(rx, ry + rh, rw, 8);
      } else if (isRough) {
        ctx.fillStyle = "#c8c8c8";
        ctx.fillRect(rx, ry, rw, rh);
      } else {
        ctx.fillStyle = "#f0f0f0";
        ctx.fillRect(rx, ry, rw, rh);
      }
    };

    if (isGroundOnly) {
      drawTrimRect(0, 0, w, 30);
      drawTrimRect(0, h - 32, w, 32);
      for (const px of [0, w / 2 - pilW / 2, w - pilW]) drawTrimRect(px, 0, pilW, h);
    } else {
      drawTrimRect(0, 0, w, 68);
      drawTrimRect(0, h * 0.48, w, 60);
      drawTrimRect(0, h - 36, w, 36);
      for (const px of [0, w / 2 - pilW / 2, w - pilW]) drawTrimRect(px, 0, pilW, h);
    }

    // 3. Window Bays (2 bays across 1024px)
    const bays = 2;
    const bw = w / bays;
    for (let b = 0; b < bays; b++) {
      const cx = b * bw + bw / 2;
      const winW = bw - 136;

      if (isGroundOnly) {
        const y0 = 46;
        const y1 = h - 36;
        if (isAlbedo) {
          paintRichInteriorWindow(ctx, cx - winW / 2, y0, winW, y1 - y0, "boutique");
          ctx.strokeStyle = "#1a1714";
          ctx.lineWidth = 8;
          ctx.strokeRect(cx - winW / 2, y0, winW, y1 - y0);
          for (let m = 1; m <= 2; m++) {
            const mx = cx - winW / 2 + (winW * m) / 3;
            ctx.beginPath();
            ctx.moveTo(mx, y0);
            ctx.lineTo(mx, y1);
            ctx.stroke();
          }
        } else if (isRough) {
          ctx.fillStyle = "#121212"; // Mirror-reflective glass!
          ctx.fillRect(cx - winW / 2, y0, winW, y1 - y0);
        } else {
          ctx.fillStyle = "#484848"; // Recessed window depth!
          ctx.fillRect(cx - winW / 2, y0, winW, y1 - y0);
        }
        continue;
      }

      // UPPER LEVEL WINDOW (Arched for all styles except Block E rectangular!)
      const isUpperArched = style !== "block_e_charcoal";
      const uTop = 104;
      const uBot = h * 0.455;
      const archR = winW / 2;
      const archCY = uTop + archR;

      ctx.save();
      ctx.beginPath();
      if (isUpperArched) {
        ctx.arc(cx, archCY, archR, Math.PI, 0, false);
        ctx.lineTo(cx + archR, uBot);
        ctx.lineTo(cx - archR, uBot);
      } else {
        ctx.rect(cx - winW / 2, uTop, winW, uBot - uTop);
      }
      ctx.closePath();

      if (isAlbedo) {
        ctx.clip();
        paintRichInteriorWindow(
          ctx,
          cx - winW / 2,
          uTop - 10,
          winW,
          uBot - uTop + 10,
          style === "central_cream" ? "dining" : "boutique"
        );
        // Dark anodized bronze 3x2 muntin grid
        ctx.strokeStyle = "#191614";
        ctx.lineWidth = 8;
        for (let m = 1; m <= 3; m++) {
          const mx = cx - winW / 2 + (winW * m) / 4;
          ctx.beginPath();
          ctx.moveTo(mx, uTop);
          ctx.lineTo(mx, uBot);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.moveTo(cx - winW / 2, archCY + 8);
        ctx.lineTo(cx + winW / 2, archCY + 8);
        ctx.moveTo(cx - winW / 2, uBot - 68);
        ctx.lineTo(cx + winW / 2, uBot - 68);
        ctx.stroke();
        ctx.restore();

        // Crisp stone arch surround & shadow
        ctx.strokeStyle = trimColor;
        ctx.lineWidth = 10;
        ctx.beginPath();
        if (isUpperArched) {
          ctx.arc(cx, archCY, archR + 4, Math.PI, 0, false);
          ctx.lineTo(cx + archR + 4, uBot);
          ctx.moveTo(cx - archR - 4, archCY);
          ctx.lineTo(cx - archR - 4, uBot);
        } else {
          ctx.rect(cx - winW / 2 - 4, uTop - 4, winW + 8, uBot - uTop + 8);
        }
        ctx.stroke();
      } else if (isRough) {
        ctx.fillStyle = "#121212"; // Mirror-reflective architectural glass!
        ctx.fill();
        ctx.restore();
      } else {
        ctx.fillStyle = "#404040"; // Recessed window depth in bump map!
        ctx.fill();
        ctx.restore();
      }

      // LOWER LEVEL WINDOW (1st floor on wings, Ground floor on standalone buildings)
      const gTop = h * 0.565;
      const gBot = h - 42;
      if (isAlbedo) {
        paintRichInteriorWindow(
          ctx,
          cx - winW / 2,
          gTop,
          winW,
          gBot - gTop,
          isUpperOnly ? "boutique" : "cafe"
        );
        ctx.strokeStyle = "#191614";
        ctx.lineWidth = 8;
        ctx.strokeRect(cx - winW / 2, gTop, winW, gBot - gTop);
        for (let m = 1; m <= 2; m++) {
          const mx = cx - winW / 2 + (winW * m) / 3;
          ctx.beginPath();
          ctx.moveTo(mx, gTop);
          ctx.lineTo(mx, gBot);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.moveTo(cx - winW / 2, gTop + 82);
        ctx.lineTo(cx + winW / 2, gTop + 82);
        ctx.stroke();
      } else if (isRough) {
        ctx.fillStyle = "#121212"; // Mirror-reflective glass!
        ctx.fillRect(cx - winW / 2, gTop, winW, gBot - gTop);
      } else {
        ctx.fillStyle = "#404040";
        ctx.fillRect(cx - winW / 2, gTop, winW, gBot - gTop);
      }
    }
  };

  const size = isGroundOnly ? 512 : 1024;
  const map = createCachedTexture(`pbr-map-${style}`, size, isGroundOnly ? 512 : 1024, (c, w, h) =>
    drawWallAndWindows(c, w, h, "albedo")
  );
  const roughnessMap = createCachedTexture(
    `pbr-rough-${style}`,
    512,
    512,
    (c, w, h) => drawWallAndWindows(c, w, h, "rough"),
    { srgb: false }
  );
  const bumpMap = createCachedTexture(
    `pbr-bump-${style}`,
    512,
    512,
    (c, w, h) => drawWallAndWindows(c, w, h, "bump"),
    { srgb: false }
  );

  return { map, roughnessMap, bumpMap };
}

/**
 * Terracotta clay roof tile texture (for B11 smooth-sloped hipped roof)
 */
export function getTerracottaTileTexture(): THREE.CanvasTexture {
  return createCachedTexture(
    "terracotta-tiles-v2",
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = "#9e3322";
      ctx.fillRect(0, 0, w, h);
      const rows = 16;
      const cols = 14;
      const rh = h / rows;
      const cw = w / cols;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const seed = Math.sin(r * 19.7 + c * 43.1) * 0.5 + 0.5;
          const rr = Math.round(154 + seed * 32);
          const gg = Math.round(46 + seed * 16);
          const bb = Math.round(32 + seed * 12);
          ctx.fillStyle = `rgb(${rr},${gg},${bb})`;
          ctx.fillRect(c * cw + 1, r * rh + 1, cw - 2, rh - 2);
        }
        ctx.fillStyle = "rgba(42, 10, 6, 0.38)";
        ctx.fillRect(0, r * rh, w, 2.5);
      }
    },
    { repeatX: 0.45, repeatY: 0.45 }
  );
}

/**
 * Dark granite monument sign texture ("SANTOSH COMPLEX" in classic gold serif)
 */
export function getMonumentSignTexture(): THREE.CanvasTexture {
  return createCachedTexture(
    "monument-santosh-complex-v2",
    1024,
    256,
    (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, "#292d34");
      grad.addColorStop(0.5, "#1b1e24");
      grad.addColorStop(1, "#121418");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#d4be94";
      ctx.fillRect(0, 0, w, 12);
      ctx.fillStyle = "#967f58";
      ctx.fillRect(0, h - 10, w, 10);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#f5e6c4";
      ctx.font = "700 80px Georgia, 'Times New Roman', serif";
      ctx.fillText("SANTOSH COMPLEX", w / 2, h * 0.52, w * 0.86);
    },
    { clamp: true }
  );
}

/**
 * Crisp backlit architectural brand signage texture (1024x256 with guaranteed horizontal padding — ZERO clipping!)
 */
export function getSignageTexture(
  key: string,
  title: string,
  subtitle: string,
  bgHex: string,
  accentHex: string,
  textHex = "#ffffff"
): THREE.CanvasTexture {
  return createCachedTexture(
    `sign-v2-${key}`,
    1024,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = bgHex;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = accentHex;
      ctx.lineWidth = 10;
      ctx.strokeRect(10, 10, w - 20, h - 20);

      const glow = ctx.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, w * 0.48);
      glow.addColorStop(0, "rgba(255, 245, 220, 0.14)");
      glow.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = textHex;
      ctx.font = "800 84px system-ui, -apple-system, Segoe UI, sans-serif";
      // maxWidth = w * 0.84 guarantees ZERO letter clipping!
      ctx.fillText(title, w / 2, subtitle ? h * 0.42 : h * 0.52, w * 0.84);

      if (subtitle) {
        ctx.fillStyle = accentHex;
        ctx.font = "600 32px system-ui, -apple-system, Segoe UI, sans-serif";
        ctx.fillText(subtitle, w / 2, h * 0.77, w * 0.84);
      }
    },
    { clamp: true }
  );
}

/**
 * Striped mint-and-ivory cafe awning texture for Block E
 */
export function getStripedAwningTexture(): THREE.CanvasTexture {
  return createCachedTexture(
    "awning-mint-stripe",
    256,
    256,
    (ctx, w, h) => {
      const stripes = 12;
      const sw = w / stripes;
      for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 === 0 ? "#5fa898" : "#eef3ef";
        ctx.fillRect(i * sw, 0, sw, h);
      }
    },
    { repeatX: 2, repeatY: 1 }
  );
}

/**
 * Crisp unit badge sprite texture
 */
export function getUnitBadgeTexture(code: string, isAnchor: boolean): THREE.CanvasTexture {
  return createCachedTexture(
    `badge-${code}-${isAnchor ? "a" : "s"}`,
    192,
    96,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.beginPath();
      ctx.roundRect(6, 6, w - 12, h - 12, 20);
      ctx.fillStyle = isAnchor ? "rgba(180, 110, 20, 0.92)" : "rgba(12, 20, 34, 0.88)";
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = isAnchor ? "#fde68a" : "#7dd3fc";
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#ffffff";
      ctx.font = "800 44px system-ui, -apple-system, Segoe UI, sans-serif";
      ctx.fillText(code, w / 2, h / 2 + 2);
    },
    { clamp: true }
  );
}
