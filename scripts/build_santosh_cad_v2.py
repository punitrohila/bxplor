#!/usr/bin/env python3
"""
Santosh Complex CAD v2 Master Enricher (Non-HOLD Working Drawings Set).
Sources (all verified latest FOR CONSTRUCTION / APPROVAL drawings, zero HOLD / Drive-Thru):
  - ground floor layout plan.pdf (08-05-2026) : Site, NH-344, 50' Road, Block A/B, North Apex, Parking, Loop
  - wall working detail.pdf (13-08-2026 / Dec 9) : Non-HOLD Central Island (C1-C5, E1, E2, Bikanervala Hall, Toilets, Stairs, Lift)
  - F.F SLAB PLAN DETAIL.pdf (06-11-2026 / Dec 9) : First Floor cantilevered slab, beam grid, stair/lift void openings
  - BLOCK-C FRONT ELEVATION-1.pdf (12-08-2026 / Dec 9) : C1..C5 + 48'-3" triple-arch Bikanervala heights & bays
  - BLOCK-E ELEVATION WORKING.pdf & SECTION-A (23-07-2026) : E1/E2 28'-10" height, mullions & sloped cornice gables
  - BLOCK-A COLUMN TO COLUMN DETAIL.pdf (16-02-2026) : Block A C-1..C-4 columns & internal shop stairs
  - block-b column footing plan.pdf (07-03-2026) & toilet block column footing detail.pdf (25-03-2026) : Block B & North Apex columns, FOYER, 14'-3"x21'-6" Lifts
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

import numpy as np
import pymupdf
from PIL import Image, ImageDraw
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

WEBAPP_ROOT = Path(r"c:\Users\punit\Downloads\webapp")
JSON_PATH = WEBAPP_ROOT / "src" / "data" / "santosh-complex-masterplan.json"
OUT_QA = Path(
    r"C:\Users\punit\.gemini\antigravity\brain\6da1ee9b-c4d2-486e-b2a5-2e7b8d5bfc02\scratch\santosh-complex-qa-v2.png"
)
DRIVE_DIR = Path(
    r"C:\Users\punit\.gemini\antigravity\brain\6da1ee9b-c4d2-486e-b2a5-2e7b8d5bfc02\scratch\drive_pdfs"
)
FT_TO_M = 0.3048

# Exact WALL_CE (1191x842 display px) -> World Meters (X, Z) transform
# Anchored so C1/C2 south line hits (-24.18, 22.47) and Bikanervala SE hits (+11.98, 22.47),
# preserving exact 2.90m+ courtyard road clearance and 41.99m x 25.90m island envelope.
WALL_PX_SW_X = 136.0
WALL_PX_S_Y = 598.0
WALL_SCALE_M_PER_PX = 41.80 / (958.0 - 136.0)  # 0.0508516 m/px (~5.994 px/ft)
WORLD_SW_X = -29.82
WORLD_S_Z = 22.47


def wall_px_to_world(px: float, py: float) -> tuple[float, float]:
    wx = WORLD_SW_X + (px - WALL_PX_SW_X) * WALL_SCALE_M_PER_PX
    wz = WORLD_S_Z + (py - WALL_PX_S_Y) * WALL_SCALE_M_PER_PX
    return (round(wx, 3), round(wz, 3))


def poly_centroid(pts: list[tuple[float, float]]) -> tuple[float, float]:
    p = Polygon(pts)
    return (round(p.centroid.x, 3), round(p.centroid.y, 3))


def rect_pts(cx: float, cz: float, w: float, d: float, ang_rad: float = 0.0) -> list[list[float]]:
    c, s = math.cos(ang_rad), math.sin(ang_rad)
    hw, hd = w / 2.0, d / 2.0
    corners = [(-hw, -hd), (hw, -hd), (hw, hd), (-hw, hd)]
    return [[round(cx + x * c - y * s, 3), round(cz + x * s + y * c, 3)] for x, y in corners]


def edge_info(p0: tuple[float, float], p1: tuple[float, float], nx: float, nz: float) -> dict[str, Any]:
    mx, mz = (p0[0] + p1[0]) / 2.0, (p0[1] + p1[1]) / 2.0
    length = math.hypot(p1[0] - p0[0], p1[1] - p0[1])
    rot_y = math.atan2(nx, nz)
    return {
        "mid": [round(mx, 3), round(mz, 3)],
        "normal": [round(nx, 4), round(nz, 4)],
        "length": round(length, 3),
        "rotY": round(rot_y, 4),
    }


def compute_wing_frame(units_block: list[dict[str, Any]], block: str) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Return unit vector along wing (front edge u_hat), outward front normal n_hat, and origin at bay 4."""
    u4 = next(u for u in units_block if u["id"] == f"{block}4")
    u10 = next(u for u in units_block if u["id"] == f"{block}10")
    fe4 = np.array(u4["facadeEdge"]["mid"])
    fe10 = np.array(u10["facadeEdge"]["mid"])
    u_vec = fe10 - fe4
    u_hat = u_vec / np.linalg.norm(u_vec)
    n_hat = np.array(u4["facadeEdge"]["normal"])
    n_hat = n_hat / np.linalg.norm(n_hat)
    return fe4, u_hat, n_hat


