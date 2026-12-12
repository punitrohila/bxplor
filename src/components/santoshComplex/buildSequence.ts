import type { BuildAnimClock, BuildPhase, MasterplanData } from "./types";

export interface BuildingWaveEntry {
  id: string;
  label: string;
  block: string;
  centroid: [number, number];
  effectiveHeightM: number;
  distFromCenterM: number;
  tStartSec: number;
  riseDurationSec: number;
}

export interface BuildSchedule {
  center: [number, number];
  roadPhaseEndSec: number;
  waveStartSec: number;
  waveEndSec: number;
  totalDurationSec: number;
  entries: BuildingWaveEntry[];
  byId: Record<string, BuildingWaveEntry>;
}

/**
 * Quintic ease-out curve: fast initial rise out of the ground, whisper-soft settle at full height.
 */
export function easeOutQuint(t: number): number {
  const u = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - u, 5);
}

/**
 * Cubic ease-out for road drawing sweep.
 */
export function easeOutCubic(t: number): number {
  const u = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - u, 3);
}

/**
 * Computes a deterministic 10-second building wave (after the 2.0s main-roads reveal):
 * - Wave radiates from complex center outward to the perimeter edges over 10.0 seconds (2.0s -> 12.0s).
 * - Small/low structures rise early; tallest Block A1/B11 anchor crown towers rise & settle last.
 */
export function computeBuildSchedule(data: MasterplanData): BuildSchedule {
  // Architectural plaza center (heart of the complex courtyard)
  const center: [number, number] = [-7.5, 7.0];

  type RawItem = { id: string; label: string; block: string; centroid: [number, number]; heightM: number };
  const items: RawItem[] = [];

  for (const u of data.units) {
    // Tallest crown/dome anchors (A1 dome & B11 terracotta tower) intentionally tallest in sort order
    const h = u.id === "A1" || u.id === "B11" ? 14.4 : u.heightM;
    items.push({ id: u.id, label: u.label, block: u.block, centroid: u.centroid, heightM: h });
  }

  for (const c of data.coreBlocks) {
    if (c.id === "APEX_UPPER_SLAB") continue; // overlaps visually with HE_TOILET
    items.push({
      id: c.id,
      label: c.label,
      block: c.kind === "utility" ? "UTILITY" : "CORE",
      centroid: c.centroid,
      heightM: c.id === "FOYER_CORRIDORS" ? 4.48 : Math.min(8.8, c.heightM),
    });
  }

  // Distinct perimeter architectural pavilion/monument structures
  items.push({
    id: "MONUMENT_SIGN",
    label: "Santosh Complex Entrance Monument",
    block: "SITE",
    centroid: data.landmarks.pylon,
    heightM: 2.85,
  });
  items.push({
    id: "EAST_GARDEN_PAVILION",
    label: "East Pocket Garden & Gazebo",
    block: "SITE",
    centroid: data.landmarks.eastGarden,
    heightM: 3.35,
  });

  const dists = items.map((it) => Math.hypot(it.centroid[0] - center[0], it.centroid[1] - center[1]));
  const minD = Math.min(...dists);
  const maxD = Math.max(...dists, minD + 1);
  const heights = items.map((it) => it.heightM);
  const minH = Math.min(...heights);
  const maxH = Math.max(...heights, minH + 1);

  const scored = items.map((it, idx) => {
    const rNorm = (dists[idx] - minD) / (maxD - minD);
    const hNorm = (it.heightM - minH) / (maxH - minH);
    // Blend center-to-edges propagation + small-first / tallest-last ordering
    const waveScore = 0.52 * rNorm + 0.48 * hNorm;
    return { item: it, dist: dists[idx], waveScore };
  });

  scored.sort((a, b) => a.waveScore - b.waveScore);

  const waveStartSec = 2.0;
  const riseDurationSec = 0.95;
  const waveSpanSec = 10.0 - riseDurationSec; // ensures last tower finishes landing right at 12.0s!
  const waveEndSec = waveStartSec + 10.0;
  const minS = scored[0]?.waveScore ?? 0;
  const maxS = Math.max(scored[scored.length - 1]?.waveScore ?? 1, minS + 0.001);

  const entries: BuildingWaveEntry[] = scored.map(({ item, dist, waveScore }) => {
    const normScore = (waveScore - minS) / (maxS - minS);
    return {
      id: item.id,
      label: item.label,
      block: item.block,
      centroid: item.centroid,
      effectiveHeightM: item.heightM,
      distFromCenterM: dist,
      tStartSec: waveStartSec + normScore * waveSpanSec,
      riseDurationSec,
    };
  });

  const byId: Record<string, BuildingWaveEntry> = {};
  for (const e of entries) byId[e.id] = e;

  return {
    center,
    roadPhaseEndSec: waveStartSec,
    waveStartSec,
    waveEndSec,
    totalDurationSec: 12.8,
    entries,
    byId,
  };
}

