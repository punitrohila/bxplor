"use client";

import React, { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type {
  CameraMode,
  CameraTargetRequest,
  CameraTelemetry,
  CinematicChapter,
  MasterplanData,
} from "./types";

export const CINEMATIC_CHAPTERS: CinematicChapter[] = [
  {
    id: 0,
    title: "NH-344 Grand Approach",
    subtitle: "Sweeping glide across NH-344 toward Santosh Complex monument",
    durationSec: 8,
  },
  {
    id: 1,
    title: "Nik Baker's & Block A",
    subtitle: "Copper-domed A1 anchor & 13' arched colonnade",
    durationSec: 8,
  },
  {
    id: 2,
    title: "Apex Foyer & Courtyard",
    subtitle: "Soaring over the North Apex nexus into the inner plaza",
    durationSec: 8,
  },
  {
    id: 3,
    title: "Block B & B11 Pavilion",
    subtitle: "Northeast wing promenade & terracotta-roofed corner anchor",
    durationSec: 8,
  },
  {
    id: 4,
    title: "Central Pavilion (C·D·E)",
    subtitle: "Tim Hortons, Bikanervala & The BBQ Company island",
    durationSec: 8,
  },
  {
    id: 5,
    title: "Masterplan Hero Orbit",
    subtitle: "High-altitude 360° architectural showcase",
    durationSec: 10,
  },
];

interface Props {
  data: MasterplanData;
  mode: CameraMode;
  flyRequest: CameraTargetRequest | null;
  filmPlaying: boolean;
  activeChapter: number;
  chapterJumpNonce: number;
  onChapterChange: (chapterIdx: number) => void;
  telemetryRef: React.MutableRefObject<CameraTelemetry>;
  onPointerLockChange?: (locked: boolean) => void;
}

/**
 * 4-Mode Zero-Lag Architectural Camera Rig:
 * - cinematic: 6-Chapter Choreographed Director's Cut using Catmull-Rom splines
 * - orbit: Smooth damped OrbitControls + click-to-focus fly transitions
 * - walk: First-Person Street Walkthrough (WASD/Arrows + Shift + Q/E + PointerLock)
 * - topdown: Orthographic-style top-down CAD blueprint alignment view
 */
export function CinematicCameraRig({
  data,
  mode,
  flyRequest,
  filmPlaying,
  activeChapter,
  chapterJumpNonce,
  onChapterChange,
  telemetryRef,
  onPointerLockChange,
}: Props) {
  const { camera, gl } = useThree();
  const orbitRef = useRef<OrbitControlsImpl>(null);
  const draggingRef = useRef(false);
  const lastMouseRef = useRef({ x: 0, y: 0 });
  const yawPitchRef = useRef({ yaw: 0, pitch: 0 });

  // Smooth fly-to state for orbit/topdown modes
  const flyState = useRef({
    active: false,
    destPos: new THREE.Vector3(),
    destTarget: new THREE.Vector3(),
  });

  // Walkthrough keyboard state
  const keysRef = useRef<Record<string, boolean>>({});
  const walkHeightRef = useRef(2.2);
  const pointerLockedRef = useRef(false);

  // Pre-build 6 cinematic chapter spline pairs (positionCurve + lookCurve)
  const chapterCurves = useMemo(() => {
    const lm = data.landmarks;
    const makePair = (posPts: [number, number, number][], lookPts: [number, number, number][]) => ({
      pos: new THREE.CatmullRomCurve3(
        posPts.map((p) => new THREE.Vector3(...p)),
        false,
        "catmullrom",
        0.45
      ),
      look: new THREE.CatmullRomCurve3(
        lookPts.map((p) => new THREE.Vector3(...p)),
        false,
        "catmullrom",
        0.45
      ),
    });

    return [
      // 0: NH-344 Grand Approach
      makePair(
        [
          [lm.pylon[0] - 48, 22, lm.pylon[1] + 54],
          [lm.pylon[0] - 6, 15, lm.pylon[1] + 42],
          [lm.pylon[0] + 28, 18, lm.pylon[1] + 34],
        ],
        [
          [lm.centralIsland[0], 5, lm.centralIsland[1]],
          [lm.centralIsland[0], 6, lm.centralIsland[1] - 4],
          [lm.centralIsland[0], 5, lm.centralIsland[1] - 8],
        ]
      ),
      // 1: Nik Baker's & Block A Colonnade
      makePair(
        [
          [lm.nikBakers[0] - 10, 14, lm.nikBakers[1] + 34],
          [lm.nikBakers[0] + 16, 11, lm.nikBakers[1] + 12],
          [lm.blockA[0] + 18, 12, lm.blockA[1] + 14],
        ],
        [
          [lm.nikBakers[0], 6, lm.nikBakers[1]],
          [lm.blockA[0], 5, lm.blockA[1]],
          [lm.apexFoyer[0], 5, lm.apexFoyer[1]],
        ]
      ),
      // 2: Apex Foyer & Inner V-Courtyard
      makePair(
        [
          [lm.apexFoyer[0] - 28, 26, lm.apexFoyer[1] + 24],
          [lm.apexFoyer[0], 22, lm.apexFoyer[1] + 32],
          [lm.apexFoyer[0] + 28, 20, lm.apexFoyer[1] + 36],
        ],
        [
          [lm.apexFoyer[0], 4, lm.apexFoyer[1]],
          [lm.centralIsland[0], 5, lm.centralIsland[1] - 12],
          [lm.blockB[0], 5, lm.blockB[1]],
        ]
      ),
      // 3: Block B & B11 Terracotta Pavilion
      makePair(
        [
          [lm.blockB[0] - 24, 14, lm.blockB[1] + 8],
          [lm.b11Anchor[0] - 22, 13, lm.b11Anchor[1] + 22],
          [lm.b11Anchor[0] + 12, 16, lm.b11Anchor[1] + 34],
        ],
        [
          [lm.blockB[0], 5, lm.blockB[1]],
          [lm.b11Anchor[0], 6, lm.b11Anchor[1]],
          [lm.b11Anchor[0] - 4, 5, lm.b11Anchor[1] - 2],
        ]
      ),
      // 4: Central Pavilion (Block C/D/E)
      makePair(
        [
          [lm.centralSouth[0] + 32, 11, lm.centralSouth[1] + 26],
          [lm.centralSouth[0] + 2, 9.5, lm.centralSouth[1] + 30],
          [lm.centralSouth[0] - 28, 12, lm.centralSouth[1] + 20],
        ],
        [
          [lm.centralIsland[0] + 6, 5, lm.centralIsland[1]],
          [lm.centralIsland[0], 5, lm.centralIsland[1]],
          [lm.centralIsland[0] - 4, 5, lm.centralIsland[1]],
        ]
      ),
      // 5: Masterplan Hero Orbit
      makePair(
        [
          [-68, 56, 78],
          [0, 62, 92],
          [74, 56, 74],
          [82, 54, -22],
        ],
        [
          [0, 3, -6],
          [0, 3, -8],
          [0, 3, -8],
          [0, 3, -6],
        ]
      ),
    ];
  }, [data.landmarks]);

  // Film playback state in refs (zero per-frame React setState!)
  const filmChapterRef = useRef(0);
  const filmElapsedRef = useRef(0);
  const smoothLookRef = useRef(new THREE.Vector3(0, 5, 0));

  // Pre-allocated scratch vectors
  const tempPos = useMemo(() => new THREE.Vector3(), []);
  const tempLook = useMemo(() => new THREE.Vector3(), []);
  const tempDir = useMemo(() => new THREE.Vector3(), []);
  const tempRight = useMemo(() => new THREE.Vector3(), []);

  // Respond to manual chapter click
  useEffect(() => {
    filmChapterRef.current = activeChapter;
    filmElapsedRef.current = 0;
  }, [activeChapter, chapterJumpNonce]);

  // Respond to flyRequest (unit click, zone jump, minimap teleport)
  useEffect(() => {
    if (!flyRequest) return;
    if (mode === "walk") {
      walkHeightRef.current = THREE.MathUtils.clamp(flyRequest.position[1], 1.6, 10.5);
      camera.position.set(flyRequest.position[0], walkHeightRef.current, flyRequest.position[2]);
      camera.lookAt(flyRequest.target[0], flyRequest.target[1], flyRequest.target[2]);
      return;
    }
    flyState.current.destPos.set(...flyRequest.position);
    flyState.current.destTarget.set(...flyRequest.target);
    flyState.current.active = true;
  }, [flyRequest, mode, camera]);

  // Set clean entry pose when changing modes
  useEffect(() => {
    if (mode === "walk") {
      flyState.current.active = false;
      const [px, pz] = data.landmarks.pylon;
      const [cx, cz] = data.landmarks.centralIsland;
      if (camera.position.y > 10 || camera.position.y < 1.2) {
        camera.position.set(px - 6, 2.2, pz - 4);
      } else {
        camera.position.y = 2.2;
      }
      walkHeightRef.current = camera.position.y;
      camera.lookAt(cx, 3.6, cz);
    } else if (mode === "topdown") {
      flyState.current.destPos.set(0, 178, 2);
      flyState.current.destTarget.set(0, 0, -4);
      flyState.current.active = true;
    } else if (mode === "orbit") {
      if (document.pointerLockElement) {
        document.exitPointerLock();
      }
    }
  }, [mode, camera, data.landmarks]);

  // Keyboard & Safe Mouse-Drag / Optional Guarded PointerLock for Street Walkthrough (0 console errors!)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement instanceof HTMLInputElement ||
        document.activeElement instanceof HTMLTextAreaElement
      ) {
        return;
      }
      keysRef.current[e.code] = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  useEffect(() => {
    if (mode !== "walk") {
      draggingRef.current = false;
      pointerLockedRef.current = false;
      onPointerLockChange?.(false);
      return;
    }

    const euler = new THREE.Euler().setFromQuaternion(camera.quaternion, "YXZ");
    yawPitchRef.current = { yaw: euler.y, pitch: euler.x };
    const dom = gl.domElement;

    const onPointerDown = (e: PointerEvent) => {
      draggingRef.current = true;
      lastMouseRef.current = { x: e.clientX, y: e.clientY };
      if (!document.pointerLockElement && typeof dom.requestPointerLock === "function") {
        try {
          const res = dom.requestPointerLock() as unknown;
          if (res && typeof (res as Promise<void>).catch === "function") {
            (res as Promise<void>).catch(() => {
              // Embedded webview fallback: mouse-drag look remains seamless!
            });
          }
        } catch {
          // Ignore environments disallowing pointer lock
        }
      }
    };

    const onPointerUp = () => {
      draggingRef.current = false;
    };

    const onPointerMove = (e: PointerEvent) => {
      const isLocked = document.pointerLockElement === dom;
      if (!isLocked && !draggingRef.current) return;
      const dx = isLocked ? e.movementX : e.clientX - lastMouseRef.current.x;
      const dy = isLocked ? e.movementY : e.clientY - lastMouseRef.current.y;
      lastMouseRef.current = { x: e.clientX, y: e.clientY };
      yawPitchRef.current.yaw -= dx * 0.0024;
      yawPitchRef.current.pitch = THREE.MathUtils.clamp(
        yawPitchRef.current.pitch - dy * 0.0024,
        -Math.PI * 0.42,
        Math.PI * 0.42
      );
      camera.quaternion.setFromEuler(
        new THREE.Euler(yawPitchRef.current.pitch, yawPitchRef.current.yaw, 0, "YXZ")
      );
    };

    const onLockChange = () => {
      const locked = document.pointerLockElement === dom;
      pointerLockedRef.current = locked;
      onPointerLockChange?.(locked);
    };

    dom.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointermove", onPointerMove);
    document.addEventListener("pointerlockchange", onLockChange);
    return () => {
      dom.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerlockchange", onLockChange);
    };
  }, [mode, gl, camera, onPointerLockChange]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);

    if (mode === "cinematic") {
      const ch = CINEMATIC_CHAPTERS[filmChapterRef.current];
      if (filmPlaying) {
        filmElapsedRef.current += dt;
        if (filmElapsedRef.current >= ch.durationSec) {
          filmElapsedRef.current = 0;
          const nextCh = (filmChapterRef.current + 1) % CINEMATIC_CHAPTERS.length;
          filmChapterRef.current = nextCh;
          onChapterChange(nextCh);
        }
      }
      const u = THREE.MathUtils.clamp(filmElapsedRef.current / ch.durationSec, 0, 1);
      // Smooth ease-in-out progress within chapter
      const eased = u * u * (3 - 2 * u);
      const pair = chapterCurves[filmChapterRef.current];
      pair.pos.getPointAt(eased, tempPos);
      pair.look.getPointAt(eased, tempLook);

      const alpha = 1 - Math.exp(-3.2 * dt);
      camera.position.lerp(tempPos, alpha);
      smoothLookRef.current.lerp(tempLook, alpha);
      camera.lookAt(smoothLookRef.current);
    } else if (mode === "orbit" || mode === "topdown") {
      if (flyState.current.active && orbitRef.current) {
        const alpha = 1 - Math.exp(-5.5 * dt);
        camera.position.lerp(flyState.current.destPos, alpha);
        orbitRef.current.target.lerp(flyState.current.destTarget, alpha);
        orbitRef.current.update();
        if (
          camera.position.distanceTo(flyState.current.destPos) < 0.25 &&
          orbitRef.current.target.distanceTo(flyState.current.destTarget) < 0.25
        ) {
          flyState.current.active = false;
        }
      }
    } else if (mode === "walk") {
      const keys = keysRef.current;
      const speed = keys.ShiftLeft || keys.ShiftRight ? 24 : 11;
      const fwd = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
      const strafe = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
      const turn = (keys.ArrowLeft ? 1 : 0) - (keys.ArrowRight ? 1 : 0);
      const elev = (keys.KeyE ? 1 : 0) - (keys.KeyQ ? 1 : 0);

      if (!pointerLockedRef.current && turn !== 0) {
        camera.rotateY(turn * 1.6 * dt);
      }
      if (elev !== 0) {
        walkHeightRef.current = THREE.MathUtils.clamp(walkHeightRef.current + elev * 4 * dt, 1.5, 10);
      }
      camera.position.y = walkHeightRef.current;

      if (fwd !== 0 || strafe !== 0) {
        camera.getWorldDirection(tempDir);
        tempDir.y = 0;
        if (tempDir.lengthSq() > 0.0001) tempDir.normalize();
        tempRight.crossVectors(tempDir, camera.up).normalize();
        camera.position.addScaledVector(tempDir, fwd * speed * dt);
        camera.position.addScaledVector(tempRight, strafe * speed * dt);
        camera.position.x = THREE.MathUtils.clamp(camera.position.x, -110, 110);
        camera.position.z = THREE.MathUtils.clamp(camera.position.z, -95, 95);
      }
    }

    // Update Minimap2D telemetry ref directly (ZERO React state updates!)
    camera.getWorldDirection(tempDir);
    telemetryRef.current.x = camera.position.x;
    telemetryRef.current.y = camera.position.y;
    telemetryRef.current.z = camera.position.z;
    telemetryRef.current.yawRad = Math.atan2(tempDir.x, tempDir.z);
  });

  return (
    <>
      {(mode === "orbit" || mode === "topdown") && (
        <OrbitControls
          ref={orbitRef}
          makeDefault
          enableDamping
          dampingFactor={0.07}
          maxPolarAngle={mode === "topdown" ? 0.14 : Math.PI * 0.482}
          minDistance={2.5}
          maxDistance={260}
          onStart={() => {
            flyState.current.active = false;
          }}
        />
      )}
    </>
  );
}