def main() -> None:
    mp = json.loads(JSON_PATH.read_text(encoding="utf-8"))

    # Separate existing A, B units cleanly & remove A1/A2..A4 polygon overlap cleanly
    units_ab_raw = [u for u in mp["units"] if u["block"] in ("A", "B")]
    a234_union = unary_union([Polygon(u["polygon"]).buffer(0.01) for u in units_ab_raw if u["id"] in ("A2", "A3", "A4")])
    units_ab = []
    for u in units_ab_raw:
        if u["id"] == "A1":
            diff = Polygon(u["polygon"]).difference(a234_union)
            if not diff.is_empty:
                u = {**u, "polygon": [[round(x, 3), round(z, 3)] for x, z in list(diff.exterior.coords)[:-1]]}
                u["centroid"] = list(poly_centroid([tuple(p) for p in u["polygon"]]))
        units_ab.append(u)

    # -----------------------------------------------------------------------
    # 1. Build NEW Non-HOLD Central Island Units (from WALL_CE 13-08-2026 & FF_CE 06-11-2026)
    # -----------------------------------------------------------------------
    # Partition X & Staggered Front Y coordinates in WALL_PX (BLOCK-C FRONT ELEVATION-1 + F.F SLAB PLAN):
    #   C1 (Tim Hortons) sets BACK at y=587.0 & lower crown H=31'-8½" (9.66m)
    #   C2..C4 project FORWARD at y=602.0, H=34'-6" (10.52m)
    #   C5 sets BACK 2'-6" at y=587.0, H=34'-6" (10.52m)
    #   D1 (Bikanervala / BBQ) projects FORWARD at y=602.0, H=34'-6" (10.52m)
    arc_steps = 5
    c1_sw_curve = [
        wall_px_to_world(
            156.5 - 19.0 * math.sin((i / arc_steps) * (math.pi / 2)),
            568.0 + 19.0 * math.cos((i / arc_steps) * (math.pi / 2)),
        )
        for i in range(arc_steps + 1)
    ]
    c1_nw_curve = [
        wall_px_to_world(
            156.5 - 19.0 * math.cos((i / arc_steps) * (math.pi / 2)),
            419.0 - 19.0 * math.sin((i / arc_steps) * (math.pi / 2)),
        )
        for i in range(arc_steps + 1)
    ]
    c1_pts = [
        *c1_sw_curve,
        *c1_nw_curve,
        wall_px_to_world(247.0, 400.0),
        wall_px_to_world(247.0, 587.0),
    ]
    c1_south = edge_info(wall_px_to_world(156.5, 587.0), wall_px_to_world(247.0, 587.0), 0.0, 1.0)
    c1_west = edge_info(wall_px_to_world(137.5, 568.0), wall_px_to_world(137.5, 419.0), -1.0, 0.0)

    new_central_units: list[dict[str, Any]] = [
        {
            "id": "C1",
            "label": "C1 — Tim Hortons",
            "block": "C",
            "kind": "anchor",
            "tenant": "Tim Hortons",
            "subtitle": "Recessed Corner Cafe + Curved Front/Back Corners & 6'×5' Restroom (C-X Grid)",
            "dims": "18'-0\" × 32'-0\" Setback -2'-6\" | H=31'-8½\"",
            "widthFt": 18.0,
            "depthFt": 32.0,
            "sqft": 1224,
            "combinedSqft": None,
            "floors": "Ground & First Floor",
            "heightM": 9.66,  # Exact BLOCK-C FRONT ELEVATION-1 stepped-down corner height 31'-8½"
            "isAnchor": True,
            "facingAngleRad": 0.0,
            "centroid": list(poly_centroid(c1_pts)),
            "polygon": [list(p) for p in c1_pts],
            "upperPolygon": None,
            "facadeEdge": c1_south,
            "westEdge": c1_west,
            "doorPortals": [
                {"mid": c1_south["mid"], "rotY": 0.0, "widthM": 2.3, "heightM": 3.55},
                {"mid": c1_west["mid"], "rotY": -math.pi / 2, "widthM": 2.4, "heightM": 3.55},
            ],
        }
    ]

    # C2..C5 Bays (15'-3" clear / 17'-8" c/c, H = 34'-6" = 10.52m; C2..C4 proud y=602, C5 recessed 2'-6" at y=587)
    c_splits = [247.0, 353.5, 460.0, 566.5, 673.0]
    for idx in range(4):
        cid = f"C{idx + 2}"
        x0, x1 = c_splits[idx], c_splits[idx + 1]
        y_south = 587.0 if cid == "C5" else 602.0
        pts = [
            wall_px_to_world(x0, 294.0),
            wall_px_to_world(x1, 294.0),
            wall_px_to_world(x1, y_south),
            wall_px_to_world(x0, y_south),
        ]
        fe = edge_info(wall_px_to_world(x0, y_south), wall_px_to_world(x1, y_south), 0.0, 1.0)
        new_central_units.append(
            {
                "id": cid,
                "label": f"{cid} — Central Arched S.C.O",
                "block": "C",
                "kind": "anchor",
                "tenant": None,
                "subtitle": (
                    "Recessed -2'-6\" G+1 Courtyard Arched Outlet + Internal UP Stair"
                    if cid == "C5"
                    else "G+1 Courtyard Arched Outlet + Internal UP Stair & 6'×6' Restroom"
                ),
                "dims": "15'-3\" × 47'-6\" | H=34'-6\"" if cid == "C5" else "15'-3\" × 50'-0\" | H=34'-6\"",
                "widthFt": 17.5,
                "depthFt": 47.5 if cid == "C5" else 50.0,
                "sqft": 1680 if cid == "C5" else 1750,
                "combinedSqft": 6930,
                "floors": "Ground & First Floor",
                "heightM": 10.52,
                "isAnchor": True,
                "facingAngleRad": 0.0,
                "centroid": list(poly_centroid(pts)),
                "polygon": [list(p) for p in pts],
                "upperPolygon": None,
                "facadeEdge": fe,
                "doorPortals": [
                    {"mid": fe["mid"], "rotY": 0.0, "widthM": 2.4, "heightM": 3.35},
                ],
            }
        )

    # D1 (BIKANERVALA GF + The BBQ Company FF GRAND CORNER HALL — Forward y=602.0 matching C2..C4!)
    bik_pts = [
        wall_px_to_world(673.0, 200.0),
        wall_px_to_world(868.0, 200.0),
        wall_px_to_world(958.0, 294.0),
        wall_px_to_world(958.0, 602.0),
        wall_px_to_world(673.0, 602.0),
    ]
    bik_south = edge_info(wall_px_to_world(673.0, 602.0), wall_px_to_world(958.0, 602.0), 0.0, 1.0)
    bik_east = edge_info(wall_px_to_world(958.0, 602.0), wall_px_to_world(958.0, 294.0), 1.0, 0.0)
    # Verify chamfer edge normal too
    p_s0, p_s1 = wall_px_to_world(868.0, 200.0), wall_px_to_world(958.0, 294.0)
    dx_n, dz_n = p_s1[0] - p_s0[0], p_s1[1] - p_s0[1]
    l_n = math.hypot(dx_n, dz_n)
    bik_diag = edge_info(p_s0, p_s1, dz_n / l_n, -dx_n / l_n)

    new_central_units.append(
        {
            "id": "D1",
            "label": "BIKANERVALA (GF) / The BBQ Company (FF)",
            "block": "D",
            "kind": "anchor",
            "tenant": "BIKANERVALA · The BBQ Company (FF)",
            "subtitle": "GF: BIKANERVALA 49'-3\" × 66'-9\" Hall | FF Above: The BBQ Company Triple-Arch Wing",
            "dims": "49'-3\" × 66'-9\" + NE Wing | H=34'-6\"",
            "widthFt": 49.25,
            "depthFt": 66.75,
            "sqft": 6480,
            "combinedSqft": 6480,
            "floors": "Ground & First Floor Open Mezzanine Hall",
            "heightM": 10.52,
            "isAnchor": True,
            "facingAngleRad": 0.0,
            "centroid": list(poly_centroid(bik_pts)),
            "polygon": [list(p) for p in bik_pts],
            "upperPolygon": None,
            "facadeEdge": bik_south,
            "eastEdge": bik_east,
            "diagEdge": bik_diag,
            "doorPortals": [
                {"mid": bik_south["mid"], "rotY": 0.0, "widthM": 2.9, "heightM": 3.35},
                {"mid": bik_east["mid"], "rotY": math.pi / 2, "widthM": 2.6, "heightM": 3.35},
            ],
        }
    )

    # E1 (NW Diagonal Wing facing Block A Courtyard Road, H = 9.15m per BLOCK-E ELEVATION WORKING)
    e1_pts = [
        wall_px_to_world(247.0, 294.0),
        wall_px_to_world(566.5, 86.0),
        wall_px_to_world(566.5, 294.0),
    ]
    e1_diag_p0, e1_diag_p1 = wall_px_to_world(247.0, 294.0), wall_px_to_world(566.5, 86.0)
    de1x, de1z = e1_diag_p1[0] - e1_diag_p0[0], e1_diag_p1[1] - e1_diag_p0[1]
    le1 = math.hypot(de1x, de1z)
    e1_facade = edge_info(e1_diag_p0, e1_diag_p1, de1z / le1, -de1x / le1)  # outward NW? Check sign: z drops as x rises => (-dz, +dx)?
    # Check outward normal of (247,294)->(566,86): x goes +16, z goes -10.5. Normal pointing (-X, -Z) (up-left NW): (+dz, -dx) = (-10.5, -16) -> YES!
    new_central_units.append(
        {
            "id": "E1",
            "label": "E1 — Courtyard NW Pavilion",
            "block": "E",
            "kind": "sco",
            "tenant": None,
            "subtitle": "Block-E Working Elevation (Rectangular Glazing + Sloped Cornice + 8'-6\"×7'-5\" Restroom)",
            "dims": "Angled Corner Bay + Restroom | H=30'-0¼\"",
            "widthFt": 52.0,
            "depthFt": 34.0,
            "sqft": 1878,
            "combinedSqft": None,
            "floors": "Ground & First Floor",
            "heightM": 9.15,
            "isAnchor": False,
            "facingAngleRad": e1_facade["rotY"],
            "centroid": list(poly_centroid(e1_pts)),
            "polygon": [list(p) for p in e1_pts],
            "upperPolygon": None,
            "facadeEdge": e1_facade,
            "doorPortals": [
                {"mid": e1_facade["mid"], "rotY": e1_facade["rotY"], "widthM": 2.3, "heightM": 3.05},
            ],
        }
    )

    # E2 (North Apex + Central Lift Core 7'-0"x6'-0" + Twin Scissor Stairs + NE Chamfer Foyer, H = 9.15m)
    e2_pts = [
        wall_px_to_world(566.5, 86.0),
        wall_px_to_world(780.0, 86.0),
        wall_px_to_world(868.0, 200.0),
        wall_px_to_world(673.0, 200.0),
        wall_px_to_world(673.0, 294.0),
        wall_px_to_world(566.5, 294.0),
    ]
    e2_top_p0, e2_top_p1 = wall_px_to_world(566.5, 86.0), wall_px_to_world(780.0, 86.0)
    e2_facade = edge_info(e2_top_p0, e2_top_p1, 0.0, -1.0)
    p_ne0, p_ne1 = wall_px_to_world(780.0, 86.0), wall_px_to_world(868.0, 200.0)
    dne_x, dne_z = p_ne1[0] - p_ne0[0], p_ne1[1] - p_ne0[1]
    l_ne = math.hypot(dne_x, dne_z)
    e2_ne_edge = edge_info(p_ne0, p_ne1, -dne_z / l_ne, dne_x / l_ne)
    # Wait: p_ne goes (+x, +z), outward normal pointing (+x, -z) (NE)! -dz is negative (WRONG). +dz is positive (+), -dx is negative (-) => (+dz, -dx)!
    e2_ne_edge = edge_info(p_ne0, p_ne1, dne_z / l_ne, -dne_x / l_ne)
    # Check: dne_x > 0, dne_z > 0 -> (+dne_z, -dne_x) has +X and -Z -> points NE outward!

    new_central_units.append(
        {
            "id": "E2",
            "label": "E2 — North Lift Core & Scissor Stair Pavilion",
            "block": "E",
            "kind": "anchor",
            "tenant": None,
            "subtitle": "7'-0\"×6'-0\" Lift Shaft + Twin 5'-3\" Scissor Stairs + 6'-0\"×8'-0\" Restroom",
            "dims": "Apex Lift Core + Scissor Stairs | H=30'-0¼\"",
            "widthFt": 35.5,
            "depthFt": 34.0,
            "sqft": 2120,
            "combinedSqft": None,
            "floors": "Ground & First Floor",
            "heightM": 9.15,
            "isAnchor": True,
            "facingAngleRad": 0.0,
            "centroid": list(poly_centroid(e2_pts)),
            "polygon": [list(p) for p in e2_pts],
            "upperPolygon": None,
            "facadeEdge": e2_facade,
            "neEdge": e2_ne_edge,
            "doorPortals": [
                {"mid": e2_facade["mid"], "rotY": math.pi, "widthM": 2.4, "heightM": 3.05},
                {"mid": e2_ne_edge["mid"], "rotY": e2_ne_edge["rotY"], "widthM": 2.2, "heightM": 3.05},
            ],
        }
    )

    all_units = units_ab + new_central_units

    # Update Central Island Roof Outline (06-11-2026 F.F SLAB PLAN DETAIL outer polygon)
    island_union = unary_union([Polygon(u["polygon"]).buffer(0.05) for u in new_central_units]).buffer(-0.05)
    mp["centralIslandRoofPolygon"] = [[round(x, 3), round(z, 3)] for x, z in list(island_union.exterior.coords)[:-1]]

    # Update signageAnchors cleanly for C1, C2..C5 (The BBQ Company), D1 (BIKANERVALA South & East)
    mp["signageAnchors"]["c1South"] = c1_south
    mp["signageAnchors"]["c1West"] = c1_west
    c25_south = edge_info(wall_px_to_world(247.0, 602.0), wall_px_to_world(673.0, 602.0), 0.0, 1.0)
    mp["signageAnchors"]["c2to5South"] = c25_south
    mp["signageAnchors"]["d1to3South"] = bik_south
    mp["signageAnchors"]["d3East"] = bik_east

    # Update landmarks cleanly
    mp["landmarks"]["centralIsland"] = [round(island_union.centroid.x, 3), 5.0, round(island_union.centroid.y, 3)]
    mp["landmarks"]["centralSouth"] = [round((bik_south["mid"][0] + c25_south["mid"][0]) / 2, 3), 4.5, round(bik_south["mid"][1] + 2.5, 3)]

    # -----------------------------------------------------------------------
    # 2. Extract Structural Columns Across Block A, Block B, North Apex, Central Island
    # -----------------------------------------------------------------------
    structural_columns: list[dict[str, Any]] = []
    col_counter = 0

    def add_col(label: str, block: str, unit_id: str, cx: float, cz: float, w_m: float, d_m: float, ang_rad: float, height_m: float) -> None:
        nonlocal col_counter
        col_counter += 1
        structural_columns.append({
            "id": f"COL_{col_counter}",
            "label": label,
            "block": block,
            "unitId": unit_id,
            "pos": [round(cx, 3), round(cz, 3)],
            "size": [round(w_m, 3), round(d_m, 3)],
            "angleRad": round(ang_rad, 4),
            "heightM": round(height_m, 2),
        })

    # 2a. Central Island Columns from WALL_CE / column-to-column detail (13-08-2026)
    # C-X perimeter around C1 (9"x1'-3" = 0.23m x 0.38m)
    for cx_px, cy_px, w_m, d_m in [
        (137.5, 420.0, 0.23, 0.38), (137.5, 497.0, 0.23, 0.38), (137.5, 568.0, 0.23, 0.38),
        (156.5, 586.5, 0.38, 0.23), (156.5, 400.5, 0.38, 0.23),
    ]:
        wx, wz = wall_px_to_world(cx_px, cy_px)
        add_col("C-X", "C", "C1", wx, wz, w_m, d_m, 0.0, 9.55)

    # C-2 front row & C-1 mid/rear rows across C1/C2/C3/C4/C5
    for idx, x_px in enumerate(c_splits):
        uid = "C1" if idx == 0 else f"C{idx+1}"
        # Front C-2 (steps cleanly with C1/C5 setback vs C2..C4/D1 forward projection!)
        y_col_front = 587.0 if idx in (0, 4) else 600.0
        wx, wz = wall_px_to_world(x_px, y_col_front)
        add_col("C-2", "C", uid, wx, wz, 0.40, 0.48, 0.0, 9.55 if idx == 0 else 10.45)
        # Mid C-1 (0.38m x 0.46m)
        wx, wz = wall_px_to_world(x_px, 439.0)
        add_col("C-1", "C", uid, wx, wz, 0.38, 0.46, 0.0, 10.45)
        # Rear C/E C-1 (0.38m x 0.46m)
        wx, wz = wall_px_to_world(x_px, 294.0)
        add_col("C-1", "C", uid, wx, wz, 0.38, 0.46, 0.0, 10.45)

    # E1/E2 Diagonal & Apex C-2 / C-1 / LC columns
    for x_px, y_px, lbl, uid in [
        (247.0, 294.0, "C-2", "E1"),
        (408.0, 189.0, "C-2", "E1"),
        (566.5, 92.0, "C-2", "E1"),
        (673.0, 92.0, "C-2", "E2"),
        (778.0, 92.0, "C-2", "E2"),
        (866.0, 199.0, "C-2", "E2"),
        (566.5, 236.0, "C-2", "E2"),
        (673.0, 236.0, "C-2", "E2"),
    ]:
        wx, wz = wall_px_to_world(x_px, y_px)
        add_col(lbl, "E", uid, wx, wz, 0.38, 0.46, 0.0, 9.05)

    # Central Lift 4 LC corner columns (9"x1'-0" = 0.23m x 0.30m) framing 7'-0"x6'-0" shaft
    for cx_px, cy_px in [(706.0, 122.0), (748.0, 122.0), (706.0, 162.0), (748.0, 162.0)]:
        wx, wz = wall_px_to_world(cx_px, cy_px)
        add_col("LC", "E", "E2", wx, wz, 0.24, 0.32, 0.0, 9.05)

    # BIKANERVALA CZ-1 mega-columns (2'-0" x 1'-6" = 0.61m x 0.46m) in open Hall (D1)
    for x_px in (776.0, 956.0):
        for y_px in (294.0, 392.0, 502.0, 600.0):
            wx, wz = wall_px_to_world(x_px, y_px)
            add_col("CZ-1", "D", "D1", wx, wz, 0.61, 0.46, 0.0, 10.45)
    # Intermediate Bikanervala north hall C-1 / C-2 columns
    for x_px, y_px, lbl in [(776.0, 200.0, "C-2"), (866.0, 294.0, "C-1"), (776.0, 294.0, "C-1")]:
        wx, wz = wall_px_to_world(x_px, y_px)
        add_col(lbl, "D", "D1", wx, wz, 0.40, 0.46, 0.0, 10.45)

    # 2b. Block A Structural Columns (C-1, C-2, C-3, C-4, C-3X) across A1..A11 + 13' Corridor!
    for idx in range(1, 12):
        uid = f"A{idx}"
        u = next(x for x in units_ab if x["id"] == uid)
        poly = u["polygon"]
        fe = u["facadeEdge"]
        nx, nz = fe["normal"]
        ang = fe["rotY"]
        tx, tz = nz, -nx
        mx, mz = fe["mid"]
        p_mid = Polygon(poly)
        bounds_pts = list(p_mid.exterior.coords)[:-1]
        if idx == 1:
            # A1 Flagship anchor perimeter & foyer piers
            for px, pz in bounds_pts[::2]:
                cx_i = mx * 0.12 + px * 0.88
                cz_i = mz * 0.12 + pz * 0.88
                add_col("C-2", "A", uid, cx_i, cz_i, 0.42, 0.46, ang, 9.7)
            continue
        # Bay half-width along tangent
        w_half = fe["length"] / 2.0
        for side in (-1.0, 1.0) if idx == 11 else (-1.0,):
            px_front = mx + tx * w_half * side
            pz_front = mz + tz * w_half * side
            depth = 13.7 if idx in (2, 3) else 15.24
            # Row 4: Corridor outer edge C-3 (or C-4 on A6/A7 double span, C-3X on A11 end!)
            lbl_corr = "C-4" if idx in (6, 7) else ("C-3X" if idx == 11 and side == 1 else "C-3")
            cw = 0.76 if lbl_corr == "C-4" else 0.25
            add_col(lbl_corr, "A", uid, px_front + nx * 3.96, pz_front + nz * 3.96, cw, 0.38, ang, 4.45)
            # Row 3: Storefront C-2 (or C-4 on A6/A7)
            add_col("C-4" if idx in (6, 7) else "C-2", "A", uid, px_front - nx * 0.25, pz_front - nz * 0.25, 0.46, 0.38, ang, 11.1)
            # Row 2: Mid wall C-1 (~23'-9" back from front)
            add_col("C-1", "A", uid, px_front - nx * (depth * 0.52), pz_front - nz * (depth * 0.52), 0.46, 0.38, ang, 11.1)
            # Row 1: Rear wall C-2
            add_col("C-2", "A", uid, px_front - nx * (depth - 0.28), pz_front - nz * (depth - 0.28), 0.46, 0.38, ang, 11.1)

    # 2c. Block B Structural Columns (C-1..C-4) + North Apex Toilet/Foyer/Lift (C-5, C-6, C-3X)
    for idx in range(1, 12):
        uid = f"B{idx}"
        u = next(x for x in units_ab if x["id"] == uid)
        fe = u["facadeEdge"]
        nx, nz = fe["normal"]
        ang = fe["rotY"]
        tx, tz = nz, -nx
        mx, mz = fe["mid"]
        if idx == 11:
            for px, pz in u["polygon"][::2]:
                cx_i = mx * 0.12 + px * 0.88
                cz_i = mz * 0.12 + pz * 0.88
                add_col("C-2", "B", uid, cx_i, cz_i, 0.42, 0.46, ang, 9.7)
            continue
        w_half = fe["length"] / 2.0
        for side in (-1.0, 1.0) if idx == 1 else (1.0,):
            px_front = mx + tx * w_half * side
            pz_front = mz + tz * w_half * side
            depth = 15.24
            lbl_corr = "C-4" if idx in (6, 7) else ("C-3X" if idx == 1 and side == -1 else "C-3")
            cw = 0.76 if lbl_corr == "C-4" else 0.25
            add_col(lbl_corr, "B", uid, px_front + nx * 3.96, pz_front + nz * 3.96, cw, 0.38, ang, 4.45)
            add_col("C-4" if idx in (6, 7) else "C-2", "B", uid, px_front - nx * 0.25, pz_front - nz * 0.25, 0.46, 0.38, ang, 11.1)
            add_col("C-1", "B", uid, px_front - nx * (depth * 0.52), pz_front - nz * (depth * 0.52), 0.46, 0.38, ang, 11.1)
            add_col("C-2", "B", uid, px_front - nx * (depth - 0.28), pz_front - nz * (depth - 0.28), 0.46, 0.38, ang, 11.1)

    # North Apex C-6 (Lift Core) & C-5 (HE/SHE Toilet Block) from toilet block column footing detail.pdf
    lift1 = next(c for c in mp["coreBlocks"] if c["id"] == "LIFT_1")
    lift2 = next(c for c in mp["coreBlocks"] if c["id"] == "LIFT_2")
    he_t = next(c for c in mp["coreBlocks"] if c["id"] == "HE_TOILET")
    she_t = next(c for c in mp["coreBlocks"] if c["id"] == "SHE_TOILET")
    b1_ang = next(x for x in units_ab if x["id"] == "B1")["facingAngleRad"]
    for core_blk in (lift1, lift2):
        for px, pz in core_blk["polygon"][::2]:
            add_col("C-6", "B", "LIFT_CORE", px, pz, 0.52, 0.46, b1_ang, 8.8)
    for core_blk, lbl in [(he_t, "HE_TOILET"), (she_t, "SHE_TOILET")]:
        cx_t, cz_t = core_blk["centroid"]
        for dx_o, dz_o in [(-2.6, -2.6), (2.6, -2.6), (-2.6, 2.6), (2.6, 2.6)]:
            add_col("C-5", "B", lbl, cx_t + dx_o, cz_t + dz_o, 0.38, 0.46, b1_ang, 4.45)

    # -----------------------------------------------------------------------
    # 3. Staircases, Elevators, Restrooms & First Floor Punched Slabs
    # -----------------------------------------------------------------------
    staircases: list[dict[str, Any]] = []
    # Central Complex staircases (exact locations from wall working detail.pdf 13-08-2026)
    def add_stair_wall_px(sid: str, uid: str, block: str, px0: float, py0: float, px1: float, py1: float, width_m: float, height_m: float = 4.42) -> None:
        w0 = wall_px_to_world(px0, py0)
        w1 = wall_px_to_world(px1, py1)
        staircases.append({
            "id": sid,
            "unitId": uid,
            "block": block,
            "start": list(w0),
            "end": list(w1),
            "widthM": round(width_m, 2),
            "riseM": round(height_m, 2),
            "steps": 22,
        })

    # C1/C2 Twin UP stairs
    add_stair_wall_px("STAIR_C1_W", "C1", "C", 232.0, 575.0, 232.0, 442.0, 1.07)
    add_stair_wall_px("STAIR_C2_E", "C2", "C", 262.0, 575.0, 262.0, 442.0, 1.07)
    # C3/C4 Twin UP stairs
    add_stair_wall_px("STAIR_C3_W", "C3", "C", 446.0, 575.0, 446.0, 442.0, 1.07)
    add_stair_wall_px("STAIR_C4_E", "C4", "C", 475.0, 575.0, 475.0, 442.0, 1.07)
    # C4/C5 UP stair
    add_stair_wall_px("STAIR_C5_W", "C5", "C", 582.0, 575.0, 582.0, 442.0, 1.07)
    # E1/E2 Partition Stair + E2 Lift-Flanking Twin 5'-3" Scissor Stairs + Upper Stair
    add_stair_wall_px("STAIR_E1_UP", "E1", "E", 550.0, 236.0, 550.0, 112.0, 1.15)
    add_stair_wall_px("STAIR_E2_UP", "E2", "E", 654.0, 226.0, 654.0, 102.0, 1.15)
    add_stair_wall_px("STAIR_LIFT_S", "E2", "E", 756.0, 188.0, 692.0, 188.0, 1.55)
    add_stair_wall_px("STAIR_LIFT_N", "E2", "E", 756.0, 104.0, 692.0, 104.0, 1.55)

    # Block A internal shop stairs (A2..A11) + A1 angled west-edge entrance flight
    u_a1 = next(x for x in units_ab if x["id"] == "A1")
    fe_a1 = u_a1["facadeEdge"]
    n_a1x, n_a1z = fe_a1["normal"]
    t_a1x, t_a1z = n_a1z, -n_a1x
    c_a1x, c_a1z = u_a1["centroid"]
    staircases.append({
        "id": "STAIR_A1",
        "unitId": "A1",
        "block": "A",
        "start": [round(c_a1x - t_a1x * 5.2 - n_a1x * 2.5, 3), round(c_a1z - t_a1z * 5.2 - n_a1z * 2.5, 3)],
        "end": [round(c_a1x - t_a1x * 4.4 - n_a1x * 8.2, 3), round(c_a1z - t_a1z * 4.4 - n_a1z * 8.2, 3)],
        "widthM": 1.45,
        "riseM": 4.42,
        "steps": 22,
    })
    for idx in range(2, 12):
        uid = f"A{idx}"
        u = next(x for x in units_ab if x["id"] == uid)
        fe = u["facadeEdge"]
        nx, nz = fe["normal"]
        tx, tz = nz, -nx
        mx, mz = fe["mid"]
        shift = -fe["length"] * 0.33
        s0 = [round(mx + tx * shift - nx * 1.4, 3), round(mz + tz * shift - nz * 1.4, 3)]
        s1 = [round(mx + tx * shift - nx * 7.6, 3), round(mz + tz * shift - nz * 7.6, 3)]
        staircases.append({"id": f"STAIR_{uid}", "unitId": uid, "block": "A", "start": s0, "end": s1, "widthM": 1.07, "riseM": 4.42, "steps": 22})

    # Block B internal shop stairs (B1..B10) + North Apex Foyer Stair
    for idx in range(1, 11):
        uid = f"B{idx}"
        u = next(x for x in units_ab if x["id"] == uid)
        fe = u["facadeEdge"]
        nx, nz = fe["normal"]
        tx, tz = nz, -nx
        mx, mz = fe["mid"]
        shift = -fe["length"] * 0.33
        s0 = [round(mx + tx * shift - nx * 1.4, 3), round(mz + tz * shift - nz * 1.4, 3)]
        s1 = [round(mx + tx * shift - nx * 7.6, 3), round(mz + tz * shift - nz * 7.6, 3)]
        staircases.append({"id": f"STAIR_{uid}", "unitId": uid, "block": "B", "start": s0, "end": s1, "widthM": 1.07, "riseM": 4.42, "steps": 22})

    foyer_u = next(c for c in mp["coreBlocks"] if c["id"] == "HE_TOILET")
    l1c = lift1["centroid"]
    staircases.append({
        "id": "STAIR_APEX_FOYER",
        "unitId": "FOYER_CORRIDORS",
        "block": "B",
        "start": [round(l1c[0] + 1.8, 3), round(l1c[1] - 4.2, 3)],
        "end": [round(l1c[0] + 6.4, 3), round(l1c[1] - 7.8, 3)],
        "widthM": 1.35,
        "riseM": 4.42,
        "steps": 22,
    })

    # Elevators (7'-0"x6'-0" Central Lift + Dual North Apex Lifts)
    cl_p0, cl_p1 = wall_px_to_world(706.0, 122.0), wall_px_to_world(748.0, 162.0)
    elevators: list[dict[str, Any]] = [
        {
            "id": "CENTRAL_LIFT",
            "label": "Central Lift (7'-0\" × 6'-0\")",
            "block": "E",
            "unitId": "E2",
            "center": [round((cl_p0[0] + cl_p1[0]) / 2, 3), round((cl_p0[1] + cl_p1[1]) / 2, 3)],
            "widthM": round(abs(cl_p1[0] - cl_p0[0]), 3),
            "depthM": round(abs(cl_p1[1] - cl_p0[1]), 3),
            "angleRad": 0.0,
            "maxTravelM": 4.55,
        },
        {
            "id": "APEX_LIFT_1",
            "label": "Apex Elevator 1",
            "block": "B",
            "unitId": "LIFT_1",
            "center": list(lift1["centroid"]),
            "widthM": 2.25,
            "depthM": 2.25,
            "angleRad": round(b1_ang, 4),
            "maxTravelM": 4.55,
        },
        {
            "id": "APEX_LIFT_2",
            "label": "Apex Elevator 2",
            "block": "B",
            "unitId": "LIFT_2",
            "center": list(lift2["centroid"]),
            "widthM": 2.25,
            "depthM": 2.25,
            "angleRad": round(b1_ang, 4),
            "maxTravelM": 4.55,
        },
    ]

    # Restrooms (GF CAD Toilets across C1, C2..C5, E1, E2 + North Apex HE/SHE)
    restrooms: list[dict[str, Any]] = [
        {
            "id": "C1_TOILET",
            "label": "C1 Toilet (6'-0\"×5'-0\")",
            "unitId": "C1",
            "center": list(wall_px_to_world(161.0, 417.0)),
            "widthM": 1.83,
            "depthM": 1.52,
            "angleRad": 0.0,
            "cubicles": 1,
        },
        {
            "id": "C2_TOILET",
            "label": "C2 Toilet (6'-0\"×6'-0\")",
            "unitId": "C2",
            "center": list(wall_px_to_world(328.0, 315.0)),
            "widthM": 1.83,
            "depthM": 1.83,
            "angleRad": 0.0,
            "cubicles": 1,
        },
        {
            "id": "C3_TOILET",
            "label": "C3 Toilet (6'-0\"×6'-0\")",
            "unitId": "C3",
            "center": list(wall_px_to_world(374.0, 315.0)),
            "widthM": 1.83,
            "depthM": 1.83,
            "angleRad": 0.0,
            "cubicles": 1,
        },
        {
            "id": "C4_TOILET",
            "label": "C4 Toilet (6'-0\"×6'-0\")",
            "unitId": "C4",
            "center": list(wall_px_to_world(542.0, 315.0)),
            "widthM": 1.83,
            "depthM": 1.83,
            "angleRad": 0.0,
            "cubicles": 1,
        },
        {
            "id": "C5_TOILET",
            "label": "C5 Toilet (6'-0\"×6'-0\")",
            "unitId": "C5",
            "center": list(wall_px_to_world(588.0, 315.0)),
            "widthM": 1.83,
            "depthM": 1.83,
            "angleRad": 0.0,
            "cubicles": 1,
        },
        {
            "id": "E1_TOILET",
            "label": "E1 Toilet (8'-6\"×7'-5\")",
            "unitId": "E1",
            "center": list(wall_px_to_world(328.0, 266.0)),
            "widthM": 2.45,
            "depthM": 2.05,
            "angleRad": round(e1_facade["rotY"], 4),
            "cubicles": 2,
        },
        {
            "id": "E2_TOILET",
            "label": "E2 Toilet (6'-0\"×8'-0\")",
            "unitId": "E2",
            "center": list(wall_px_to_world(592.0, 262.0)),
            "widthM": 1.83,
            "depthM": 2.35,
            "angleRad": 0.0,
            "cubicles": 2,
        },
        {
            "id": "APEX_HE_TOILET",
            "label": "North Apex HE Toilet Block",
            "unitId": "HE_TOILET",
            "center": list(he_t["centroid"]),
            "widthM": 6.4,
            "depthM": 5.2,
            "angleRad": round(b1_ang, 4),
            "cubicles": 4,
        },
        {
            "id": "APEX_SHE_TOILET",
            "label": "North Apex SHE Toilet Block",
            "unitId": "SHE_TOILET",
            "center": list(she_t["centroid"]),
            "widthM": 5.6,
            "depthM": 4.8,
            "angleRad": round(b1_ang, 4),
            "cubicles": 4,
        },
    ]

    # First Floor Slabs with punched stair & lift cutouts (for hollow walkable multi-level spaces!)
    ff_slabs: list[dict[str, Any]] = []
    # Map every unit polygon -> subtract stair voids & elevator shafts belonging inside it
    void_boxes: list[tuple[str, Polygon]] = []
    for st in staircases:
        s0, s1 = st["start"], st["end"]
        line = LineString([s0, s1]).buffer(st["widthM"] * 0.62, cap_style=2)
        void_boxes.append((st["unitId"], line))
    for el in elevators:
        cx, cz = el["center"]
        hw, hd = el["widthM"] / 2.0 + 0.15, el["depthM"] / 2.0 + 0.15
        void_boxes.append((el["unitId"], box(cx - hw, cz - hd, cx + hw, cz + hd)))

    for u in all_units:
        up = Polygon(u["polygon"]).buffer(-0.18)
        if up.is_empty:
            continue
        holes: list[list[list[float]]] = []
        for vuid, vpoly in void_boxes:
            if up.intersects(vpoly):
                inter = up.intersection(vpoly)
                if not inter.is_empty and inter.area > 0.35:
                    # simplify cleanly to quad if possible
                    coords = list(inter.exterior.coords)[:-1] if hasattr(inter, "exterior") else []
                    if len(coords) >= 3:
                        holes.append([[round(x, 3), round(z, 3)] for x, z in coords])
        ff_slabs.append({
            "unitId": u["id"],
            "block": u["block"],
            "elevationM": 4.57,  # 1' plinth + 14' GF
            "secondElevationM": 8.45 if u["heightM"] > 10.9 else None,
            "outer": [[round(x, 3), round(z, 3)] for x, z in list(up.exterior.coords)[:-1]],
            "holes": holes,
        })

    # Write enriched masterplan JSON cleanly
    mp["units"] = all_units
    mp["meta"]["revisionDate"] = "06-11-2026 (CAD Working Set · Non-HOLD)"
    mp["meta"]["totalUnits"] = len(all_units)
    mp["meta"]["counts"] = {
        "A": len([u for u in all_units if u["block"] == "A"]),
        "B": len([u for u in all_units if u["block"] == "B"]),
        "C": len([u for u in all_units if u["block"] == "C"]),
        "D": len([u for u in all_units if u["block"] == "D"]),
        "E": len([u for u in all_units if u["block"] == "E"]),
    }
    mp["structuralColumns"] = structural_columns
    mp["staircases"] = staircases
    mp["elevators"] = elevators
    mp["restrooms"] = restrooms
    mp["firstFloorSlabs"] = ff_slabs

    # Verify zero overlap & courtyard clearances
    polys_all = [(u["id"], Polygon(u["polygon"])) for u in all_units]
    overlaps = []
    for i in range(len(polys_all)):
        for j in range(i + 1, len(polys_all)):
            inter = polys_all[i][1].intersection(polys_all[j][1])
            if inter.area > 0.08:
                overlaps.append((polys_all[i][0], polys_all[j][0], round(inter.area, 3)))

    loop_pts = mp["circulationLoop"]
    loop_line = LineString(loop_pts)
    island_poly = unary_union([Polygon(u["polygon"]) for u in new_central_units])
    corr_polys = [Polygon(v) for v in mp["colonnades"].values() if isinstance(v, list)]
    cars_pts = [Point(c["pos"][0], c["pos"][1]) for c in mp["parkedCars"]]

    min_loop_dist = island_poly.distance(loop_line)
    min_corr_dist = min(island_poly.distance(cp) for cp in corr_polys)
    min_car_dist = min(island_poly.distance(pt) for pt in cars_pts)

    print(f"Units count: {len(all_units)} -> {mp['meta']['counts']}")
    print(f"Structural Columns: {len(structural_columns)}")
    print(f"Staircases: {len(staircases)}")
    print(f"Elevators: {len(elevators)}")
    print(f"Restrooms: {len(restrooms)}")
    print(f"First Floor Slabs: {len(ff_slabs)}")
    print(f"Overlaps (>0.08 sqm): {overlaps}")
    print(
        f"Clearances from New Central Island -> Loop: {min_loop_dist:.2f}m | Corridors: {min_corr_dist:.2f}m | ParkedCars: {min_car_dist:.2f}m"
    )

    JSON_PATH.write_text(json.dumps(mp, separators=(",", ":")), encoding="utf-8")

    # Render QA verification overlay on crisp canvas
    bp = mp["blueprint"]["bounds"]
    img_w, img_h = 1600, 1375
    def w2img(wx: float, wz: float) -> tuple[float, float]:
        ux = (wx - bp["minX"]) / (bp["maxX"] - bp["minX"])
        uz = (wz - bp["minZ"]) / (bp["maxZ"] - bp["minZ"])
        return (ux * img_w, uz * img_h)

    qa = Image.new("RGB", (img_w, img_h), (18, 22, 28))
    dr = ImageDraw.Draw(qa)
    # Draw circulation loop
    dr.line([w2img(p[0], p[1]) for p in loop_pts], fill=(96, 165, 250), width=4)
    # Draw colonnades
    for cp in corr_polys:
        dr.polygon([w2img(x, z) for x, z in cp.exterior.coords], outline=(56, 189, 248), fill=(25, 48, 70))
    # Draw all units
    blk_cols = {"A": (94, 234, 212), "B": (167, 243, 208), "C": (253, 186, 116), "D": (248, 113, 113), "E": (196, 181, 253)}
    for u in all_units:
        col = blk_cols.get(u["block"], (255, 255, 255))
        dr.polygon([w2img(x, z) for x, z in u["polygon"]], outline=col, width=2)
        cx, cy = w2img(u["centroid"][0], u["centroid"][1])
        dr.text((cx - 10, cy - 6), u["id"], fill=col)
    # Draw parked cars
    for c in mp["parkedCars"]:
        cx, cy = w2img(c["pos"][0], c["pos"][1])
        dr.ellipse([cx - 3, cy - 3, cx + 3, cy + 3], fill=(150, 150, 170))
    # Draw structural columns
    for col in structural_columns:
        pts = rect_pts(col["pos"][0], col["pos"][1], col["size"][0], col["size"][1], col["angleRad"])
        dr.polygon([w2img(x, z) for x, z in pts], fill=(250, 204, 21))
    # Draw staircases & elevators & restrooms
    for st in staircases:
        dr.line([w2img(st["start"][0], st["start"][1]), w2img(st["end"][0], st["end"][1])], fill=(251, 146, 60), width=5)
    for el in elevators:
        pts = rect_pts(el["center"][0], el["center"][1], el["widthM"], el["depthM"], el["angleRad"])
        dr.polygon([w2img(x, z) for x, z in pts], fill=(232, 121, 249))
    for rr in restrooms:
        pts = rect_pts(rr["center"][0], rr["center"][1], rr["widthM"], rr["depthM"], rr["angleRad"])
        dr.polygon([w2img(x, z) for x, z in pts], outline=(45, 212, 191), width=2)

    qa.save(OUT_QA)
    print(f"Saved QA image -> {OUT_QA}")


if __name__ == "__main__":
    main()
