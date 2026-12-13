"use client";

import React, { Component, useEffect, useState } from "react";
import dynamic from "next/dynamic";

const HeroScene3D = dynamic(() => import("./HeroScene3D"), {
  ssr: false,
  loading: () => <EmblemBackdropFallback />,
});

function EmblemBackdropFallback() {
  return (
    <div className="flex h-full w-full items-center justify-center [perspective:900px]">
      <div className="bx-spin-3d relative flex h-56 w-56 items-center justify-center sm:h-72 sm:w-72">
        <div className="absolute inset-0 rounded-full border border-[#38BDF8]/35 shadow-[0_0_50px_rgba(18,168,246,0.22)] [transform:rotateX(68deg)_rotateY(14deg)]" />
        <div className="absolute inset-5 rounded-full border border-slate-200/20 [transform:rotateX(52deg)_rotateY(-24deg)]" />
        <svg
          viewBox="0 0 180 140"
          className="h-36 w-auto drop-shadow-[0_0_28px_rgba(18,168,246,0.5)] sm:h-44"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M14 26H46L82 70L46 114H14L50 70L14 26Z"
            fill="url(#bxChevronGrad)"
          />
          <path
            d="M72 20H104L122 52L140 20H170L136 70L170 120H138L120 86L102 120H72L106 70L72 20Z"
            fill="url(#bxXGrad)"
          />
          <defs>
            <linearGradient id="bxChevronGrad" x1="14" y1="26" x2="82" y2="114" gradientUnits="userSpaceOnUse">
              <stop stopColor="#FFFFFF" />
              <stop offset="1" stopColor="#CBD5E1" />
            </linearGradient>
            <linearGradient id="bxXGrad" x1="72" y1="20" x2="170" y2="120" gradientUnits="userSpaceOnUse">
              <stop stopColor="#38BDF8" />
              <stop offset="1" stopColor="#0284C7" />
            </linearGradient>
          </defs>
        </svg>
      </div>
    </div>
  );
}

class WebGLErrorBoundary extends Component<
  { children: React.ReactNode; onError: () => void },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    if (this.state.hasError) {
      return <EmblemBackdropFallback />;
    }
    return this.props.children;
  }
}

export function HeroCanvasWrapper({
  scrollProgressRef,
}: {
  scrollProgressRef: React.MutableRefObject<number>;
}) {
  const [webglReady, setWebglReady] = useState<boolean | null>(null);

  useEffect(() => {
    try {
      const probe = document.createElement("canvas");
      const gl =
        (probe.getContext("webgl2", { failIfMajorPerformanceCaveat: false }) as WebGL2RenderingContext | null) ||
        (probe.getContext("webgl", { failIfMajorPerformanceCaveat: false }) as WebGLRenderingContext | null);
      if (gl) {
        gl.getExtension("WEBGL_lose_context")?.loseContext();
        setWebglReady(true);
      } else {
        setWebglReady(false);
      }
    } catch {
      setWebglReady(false);
    }
  }, []);

  if (!webglReady) {
    return <EmblemBackdropFallback />;
  }

  return (
    <WebGLErrorBoundary onError={() => setWebglReady(false)}>
      <HeroScene3D scrollProgressRef={scrollProgressRef} />
    </WebGLErrorBoundary>
  );
}
