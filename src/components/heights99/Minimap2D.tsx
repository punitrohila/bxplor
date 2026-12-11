"use client";

import React, { useCallback, useEffect, useMemo, useRef } from "react";
import type { CameraTelemetry } from "./CameraRig";
import type { MasterplanData, ParcelType } from "./types";

interface Props {
  data: MasterplanData;
  selectedId: string | null;
  telemetryRef: React.MutableRefObject<CameraTelemetry>;
  onTeleport: (worldX: number, worldZ: number) => void;
}

const MINIMAP_COLORS: Record<ParcelType, string> = {
  plot: "#10b981",
  showroom: "#f59e0b",
  food_court: "#f43f5e",
  parking: "#38bdf8",
  office: "#a855f7",
  anchor_plot: "#ec4899",
};

const MAP_W = 192;
const MAP_H = 228;

/**
 * Interactive 2D CAD minimap showing all 254 extracted parcels, boulevard spine,
 * live camera position/view cone, and click-to-teleport navigation.
 */
export function Minimap2D({ data, selectedId, telemetryRef, onTeleport }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const proj = useMemo(() => {
    const pad = 14;
    const minX = data.boundsM.minX - pad;
    const maxX = data.boundsM.maxX + pad;
    const minZ = data.boundsM.minZ - pad;
    const maxZ = data.boundsM.maxZ + pad;
    const worldW = maxX - minX;
    const worldH = maxZ - minZ;
    const scale = Math.min((MAP_W - 12) / worldW, (MAP_H - 12) / worldH);
    const offsetX = (MAP_W - worldW * scale) / 2;
    const offsetY = (MAP_H - worldH * scale) / 2;

    return {
      toPx: (x: number, z: number): [number, number] => [
        offsetX + (x - minX) * scale,
        offsetY + (z - minZ) * scale,
      ],
      toWorld: (px: number, py: number): [number, number] => [
        minX + (px - offsetX) / scale,
        minZ + (py - offsetY) / scale,
      ],
    };
  }, [data.boundsM]);

  // Cache static parcel layer on offscreen canvas when selectedId or data changes
  useEffect(() => {
    const off = document.createElement("canvas");
    off.width = MAP_W;
    off.height = MAP_H;
    const ctx = off.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#061121";
    ctx.fillRect(0, 0, MAP_W, MAP_H);

    // Site envelope outline
    if (data.siteBoundary.length > 2) {
      ctx.beginPath();
      data.siteBoundary.forEach(([x, z], idx) => {
        const [px, py] = proj.toPx(x, z);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.fillStyle = "rgba(30, 41, 59, 0.72)";
      ctx.fill();
      ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Parcels
    for (const p of data.parcels) {
      if (p.polygon.length < 3) continue;
      ctx.beginPath();
      p.polygon.forEach(([x, z], idx) => {
        const [px, py] = proj.toPx(x, z);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      const isSel = p.id === selectedId;
      ctx.fillStyle = isSel ? "#ffffff" : MINIMAP_COLORS[p.type];
      ctx.globalAlpha = isSel ? 0.95 : 0.72;
      ctx.fill();
      if (isSel) {
        ctx.globalAlpha = 1;
        ctx.strokeStyle = "#f59e0b";
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    // Boulevard spine
    const [b0, b1] = data.boulevardSpine;
    const [bx0, by0] = proj.toPx(b0[0], b0[1]);
    const [bx1, by1] = proj.toPx(b1[0], b1[1]);
    ctx.beginPath();
    ctx.moveTo(bx0, by0);
    ctx.lineTo(bx1, by1);
    ctx.strokeStyle = "rgba(52, 211, 153, 0.7)";
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.setLineDash([]);

    bgCanvasRef.current = off;
  }, [data, selectedId, proj]);

  // Animate camera dot + view cone smoothly
  useEffect(() => {
    let rafId = 0;
    const draw = () => {
      const canvas = canvasRef.current;
      const bg = bgCanvasRef.current;
      if (canvas && bg) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.clearRect(0, 0, MAP_W, MAP_H);
          ctx.drawImage(bg, 0, 0);

          const { x, z, yawRad } = telemetryRef.current;
          const [cx, cy] = proj.toPx(x, z);
          const clampedX = Math.max(8, Math.min(MAP_W - 8, cx));
          const clampedY = Math.max(8, Math.min(MAP_H - 8, cy));

          // Camera viewing direction cone
          const dirX = Math.sin(yawRad);
          const dirY = Math.cos(yawRad);
          const angle = Math.atan2(dirY, dirX);

          ctx.save();
          ctx.translate(clampedX, clampedY);
          ctx.rotate(angle);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, 18, -0.45, 0.45);
          ctx.closePath();
          ctx.fillStyle = "rgba(56, 189, 248, 0.35)";
          ctx.fill();

          ctx.beginPath();
          ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
          ctx.fillStyle = "#38bdf8";
          ctx.fill();
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 1.4;
          ctx.stroke();
          ctx.restore();
        }
      }
      rafId = requestAnimationFrame(draw);
    };
    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [proj, telemetryRef]);

  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const px = ((e.clientX - rect.left) / rect.width) * MAP_W;
      const py = ((e.clientY - rect.top) / rect.height) * MAP_H;
      const [wx, wz] = proj.toWorld(px, py);
      onTeleport(wx, wz);
    },
    [proj, onTeleport]
  );

  return (
    <div className="overflow-hidden rounded-2xl border border-white/15 bg-slate-950/85 p-1.5 shadow-2xl backdrop-blur-xl">
      <div className="mb-1 flex items-center justify-between px-1.5 text-[10px] font-medium text-slate-300">
        <span className="tracking-wider uppercase text-sky-300">CAD Minimap</span>
        <span className="text-slate-400">Click to jump</span>
      </div>
      <canvas
        ref={canvasRef}
        width={MAP_W}
        height={MAP_H}
        onClick={handleClick}
        className="h-[190px] w-[160px] cursor-crosshair rounded-xl border border-white/10 sm:h-[212px] sm:w-[178px]"
      />
    </div>
  );
}
