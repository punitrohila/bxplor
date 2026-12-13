"use client";

import React from "react";
import dynamic from "next/dynamic";

const HeroScene3D = dynamic(() => import("./HeroScene3D"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center">
      <div className="h-28 w-28 rounded-full bg-[#12A8F6]/15 blur-2xl" />
    </div>
  ),
});

export function HeroCanvasWrapper({
  scrollProgressRef,
}: {
  scrollProgressRef: React.MutableRefObject<number>;
}) {
  return <HeroScene3D scrollProgressRef={scrollProgressRef} />;
}
