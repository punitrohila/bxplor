"use client";

import React, { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, PointerLockControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { CameraMode, CameraTargetRequest, MasterplanData } from "./types";

export interface CameraTelemetry {
  x: number;
  y: number;
  z: number;
  yawRad: number;
}

interface Props {
  data: MasterplanData;
  mode: CameraMode;
  flyRequest: CameraTargetRequest | null;
  dronePlaying: boolean;
  telemetryRef: React.MutableRefObject<CameraTelemetry>;
  onPointerLockChange?: (locked: boolean) => void;
}

/**
 * Unified 4-mode camera rig: Dollhouse Orbit, Top-Down Orthographic-style Orbit,
 * First-Person Street Walkthrough (WASD/Arrows + PointerLock), and Automated Drone Tour.
 */
export function CameraRig({
  data,
  mode,
  flyRequest,
  dronePlaying,
  telemetryRef,
  onPointerLockChange,
}: Props) {
  const { camera } = useThree();
  const orbitRef = useRef<OrbitControlsImpl>(null);

  // Smooth fly-to state
  const flyState = useRef<{
    active: boolean;
    destPos: THREE.Vector3;
    destTarget: THREE.Vector3;
  }>({
    active: false,
    destPos: new THREE.Vector3(),
    destTarget: new THREE.Vector3(),
  });

  // Keyboard state for Walk mode
  const keysRef = useRef<Record<string, boolean>>({});
  const walkYawRef = useRef(0);
  const walkHeightRef = useRef(2.4);
  const pointerLockedRef = useRef(false);

  // Drone spline path crafted around real CAD landmarks
  const droneCurve = useMemo(() => {
    const bx = data.boulevardX;
    const entryZ = data.landmarks.entry[1];
    const fcZ = data.landmarks.foodCourts[1];
    const park = data.landmarks.parking;
    const west = data.landmarks.resWest;
    const south = data.landmarks.resSouth;

    const pts = [
      new THREE.Vector3(bx + 26, 26, entryZ - 48),
      new THREE.Vector3(bx, 15, entryZ - 8),
      new THREE.Vector3(bx, 12, fcZ + 5),
      new THREE.Vector3(bx, 14, park[1] - 15),
      new THREE.Vector3(park[0] + 15, 22, park[1] + 22),
      new THREE.Vector3(south[0], 34, south[1] + 25),
      new THREE.Vector3(west[0] - 25, 38, west[1]),
      new THREE.Vector3(bx - 48, 48, fcZ - 10),
    ];
    return new THREE.CatmullRomCurve3(pts, true, "catmullrom", 0.4);
  }, [data]);

  const droneT = useRef(0);
  const tempDir = useMemo(() => new THREE.Vector3(), []);
  const tempRight = useMemo(() => new THREE.Vector3(), []);
  const tempPos = useMemo(() => new THREE.Vector3(), []);
  const tempLook = useMemo(() => new THREE.Vector3(), []);

  // Trigger fly-to whenever flyRequest updates
  useEffect(() => {
    if (!flyRequest) return;
    if (mode === "walk") {
      camera.position.set(
        flyRequest.target[0],
        walkHeightRef.current,
        flyRequest.target[2]
      );
      camera.lookAt(flyRequest.position[0], walkHeightRef.current, flyRequest.position[2]);
      return;
    }
    flyState.current.destPos.set(...flyRequest.position);
    flyState.current.destTarget.set(...flyRequest.target);
    flyState.current.active = true;
  }, [flyRequest, mode, camera]);

  // Set sensible starting pose when switching modes
  useEffect(() => {
    if (mode === "walk") {
      flyState.current.active = false;
      // Place user on the 70' Entry Boulevard looking down toward Food Courts & Showrooms
      if (camera.position.y > 12 || camera.position.y < 1.2) {
        camera.position.set(data.boulevardX - 4.5, 2.4, data.landmarks.entry[1] + 8);
      } else {
        camera.position.y = 2.4;
      }
      walkHeightRef.current = camera.position.y;
      camera.lookAt(data.boulevardX, 3.2, data.landmarks.foodCourts[1]);
      const euler = new THREE.Euler().setFromQuaternion(camera.quaternion, "YXZ");
      walkYawRef.current = euler.y;
    } else if (mode === "topdown") {
      flyState.current.destPos.set(0, 495, -44.5);
      flyState.current.destTarget.set(0, 0, -45);
      flyState.current.active = true;
    } else if (mode === "dollhouse") {
      if (document.pointerLockElement) {
        document.exitPointerLock();
      }
    }
  }, [mode, camera, data]);

  // Global key listeners for Walk mode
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

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);

    if (mode === "dollhouse" || mode === "topdown") {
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
      const speed = keys.ShiftLeft || keys.ShiftRight ? 28 : 13;
      const fwd = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
      const strafe = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
      const turn = (keys.ArrowLeft ? 1 : 0) - (keys.ArrowRight ? 1 : 0);
      const elev = (keys.KeyE ? 1 : 0) - (keys.KeyQ ? 1 : 0);

      if (!pointerLockedRef.current && turn !== 0) {
        camera.rotateY(turn * 1.6 * dt);
      }

      if (elev !== 0) {
        walkHeightRef.current = THREE.MathUtils.clamp(
          walkHeightRef.current + elev * 4 * dt,
          1.7,
          8.0
        );
      }
      camera.position.y = walkHeightRef.current;

      if (fwd !== 0 || strafe !== 0) {
        camera.getWorldDirection(tempDir);
        tempDir.y = 0;
        if (tempDir.lengthSq() > 0.0001) tempDir.normalize();
        tempRight.crossVectors(tempDir, camera.up).normalize();

        camera.position.addScaledVector(tempDir, fwd * speed * dt);
        camera.position.addScaledVector(tempRight, strafe * speed * dt);

        camera.position.x = THREE.MathUtils.clamp(camera.position.x, -220, 220);
        camera.position.z = THREE.MathUtils.clamp(camera.position.z, -330, 200);
      }
    } else if (mode === "drone") {
      if (dronePlaying) {
        droneT.current = (droneT.current + dt * 0.022) % 1;
      }
      droneCurve.getPointAt(droneT.current, tempPos);
      droneCurve.getPointAt((droneT.current + 0.03) % 1, tempLook);
      tempLook.y = Math.max(2.5, tempLook.y - 4.5);

      const alpha = 1 - Math.exp(-3.5 * dt);
      camera.position.lerp(tempPos, alpha);
      camera.lookAt(tempLook);
    }

    // Update telemetry ref for Minimap2D without triggering React re-renders
    camera.getWorldDirection(tempDir);
    telemetryRef.current.x = camera.position.x;
    telemetryRef.current.y = camera.position.y;
    telemetryRef.current.z = camera.position.z;
    telemetryRef.current.yawRad = Math.atan2(tempDir.x, tempDir.z);
  });

  return (
    <>
      {(mode === "dollhouse" || mode === "topdown") && (
        <OrbitControls
          ref={orbitRef}
          makeDefault
          enableDamping
          dampingFactor={0.07}
          maxPolarAngle={mode === "topdown" ? 0.12 : Math.PI * 0.482}
          minDistance={12}
          maxDistance={680}
          onStart={() => {
            flyState.current.active = false;
          }}
        />
      )}
      {mode === "walk" && (
        <PointerLockControls
          onLock={() => {
            pointerLockedRef.current = true;
            onPointerLockChange?.(true);
          }}
          onUnlock={() => {
            pointerLockedRef.current = false;
            onPointerLockChange?.(false);
          }}
        />
      )}
    </>
  );
}
