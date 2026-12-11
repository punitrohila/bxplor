import type { Metadata } from "next";
import { SantoshComplexClientPage } from "@/components/santoshComplex/SantoshComplexClientPage";

export const metadata: Metadata = {
  title: "Santosh Complex — Interactive 3D Architectural Studio | NH-344 Sarsawa Toll Plaza",
  description:
    "Explore Santosh Complex on NH-344 Sarsawa Toll Plaza in CAD-accurate 3D: 34 commercial outlets across Blocks A–E, walkable 13' arched corridors, 69 parking bays, and cinematic architectural film.",
};

export default function SantoshComplexPage() {
  return <SantoshComplexClientPage />;
}
