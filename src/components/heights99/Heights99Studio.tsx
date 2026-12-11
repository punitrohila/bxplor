"use client";

import React, { useCallback, useMemo, useRef, useState } from "react";
import Link from "next/link";
import * as THREE from "three";
import { Canvas } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import {
  ArrowLeft,
  Building2,
  Camera,
  Compass,
  Download,
  Eye,
  Footprints,
  Layers,
  Map as MapIcon,
  Moon,
  Orbit,
  Pause,
  Play,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sun,
  Sunrise,
  Sunset,
  Video,
  X,
} from "lucide-react";
import masterplanRaw from "@/data/99-heights-masterplan.json";
import { TownshipGroundAndRoads } from "./TownshipGroundAndRoads";
import { ParcelsAndArchitecture } from "./ParcelsAndArchitecture";
import { CameraRig, type CameraTelemetry } from "./CameraRig";
import { Minimap2D } from "./Minimap2D";
import type {
  CameraMode,
  CameraTargetRequest,
  MasterplanData,
  Parcel,
  ParcelType,
  TimeOfDayPreset,
  ViewPresetId,
} from "./types";

const masterplan = masterplanRaw as unknown as MasterplanData;

const LIGHTING_PRESETS: Record<
  TimeOfDayPreset,
  {
    label: string;
    sky: string;
    fog: string;
    sunPos: [number, number, number];
    sunColor: string;
    sunIntensity: number;
    hemiSky: string;
    hemiGround: string;
    hemiIntensity: number;
    envIntensity: number;
  }
> = {
  morning: {
    label: "Morning",
    sky: "#cfe3f4",
    fog: "#cfe3f4",
    sunPos: [180, 115, -140],
    sunColor: "#fff0d6",
    sunIntensity: 2.35,
    hemiSky: "#d8ecff",
    hemiGround: "#4f684e",
    hemiIntensity: 0.72,
    envIntensity: 0.65,
  },
  noon: {
    label: "Noon",
    sky: "#d4e9f9",
    fog: "#d4e9f9",
    sunPos: [110, 260, -70],
    sunColor: "#ffffff",
    sunIntensity: 2.6,
    hemiSky: "#e0f2fe",
    hemiGround: "#577054",
    hemiIntensity: 0.8,
    envIntensity: 0.72,
  },
  sunset: {
    label: "Golden Hour",
    sky: "#241d36",
    fog: "#2c223f",
    sunPos: [-220, 42, -95],
    sunColor: "#ff9b54",
    sunIntensity: 2.0,
    hemiSky: "#7c587c",
    hemiGround: "#222938",
    hemiIntensity: 0.45,
    envIntensity: 0.45,
  },
  night: {
    label: "Night",
    sky: "#08101f",
    fog: "#08101f",
    sunPos: [-90, 120, 110],
    sunColor: "#7898d4",
    sunIntensity: 0.65,
    hemiSky: "#1f3254",
    hemiGround: "#0a111f",
    hemiIntensity: 0.35,
    envIntensity: 0.28,
  },
};

const TYPE_LABELS: Record<ParcelType, string> = {
  plot: "Residential Plot",
  showroom: "Commercial Showroom",
  food_court: "Proposed Food Court",
  parking: "Open Parking & Flag Plaza",
  office: "Site Office",
  anchor_plot: "Anchor Commercial Plot",
};

const TYPE_BADGE_STYLES: Record<ParcelType, string> = {
  plot: "border-emerald-400/40 bg-emerald-500/15 text-emerald-300",
  showroom: "border-amber-400/40 bg-amber-500/15 text-amber-300",
  food_court: "border-rose-400/40 bg-rose-500/15 text-rose-300",
  parking: "border-sky-400/40 bg-sky-500/15 text-sky-300",
  office: "border-violet-400/40 bg-violet-500/15 text-violet-300",
  anchor_plot: "border-pink-400/40 bg-pink-500/15 text-pink-300",
};

