"use client";

import React from "react";
import dynamic from "next/dynamic";

const Heights99Studio = dynamic(
  () => import("./Heights99Studio").then((mod) => mod.Heights99Studio),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-screen w-screen flex-col items-center justify-center gap-3 bg-[#030B17] text-slate-200">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-sky-400 border-t-transparent" />
        <p className="font-mono text-xs tracking-widest text-sky-300 uppercase">
          Loading 99 Heights 3D Masterplan...
        </p>
      </div>
    ),
  }
);

export function Heights99ClientPage() {
  return <Heights99Studio />;
}
