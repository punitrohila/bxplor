"use client";

import dynamic from "next/dynamic";

const SantoshComplexStudio = dynamic(
  () => import("./SantoshComplexStudio").then((mod) => mod.SantoshComplexStudio),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-screen w-screen flex-col items-center justify-center gap-3 bg-[#060b16] text-slate-200">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-amber-400 border-t-transparent" />
        <p className="font-display text-sm font-semibold tracking-wider text-amber-300">
          LOADING SANTOSH COMPLEX 3D STUDIO...
        </p>
        <p className="text-xs text-slate-400">
          34 CAD Outlets · 13&apos; Arched Corridors · NH-344 Sarsawa Toll Plaza
        </p>
      </div>
    ),
  }
);

export function SantoshComplexClientPage() {
  return <SantoshComplexStudio />;
}
