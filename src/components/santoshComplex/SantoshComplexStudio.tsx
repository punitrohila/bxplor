"use client";

import React, { useCallback, useMemo, useRef, useState } from "react";
import Link from "next/link";
import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import {
  ArrowLeft,
  Building2,
  CalendarCheck,
  Camera,
  Car,
  Compass,
  Download,
  Eye,
  Film,
  Footprints,
  Hand,
  Layers,
  Map as MapIcon,
  Moon,
  MoonStar,
  Navigation,
  Orbit,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sun,
  Sunset,
  Tag,
  Video,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import masterplanRaw from "@/data/santosh-complex-masterplan.json";
import { SiteAndRoads } from "./SiteAndRoads";
import { ComplexArchitecture } from "./ComplexArchitecture";
import { InteriorAndStructure } from "./InteriorAndStructure";
import { LivingTrafficAndCars } from "./LivingTrafficAndCars";
import { CINEMATIC_CHAPTERS, CinematicCameraRig } from "./CinematicCameraRig";
import { NightAtmosphereAndLights } from "./NightAtmosphereAndLights";
import {
  FloatingPriceTags,
  STARTER_LISTINGS,
  matchAddressToUnit,
  parsePriceToCr,
  parseShortList,
} from "./RealEstateListingsOverlay";
import { PostProcessingFX } from "./PostProcessingFX";
import { Minimap2D } from "./Minimap2D";
import {
  type BuildSchedule,
  computeBuildSchedule,
  getBuildCounterState,
} from "./buildSequence";
import type {
  BlockId,
  BuildAnimClock,
  BuildPhase,
  CameraMode,
  CameraTargetRequest,
  CameraTelemetry,
  CommercialUnit,
  InteriorViewMode,
  MasterplanData,
  RealEstateListing,
  TimeOfDayPreset,
  ZonePresetId,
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
  golden: {
    label: "Golden Hour",
    sky: "#2d2642",
    fog: "#382c4d",
    sunPos: [-115, 42, 78],
    sunColor: "#ffb168",
    sunIntensity: 2.4,
    hemiSky: "#f4b888",
    hemiGround: "#2c3445",
    hemiIntensity: 0.65,
    envIntensity: 0.62,
  },
  daylight: {
    label: "Daylight",
    sky: "#5fa8eb",
    fog: "#9ecbf5",
    sunPos: [85, 130, 95],
    sunColor: "#fff8ed",
    sunIntensity: 2.05,
    hemiSky: "#cfe5ff",
    hemiGround: "#4f6249",
    hemiIntensity: 0.58,
    envIntensity: 0.48,
  },
  twilight: {
    label: "Twilight",
    sky: "#091224",
    fog: "#0d182e",
    sunPos: [-80, 58, 90],
    sunColor: "#7898d4",
    sunIntensity: 0.72,
    hemiSky: "#243b66",
    hemiGround: "#0e1526",
    hemiIntensity: 0.4,
    envIntensity: 0.34,
  },
  night: {
    label: "Night",
    sky: "#050a18",
    fog: "#071022",
    sunPos: [-90, 48, 82],
    sunColor: "#5376bd",
    sunIntensity: 0.34,
    hemiSky: "#1a2b52",
    hemiGround: "#080c18",
    hemiIntensity: 0.28,
    envIntensity: 0.22,
  },
};

const BLOCK_BADGE_STYLES: Record<BlockId, string> = {
  A: "border-amber-400/40 bg-amber-500/15 text-amber-300",
  B: "border-emerald-400/40 bg-emerald-500/15 text-emerald-300",
  C: "border-rose-400/40 bg-rose-500/15 text-rose-300",
  D: "border-sky-400/40 bg-sky-500/15 text-sky-300",
  E: "border-violet-400/40 bg-violet-500/15 text-violet-300",
};

const ZONE_PRESETS: { id: ZonePresetId; label: string }[] = [
  { id: "overview", label: "Front Hero View" },
  { id: "entry", label: "NH-344 Monument" },
  { id: "nikBakers", label: "A1 Dome & Nik Baker's" },
  { id: "blockA", label: "13' Corridor Walk (A)" },
  { id: "apexFoyer", label: "Apex Courtyard" },
  { id: "blockB", label: "Block B Promenade" },
  { id: "b11Anchor", label: "B11 Devyani Int'l" },
  { id: "centralSouth", label: "The BBQ Co. / Bikanervala" },
  { id: "bikanerInterior", label: "Inside Bikanervala Hall" },
  { id: "centralLift", label: "Inside Central Lift & Stairs" },
  { id: "centralIsland", label: "Block E Side View" },
  { id: "eastGarden", label: "East Pocket Garden" },
];

function BuildWaveDriver({
  clockRef,
  schedule,
  onSyncHud,
}: {
  clockRef: React.MutableRefObject<BuildAnimClock>;
  schedule: BuildSchedule;
  onSyncHud: (next: {
    builtCount: number;
    totalCount: number;
    phase: BuildPhase;
    waveElapsedSec: number;
    playing: boolean;
  }) => void;
}) {
  const lastSyncRef = useRef({ count: -1, phase: "idle" as BuildPhase, tickBucket: -1, playing: false });
  const lastWallMsRef = useRef<number | null>(null);

  useFrame(() => {
    const c = clockRef.current;
    const now = performance.now();
    if (!c.active) {
      lastWallMsRef.current = null;
      return;
    }

    const prevMs = lastWallMsRef.current ?? now;
    lastWallMsRef.current = now;
    // Use real wall-clock delta (clamped only against long tab switches > 350ms) so 10s wave matches real wall time!
    const wallDt = Math.min(0.35, Math.max(0, (now - prevMs) / 1000));

    if (c.playing) {
      c.elapsedSec = Math.min(c.totalDurationSec, c.elapsedSec + wallDt);
      if (c.elapsedSec >= c.totalDurationSec) {
        c.playing = false;
        c.completed = true;
      }
    }

    const st = getBuildCounterState(schedule, c);
    const bucket = Math.floor(st.waveElapsedSec * 10);
    if (
      st.builtCount !== lastSyncRef.current.count ||
      st.phase !== lastSyncRef.current.phase ||
      bucket !== lastSyncRef.current.tickBucket ||
      c.playing !== lastSyncRef.current.playing
    ) {
      lastSyncRef.current = {
        count: st.builtCount,
        phase: st.phase,
        tickBucket: bucket,
        playing: c.playing,
      };
      onSyncHud({ ...st, playing: c.playing });
    }
  });

  return null;
}

function SmoothNightLightRig({
  timeOfDay,
  nightMixRef,
  preset,
}: {
  timeOfDay: TimeOfDayPreset;
  nightMixRef: React.MutableRefObject<number>;
  preset: (typeof LIGHTING_PRESETS)[TimeOfDayPreset];
}) {
  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const sunRef = useRef<THREE.DirectionalLight>(null);
  const cDaySun = useMemo(() => new THREE.Color("#ffd09b"), []);
  const cPinkSun = useMemo(() => new THREE.Color("#f472b6"), []);
  const cNightSun = useMemo(() => new THREE.Color("#5376bd"), []);

  useFrame(() => {
    if (!hemiRef.current || !sunRef.current) return;
    if (timeOfDay === "night" || nightMixRef.current > 0.01) {
      const p = THREE.MathUtils.clamp(nightMixRef.current, 0, 1);
      // Match 3.0s sky transition: bright day/dusk -> pink dusk glow -> deep calm moonlight
      if (p < 0.45) {
        sunRef.current.color.lerpColors(cDaySun, cPinkSun, p / 0.45);
      } else {
        sunRef.current.color.lerpColors(cPinkSun, cNightSun, (p - 0.45) / 0.55);
      }
      sunRef.current.intensity = THREE.MathUtils.lerp(1.9, 0.34, p);
      hemiRef.current.intensity = THREE.MathUtils.lerp(0.56, 0.28, p);
    } else {
      sunRef.current.color.set(preset.sunColor);
      sunRef.current.intensity = preset.sunIntensity;
      hemiRef.current.intensity = preset.hemiIntensity;
    }
  });

  return (
    <>
      <hemisphereLight
        ref={hemiRef}
        args={[preset.hemiSky, preset.hemiGround, preset.hemiIntensity]}
      />
      <directionalLight
        ref={sunRef}
        position={preset.sunPos}
        intensity={preset.sunIntensity}
        color={preset.sunColor}
        castShadow
        shadow-mapSize={[4096, 4096]}
        shadow-bias={-0.0003}
        shadow-normalBias={0.04}
        shadow-camera-left={-85}
        shadow-camera-right={85}
        shadow-camera-top={85}
        shadow-camera-bottom={-85}
        shadow-camera-near={10}
        shadow-camera-far={340}
      />
    </>
  );
}

export function SantoshComplexStudio() {
  const [mode, setMode] = useState<CameraMode>("cinematic");
  const [dragMoveMode, setDragMoveMode] = useState<"rotate" | "pan">("rotate");
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDayPreset>("golden");
  const nightMixRef = useRef<number>(0);

  const [interiorViewMode, setInteriorViewMode] = useState<InteriorViewMode>("exterior");
  const [filmPlaying, setFilmPlaying] = useState(true);
  const [activeChapter, setActiveChapter] = useState(0);
  const [chapterJumpNonce, setChapterJumpNonce] = useState(0);
  const [pointerLocked, setPointerLocked] = useState(false);

  // 20s Guided Tour & WebM Video Recording State
  const [tourPlaying, setTourPlaying] = useState(true);
  const [tourNonce, setTourNonce] = useState(0);
  const [tourCaption, setTourCaption] = useState(
    "Aerial Approach — NH-344 Highway & Santosh Complex Overview"
  );
  const [tourElapsedSec, setTourElapsedSec] = useState(0);
  const [tourFinished, setTourFinished] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);

  // Programmatic + / - Zoom Trigger
  const [zoomCommand, setZoomCommand] = useState<{ dir: -1 | 1; nonce: number } | null>(null);

  // Real Estate Team Mode (Starter 5 Listings, Custom Paste/Add, Filter, Yellow Highlight & Book Tour)
  const [listingsEnabled, setListingsEnabled] = useState(true);
  const [listingsDrawerOpen, setListingsDrawerOpen] = useState(false);
  const [listings, setListings] = useState<RealEstateListing[]>(STARTER_LISTINGS);
  const [maxPriceCr, setMaxPriceCr] = useState<number>(4.0);
  const [selectedListing, setSelectedListing] = useState<RealEstateListing | null>(null);
  const [tourBookedIds, setTourBookedIds] = useState<Record<string, boolean>>({});
  const [newAddress, setNewAddress] = useState("");
  const [newPrice, setNewPrice] = useState("₹2.20 Cr");
  const [newBeds, setNewBeds] = useState("2 Floors");
  const [newNote, setNewNote] = useState("");
  const [bulkPaste, setBulkPaste] = useState("");

  const [showBuildings, setShowBuildings] = useState(true);
  const [showVehicles, setShowVehicles] = useState(true);
  const [showLabels, setShowLabels] = useState(false);
  const [blueprintOpacity, setBlueprintOpacity] = useState(0);

  const buildSchedule = useMemo(() => computeBuildSchedule(masterplan), []);
  const buildClockRef = useRef<BuildAnimClock>({
    active: false,
    playing: false,
    completed: false,
    elapsedSec: 0,
    totalDurationSec: buildSchedule.totalDurationSec,
  });
  const [buildHud, setBuildHud] = useState<{
    builtCount: number;
    totalCount: number;
    phase: BuildPhase;
    waveElapsedSec: number;
    playing: boolean;
  }>({
    builtCount: buildSchedule.entries.length,
    totalCount: buildSchedule.entries.length,
    phase: "idle",
    waveElapsedSec: 10.0,
    playing: false,
  });

  const [explorerOpen, setExplorerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [blockFilter, setBlockFilter] = useState<BlockId | "all">("all");
  const [selectedUnit, setSelectedUnit] = useState<CommercialUnit | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [activeZone, setActiveZone] = useState<ZonePresetId>("overview");
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const [flyRequest, setFlyRequest] = useState<CameraTargetRequest | null>(null);

  const sceneGroupRef = useRef<THREE.Group>(null);
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const telemetryRef = useRef<CameraTelemetry>({
    x: -48,
    y: 22,
    z: 96,
    yawRad: 0,
  });

  const light = LIGHTING_PRESETS[timeOfDay];

  const triggerFly = useCallback(
    (position: [number, number, number], target: [number, number, number]) => {
      setFlyRequest({ position, target, nonce: Date.now() + Math.random() });
    },
    []
  );

  const handlePlayBuild = useCallback(() => {
    const c = buildClockRef.current;
    // If idle or completed, start fresh from the flat empty map
    if (!c.active || c.completed) {
      c.active = true;
      c.playing = true;
      c.completed = false;
      c.elapsedSec = 0;
      setShowBuildings(true);
      setMode("orbit");
      triggerFly([-16, 62, 102], [-4, 2, -4]);
      setBuildHud({
        builtCount: 0,
        totalCount: buildSchedule.entries.length,
        phase: "roads",
        waveElapsedSec: 0,
        playing: true,
      });
      return;
    }
    // Toggle pause / resume mid-construction
    c.playing = !c.playing;
    setBuildHud((prev) => ({ ...prev, playing: c.playing }));
  }, [buildSchedule.entries.length, triggerFly]);

  const handleReplayBuild = useCallback(() => {
    const c = buildClockRef.current;
    c.active = true;
    c.playing = true;
    c.completed = false;
    c.elapsedSec = 0;
    setShowBuildings(true);
    setMode("orbit");
    triggerFly([-16, 62, 102], [-4, 2, -4]);
    setBuildHud({
      builtCount: 0,
      totalCount: buildSchedule.entries.length,
      phase: "roads",
      waveElapsedSec: 0,
      playing: true,
    });
  }, [buildSchedule.entries.length, triggerFly]);

  const jumpToChapter = useCallback((idx: number) => {
    setMode("cinematic");
    setActiveChapter(idx);
    setChapterJumpNonce((n) => n + 1);
  }, []);

  const flyToZone = useCallback(
    (preset: ZonePresetId) => {
      setActiveZone(preset);
      const lm = masterplan.landmarks;
      const bik = masterplan.units.find((u) => u.id === "D1");
      const e2 = masterplan.units.find((u) => u.id === "E2");
      if (preset === "bikanerInterior" && bik) {
        setMode("walk");
        const [bx, bz] = bik.centroid;
        triggerFly([bx, 2.2, bz + 8.5], [bx, 3.6, bz - 5.0]);
        return;
      }
      if (preset === "centralLift" && e2) {
        setMode("walk");
        const lift = masterplan.elevators?.[0];
        const [lx, lz] = lift ? lift.center : e2.centroid;
        triggerFly([lx + 0.8, 2.2, lz + 4.2], [lx - 0.3, 2.6, lz - 0.5]);
        return;
      }
      if (preset === "blockA") {
        // Dedicated 13' Wide Arched Corridor Walkthrough perspective!
        const a3 = masterplan.colonnades.blockA[1];
        const a9 = masterplan.colonnades.blockA[8];
        setMode("orbit");
        triggerFly([a3[0] + 1.5, 3.2, a3[1] + 2.2], [a9[0], 3.4, a9[1]]);
        return;
      }

      if (mode === "cinematic" || mode === "topdown" || mode === "walk") {
        setMode("orbit");
      }

      const map: Record<
        ZonePresetId,
        { pos: [number, number, number]; tgt: [number, number, number] }
      > = {
        overview: { pos: [0, 44, 96], tgt: [0, 4, -8] },
        entry: { pos: [lm.pylon[0] - 8, 9.5, lm.pylon[1] + 24], tgt: [lm.pylon[0], 3.5, lm.pylon[1] - 12] },
        nikBakers: { pos: [lm.nikBakers[0] + 24, 13, lm.nikBakers[1] + 26], tgt: [lm.nikBakers[0], 6, lm.nikBakers[1]] },
        blockA: { pos: [lm.blockA[0] + 22, 12, lm.blockA[1] + 18], tgt: [lm.blockA[0], 5, lm.blockA[1]] },
        apexFoyer: { pos: [lm.apexFoyer[0], 26, lm.apexFoyer[1] + 38], tgt: [lm.apexFoyer[0], 5, lm.apexFoyer[1]] },
        blockB: { pos: [lm.blockB[0] - 26, 13, lm.blockB[1] + 14], tgt: [lm.blockB[0], 5, lm.blockB[1]] },
        b11Anchor: { pos: [lm.b11Anchor[0] - 16, 14, lm.b11Anchor[1] + 30], tgt: [lm.b11Anchor[0], 6, lm.b11Anchor[1]] },
        centralSouth: { pos: [lm.centralSouth[0] + 28, 10, lm.centralSouth[1] + 24], tgt: [lm.centralSouth[0] + 8, 5, lm.centralSouth[1]] },
        bikanerInterior: { pos: [5, 2.2, 21], tgt: [5, 3.6, 10] },
        centralLift: { pos: [0, 2.2, 4], tgt: [0, 3.6, -1] },
        centralIsland: { pos: [19.5, 7.2, -16.5], tgt: [-4.5, 4.5, -7.0] },
        eastGarden: { pos: [lm.eastGarden[0] - 22, 12, lm.eastGarden[1] + 20], tgt: [lm.eastGarden[0], 3, lm.eastGarden[1]] },
      };
      const chosen = map[preset];
      triggerFly(chosen.pos, chosen.tgt);
    },
    [mode, triggerFly]
  );

  const flyToUnit = useCallback(
    (unit: CommercialUnit, walkHere = false) => {
      setSelectedUnit(unit);
      const [cx, cz] = unit.centroid;
      const fx = Math.cos(unit.facingAngleRad);
      const fz = Math.sin(unit.facingAngleRad);
      if (walkHere) {
        setMode("walk");
        triggerFly([cx + fx * 15, 2.2, cz + fz * 15], [cx, 3.2, cz]);
        return;
      }
      if (mode === "cinematic" || mode === "topdown") {
        setMode("orbit");
      }
      triggerFly([cx + fx * 26 + 8, 17, cz + fz * 26 + 8], [cx, 4.5, cz]);
    },
    [mode, triggerFly]
  );

  const handleMinimapTeleport = useCallback(
    (wx: number, wz: number) => {
      if (mode === "walk") {
        triggerFly([wx, 2.2, wz], [wx, 2.2, wz - 12]);
      } else {
        if (mode === "cinematic") setMode("orbit");
        triggerFly([wx + 24, 28, wz + 28], [wx, 3, wz]);
      }
    },
    [mode, triggerFly]
  );

  const filteredUnits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return masterplan.units.filter((u) => {
      if (blockFilter !== "all" && u.block !== blockFilter) return false;
      if (!q) return true;
      return (
        u.id.toLowerCase().includes(q) ||
        u.label.toLowerCase().includes(q) ||
        (u.tenant && u.tenant.toLowerCase().includes(q)) ||
        String(u.sqft).includes(q)
      );
    });
  }, [searchQuery, blockFilter]);

  const filteredListings = useMemo(() => {
    if (!listingsEnabled) return [];
    return listings.filter((l) => l.priceCr <= maxPriceCr);
  }, [listings, maxPriceCr, listingsEnabled]);

  const highlightedListingUnits = useMemo(() => {
    const s = new Set<string>();
    for (const l of filteredListings) {
      if (l.matchedUnitId) s.add(l.matchedUnitId);
    }
    return s;
  }, [filteredListings]);

  const stopRecording = useCallback(() => {
    const mr = mediaRecorderRef.current;
    if (mr && mr.state !== "inactive") {
      mr.stop();
    }
    mediaRecorderRef.current = null;
    setIsRecording(false);
  }, []);

  const startRecording = useCallback(() => {
    const canvas = glCanvasRef.current;
    if (!canvas) return;
    if (typeof MediaRecorder === "undefined" || typeof canvas.captureStream !== "function") {
      setExportStatus("Video recording unavailable in this browser");
      setTimeout(() => setExportStatus(null), 2600);
      return;
    }
    const candidates = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
    const mimeType = candidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
    try {
      const stream = canvas.captureStream(30);
      const mr = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recordChunksRef.current = [];
      mr.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        const blob = new Blob(recordChunksRef.current, { type: mimeType || "video/webm" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "santosh-complex-20s-tour.webm";
        a.click();
        URL.revokeObjectURL(url);
        setExportStatus("Tour video (.webm) saved");
        setTimeout(() => setExportStatus(null), 2600);
      };
      mr.start(400);
      mediaRecorderRef.current = mr;
      setIsRecording(true);
      if (mode !== "tour") {
        setSelectedUnit(null);
        setSelectedListing(null);
        setMode("tour");
        setTourPlaying(true);
        setTourFinished(false);
        setTourNonce((n) => n + 1);
      }
      setExportStatus("Recording 20s Tour...");
    } catch {
      setExportStatus("Could not start video recorder");
      setTimeout(() => setExportStatus(null), 2400);
    }
  }, [mode]);

  const handleToggleRecord = useCallback(() => {
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  }, [isRecording, startRecording, stopRecording]);

  const handleStartTour = useCallback(() => {
    setSelectedUnit(null);
    setSelectedListing(null);
    setMode("tour");
    setTourPlaying(true);
    setTourFinished(false);
    setTourNonce((n) => n + 1);
  }, []);

  const handleTourProgress = useCallback(
    (elapsedSec: number, caption: string, finished: boolean) => {
      setTourElapsedSec(elapsedSec);
      setTourCaption(caption);
      setTourFinished(finished);
      if (finished && mediaRecorderRef.current) {
        stopRecording();
      }
    },
    [stopRecording]
  );

  const handleSelectListing = useCallback(
    (listing: RealEstateListing) => {
      setSelectedListing(listing);
      if (listing.matchedUnitId) {
        const matched = masterplan.units.find((u) => u.id === listing.matchedUnitId);
        if (matched) {
          flyToUnit(matched, false);
          return;
        }
      }
      if (mode === "cinematic" || mode === "topdown" || mode === "tour") {
        setMode("orbit");
      }
    },
    [flyToUnit, mode]
  );

  const handleAddSingleListing = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!newAddress.trim()) return;
      const { priceCr, priceLabel } = parsePriceToCr(newPrice);
      const created: RealEstateListing = {
        id: `lst-${Date.now()}`,
        address: newAddress.trim(),
        matchedUnitId: matchAddressToUnit(newAddress, masterplan.units),
        priceCr,
        priceLabel,
        beds: newBeds.trim() || "2 Floors",
        note: newNote.trim() || "Prime Santosh Complex commercial outlet",
      };
      setListingsEnabled(true);
      setListings((prev) => [created, ...prev]);
      if (priceCr > maxPriceCr) setMaxPriceCr(Math.ceil(priceCr * 2) / 2);
      setNewAddress("");
      setNewNote("");
      handleSelectListing(created);
    },
    [newAddress, newPrice, newBeds, newNote, maxPriceCr, handleSelectListing]
  );

  const handleParseBulkListings = useCallback(() => {
    if (!bulkPaste.trim()) return;
    const parsed = parseShortList(bulkPaste, masterplan.units);
    if (parsed.length === 0) return;
    setListingsEnabled(true);
    setListings(parsed);
    const maxFound = Math.max(...parsed.map((p) => p.priceCr), 4.0);
    setMaxPriceCr(Math.ceil(maxFound * 2) / 2);
    setBulkPaste("");
    setExportStatus(`Loaded ${parsed.length} listings on 3D map`);
    setTimeout(() => setExportStatus(null), 2400);
  }, [bulkPaste]);

  const handleRequestOrbitMode = useCallback(() => {
    setMode((prev) => (prev === "cinematic" ? "orbit" : prev));
  }, []);

  const triggerZoom = useCallback(
    (dir: -1 | 1) => {
      if (mode === "cinematic" || mode === "tour") {
        setMode("orbit");
      }
      setZoomCommand({ dir, nonce: Date.now() + Math.random() });
    },
    [mode]
  );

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
        a.download = "santosh-complex-nh344.glb";
        a.click();
        URL.revokeObjectURL(url);
        setExportStatus("Saved santosh-complex-nh344.glb");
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
    a.download = `santosh-complex-${mode}-${timeOfDay}.png`;
    a.click();
    setExportStatus("Snapshot PNG saved");
    setTimeout(() => setExportStatus(null), 2200);
  }, [mode, timeOfDay]);

  const activateCadOverlayCheck = useCallback(() => {
    setMode("topdown");
    setBlueprintOpacity(0.72);
  }, []);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#060b16] text-slate-100 select-none">
      {/* FULL-VIEWPORT 60 FPS 3D ARCHITECTURAL CANVAS */}
      <Canvas
        shadows="percentage"
        dpr={[1, 1.75]}
        camera={{ position: [-48, 22, 96], fov: 44, near: 0.5, far: 1400 }}
        gl={{
          antialias: true,
          preserveDrawingBuffer: true,
          powerPreference: "high-performance",
          toneMapping: THREE.AgXToneMapping,
          toneMappingExposure: 1.02,
        }}
        onCreated={({ gl }) => {
          glCanvasRef.current = gl.domElement;
        }}
        onPointerMissed={() => setSelectedUnit(null)}
      >
        <color attach="background" args={[light.sky]} />
        {timeOfDay !== "daylight" && <fog attach="fog" args={[light.fog, 240, 820]} />}

        {/* Lightweight Procedural Architectural IBL */}
        <Environment resolution={128} environmentIntensity={light.envIntensity}>
          <Lightformer
            form="rect"
            intensity={2.1}
            color="#fff7ed"
            position={[0, 55, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            scale={[140, 140, 1]}
          />
          <Lightformer
            form="ring"
            intensity={1.6}
            color={light.sunColor}
            position={[-70, 32, 60]}
            scale={45}
          />
          <Lightformer
            form="rect"
            intensity={0.95}
            color="#93c5fd"
            position={[75, 25, -50]}
            rotation={[0, -Math.PI / 2, 0]}
            scale={[100, 35, 1]}
          />
        </Environment>

        <SmoothNightLightRig timeOfDay={timeOfDay} nightMixRef={nightMixRef} preset={light} />

        <group ref={sceneGroupRef}>
          <SiteAndRoads
            data={masterplan}
            blueprintOpacity={blueprintOpacity}
            timeOfDay={timeOfDay}
            buildClockRef={buildClockRef}
            buildSchedule={buildSchedule}
          />
          <NightAtmosphereAndLights
            data={masterplan}
            timeOfDay={timeOfDay}
            nightMixRef={nightMixRef}
            buildClockRef={buildClockRef}
            buildSchedule={buildSchedule}
          />
          <ComplexArchitecture
            data={masterplan}
            selectedId={selectedUnit?.id ?? null}
            hoveredId={hoveredId}
            onSelectUnit={(u) => {
              setSelectedListing(null);
              flyToUnit(u, false);
            }}
            onHoverUnit={setHoveredId}
            showBuildings={showBuildings}
            showLabels={showLabels && buildHud.phase !== "roads" && buildHud.phase !== "buildings"}
            interiorViewMode={interiorViewMode}
            timeOfDay={timeOfDay}
            buildClockRef={buildClockRef}
            buildSchedule={buildSchedule}
            highlightedUnitIds={highlightedListingUnits}
            nightMixRef={nightMixRef}
          />
          <InteriorAndStructure
            data={masterplan}
            showBuildings={showBuildings}
            interiorViewMode={interiorViewMode}
            timeOfDay={timeOfDay}
            buildClockRef={buildClockRef}
            buildSchedule={buildSchedule}
          />
          <LivingTrafficAndCars
            data={masterplan}
            visible={showVehicles}
            timeOfDay={timeOfDay}
            buildClockRef={buildClockRef}
          />
        </group>

        <FloatingPriceTags
          listings={filteredListings}
          units={masterplan.units}
          selectedListingId={selectedListing?.id ?? null}
          visible={listingsEnabled && showBuildings && buildHud.phase !== "roads"}
          onSelectListing={handleSelectListing}
        />

        <BuildWaveDriver
          clockRef={buildClockRef}
          schedule={buildSchedule}
          onSyncHud={setBuildHud}
        />

        <CinematicCameraRig
          data={masterplan}
          mode={mode}
          flyRequest={flyRequest}
          filmPlaying={filmPlaying}
          activeChapter={activeChapter}
          chapterJumpNonce={chapterJumpNonce}
          onChapterChange={setActiveChapter}
          telemetryRef={telemetryRef}
          onPointerLockChange={setPointerLocked}
          dragMoveMode={dragMoveMode}
          onRequestOrbitMode={handleRequestOrbitMode}
          tourPlaying={tourPlaying}
          tourNonce={tourNonce}
          onTourProgress={handleTourProgress}
          zoomCommand={zoomCommand}
        />

        <PostProcessingFX timeOfDay={timeOfDay} mode={mode} />
      </Canvas>

      {/* TOP-LEFT BRANDING & STATS HUD */}
      <div className="pointer-events-none fixed left-4 top-4 z-20 flex flex-col gap-2 sm:left-5 sm:top-5">
        <div className="pointer-events-auto flex flex-wrap items-center gap-3 rounded-2xl border border-white/15 bg-slate-950/85 px-4 py-2.5 shadow-2xl backdrop-blur-xl">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-amber-400/50 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Bxplor
          </Link>

          <div className="h-6 w-px bg-white/10" />

          <div>
            <div className="flex items-center gap-2">
              <span className="font-display text-sm font-bold tracking-wide text-white sm:text-base">
                SANTOSH COMPLEX
              </span>
              <span className="rounded-full border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
                NH-344 SARSAWA TOLL PLAZA
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              {masterplan.meta.totalUnits} CAD Outlets · {masterplan.meta.totalParkedCars} Parking Bays · 13&apos; Arched Corridors
            </p>
          </div>

          <div className="ml-1 flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900/80 px-2.5 py-1.5 text-[11px] text-slate-300">
            <Compass className="h-4 w-4 text-amber-400" />
            <span className="font-mono text-[10px]">N ↑</span>
          </div>
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setExplorerOpen((v) => !v);
              setListingsDrawerOpen(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/85 px-3 py-1.5 text-xs font-medium text-white shadow-lg backdrop-blur-xl transition hover:border-amber-400/50"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-amber-400" />
            {explorerOpen ? "Hide Directory" : "Units & CAD Tools"}
          </button>

          {/* Real Estate Team Listings Button */}
          <button
            type="button"
            data-testid="listings-toggle-button"
            onClick={() => {
              setListingsDrawerOpen((v) => !v);
              setExplorerOpen(false);
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold shadow-lg backdrop-blur-xl transition ${
              listingsDrawerOpen || listingsEnabled
                ? "border-yellow-400/70 bg-yellow-400 text-slate-950 hover:bg-yellow-300"
                : "border-white/15 bg-slate-950/85 text-yellow-300 hover:border-yellow-400/50"
            }`}
          >
            <Tag className="h-3.5 w-3.5" />
            Listings ({filteredListings.length})
          </button>

          {/* Time-of-Day Quick Switcher (Golden | Day | Twilight | Night 3s Sky Fade) */}
          <div className="flex items-center gap-1 rounded-xl border border-white/15 bg-slate-950/85 p-1 backdrop-blur-xl">
            {(
              [
                ["golden", Sunset, "Golden"],
                ["daylight", Sun, "Day"],
                ["twilight", MoonStar, "Twilight"],
                ["night", Moon, "Night"],
              ] as const
            ).map(([id, Icon, lbl]) => (
              <button
                key={id}
                type="button"
                data-testid={`time-${id}-button`}
                onClick={() => setTimeOfDay(id)}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition ${
                  timeOfDay === id
                    ? id === "night"
                      ? "bg-indigo-500 text-white font-semibold shadow-sm"
                      : "bg-amber-500 text-slate-950 font-semibold"
                    : "text-slate-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon className="h-3 w-3" />
                {lbl}
              </button>
            ))}
          </div>

          {/* Exterior / Interior Walkthrough / Dollhouse Cutaway Switcher */}
          <div className="flex items-center gap-1 rounded-xl border border-white/15 bg-slate-950/85 p-1 backdrop-blur-xl">
            {(
              [
                ["exterior", "Exterior"],
                ["interior", "Interior"],
                ["cutaway", "Cutaway"],
              ] as const
            ).map(([id, lbl]) => (
              <button
                key={id}
                type="button"
                onClick={() => setInteriorViewMode(id)}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition ${
                  interiorViewMode === id
                    ? "bg-sky-500 text-slate-950 font-semibold"
                    : "text-slate-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Layers className="h-3 w-3" />
                {lbl}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* LEFT COLLAPSIBLE UNIT DIRECTORY & CAD VERIFICATION DRAWER */}
      {explorerOpen && (
        <aside className="fixed left-4 top-32 z-20 flex max-h-[calc(100vh-16rem)] w-72 flex-col gap-3 rounded-2xl border border-white/15 bg-slate-950/90 p-3.5 shadow-2xl backdrop-blur-xl sm:left-5 sm:w-80">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search A1, Nik Baker's, BBQ, Devyani..."
              className="w-full rounded-xl border border-white/10 bg-slate-900/90 py-2 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(["all", "A", "B", "C", "D", "E"] as const).map((blk) => (
              <button
                key={blk}
                type="button"
                onClick={() => setBlockFilter(blk)}
                className={`rounded-lg px-2 py-1 text-[11px] font-medium transition ${
                  blockFilter === blk
                    ? "bg-amber-500 text-slate-950 font-semibold"
                    : "border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
                }`}
              >
                {blk === "all" ? `All (${masterplan.units.length})` : `Blk ${blk}`}
              </button>
            ))}
          </div>

          {/* 34-Unit Directory List */}
          <div className="min-h-[120px] flex-1 space-y-1 overflow-y-auto pr-1">
            {filteredUnits.map((u) => {
              const active = selectedUnit?.id === u.id;
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => flyToUnit(u, false)}
                  className={`flex w-full items-center justify-between rounded-xl border px-2.5 py-2 text-left text-xs transition ${
                    active
                      ? "border-amber-400/60 bg-amber-500/15 text-white"
                      : "border-white/5 bg-white/[0.03] text-slate-300 hover:border-white/15 hover:bg-white/[0.07]"
                  }`}
                >
                  <span className="truncate font-medium">{u.label}</span>
                  <span className="ml-2 shrink-0 font-mono text-[10px] text-slate-400">
                    {(u.combinedSqft ?? u.sqft).toLocaleString()} ft²
                  </span>
                </button>
              );
            })}
          </div>

          {/* Layer Toggles & 2D CAD Blueprint Alignment Slider */}
          <div className="space-y-2.5 border-t border-white/10 pt-2.5">
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => setShowBuildings((v) => !v)}
                className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[10px] font-medium transition ${
                  showBuildings
                    ? "border-amber-400/50 bg-amber-500/20 text-amber-200"
                    : "border-white/10 bg-white/5 text-slate-400"
                }`}
              >
                <Building2 className="h-3 w-3" />
                3D Mass
              </button>
              <button
                type="button"
                onClick={() => setShowVehicles((v) => !v)}
                className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[10px] font-medium transition ${
                  showVehicles
                    ? "border-sky-400/50 bg-sky-500/20 text-sky-200"
                    : "border-white/10 bg-white/5 text-slate-400"
                }`}
              >
                <Car className="h-3 w-3" />
                Vehicles
              </button>
              <button
                type="button"
                onClick={() => setShowLabels((v) => !v)}
                className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[10px] font-medium transition ${
                  showLabels
                    ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-200"
                    : "border-white/10 bg-white/5 text-slate-400"
                }`}
              >
                <Eye className="h-3 w-3" />
                Unit #s
              </button>
            </div>

            <div className="rounded-xl border border-white/10 bg-slate-900/70 p-2.5">
              <div className="mb-1.5 flex items-center justify-between text-[11px]">
                <span className="font-medium text-slate-200">2D CAD Blueprint Overlay</span>
                <span className="font-mono text-amber-300">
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
                className="h-1.5 w-full cursor-pointer accent-amber-400"
              />
              <button
                type="button"
                onClick={activateCadOverlayCheck}
                className="mt-2 w-full rounded-lg border border-amber-400/30 bg-amber-500/10 py-1 text-[10px] font-semibold text-amber-300 transition hover:bg-amber-500/20"
              >
                Top-Down CAD 1:1 Alignment Check
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* LEFT REAL ESTATE TEAM LISTINGS DRAWER (Price Filter, Paste Short List & Bright Yellow Map Pins) */}
      {listingsDrawerOpen && (
        <aside
          data-testid="listings-drawer"
          className="fixed left-4 top-32 z-20 flex max-h-[calc(100vh-14.5rem)] w-80 flex-col gap-2.5 overflow-y-auto rounded-2xl border border-yellow-400/40 bg-slate-950/94 p-3.5 shadow-2xl backdrop-blur-xl sm:left-5"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-yellow-300">
                <Tag className="h-3.5 w-3.5" />
                Real Estate Team Listings
              </h3>
              <p className="text-[10px] text-slate-400">
                Matched buildings turn yellow with floating ₹ tags
              </p>
            </div>
            <button
              type="button"
              onClick={() => setListingsEnabled((v) => !v)}
              className={`rounded-lg border px-2 py-1 text-[10px] font-bold transition ${
                listingsEnabled
                  ? "border-yellow-400 bg-yellow-400 text-slate-950"
                  : "border-white/15 bg-white/5 text-slate-300"
              }`}
            >
              {listingsEnabled ? "Highlight ON" : "Highlight OFF"}
            </button>
          </div>

          {/* Max Price Filter */}
          <div className="rounded-xl border border-white/10 bg-slate-900/80 p-2.5">
            <div className="mb-1 flex items-center justify-between text-[11px]">
              <span className="font-medium text-slate-200">Max Price Filter</span>
              <span className="font-mono font-bold text-yellow-300" data-testid="price-filter-value">
                Up to ₹{maxPriceCr.toFixed(2)} Cr ({filteredListings.length}/{listings.length})
              </span>
            </div>
            <input
              data-testid="price-filter-slider"
              type="range"
              min={1.0}
              max={4.5}
              step={0.15}
              value={maxPriceCr}
              onChange={(e) => setMaxPriceCr(parseFloat(e.target.value))}
              className="h-1.5 w-full cursor-pointer accent-yellow-400"
            />
          </div>

          {/* Filtered Active Listings */}
          <div className="space-y-1.5">
            {filteredListings.map((lst) => (
              <button
                key={lst.id}
                type="button"
                data-testid={`listing-item-${lst.matchedUnitId ?? lst.id}`}
                onClick={() => handleSelectListing(lst)}
                className={`flex w-full items-start justify-between gap-2 rounded-xl border p-2 text-left transition ${
                  selectedListing?.id === lst.id
                    ? "border-yellow-400 bg-yellow-400/15 text-white"
                    : "border-white/10 bg-white/[0.03] text-slate-200 hover:border-yellow-400/50 hover:bg-white/[0.06]"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[11px] font-semibold">{lst.address}</div>
                  <div className="truncate text-[10px] text-slate-400">{lst.beds} · {lst.note}</div>
                </div>
                <span className="shrink-0 rounded-full bg-yellow-400 px-2 py-0.5 font-mono text-[10px] font-extrabold text-slate-950">
                  {lst.priceLabel}
                </span>
              </button>
            ))}
          </div>

          {/* Quick Add Single Listing */}
          <form onSubmit={handleAddSingleListing} className="space-y-1.5 border-t border-white/10 pt-2">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-300">
              Add New Listing
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="text"
                placeholder="Address (e.g. Unit B8)"
                value={newAddress}
                onChange={(e) => setNewAddress(e.target.value)}
                className="col-span-2 rounded-lg border border-white/10 bg-slate-900 px-2 py-1.5 text-[11px] text-white placeholder:text-slate-500 focus:border-yellow-400/60 focus:outline-none"
              />
              <input
                type="text"
                placeholder="Price (₹2.20 Cr)"
                value={newPrice}
                onChange={(e) => setNewPrice(e.target.value)}
                className="rounded-lg border border-white/10 bg-slate-900 px-2 py-1 text-[11px] text-white placeholder:text-slate-500 focus:border-yellow-400/60 focus:outline-none"
              />
              <input
                type="text"
                placeholder="Beds / Floors"
                value={newBeds}
                onChange={(e) => setNewBeds(e.target.value)}
                className="rounded-lg border border-white/10 bg-slate-900 px-2 py-1 text-[11px] text-white placeholder:text-slate-500 focus:border-yellow-400/60 focus:outline-none"
              />
            </div>
            <div className="flex gap-1.5">
              <input
                type="text"
                placeholder="1-line description note..."
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
                className="flex-1 rounded-lg border border-white/10 bg-slate-900 px-2 py-1 text-[11px] text-white placeholder:text-slate-500 focus:border-yellow-400/60 focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-yellow-400 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-yellow-300"
              >
                <Plus className="h-3 w-3" />
                Add
              </button>
            </div>
          </form>

          {/* Paste Short List */}
          <div className="space-y-1.5 border-t border-white/10 pt-2">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-300">
              Or Paste Short List
            </div>
            <textarea
              rows={2}
              value={bulkPaste}
              onChange={(e) => setBulkPaste(e.target.value)}
              placeholder={"Unit C4, ₹2.25 Cr, 2 Floors, Double-height bay\nB7, ₹2.65 Cr, 3 Floors, East promenade"}
              className="w-full rounded-lg border border-white/10 bg-slate-900 p-2 text-[10px] text-white placeholder:text-slate-500 focus:border-yellow-400/60 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleParseBulkListings}
              className="w-full rounded-lg border border-yellow-400/40 bg-yellow-400/15 py-1 text-[10px] font-semibold text-yellow-200 hover:bg-yellow-400/25"
            >
              Load List & Paint Buildings Yellow
            </button>
          </div>
        </aside>
      )}

      {/* TOP-RIGHT CONSTRUCTION COUNTER + PLAY/REPLAY + MINIMAP & EXPORT TOOLS */}
      <div className="fixed right-4 top-4 z-30 flex flex-col items-end gap-2 sm:right-5 sm:top-5">
        {/* LIVE CONSTRUCTION WAVE COUNTER + PLAY / REPLAY */}
        <div className="flex flex-col gap-2 rounded-2xl border border-amber-400/35 bg-slate-950/92 px-3.5 py-2.5 shadow-2xl backdrop-blur-xl min-w-[235px]">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-300/90">
                {buildHud.phase === "roads"
                  ? "Laying Main Roads"
                  : buildHud.phase === "buildings"
                  ? "Rising: Center → Edges"
                  : buildHud.phase === "complete"
                  ? "Construction Complete"
                  : "Buildings Built"}
              </p>
              <div className="flex items-baseline gap-1.5">
                <span
                  data-testid="live-building-counter"
                  className="font-mono text-lg font-extrabold tabular-nums text-white"
                >
                  {buildHud.builtCount}
                </span>
                <span className="font-mono text-xs text-slate-400 tabular-nums">
                  / {buildHud.totalCount}
                </span>
                {buildHud.phase !== "idle" && (
                  <span className="ml-1 font-mono text-[10px] text-emerald-300 tabular-nums">
                    {buildHud.waveElapsedSec.toFixed(1)}s / 10.0s
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="build-play-button"
                onClick={handlePlayBuild}
                className="inline-flex items-center gap-1 rounded-xl bg-amber-500 px-2.5 py-1.5 text-xs font-bold text-slate-950 shadow-md transition hover:bg-amber-400"
              >
                {buildHud.playing ? (
                  <>
                    <Pause className="h-3.5 w-3.5" />
                    Pause
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    Play
                  </>
                )}
              </button>
              <button
                type="button"
                data-testid="build-replay-button"
                onClick={handleReplayBuild}
                className="inline-flex items-center gap-1 rounded-xl border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:border-amber-400/50 hover:bg-white/20"
                title="Replay construction wave from flat empty map"
              >
                <RotateCcw className="h-3.5 w-3.5 text-amber-300" />
                Replay
              </button>
            </div>
          </div>

          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-400 via-amber-400 to-emerald-400 transition-[width] duration-100"
              style={{
                width: `${
                  buildHud.totalCount > 0
                    ? Math.round((buildHud.builtCount / buildHud.totalCount) * 100)
                    : 100
                }%`,
              }}
            />
          </div>
        </div>

        <div className="hidden flex-col items-end gap-2 md:flex">
          <Minimap2D
            data={masterplan}
            selectedId={selectedUnit?.id ?? null}
            telemetryRef={telemetryRef}
            onTeleport={handleMinimapTeleport}
          />

          <div className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/85 p-1.5 shadow-xl backdrop-blur-xl">
          <button
            type="button"
            onClick={handleExportGLB}
            title="Export 3D Model (.GLB)"
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 transition hover:border-amber-400/50 hover:text-white"
          >
            <Download className="h-3.5 w-3.5 text-amber-400" />
            .GLB
          </button>
          <button
            type="button"
            onClick={handleSnapshot}
            title="Capture Snapshot PNG"
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 transition hover:border-emerald-400/50 hover:text-white"
          >
            <Camera className="h-3.5 w-3.5 text-emerald-400" />
            PNG
          </button>
          <button
            type="button"
            onClick={() => {
              setBlueprintOpacity(0);
              setSelectedUnit(null);
              flyToZone("overview");
            }}
            title="Reset View"
            className="inline-flex items-center justify-center rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 transition hover:border-white/25 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        {exportStatus && (
          <div className="rounded-lg border border-amber-400/40 bg-slate-950/90 px-3 py-1 text-[11px] font-medium text-amber-300 shadow-lg">
            {exportStatus}
          </div>
        )}
        </div>

        {/* SELECTED LISTING DETAIL CARD OR STANDARD CAD UNIT INSPECTOR (cleanly stacked under top-right dock!) */}
        {selectedListing ? (
          <div
            data-testid="listing-detail-card"
            className="max-h-[calc(100vh-29.5rem)] w-72 overflow-y-auto rounded-2xl border-2 border-yellow-400/75 bg-slate-950/95 p-3.5 shadow-2xl backdrop-blur-xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="inline-block rounded-full bg-yellow-400 px-2.5 py-0.5 font-mono text-[11px] font-extrabold text-slate-950">
                  {selectedListing.priceLabel} · {selectedListing.matchedUnitId ?? "Site"}
                </span>
                <h3 className="mt-1.5 font-display text-sm font-bold text-white">
                  {selectedListing.address}
                </h3>
                <p className="mt-0.5 text-[11px] text-yellow-200/90">{selectedListing.beds}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedListing(null)}
                aria-label="Close listing card"
                className="rounded-lg border border-white/10 p-1 text-slate-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <p className="mt-2 rounded-xl border border-white/10 bg-white/5 p-2.5 text-xs leading-relaxed text-slate-200">
              {selectedListing.note}
            </p>

            {selectedUnit && (
              <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400">
                <span>{selectedUnit.dims}</span>
                <span className="font-mono text-amber-300">
                  {(selectedUnit.combinedSqft ?? selectedUnit.sqft).toLocaleString()} sq.ft.
                </span>
              </div>
            )}

            <div className="mt-2.5 flex gap-2">
              <button
                type="button"
                data-testid="book-tour-button"
                onClick={() =>
                  setTourBookedIds((prev) => ({ ...prev, [selectedListing.id]: true }))
                }
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  tourBookedIds[selectedListing.id]
                    ? "bg-emerald-500 text-slate-950"
                    : "bg-yellow-400 text-slate-950 hover:bg-yellow-300"
                }`}
              >
                <CalendarCheck className="h-3.5 w-3.5" />
                {tourBookedIds[selectedListing.id] ? "Tour Requested ✓" : "Book a Tour"}
              </button>
              {selectedUnit && (
                <button
                  type="button"
                  onClick={() => flyToUnit(selectedUnit, true)}
                  className="rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white transition hover:border-yellow-400/50"
                >
                  Walk Front
                </button>
              )}
            </div>
          </div>
        ) : selectedUnit ? (
          <div className="max-h-[calc(100vh-29.5rem)] w-72 overflow-y-auto rounded-2xl border border-amber-400/40 bg-slate-950/92 p-3.5 shadow-2xl backdrop-blur-xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span
                  className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold ${BLOCK_BADGE_STYLES[selectedUnit.block]}`}
                >
                  Block {selectedUnit.block} · {selectedUnit.isAnchor ? "Flagship Anchor" : "S.C.O Outlet"}
                </span>
                <h3 className="mt-1.5 font-display text-base font-bold text-white">
                  {selectedUnit.label}
                </h3>
                <p className="text-[11px] text-slate-400">{selectedUnit.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUnit(null)}
                aria-label="Close inspector"
                className="rounded-lg border border-white/10 p-1 text-slate-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl border border-white/10 bg-white/5 p-2">
                <div className="text-[10px] text-slate-400">Built-up Area</div>
                <div className="font-mono text-sm font-bold text-amber-300">
                  {(selectedUnit.combinedSqft ?? selectedUnit.sqft).toLocaleString()} sq.ft.
                </div>
                <div className="text-[10px] text-slate-400">{selectedUnit.floors}</div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 p-2">
                <div className="text-[10px] text-slate-400">CAD Dimensions</div>
                <div className="font-mono text-xs font-bold text-sky-300">{selectedUnit.dims}</div>
                <div className="text-[10px] text-slate-400">Rev. {masterplan.meta.revisionDate}</div>
              </div>
            </div>

            <div className="mt-2.5 flex gap-2">
              <button
                type="button"
                onClick={() => flyToUnit(selectedUnit, false)}
                className="flex-1 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-amber-400"
              >
                Fly Closer
              </button>
              <button
                type="button"
                onClick={() => flyToUnit(selectedUnit, true)}
                className="flex-1 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white transition hover:border-emerald-400/50"
              >
                Walk Front
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {/* WALK MODE GUIDE BANNER */}
      {mode === "walk" && !pointerLocked && (
        <div className="pointer-events-none fixed bottom-36 left-1/2 z-10 -translate-x-1/2 rounded-full border border-emerald-400/40 bg-slate-950/90 px-4 py-1.5 text-center text-xs font-medium text-emerald-200 shadow-xl backdrop-blur-md">
          Click 3D view for mouse look · <span className="font-mono text-white">WASD / Arrows</span> walk ·{" "}
          <span className="font-mono text-white">Shift</span> sprint ·{" "}
          <span className="font-mono text-white">Q/E</span> height ·{" "}
          <span className="font-mono text-white">Esc</span> unlock
        </div>
      )}

      {/* BOTTOM FLOATING STUDIO DOCK */}
      <div className="pointer-events-none fixed bottom-4 left-1/2 z-20 flex w-[96vw] max-w-5xl -translate-x-1/2 flex-col items-center gap-2">
        {/* 20-Second Guided Tour Bottom Caption Pill */}
        {mode === "tour" && (
          <div
            data-testid="tour-caption-banner"
            className="pointer-events-auto flex flex-wrap items-center gap-3 rounded-2xl border border-sky-400/45 bg-slate-950/92 px-4 py-2 text-xs shadow-2xl backdrop-blur-xl"
          >
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-300 tabular-nums">
              {tourElapsedSec.toFixed(1)}s / 20.0s
            </span>
            <span className="font-medium text-white">{tourCaption}</span>
            <button
              type="button"
              onClick={() => {
                if (tourFinished) handleStartTour();
                else setTourPlaying((v) => !v);
              }}
              className="rounded-lg border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-sky-200 hover:bg-white/20"
            >
              {tourFinished ? "Replay Tour" : tourPlaying ? "Pause" : "Resume"}
            </button>
          </div>
        )}

        {/* Camera Mode, 20s Tour, Record Video, Drag-Move Pan & Zoom Bar */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1 rounded-2xl border border-white/15 bg-slate-950/90 p-1.5 shadow-2xl backdrop-blur-xl">
          {(
            [
              ["cinematic", Film, "Cinematic Film"],
              ["orbit", Orbit, "Free Orbit"],
              ["walk", Footprints, "Walkthrough"],
              ["topdown", MapIcon, "Top-Down CAD"],
            ] as const
          ).map(([id, Icon, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setMode(id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
                mode === id
                  ? "bg-amber-500 text-slate-950 shadow-md"
                  : "text-slate-300 hover:bg-white/10 hover:text-white"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}

          <div className="mx-0.5 h-5 w-px bg-white/15" />

          <button
            type="button"
            data-testid="tour-start-button"
            onClick={handleStartTour}
            className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
              mode === "tour"
                ? "bg-sky-400 text-slate-950 shadow-md"
                : "border border-sky-400/35 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25"
            }`}
          >
            <Navigation className="h-3.5 w-3.5" />
            Tour (20s)
          </button>

          <button
            type="button"
            data-testid="tour-record-button"
            onClick={handleToggleRecord}
            className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
              isRecording
                ? "animate-pulse bg-rose-500 text-white shadow-md"
                : "border border-rose-400/35 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
            }`}
          >
            <Video className="h-3.5 w-3.5" />
            {isRecording ? "Stop Rec" : "Record"}
          </button>

          <div className="mx-0.5 h-5 w-px bg-white/15" />

          <button
            type="button"
            data-testid="drag-move-toggle"
            onClick={() => {
              if (mode === "cinematic" || mode === "tour") setMode("orbit");
              setDragMoveMode((m) => (m === "pan" ? "rotate" : "pan"));
            }}
            title="Switch Left Mouse Drag between Orbit Rotate and Map Drag-Move (Right-drag always pans)"
            className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
              dragMoveMode === "pan"
                ? "bg-emerald-400 text-slate-950 shadow-md"
                : "border border-white/15 bg-white/5 text-slate-200 hover:bg-white/15"
            }`}
          >
            <Hand className="h-3.5 w-3.5" />
            {dragMoveMode === "pan" ? "Drag: Move" : "Drag Move"}
          </button>

          <button
            type="button"
            data-testid="zoom-in-button"
            onClick={() => triggerZoom(-1)}
            title="Zoom In"
            className="inline-flex items-center justify-center rounded-xl border border-white/10 bg-white/5 p-1.5 text-slate-200 transition hover:bg-white/15 hover:text-white"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            data-testid="zoom-out-button"
            onClick={() => triggerZoom(1)}
            title="Zoom Out"
            className="inline-flex items-center justify-center rounded-xl border border-white/10 bg-white/5 p-1.5 text-slate-200 transition hover:bg-white/15 hover:text-white"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Context-Aware Sub-Bar: 6 Cinematic Film Chapters OR Quick Design View Jumps */}
        {mode === "cinematic" ? (
          <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-amber-400/25 bg-slate-950/85 px-2.5 py-1.5 shadow-xl backdrop-blur-xl">
            <button
              type="button"
              onClick={() => setFilmPlaying((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 transition hover:bg-amber-400"
            >
              {filmPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              {filmPlaying ? "Pause" : "Play"}
            </button>
            <div className="h-4 w-px bg-white/15" />
            {CINEMATIC_CHAPTERS.map((ch) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => jumpToChapter(ch.id)}
                className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                  activeChapter === ch.id
                    ? "bg-white/20 text-amber-300 font-semibold ring-1 ring-amber-400/50"
                    : "bg-white/5 text-slate-300 hover:bg-white/15 hover:text-white"
                }`}
              >
                {ch.id + 1}. {ch.title}
              </button>
            ))}
          </div>
        ) : (
          <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-white/10 bg-slate-950/85 px-2.5 py-1.5 shadow-xl backdrop-blur-xl">
            <span className="hidden px-1 font-mono text-[10px] text-slate-400 lg:inline">
              ←/→/↑/↓ Pan · 2-Finger Scroll: Zoom to Cursor
            </span>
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
        )}
      </div>
    </div>
  );
}