/**
 * Road drawing progress values during t = 0..2.0s:
 *   nh344: 0.0 -> 1.15s
 *   sideRoad50ft: 0.50 -> 1.55s
 *   sitePadAndLoop: 1.00 -> 2.00s
 */
export function getRoadDrawProgress(clock: BuildAnimClock): {
  nh344: number;
  sideRoad50ft: number;
  sitePad: number;
  foliage: number;
  traffic: number;
} {
  if (!clock.active) {
    return { nh344: 1, sideRoad50ft: 1, sitePad: 1, foliage: 1, traffic: 1 };
  }
  const t = clock.elapsedSec;
  return {
    nh344: easeOutCubic(t / 1.15),
    sideRoad50ft: easeOutCubic((t - 0.5) / 1.05),
    sitePad: easeOutCubic((t - 0.95) / 1.05),
    foliage: easeOutQuint((t - 10.6) / 1.5),
    traffic: easeOutCubic((t - 11.4) / 1.3),
  };
}

/**
 * Returns normalized vertical emergence scale [0..1] for any building ID.
 * When `<= 0`, the building has not started emerging yet (hidden below ground).
 */
export function getBuildingRiseProgress(
  id: string,
  schedule: BuildSchedule,
  clock: BuildAnimClock
): number {
  if (!clock.active) return 1;
  const entry = schedule.byId[id];
  if (!entry) {
    // Fallback to general site buildings mid-wave
    return easeOutQuint((clock.elapsedSec - 4.0) / 1.0);
  }
  if (clock.elapsedSec < entry.tStartSec) return 0;
  return easeOutQuint((clock.elapsedSec - entry.tStartSec) / entry.riseDurationSec);
}

/**
 * Computes current build phase & live count of buildings that have started / risen for the HUD counter.
 */
export function getBuildCounterState(
  schedule: BuildSchedule,
  clock: BuildAnimClock
): {
  builtCount: number;
  totalCount: number;
  phase: BuildPhase;
  waveElapsedSec: number;
} {
  const totalCount = schedule.entries.length;
  if (!clock.active) {
    return { builtCount: totalCount, totalCount, phase: "idle", waveElapsedSec: 10.0 };
  }
  const t = clock.elapsedSec;
  let count = 0;
  for (let i = 0; i < totalCount; i++) {
    // Count a building as soon as it visibly emerges (> 15% risen) so the counter ticks briskly during the wave
    if (t >= schedule.entries[i].tStartSec + 0.08) count++;
  }
  const phase: BuildPhase =
    t < schedule.waveStartSec
      ? "roads"
      : t < schedule.waveEndSec
      ? "buildings"
      : "complete";
  const waveElapsedSec = Math.max(0, Math.min(10.0, t - schedule.waveStartSec));
  return { builtCount: count, totalCount, phase, waveElapsedSec };
}
