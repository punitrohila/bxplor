"use client";

import React from "react";
import { Html } from "@react-three/drei";
import type { CommercialUnit, RealEstateListing } from "./types";

export const STARTER_LISTINGS: RealEstateListing[] = [
  {
    id: "lst-1",
    address: "Unit A2 · NH-344 West Wing, Santosh Complex",
    matchedUnitId: "A2",
    priceCr: 1.45,
    priceLabel: "₹1.45 Cr",
    beds: "2 Floors · 810 ft²",
    note: "High-visibility front showroom steps from NH-344 Main Gate",
  },
  {
    id: "lst-2",
    address: "Unit C2 · Central Courtyard Plaza, Block C",
    matchedUnitId: "C2",
    priceCr: 2.1,
    priceLabel: "₹2.10 Cr",
    beds: "2 Floors · 1,750 ft²",
    note: "Arched double-height bay overlooking cobbled central plaza",
  },
  {
    id: "lst-3",
    address: "Unit B5 · Block B Arched Promenade",
    matchedUnitId: "B5",
    priceCr: 2.45,
    priceLabel: "₹2.45 Cr",
    beds: "3 Floors · 2,088 ft²",
    note: "Prime mid-wing bay on 13' covered colonnade & pediment crown",
  },
  {
    id: "lst-4",
    address: "Unit E1 · Courtyard NW Corner Pavilion",
    matchedUnitId: "E1",
    priceCr: 2.85,
    priceLabel: "₹2.85 Cr",
    beds: "2 Floors · 1,878 ft²",
    note: "Corner cafe & boutique anchor with restroom & private stair",
  },
  {
    id: "lst-5",
    address: "Unit A11 · North Apex Dual-Access Corner",
    matchedUnitId: "A11",
    priceCr: 3.4,
    priceLabel: "₹3.40 Cr",
    beds: "3 Floors · 2,088 ft²",
    note: "Corner S.C.O next to Apex Lift Lobby & 50' Approach Road",
  },
];

/**
 * Matches a short free-text address (e.g. "A4", "Unit B8 NH-344", "Tim Hortons", "Bikanervala")
 * cleanly to the corresponding Santosh Complex CAD building unit ID.
 */
export function matchAddressToUnit(address: string, units: CommercialUnit[]): string | null {
  const norm = address.trim().toLowerCase();
  if (!norm) return null;

  // 1. Direct unit code token match (A1..A11, B1..B11, C1..C5, D1, E1, E2)
  const codeMatch = norm.match(/\b([abcde]\s*-?\s*\d{1,2})\b/i);
  if (codeMatch) {
    const cleanCode = codeMatch[1].replace(/\s|-/g, "").toUpperCase();
    const found = units.find((u) => u.id === cleanCode);
    if (found) return found.id;
  }

  // 2. Tenant / Landmark match
  if (norm.includes("nik baker")) return "A1";
  if (norm.includes("tim horton")) return "C1";
  if (norm.includes("bikaner")) return "D1";
  if (norm.includes("devyani")) return "B11";
  if (norm.includes("bbq")) return "D1";

  // 3. Substring label fallback
  const byLabel = units.find(
    (u) =>
      norm.includes(u.id.toLowerCase()) ||
      (u.tenant && norm.includes(u.tenant.toLowerCase()))
  );
  return byLabel?.id ?? null;
}

export function parsePriceToCr(rawPrice: string): { priceCr: number; priceLabel: string } {
  const trimmed = rawPrice.trim();
  const num = parseFloat(trimmed.replace(/[^\d.]/g, ""));
  if (Number.isNaN(num)) {
    return { priceCr: 1.5, priceLabel: trimmed || "₹1.50 Cr" };
  }
  const lower = trimmed.toLowerCase();
  const priceCr = lower.includes("l") && num > 15 ? +(num / 100).toFixed(2) : +num.toFixed(2);
  const priceLabel = trimmed.startsWith("₹") || trimmed.startsWith("$") ? trimmed : `₹${priceCr.toFixed(2)} Cr`;
  return { priceCr, priceLabel };
}

/**
 * Parses a pasted short list of listings.
 * Supports formats like:
 *   Unit C4, ₹2.25 Cr, 2 Floors, Double-height central outlet
 *   B7 | 2.60 Cr | 3 Beds | Facing East Courtyard
 */
export function parseShortList(raw: string, units: CommercialUnit[]): RealEstateListing[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const out: RealEstateListing[] = [];
  lines.forEach((line, i) => {
    const sep = line.includes("|") ? "|" : ",";
    const parts = line.split(sep).map((s) => s.trim());
    const address = parts[0] || line;
    const { priceCr, priceLabel } = parsePriceToCr(parts[1] || "2.00 Cr");
    const beds = parts[2] || "2 Floors";
    const note = parts.slice(3).join(", ") || "Prime commercial outlet at Santosh Complex, NH-344";
    out.push({
      id: `lst-bulk-${Date.now()}-${i}`,
      address,
      matchedUnitId: matchAddressToUnit(address, units),
      priceCr,
      priceLabel,
      beds,
      note,
    });
  });
  return out;
}

interface FloatingTagsProps {
  listings: RealEstateListing[];
  units: CommercialUnit[];
  selectedListingId: string | null;
  visible: boolean;
  onSelectListing: (listing: RealEstateListing) => void;
}

export function FloatingPriceTags({
  listings,
  units,
  selectedListingId,
  visible,
  onSelectListing,
}: FloatingTagsProps) {
  if (!visible) return null;

  return (
    <group name="RealEstateFloatingTags">
      {listings.map((lst) => {
        if (!lst.matchedUnitId) return null;
        const unit = units.find((u) => u.id === lst.matchedUnitId);
        if (!unit) return null;
        const isSel = selectedListingId === lst.id;
        return (
          <Html
            key={lst.id}
            position={[unit.centroid[0], unit.heightM + 2.9, unit.centroid[1]]}
            center
            zIndexRange={[15, 0]}
          >
            <button
              type="button"
              data-testid={`price-tag-${unit.id}`}
              onClick={(e) => {
                e.stopPropagation();
                onSelectListing(lst);
              }}
              className={`group flex flex-col items-center transition-transform hover:scale-110 ${
                isSel ? "scale-110" : ""
              }`}
            >
              <span
                className={`whitespace-nowrap rounded-full border-2 px-2.5 py-0.5 font-mono text-[11px] font-extrabold shadow-lg ${
                  isSel
                    ? "border-white bg-amber-400 text-slate-950 ring-2 ring-amber-300"
                    : "border-amber-200 bg-yellow-400 text-slate-950"
                }`}
              >
                {lst.priceLabel}
              </span>
              <span className="h-2.5 w-0.5 bg-yellow-300 shadow" />
            </button>
          </Html>
        );
      })}
    </group>
  );
}