const ZONE_PRESETS: { id: ViewPresetId; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "entry", label: "70' Entry" },
  { id: "foodCourts", label: "Food Courts" },
  { id: "driveThrough", label: "Drive-Through" },
  { id: "showrooms", label: "Showrooms" },
  { id: "parking", label: "Open Parking" },
  { id: "office", label: "Site Office" },
  { id: "anchorPlot", label: "1224 Corner" },
  { id: "resWest", label: "Res. West" },
  { id: "resSouth", label: "Res. South" },
];

/**
 * Full interactive 3D Township & Walkthrough Studio for 99 Heights (Concept-3).
 */
export function Heights99Studio() {
  const [mode, setMode] = useState<CameraMode>("dollhouse");
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDayPreset>("morning");
  const [showBuildings, setShowBuildings] = useState(true);
  const [showVillas, setShowVillas] = useState(true);
  const [showPlotNumbers, setShowPlotNumbers] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [blueprintOpacity, setBlueprintOpacity] = useState(0);
  const [dronePlaying, setDronePlaying] = useState(true);
  const [pointerLocked, setPointerLocked] = useState(false);

  const [explorerOpen, setExplorerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<ParcelType | "all">("all");
  const [selectedParcel, setSelectedParcel] = useState<Parcel | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [activeZone, setActiveZone] = useState<ViewPresetId>("overview");
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const [flyRequest, setFlyRequest] = useState<CameraTargetRequest | null>(() => ({
    position: [248, 212, -378],
    target: [-8, 0, -52],
    nonce: 1,
  }));

  const sceneGroupRef = useRef<THREE.Group>(null);
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const telemetryRef = useRef<CameraTelemetry>({
    x: 248,
    y: 212,
    z: -378,
    yawRad: 0,
  });

  const light = LIGHTING_PRESETS[timeOfDay];

  const triggerFly = useCallback(
    (position: [number, number, number], target: [number, number, number]) => {
      setFlyRequest({ position, target, nonce: Date.now() + Math.random() });
    },
    []
  );

  const flyToZone = useCallback(
    (preset: ViewPresetId) => {
      setActiveZone(preset);
      if (mode === "drone" || mode === "topdown") {
        setMode("dollhouse");
      }
      const lm = masterplan.landmarks;
      const bx = masterplan.boulevardX;

      const map: Record<ViewPresetId, { pos: [number, number, number]; tgt: [number, number, number] }> = {
        overview: { pos: [248, 212, -378], tgt: [-8, 0, -52] },
        entry: { pos: [bx + 26, 20, masterplan.highway.center[1] - 32], tgt: [bx, 5, masterplan.highway.center[1] + 55] },
        foodCourts: { pos: [bx + 42, 46, lm.foodCourts[1] - 52], tgt: [lm.foodCourts[0], 3, lm.foodCourts[1]] },
        driveThrough: { pos: [lm.driveThrough[0] - 48, 38, lm.driveThrough[1] - 45], tgt: [lm.driveThrough[0] + 15, 3, lm.driveThrough[1] + 22] },
        showrooms: { pos: [bx + 52, 42, lm.showrooms[1] - 45], tgt: [lm.showrooms[0], 4, lm.showrooms[1]] },
        parking: { pos: [lm.parking[0] - 45, 44, lm.parking[1] - 50], tgt: [lm.parking[0], 2, lm.parking[1]] },
        office: { pos: [lm.office[0] + 45, 34, lm.office[1] + 45], tgt: [lm.office[0], 3, lm.office[1]] },
        anchorPlot: { pos: [lm.anchorPlot[0] + 52, 44, lm.anchorPlot[1] - 45], tgt: [lm.anchorPlot[0], 3, lm.anchorPlot[1]] },
        resWest: { pos: [lm.resWest[0] - 58, 56, lm.resWest[1] - 55], tgt: [lm.resWest[0], 2, lm.resWest[1]] },
        resSouth: { pos: [lm.resSouth[0] + 55, 62, lm.resSouth[1] + 65], tgt: [lm.resSouth[0], 2, lm.resSouth[1]] },
      };
      const chosen = map[preset];
      triggerFly(chosen.pos, chosen.tgt);
    },
    [mode, triggerFly]
  );

  const flyToParcel = useCallback(
    (parcel: Parcel, walkHere = false) => {
      setSelectedParcel(parcel);
      const [cx, cz] = parcel.centroid;
      if (walkHere) {
        setMode("walk");
        // Stand slightly off centroid toward boulevard for clean street perspective
        const offsetX = cx < masterplan.boulevardX ? 12 : -12;
        triggerFly([cx, 2.4, cz], [cx + offsetX, 2.4, cz - 14]);
        return;
      }
      if (mode === "drone") setMode("dollhouse");
      triggerFly([cx + 28, 30, cz - 32], [cx, 3, cz]);
    },
    [mode, triggerFly]
  );

  const handleMinimapTeleport = useCallback(
    (wx: number, wz: number) => {
      if (mode === "walk") {
        triggerFly([wx + 12, 2.4, wz - 12], [wx, 2.4, wz]);
      } else {
        if (mode === "drone") setMode("dollhouse");
        triggerFly([wx + 42, 48, wz - 48], [wx, 2, wz]);
      }
    },
    [mode, triggerFly]
  );

  const filteredParcels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return masterplan.parcels.filter((p) => {
      if (typeFilter !== "all" && p.type !== typeFilter) return false;
      if (!q) return true;
      return (
        p.label.toLowerCase().includes(q) ||
        (p.number && p.number === q) ||
        String(p.sqYards).includes(q)
      );
    });
  }, [searchQuery, typeFilter]);

  const handleExportGLB = useCallback(() => {
    if (!sceneGroupRef.current) return;
    setExportStatus("Exporting .GLB...");
    const exporter = new GLTFExporter();
    exporter.parse(
      sceneGroupRef.current,
      (result) => {
        const blob =
          result instanceof ArrayBuffer
            ? new Blob([result], { type: "model/gltf-binary" })
            : new Blob([JSON.stringify(result)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "99-heights-concept3.glb";
        a.click();
        URL.revokeObjectURL(url);
        setExportStatus("Saved 99-heights-concept3.glb");
        setTimeout(() => setExportStatus(null), 2600);
      },
      (err) => {
        console.error("GLB export failed", err);
        setExportStatus("Export failed");
        setTimeout(() => setExportStatus(null), 2600);
      },
      { binary: true }
    );
  }, []);

  const handleSnapshot = useCallback(() => {
    const canvas = glCanvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = `99-heights-${mode}-${timeOfDay}.png`;
    a.click();
    setExportStatus("Snapshot saved");
    setTimeout(() => setExportStatus(null), 2200);
  }, [mode, timeOfDay]);

  const activateCadOverlayCheck = useCallback(() => {
    setMode("topdown");
    setBlueprintOpacity(0.68);
  }, []);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#030B17] text-slate-100 select-none">
      {/* Full-Viewport 3D Canvas */}
      <Canvas
        shadows="percentage"
        dpr={[1, 2]}
        camera={{ position: [248, 212, -378], fov: 44, near: 0.6, far: 2400 }}
        gl={{
          antialias: true,
          preserveDrawingBuffer: true,
          powerPreference: "high-performance",
        }}
        onCreated={({ gl }) => {
          glCanvasRef.current = gl.domElement;
        }}
        onPointerMissed={() => setSelectedParcel(null)}
      >
        <color attach="background" args={[light.sky]} />
        <fog attach="fog" args={[light.fog, 360, 1150]} />

        {/* Offline procedural architectural IBL */}
        <Environment resolution={128} environmentIntensity={light.envIntensity}>
          <Lightformer
            form="rect"
            intensity={2.2}
            color="#ffffff"
            position={[0, 60, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            scale={[180, 180, 1]}
          />
          <Lightformer
            form="ring"
            intensity={1.5}
            color={light.sunColor}
            position={[80, 35, -80]}
            scale={60}
          />
          <Lightformer
            form="rect"
            intensity={0.9}
            color="#93c5fd"
            position={[-90, 25, 60]}
            rotation={[0, Math.PI / 2, 0]}
            scale={[120, 40, 1]}
          />
        </Environment>

        <hemisphereLight args={[light.hemiSky, light.hemiGround, light.hemiIntensity]} />
        <directionalLight
          position={light.sunPos}
          intensity={light.sunIntensity}
          color={light.sunColor}
          castShadow
          shadow-mapSize={[4096, 4096]}
          shadow-bias={-0.0003}
          shadow-normalBias={0.04}
          shadow-camera-left={-310}
          shadow-camera-right={310}
          shadow-camera-top={310}
          shadow-camera-bottom={-310}
          shadow-camera-near={20}
          shadow-camera-far={850}
        />

        <group ref={sceneGroupRef}>
          <TownshipGroundAndRoads
            data={masterplan}
            blueprintOpacity={blueprintOpacity}
            showPlotNumbers={showPlotNumbers}
            timeOfDay={timeOfDay}
            showLabels={showLabels}
          />
          <ParcelsAndArchitecture
            data={masterplan}
            selectedId={selectedParcel?.id ?? null}
            hoveredId={hoveredId}
            onSelectParcel={(p) => flyToParcel(p, false)}
            onHoverParcel={setHoveredId}
            showBuildings={showBuildings}
            showVillas={showVillas}
            showLabels={showLabels}
            timeOfDay={timeOfDay}
          />
        </group>

        <CameraRig
          data={masterplan}
          mode={mode}
          flyRequest={flyRequest}
          dronePlaying={dronePlaying}
          telemetryRef={telemetryRef}
          onPointerLockChange={setPointerLocked}
        />
      </Canvas>

      {/* TOP-LEFT HEADER & STATS */}
      <div className="pointer-events-none fixed left-4 top-4 z-20 flex flex-col gap-2.5 sm:left-5 sm:top-5">
        <div className="pointer-events-auto flex flex-wrap items-center gap-3 rounded-2xl border border-white/15 bg-slate-950/85 px-4 py-2.5 shadow-2xl backdrop-blur-xl">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-sky-400/50 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Bxplor
          </Link>

          <div className="h-6 w-px bg-white/10" />

          <div>
            <div className="flex items-center gap-2">
              <span className="font-display text-sm font-bold tracking-wide text-white sm:text-base">
                99 HEIGHTS
              </span>
              <span className="rounded-full border border-sky-400/40 bg-sky-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-sky-300">
                CONCEPT-3
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Sarsawa Toll · Ambala–Sarsawa Road · {masterplan.meta.totalParcels} CAD Parcels
            </p>
          </div>

          <div
            title={`True North: ${masterplan.meta.northAngleDeg}° in rotated frame`}
            className="ml-1 flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900/80 px-2.5 py-1.5 text-[11px] text-slate-300"
          >
            <Compass
              className="h-4 w-4 text-amber-400"
              style={{ transform: `rotate(${masterplan.meta.northAngleDeg + 90}deg)` }}
            />
            <span className="font-mono text-[10px]">N</span>
          </div>
        </div>

        {/* Summary Stat Badges & Toggle Explorer Button */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setExplorerOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/85 px-3 py-1.5 text-xs font-medium text-white shadow-lg backdrop-blur-xl transition hover:border-sky-400/50"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-sky-400" />
            {explorerOpen ? "Hide Explorer" : "Open Explorer"}
          </button>
          <span className="rounded-xl border border-emerald-400/30 bg-slate-950/80 px-2.5 py-1.5 text-[11px] font-medium text-emerald-300 backdrop-blur-md">
            {masterplan.meta.counts.plot ?? 0} Plots
          </span>
          <span className="rounded-xl border border-amber-400/30 bg-slate-950/80 px-2.5 py-1.5 text-[11px] font-medium text-amber-300 backdrop-blur-md">
            {masterplan.meta.counts.showroom ?? 0} Showrooms
          </span>
          <span className="rounded-xl border border-rose-400/30 bg-slate-950/80 px-2.5 py-1.5 text-[11px] font-medium text-rose-300 backdrop-blur-md">
            {masterplan.meta.counts.food_court ?? 4} Food Courts
          </span>
        </div>
      </div>

      {/* LEFT COLLAPSIBLE EXPLORER PANEL */}
      {explorerOpen && (
        <aside className="fixed left-4 top-32 z-20 flex max-h-[calc(100vh-16.5rem)] w-72 flex-col gap-3 rounded-2xl border border-white/15 bg-slate-950/85 p-3.5 shadow-2xl backdrop-blur-xl sm:left-5 sm:w-80">
          {/* Search + Type Filter */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Plot 42, Showroom 18..."
              className="w-full rounded-xl border border-white/10 bg-slate-900/90 py-2 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-sky-400/60 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["all", "All"],
                ["plot", "Plots"],
                ["showroom", "Showrooms"],
                ["food_court", "Food Courts"],
                ["office", "Office"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTypeFilter(key)}
                className={`rounded-lg px-2 py-1 text-[11px] font-medium transition ${
                  typeFilter === key
                    ? "bg-sky-500 text-slate-950"
                    : "border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Filtered Parcel List */}
          <div className="min-h-[120px] flex-1 space-y-1 overflow-y-auto pr-1">
            {filteredParcels.slice(0, 60).map((p) => {
              const active = selectedParcel?.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => flyToParcel(p, false)}
                  className={`flex w-full items-center justify-between rounded-xl border px-2.5 py-2 text-left text-xs transition ${
                    active
                      ? "border-amber-400/60 bg-amber-500/15 text-white"
                      : "border-white/5 bg-white/[0.03] text-slate-300 hover:border-white/15 hover:bg-white/[0.07]"
                  }`}
                >
                  <span className="truncate font-medium">{p.label}</span>
                  <span className="ml-2 shrink-0 font-mono text-[10px] text-slate-400">
                    {p.sqYards} yd²
                  </span>
                </button>
              );
            })}
            {filteredParcels.length === 0 && (
              <p className="py-4 text-center text-xs text-slate-500">No matching parcels.</p>
            )}
          </div>

          {/* Display & CAD Blueprint Verification Controls */}
          <div className="space-y-2.5 border-t border-white/10 pt-2.5">
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setShowBuildings((v) => !v)}
                className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                  showBuildings
                    ? "border-sky-400/50 bg-sky-500/20 text-sky-200"
                    : "border-white/10 bg-white/5 text-slate-400"
                }`}
              >
                <Building2 className="h-3 w-3" />
                SCO &amp; Food Courts
              </button>
              <button
                type="button"
                onClick={() => setShowVillas((v) => !v)}
                className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                  showVillas
                    ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-200"
                    : "border-white/10 bg-white/5 text-slate-400"
                }`}
              >
                <Layers className="h-3 w-3" />
                All 114 Villas
              </button>
              <button
                type="button"
                onClick={() => setShowPlotNumbers((v) => !v)}
                className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                  showPlotNumbers
                    ? "border-cyan-400/50 bg-cyan-500/20 text-cyan-200"
                    : "border-white/10 bg-white/5 text-slate-400"
                }`}
              >
                <MapIcon className="h-3 w-3" />
                Plot #s &amp; Roads
              </button>
              <button
                type="button"
                onClick={() => setShowLabels((v) => !v)}
                className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                  showLabels
                    ? "border-amber-400/50 bg-amber-500/20 text-amber-200"
                    : "border-white/10 bg-white/5 text-slate-400"
                }`}
              >
                <Eye className="h-3 w-3" />
                Zone Labels
              </button>
            </div>

            {/* 2D Blueprint Overlay Slider */}
            <div className="rounded-xl border border-white/10 bg-slate-900/70 p-2.5">
              <div className="mb-1.5 flex items-center justify-between text-[11px]">
                <span className="font-medium text-slate-200">2D CAD Blueprint Overlay</span>
                <span className="font-mono text-sky-300">
                  {Math.round(blueprintOpacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={blueprintOpacity}
                onChange={(e) => setBlueprintOpacity(parseFloat(e.target.value))}
                className="h-1.5 w-full cursor-pointer accent-sky-400"
              />
              <button
                type="button"
                onClick={activateCadOverlayCheck}
                className="mt-2 w-full rounded-lg border border-sky-400/30 bg-sky-500/10 py-1 text-[10px] font-semibold text-sky-300 transition hover:bg-sky-500/20"
              >
                Top-Down CAD Alignment Check
              </button>
            </div>

            {/* Time of Day */}
            <div className="grid grid-cols-4 gap-1">
              {(
                [
                  ["morning", Sunrise, "AM"],
                  ["noon", Sun, "Noon"],
                  ["sunset", Sunset, "Dusk"],
                  ["night", Moon, "Night"],
                ] as const
              ).map(([id, Icon, lbl]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTimeOfDay(id)}
                  className={`flex flex-col items-center gap-0.5 rounded-lg border py-1.5 text-[10px] font-medium transition ${
                    timeOfDay === id
                      ? "border-amber-400/60 bg-amber-500/20 text-amber-200"
                      : "border-white/10 bg-white/5 text-slate-400 hover:text-white"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {lbl}
                </button>
              ))}
            </div>
          </div>
        </aside>
      )}

      {/* TOP-RIGHT MINIMAP & EXPORT TOOLS */}
      <div className="fixed right-4 top-4 z-20 hidden flex-col items-end gap-2 sm:right-5 sm:top-5 md:flex">
        <Minimap2D
          data={masterplan}
          selectedId={selectedParcel?.id ?? null}
          telemetryRef={telemetryRef}
          onTeleport={handleMinimapTeleport}
        />

        <div className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/85 p-1.5 shadow-xl backdrop-blur-xl">
          <button
            type="button"
            onClick={handleExportGLB}
            title="Export 3D Model (.GLB)"
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 transition hover:border-sky-400/50 hover:text-white"
          >
            <Download className="h-3.5 w-3.5 text-sky-400" />
            .GLB
          </button>
          <button
            type="button"
            onClick={handleSnapshot}
            title="Capture Snapshot PNG"
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 transition hover:border-sky-400/50 hover:text-white"
          >
            <Camera className="h-3.5 w-3.5 text-emerald-400" />
            PNG
          </button>
          <button
            type="button"
            onClick={() => {
              setBlueprintOpacity(0);
              flyToZone("overview");
            }}
            title="Reset View"
            className="inline-flex items-center justify-center rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 transition hover:border-white/25 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        {exportStatus && (
          <div className="rounded-lg border border-sky-400/40 bg-slate-950/90 px-3 py-1 text-[11px] font-medium text-sky-300 shadow-lg">
            {exportStatus}
          </div>
        )}
      </div>

      {/* SELECTED PARCEL INSPECTOR CARD */}
      {selectedParcel && (
        <div className="fixed right-4 top-[324px] z-20 w-72 rounded-2xl border border-amber-400/40 bg-slate-950/90 p-4 shadow-2xl backdrop-blur-xl sm:right-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span
                className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold ${TYPE_BADGE_STYLES[selectedParcel.type]}`}
              >
                {TYPE_LABELS[selectedParcel.type]}
              </span>
              <h3 className="mt-1.5 font-display text-base font-bold text-white">
                {selectedParcel.label}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setSelectedParcel(null)}
              aria-label="Close inspector"
              className="rounded-lg border border-white/10 p-1 text-slate-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl border border-white/10 bg-white/5 p-2">
              <div className="text-[10px] text-slate-400">Plot Area</div>
              <div className="font-mono text-sm font-bold text-amber-300">
                {selectedParcel.sqYards} Sq.Yd.
              </div>
              <div className="text-[10px] text-slate-400">{selectedParcel.sqFeet} Sq.Ft.</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-2">
              <div className="text-[10px] text-slate-400">Dimensions</div>
              <div className="font-mono text-sm font-bold text-sky-300">
                {selectedParcel.widthFt}&apos; × {selectedParcel.depthFt}&apos;
              </div>
              <div className="text-[10px] text-slate-400">CAD Verified</div>
            </div>
          </div>

          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => flyToParcel(selectedParcel, false)}
              className="flex-1 rounded-xl bg-sky-500 px-3 py-2 text-xs font-semibold text-slate-950 transition hover:bg-sky-400"
            >
              Fly Closer
            </button>
            <button
              type="button"
              onClick={() => flyToParcel(selectedParcel, true)}
              className="flex-1 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-white transition hover:border-emerald-400/50"
            >
              Walk Street
            </button>
          </div>
        </div>
      )}

      {/* WALK MODE / DRONE BANNER */}
      {mode === "walk" && !pointerLocked && (
        <div className="pointer-events-none fixed left-1/2 top-5 z-20 -translate-x-1/2 rounded-full border border-emerald-400/40 bg-slate-950/90 px-4 py-1.5 text-center text-xs font-medium text-emerald-200 shadow-xl backdrop-blur-md">
          Click 3D view for mouse look · <span className="font-mono text-white">WASD / Arrows</span>{" "}
          walk · <span className="font-mono text-white">Shift</span> fast ·{" "}
          <span className="font-mono text-white">Q/E</span> height ·{" "}
          <span className="font-mono text-white">Esc</span> release
        </div>
      )}

      {mode === "drone" && (
        <div className="fixed left-1/2 top-5 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-sky-400/40 bg-slate-950/90 px-4 py-1.5 text-xs font-medium text-sky-200 shadow-xl backdrop-blur-md">
          <span>Automated Drone Flythrough</span>
          <button
            type="button"
            onClick={() => setDronePlaying((v) => !v)}
            className="inline-flex items-center gap-1 rounded-full bg-sky-500 px-2.5 py-0.5 text-[11px] font-bold text-slate-950"
          >
            {dronePlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            {dronePlaying ? "Pause" : "Play"}
          </button>
        </div>
      )}

      {/* BOTTOM FLOATING NAVIGATION & ZONE JUMP BAR */}
      <div className="pointer-events-none fixed bottom-4 left-1/2 z-20 flex w-[96vw] max-w-5xl -translate-x-1/2 flex-col items-center gap-2">
        {/* Camera Mode Bar */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1 rounded-2xl border border-white/15 bg-slate-950/90 p-1.5 shadow-2xl backdrop-blur-xl">
          {(
            [
              ["dollhouse", Orbit, "Dollhouse"],
              ["walk", Footprints, "Walk"],
              ["drone", Video, "Drone Tour"],
              ["topdown", MapIcon, "Top-Down"],
            ] as const
          ).map(([id, Icon, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setMode(id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                mode === id
                  ? "bg-sky-500 text-slate-950 shadow-md"
                  : "text-slate-300 hover:bg-white/10 hover:text-white"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        {/* Zone Quick-Jump Pills */}
        <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-white/10 bg-slate-950/80 px-2.5 py-1.5 shadow-xl backdrop-blur-xl">
          {ZONE_PRESETS.map((z) => (
            <button
              key={z.id}
              type="button"
              onClick={() => flyToZone(z.id)}
              className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                activeZone === z.id
                  ? "bg-amber-500 text-slate-950 font-semibold"
                  : "bg-white/5 text-slate-300 hover:bg-white/15 hover:text-white"
              }`}
            >
              {z.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
