"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { SMAAPass } from "three/examples/jsm/postprocessing/SMAAPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import type { CameraMode, TimeOfDayPreset } from "./types";

interface Props {
  timeOfDay: TimeOfDayPreset;
  mode: CameraMode;
}

/**
 * Next-Gen Archviz Post-Processing Pipeline:
 * RenderPass -> GTAOPass (Ground-Truth Ambient Occlusion!) -> UnrealBloomPass -> SMAAPass -> OutputPass
 */
export function PostProcessingFX({ timeOfDay, mode }: Props) {
  const { gl, scene, camera, size } = useThree();

  const { composer, gtaoPass, bloomPass } = useMemo(() => {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.max(1, Math.floor(size.width * dpr));
    const h = Math.max(1, Math.floor(size.height * dpr));

    // Non-MSAA EffectComposer so GTAOPass depth/normal pass works cleanly with zero WebGL conflicts;
    // SMAAPass handles crisp anti-aliasing at the end!
    const comp = new EffectComposer(gl);
    comp.setPixelRatio(dpr);
    comp.setSize(size.width, size.height);

    const renderPass = new RenderPass(scene, camera);
    const gtao = new GTAOPass(scene, camera, w, h);
    gtao.output = GTAOPass.OUTPUT.Default;
    gtao.blendIntensity = 0.78;
    gtao.updateGtaoMaterial({
      radius: 1.4,
      distanceExponent: 1.5,
      thickness: 2.0,
      scale: 1.0,
      samples: 16,
    });

    const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.22, 0.45, 0.9);
    const smaa = new SMAAPass();
    const output = new OutputPass();

    comp.addPass(renderPass);
    comp.addPass(gtao);
    comp.addPass(bloom);
    comp.addPass(smaa);
    comp.addPass(output);

    return { composer: comp, gtaoPass: gtao, bloomPass: bloom };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, scene, camera]);

  // Toggle GTAO off in topdown CAD mode for razor-sharp blueprint clarity
  useEffect(() => {
    gtaoPass.enabled = mode !== "topdown";
    gtaoPass.blendIntensity = timeOfDay === "daylight" ? 0.58 : 0.72;
  }, [gtaoPass, mode, timeOfDay]);

  // High HDR threshold so only illuminated lamps/signs/windows/screens bloom cleanly!
  useEffect(() => {
    bloomPass.enabled = timeOfDay !== "daylight";
    bloomPass.strength =
      timeOfDay === "night"
        ? 0.42
        : timeOfDay === "twilight"
        ? 0.30
        : timeOfDay === "golden"
        ? 0.16
        : 0.0;
    bloomPass.threshold = timeOfDay === "night" ? 1.15 : timeOfDay === "daylight" ? 3.5 : 1.75;
  }, [bloomPass, timeOfDay]);

  // Handle viewport resize cleanly
  useEffect(() => {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    composer.setPixelRatio(dpr);
    composer.setSize(size.width, size.height);
    gtaoPass.setSize(size.width, size.height);
    bloomPass.setSize(size.width, size.height);
  }, [composer, gtaoPass, bloomPass, size.width, size.height]);

  // Dispose GPU passes cleanly on unmount
  useEffect(() => {
    return () => {
      gtaoPass.dispose();
      composer.dispose();
    };
  }, [composer, gtaoPass]);

  useFrame(() => {
    composer.render();
  }, 1);

  return null;
}
