import type { Metadata } from "next";
import { Heights99ClientPage } from "@/components/heights99/Heights99ClientPage";

export const metadata: Metadata = {
  title: "99 Heights — Interactive 3D Township Walkthrough | Bxplor",
  description:
    "Explore the 99 Heights Concept-3 Sarsawa Toll commercial & residential township in interactive 3D with CAD-accurate plot inspection, street walkthrough, and drone flythrough.",
};

export default function Heights99Page() {
  return <Heights99ClientPage />;
}
