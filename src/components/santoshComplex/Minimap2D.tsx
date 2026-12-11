"use client";

import React, { useEffect, useMemo, useRef } from "react";
import type { BlockId, CameraTelemetry, MasterplanData } from "./types";

interface Props {
  data: MasterplanData;
  selectedId: string | null;
  telemetryRef: React.MutableRefObject<CameraTelemetry>;
  onTeleport: (wx: number, wz: number) => void;
}

const BLOCK_FILL: Record<BlockId, string> = {
  A: "rgba(245, 158, 11, 0.72)",
  B: "rgba(16, 185, 129, 0.72)",
  C: "rgba(244, 63, 94, 0.78)",
  D: "rgba(56, 189, 248, 0.72)",
  E: "rgba(168, 85, 247, 0.72)",
};

/**
 * Interactive 2D CAD Minimap with live camera FOV cone (zero React re-renders: runs on rAF)
 */
export function Minimap2D({ data, selectedId, telemetryRef, onTeleport }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const bounds = useMemo(() => {
    const b = data.blueprint.bounds;
    const pad = 6;
    return {
      minX: b.minX - pad,
      maxX: b.maxX + pad,
      minZ: b.minZ - pad,
      maxZ: b.maxZ + pad,
    };
  }, [data.blueprint.bounds]);

  useEffect(() => {
    let rafId = 0;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    const spanX = bounds.maxX - bounds.minX;
    const spanZ = bounds.maxZ - bounds.minZ;
    const scale = Math.min((W - 16) / spanX, (H - 16) / spanZ);
    const offX = (W - spanX * scale) / 2;
    const offY = (H - spanZ * scale) / 2;

    const toPx = (wx: number, wz: number): [number, number] => [
      offX + (wx - bounds.minX) * scale,
      offY + (wz - bounds.minZ) * scale,
    ];

    const drawPoly = (poly: [number, number][], fill: string, stroke?: string, lw = 1) => {
      if (poly.length < 3) return;
      ctx.beginPath();
      poly.forEach(([x, z], i) => {
        const [px, py] = toPx(x, z);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lw;
        ctx.stroke();
      }
    };

    const render = () => {
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = "#08101d";
      ctx.fillRect(0, 0, W, H);

      // Site boundary
      drawPoly(data.siteBoundary, "rgba(51, 65, 85, 0.55)", "rgba(148, 163, 184, 0.45)", 1.2);

      // NH-344 line
      if (data.nh344Polyline.length >= 2) {
        ctx.beginPath();
        data.nh344Polyline.forEach(([x, z], i) => {
          const [px, py] = toPx(x, z + 5);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.strokeStyle = "rgba(56, 189, 248, 0.75)";
        ctx.lineWidth = 4;
        ctx.stroke();
      }

      // Core blocks
      for (const cb of data.coreBlocks) {
        const fill =
          cb.kind === "corridor"
            ? "rgba(251, 191, 36, 0.35)"
            : "rgba(148, 163, 184, 0.55)";
        drawPoly(cb.polygon, fill);
      }

      // All 34 units
      for (const u of data.units) {
        const isSel = selectedId === u.id;
        drawPoly(
          u.polygon,
          isSel ? "#fbbf24" : BLOCK_FILL[u.block],
          isSel ? "#ffffff" : "rgba(255,255,255,0.28)",
          isSel ? 2 : 0.8
        );
      }

      // Live camera cone & dot
      const tel = telemetryRef.current;
      const [cx, cy] = toPx(tel.x, tel.z);
      const heading = Math.atan2(Math.cos(tel.yawRad), Math.sin(tel.yawRad));

      ctx.save();
      ctx.translate(cx, cy);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 26, heading - 0.42, heading + 0.42);
      ctx.closePath();
      ctx.fillStyle = "rgba(56, 189, 248, 0.32)";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = "#38bdf8";
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();

      // Label
      ctx.fillStyle = "rgba(226, 232, 240, 0.65)";
      ctx.font = "600 9px ui-monospace, monospace";
      ctx.fillText("NH-344 SARSAWA TOLL PLAZA", 10, H - 7);

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [data, selectedId, telemetryRef, bounds]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const py = ((e.clientY - rect.top) / rect.height) * canvas.height;

    const spanX = bounds.maxX - bounds.minX;
    const spanZ = bounds.maxZ - bounds.minZ;
    const scale = Math.min((canvas.width - 16) / spanX, (canvas.height - 16) / spanZ);
    const offX = (canvas.width - spanX * scale) / 2;
    const offY = (canvas.height - spanZ * scale) / 2;

    const wx = bounds.minX + (px - offX) / scale;
    const wz = bounds.minZ + (py - offY) / scale;
    onTeleport(wx, wz);
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-white/15 bg-slate-950/90 p-2 shadow-2xl backdrop-blur-xl">
      <div className="mb-1 flex items-center justify-between px-1 text-[10px] font-medium text-slate-400">
        <span>CAD Minimap · Click to Fly</span>
        <span className="font-mono text-amber-300">N ↑</span>
      </div>
      <canvas
        ref={canvasRef}
        width={224}
        height={186}
        onClick={handleClick}
        className="h-[155px] w-[190px] cursor-crosshair rounded-xl border border-white/10"
      />
    </div>
  );
}
