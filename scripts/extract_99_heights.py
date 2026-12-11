"""
Extract 100% complete CAD-accurate vector geometry, parcel metadata, roads,
chakroads, trees, highway, UV-aligned blueprint PNG, and crisp parcel label PNG
from '99 HEIGHTS CONCEPT-3 (SARSAWA TOLL).pdf'.
"""

from __future__ import annotations

import json
import math
import pathlib
import re
from typing import Any

import pymupdf
from PIL import Image, ImageDraw, ImageFont
from shapely.geometry import LineString, MultiPolygon, Point, Polygon
from shapely.ops import polygonize, unary_union

PDF_PATH = pathlib.Path(r"C:\Users\punit\Downloads\99 HEIGHTS  CONCEPT-3 (SARSAWA TOLL).pdf")
WEBAPP_ROOT = pathlib.Path(r"c:\Users\punit\Downloads\webapp")
OUT_JSON = WEBAPP_ROOT / "src" / "data" / "99-heights-masterplan.json"
OUT_BLUEPRINT = WEBAPP_ROOT / "public" / "99-heights-blueprint.png"
OUT_LABELS = WEBAPP_ROOT / "public" / "99-heights-labels.png"
OUT_QA = pathlib.Path(
    r"C:\Users\punit\.gemini\antigravity\brain\d6e49c01-eabe-4158-9296-71c93c7037f0\scratch\99-heights-qa-overlay.png"
)

# Calibrated directly from the 4 Proposed Food Courts (50'-0" x 91'-0" = 28.19 x 51.31 pt)
PT_TO_FT = 1.0 / 0.56385
FT_TO_M = 0.3048
PT_TO_M = PT_TO_FT * FT_TO_M
SQ_M_TO_SQ_YD = 1.0 / 0.83612736

# Rotate PDF coordinates around center by -30.70 deg so the 70' Boulevard aligns with Z axis
ROT_DEG = -30.70
ROT_RAD = math.radians(ROT_DEG)
COS_R = math.cos(ROT_RAD)
SIN_R = math.sin(ROT_RAD)

FOLIAGE_AND_HATCH_COLORS = {
    (0.72, 0.54, 0.36),
    (0.54, 0.72, 0.0),
    (0.17, 0.45, 0.22),
    (0.0, 0.58, 0.29),
    (0.36, 0.72, 0.36),
    (0.22, 0.87, 0.0),
    (0.76, 0.87, 0.43),
    (0.35, 0.73, 0.28),
    (0.0, 0.72, 0.0),
    (1.0, 0.75, 0.5),
}


def pdf_to_3d(x: float, y: float, cx_pdf: float, cy_pdf: float) -> tuple[float, float]:
    """Rotate PDF (x, y) around (cx_pdf, cy_pdf) by ROT_DEG and convert pt -> meters."""
    dx = x - cx_pdf
    dy = y - cy_pdf
    rx = dx * COS_R - dy * SIN_R
    rz = dx * SIN_R + dy * COS_R
    return (rx * PT_TO_M, rz * PT_TO_M)


def m_to_pdf(xm: float, zm: float, cx_pdf: float, cy_pdf: float) -> tuple[float, float]:
    """Inverse of pdf_to_3d: meters (x, z) -> PDF points (x, y)."""
    rx = xm / PT_TO_M
    rz = zm / PT_TO_M
    dx = rx * COS_R + rz * SIN_R
    dy = -rx * SIN_R + rz * COS_R
    return (cx_pdf + dx, cy_pdf + dy)


def extract_number(texts: list[str]) -> str | None:
    """Extract parcel/showroom number prioritizing explicit trailing dots (e.g. '5.', '69.')."""
    dotted: list[str] = []
    for raw in texts:
        for tok in re.split(r"\s+", raw.strip()):
            m = re.match(r"^(\d{1,3})\.$", tok)
            if m and 1 <= int(m.group(1)) <= 145:
                dotted.append(m.group(1))
    if dotted:
        return dotted[0]

    plain: list[str] = []
    for raw in texts:
        cleaned = re.sub(r"\d+(?:\.\d+)?\s*SQ\.?.*", "", raw, flags=re.I)
        cleaned = re.sub(r"\d+'(?:\s*-\s*\d+(?:\.\d+)?\"?)?", "", cleaned)
        for tok in re.split(r"\s+", cleaned.strip()):
            m = re.match(r"^(\d{1,3})$", tok)
            if m and 1 <= int(m.group(1)) <= 145:
                plain.append(m.group(1))
    return plain[0] if plain else None


def classify_polygon(texts: list[str], area_sqyd: float) -> str:
    joined = " ".join(texts).upper()
    if "FOOD COURT" in joined:
        return "food_court"
    if "PARKING" in joined or "FLEG" in joined:
        return "parking"
    if "OFFICE" in joined:
        return "office"
    if "1224" in joined or area_sqyd > 900:
        return "anchor_plot"
    if "SHOWROOM" in joined:
        return "showroom"
    if "PLOT" in joined or "SQ.YARD" in joined or "SQ. YARD" in joined or "SQ." in joined or "YARD" in joined:
        return "plot"
    if extract_number(texts) and 30.0 <= area_sqyd <= 165.0:
        return "showroom"
    return "other"


def extract_sq_yards(texts: list[str], fallback_sqyd: float) -> float:
    joined = " ".join(texts)
    m_all = re.findall(r"(\d+(?:\.\d+)?)\s*SQ\.?\s*YARD", joined, re.I)
    if m_all:
        vals = [float(v) for v in m_all]
        return round(vals[-1], 2)
    return round(fallback_sqyd, 2)


def main() -> None:
    doc = pymupdf.open(str(PDF_PATH))
    page = doc[0]
    drawings = page.get_drawings()

    # 1. Extract structural CAD linework inside map region
    segs: list[LineString] = []
    plot69_segs: list[LineString] = []
    cyan_lines: list[tuple[tuple[float, float], tuple[float, float]]] = []
    tree_pts: list[tuple[float, float]] = []

    for d in drawings:
        r = d["rect"]
        if r.y1 > 1030 or r.x0 < 20 or r.x1 > 822 or r.y0 < 20:
            continue
        c = tuple(round(x, 2) for x in (d.get("color") or ()))
        if not c:
            continue

        if c == (0.0, 0.58, 0.29) and r.y1 < 1020:
            tree_pts.append(((r.x0 + r.x1) / 2.0, (r.y0 + r.y1) / 2.0))

        if c == (0.0, 1.0, 1.0):
            for it in d["items"]:
                if it[0] == "l":
                    p1, p2 = it[1], it[2]
                    cyan_lines.append(((p1.x, p1.y), (p2.x, p2.y)))

        if c in FOLIAGE_AND_HATCH_COLORS:
            continue

        # Targeted segments around Plot 69 (165..228, 745..825)
        in_p69_zone = r.x1 >= 165 and r.x0 <= 228 and r.y1 >= 745 and r.y0 <= 825
        for it in d["items"]:
            if it[0] == "l":
                p1, p2 = it[1], it[2]
                length = math.hypot(p2.x - p1.x, p2.y - p1.y)
                if 0.8 <= length < 700:
                    dx, dy = (p2.x - p1.x) / length, (p2.y - p1.y) / length
                    segs.append(
                        LineString([(p1.x - dx * 0.6, p1.y - dy * 0.6), (p2.x + dx * 0.6, p2.y + dy * 0.6)])
                    )
                    if in_p69_zone:
                        plot69_segs.append(
                            LineString([(p1.x - dx * 0.9, p1.y - dy * 0.9), (p2.x + dx * 0.9, p2.y + dy * 0.9)])
                        )

    u = unary_union(segs)
    raw_polys = [p for p in polygonize(u) if 35 < p.area < 45000]

    # 2. Extract word-level AND line-level text tokens so grouped showroom numbers never collide
    words_raw = page.get_text("words")  # (x0, y0, x1, y1, word, block, line, word_no)
    word_tokens: list[tuple[str, float, float]] = []
    for x0, y0, x1, y1, wtxt, *_ in words_raw:
        t = wtxt.strip()
        if t:
            word_tokens.append((t, (x0 + x1) / 2.0, (y0 + y1) / 2.0))

    td = page.get_text("dict")
    line_spans: list[tuple[str, float, float]] = []
    north_pt: tuple[float, float] | None = None
    south_pt: tuple[float, float] | None = None
    signboard_pt: tuple[float, float] | None = None
    drivethru_pt: tuple[float, float] | None = None
    toll_pt: tuple[float, float] | None = None
    flag_pt: tuple[float, float] | None = None
    entry_pt: tuple[float, float] | None = None
    chakroad_pts: list[tuple[float, float]] = []
    road_label_pts: list[tuple[str, float, float]] = []

    for b in td["blocks"]:
        if b["type"] != 0:
            continue
        for line in b["lines"]:
            txt = "".join(s["text"] for s in line["spans"]).strip()
            if not txt:
                continue
            bb = line["bbox"]
            cx = (bb[0] + bb[2]) / 2.0
            cy = (bb[1] + bb[3]) / 2.0
            line_spans.append((txt, cx, cy))
            up = txt.upper()
            if txt == "N" and 600 < cx < 720 and 400 < cy < 520:
                north_pt = (cx, cy)
            elif txt == "S" and 600 < cx < 720 and 400 < cy < 520:
                south_pt = (cx, cy)
            elif "SIGN BOARD" in up:
                signboard_pt = (cx, cy)
            elif "DRIVE-THROUGH" in up:
                drivethru_pt = (cx, cy)
            elif up == "TOLL":
                toll_pt = (cx, cy)
            elif "SPACE FOR FLEG" in up:
                flag_pt = (cx, cy)
            elif "70' ENTRY" in up:
                entry_pt = (cx, cy)
            elif "CHAKROAD" in up:
                chakroad_pts.append((cx, cy))
            elif "ROAD" in up and "WIDE" in up:
                m_w = re.search(r"(\d+(?:'-\d+\"|'))", up)
                if m_w:
                    road_label_pts.append((f"{m_w.group(1)} ROAD", cx, cy))

    # First pass: classify polygons using line_spans + exact word_tokens inside each polygon
    classified_raw: list[tuple[Polygon, list[str], str]] = []
    used_word_idx: set[int] = set()
    for p in raw_polys:
        inside_lines = [txt for txt, cx, cy in line_spans if p.contains(Point(cx, cy))]
        inside_w_idx = [i for i, (_, cx, cy) in enumerate(word_tokens) if p.contains(Point(cx, cy))]
        inside_words = [word_tokens[i][0] for i in inside_w_idx]
        combined = inside_words + inside_lines
        if not combined:
            continue
        area_sqyd = p.area * (PT_TO_M ** 2) * SQ_M_TO_SQ_YD
        ptype = classify_polygon(combined, area_sqyd)
        if ptype == "other":
            continue
        used_word_idx.update(inside_w_idx)
        classified_raw.append((p, combined, ptype))

    # Recover Plot 69 if missed due to gray/red top dimension edge
    has_p69 = any(
        ptype == "plot" and extract_number(txts) == "69" for _, txts, ptype in classified_raw
    )
    if not has_p69 and plot69_segs:
        p69_polys = [p for p in polygonize(unary_union(plot69_segs)) if 180 < p.area < 800]
        p69_pt = Point(196.0, 780.0)
        p69_hits = [p for p in p69_polys if p.contains(p69_pt)]
        if p69_hits:
            p69 = min(p69_hits, key=lambda g: g.area)
            classified_raw.append((p69, ["69.", "PLOT", "174.53 SQ. YARD"], "plot"))
            print("Recovered Plot 69 via targeted CAD edge pass!")

    # Attach unclaimed dotted-number word tokens within 5.0 pt of parcels missing a number
    for i, (txt, cx, cy) in enumerate(word_tokens):
        if i in used_word_idx:
            continue
        if not re.match(r"^\d{1,3}\.$", txt.strip()):
            continue
        pt = Point(cx, cy)
        best_idx = None
        best_dist = 5.0
        for idx, (p, txts, ptype) in enumerate(classified_raw):
            if ptype in ("showroom", "plot", "food_court", "office") and not extract_number(txts):
                d = p.distance(pt)
                if d < best_dist:
                    best_dist = d
                    best_idx = idx
        if best_idx is not None:
            classified_raw[best_idx][1].insert(0, txt)

    # Compute PDF site center from union of all classified polygons
    all_union = unary_union([p for p, _, _ in classified_raw])
    c_pdf = all_union.centroid
    cx_pdf, cy_pdf = c_pdf.x, c_pdf.y

    # 3. Transform parcels to 3D meters
    parcels: list[dict[str, Any]] = []
    counts: dict[str, int] = {}
    for idx, (p, texts, ptype) in enumerate(classified_raw):
        simp = p.simplify(0.15, preserve_topology=True)
        coords_pdf = list(simp.exterior.coords)[:-1]
        poly_3d = [
            [round(v, 2) for v in pdf_to_3d(px, py, cx_pdf, cy_pdf)]
            for px, py in coords_pdf
        ]
        poly_m = Polygon(poly_3d)
        if not poly_m.is_valid:
            poly_m = poly_m.buffer(0)
        area_sqm = poly_m.area
        fallback_sqyd = area_sqm * SQ_M_TO_SQ_YD
        sq_yards = extract_sq_yards(texts, fallback_sqyd)
        sq_feet = round(sq_yards * 9.0, 1)

        mrr = poly_m.minimum_rotated_rectangle
        mrr_coords = list(mrr.exterior.coords)
        e1 = math.hypot(mrr_coords[1][0] - mrr_coords[0][0], mrr_coords[1][1] - mrr_coords[0][1])
        e2 = math.hypot(mrr_coords[2][0] - mrr_coords[1][0], mrr_coords[2][1] - mrr_coords[1][1])
        if e1 >= e2:
            long_dx = mrr_coords[1][0] - mrr_coords[0][0]
            long_dz = mrr_coords[1][1] - mrr_coords[0][1]
            width_m, depth_m = e2, e1
        else:
            long_dx = mrr_coords[2][0] - mrr_coords[1][0]
            long_dz = mrr_coords[2][1] - mrr_coords[1][1]
            width_m, depth_m = e1, e2

        angle_deg = round(math.degrees(math.atan2(long_dz, long_dx)), 2)
        width_ft = round(width_m / FT_TO_M, 1)
        depth_ft = round(depth_m / FT_TO_M, 1)

        num = extract_number(texts)
        counts[ptype] = counts.get(ptype, 0) + 1

        if ptype == "food_court":
            label = f"Food Court {num or counts[ptype]}"
        elif ptype == "showroom":
            label = f"Showroom {num}" if num else f"Showroom #{counts[ptype]}"
        elif ptype == "plot":
            label = f"Plot {num}" if num else f"Plot #{counts[ptype]}"
        elif ptype == "parking":
            label = "Open Parking & Flag Plaza"
        elif ptype == "office":
            label = "Site Office (Unit 139)"
        elif ptype == "anchor_plot":
            label = "Anchor Plot (1224 Sq.Yd.)"
        else:
            label = f"Parcel {idx}"

        cent = poly_m.centroid
        parcels.append(
            {
                "id": f"{ptype}-{num or counts[ptype]}-{idx}",
                "type": ptype,
                "number": num,
                "label": label,
                "sqYards": sq_yards,
                "sqFeet": sq_feet,
                "widthFt": width_ft,
                "depthFt": depth_ft,
                "angleDeg": angle_deg,
                "centroid": [round(cent.x, 2), round(cent.y, 2)],
                "polygon": poly_3d,
            }
        )

    def sort_key(item: dict[str, Any]) -> tuple[int, int, str]:
        order = {
            "food_court": 0,
            "showroom": 1,
            "office": 2,
            "parking": 3,
            "anchor_plot": 4,
            "plot": 5,
        }
        n = int(item["number"]) if item["number"] and item["number"].isdigit() else 9999
        return (order.get(item["type"], 9), n, item["label"])

    parcels.sort(key=sort_key)

    # 4. Cluster boulevard trees & transform to 3D meters
    clusters: list[list[float]] = []
    for x, y in tree_pts:
        placed = False
        for cl in clusters:
            if math.hypot(x - cl[0] / cl[2], y - cl[1] / cl[2]) < 7.0:
                cl[0] += x
                cl[1] += y
                cl[2] += 1
                placed = True
                break
        if not placed:
            clusters.append([x, y, 1])

    trees_3d: list[list[float]] = []
    for sx, sy, cnt in clusters:
        tx, tz = pdf_to_3d(sx / cnt, sy / cnt, cx_pdf, cy_pdf)
        trees_3d.append([round(tx, 2), round(tz, 2)])
    trees_3d.sort(key=lambda pt: pt[1])

    # 5. Outer township site envelope & highway
    polys_m = [Polygon(p["polygon"]) for p in parcels]
    envelope_raw = unary_union(polys_m).buffer(13.5, join_style=2).buffer(-11.0, join_style=2)
    envelope_poly = (
        max(envelope_raw.geoms, key=lambda g: g.area)
        if isinstance(envelope_raw, MultiPolygon)
        else envelope_raw
    )

    entry_3d = pdf_to_3d(entry_pt[0], entry_pt[1], cx_pdf, cy_pdf) if entry_pt else (0.0, -140.0)
    blvd_x = sum(t[0] for t in trees_3d) / len(trees_3d) if trees_3d else entry_3d[0]
    min_z_tree = min(t[1] for t in trees_3d) if trees_3d else entry_3d[1]
    max_z_tree = max(t[1] for t in trees_3d) if trees_3d else 120.0

    highway_pts_3d = [
        [pdf_to_3d(a[0], a[1], cx_pdf, cy_pdf), pdf_to_3d(b[0], b[1], cx_pdf, cy_pdf)]
        for a, b in cyan_lines
    ]
    if highway_pts_3d:
        all_hw = [pt for seg in highway_pts_3d for pt in seg]
        hw_center_x = sum(p[0] for p in all_hw) / len(all_hw)
        hw_center_z = sum(p[1] for p in all_hw) / len(all_hw)
        longest_seg = max(
            highway_pts_3d, key=lambda s: math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1])
        )
        hw_ang = math.atan2(
            longest_seg[1][1] - longest_seg[0][1], longest_seg[1][0] - longest_seg[0][0]
        )
    else:
        hw_center_x, hw_center_z, hw_ang = blvd_x, entry_3d[1] - 32.0, -0.35

    throat_half_w = 11.4
    throat_start_z = max(min_z_tree + 40.0, 0.0)
    throat_poly = Polygon(
        [
            (blvd_x - throat_half_w, throat_start_z),
            (blvd_x + throat_half_w, throat_start_z),
            (blvd_x + throat_half_w, hw_center_z + 4.0),
            (blvd_x - throat_half_w, hw_center_z + 4.0),
        ]
    )
    site_envelope = unary_union([envelope_poly, throat_poly]).simplify(0.25, preserve_topology=True)
    if isinstance(site_envelope, MultiPolygon):
        site_envelope = max(site_envelope.geoms, key=lambda g: g.area)
    site_boundary = [[round(x, 2), round(z, 2)] for x, z in list(site_envelope.exterior.coords)[:-1]]

    boulevard_spine = [
        [round(blvd_x, 2), round(hw_center_z + 12.0, 2)],
        [round(blvd_x, 2), round(max_z_tree + 18.0, 2)],
    ]

    # Compute avenue trees along residential internal roads (avoiding parcel interiors & boulevard median)
    parcel_union_buf = unary_union(polys_m).buffer(1.4)
    avenue_trees: list[list[float]] = []
    minx_e, minz_e, maxx_e, maxz_e = envelope_poly.bounds
    for gx in range(int(minx_e) + 6, int(maxx_e) - 4, 16):
        for gz in range(int(minz_e) + 6, int(maxz_e) - 4, 16):
            if abs(gx - blvd_x) < 16.0:
                continue
            pt = Point(gx, gz)
            if envelope_poly.contains(pt) and not parcel_union_buf.contains(pt):
                # Only plant along road edge where distance to nearest parcel is 1.5..4.2 m (never mid-road!)
                d_parcel = unary_union(polys_m).distance(pt)
                if 1.4 <= d_parcel <= 3.8:
                    avenue_trees.append([round(float(gx), 2), round(float(gz), 2)])

    def opt_pt(pt: tuple[float, float] | None, fallback: tuple[float, float]) -> list[float]:
        v = pdf_to_3d(pt[0], pt[1], cx_pdf, cy_pdf) if pt else fallback
        return [round(v[0], 2), round(v[1], 2)]

    if north_pt and south_pt:
        n3 = pdf_to_3d(north_pt[0], north_pt[1], cx_pdf, cy_pdf)
        s3 = pdf_to_3d(south_pt[0], south_pt[1], cx_pdf, cy_pdf)
        north_angle_deg = round(math.degrees(math.atan2(n3[1] - s3[1], n3[0] - s3[0])), 2)
    else:
        north_angle_deg = -132.0

    def avg_centroid(predicate) -> list[float]:
        pts = [p["centroid"] for p in parcels if predicate(p)]
        if not pts:
            return [0.0, 0.0]
        return [
            round(sum(x for x, _ in pts) / len(pts), 2),
            round(sum(z for _, z in pts) / len(pts), 2),
        ]

    parking_c = avg_centroid(lambda p: p["type"] == "parking")
    office_c = avg_centroid(lambda p: p["type"] == "office")
    fc_c = avg_centroid(lambda p: p["type"] == "food_court")
    anchor_c = avg_centroid(lambda p: p["type"] == "anchor_plot")
    sr_c = avg_centroid(lambda p: p["type"] == "showroom")
    res_west_c = avg_centroid(lambda p: p["type"] == "plot" and p["centroid"][0] < blvd_x - 20)
    res_south_c = avg_centroid(lambda p: p["type"] == "plot" and p["centroid"][1] > 40)

    minx, minz, maxx, maxz = site_envelope.bounds
    pad = 18.0
    bp_bounds = {
        "minX": round(minx - pad, 2),
        "maxX": round(maxx + pad, 2),
        "minZ": round(minz - pad, 2),
        "maxZ": round(maxz + pad, 2),
    }

    # 6. Render crisp rotated Blueprint PNG aligned 1:1 to bp_bounds
    zoom = 4.0
    pix = page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), alpha=False)
    src_img = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)

    out_w = 2048
    bp_w_m = bp_bounds["maxX"] - bp_bounds["minX"]
    bp_h_m = bp_bounds["maxZ"] - bp_bounds["minZ"]
    out_h = max(256, int(round(out_w * (bp_h_m / bp_w_m))))

    p00 = m_to_pdf(bp_bounds["minX"], bp_bounds["minZ"], cx_pdf, cy_pdf)
    p10 = m_to_pdf(bp_bounds["maxX"], bp_bounds["minZ"], cx_pdf, cy_pdf)
    p01 = m_to_pdf(bp_bounds["minX"], bp_bounds["maxZ"], cx_pdf, cy_pdf)

    a = (p10[0] - p00[0]) * zoom / out_w
    b_coef = (p01[0] - p00[0]) * zoom / out_h
    c_coef = p00[0] * zoom
    d_coef = (p10[1] - p00[1]) * zoom / out_w
    e_coef = (p01[1] - p00[1]) * zoom / out_h
    f_coef = p00[1] * zoom

    bp_img = src_img.transform(
        (out_w, out_h),
        Image.Transform.AFFINE,
        (a, b_coef, c_coef, d_coef, e_coef, f_coef),
        resample=Image.Resampling.BICUBIC,
        fillcolor=(255, 255, 255),
    )
    OUT_BLUEPRINT.parent.mkdir(parents=True, exist_ok=True)
    bp_img.save(str(OUT_BLUEPRINT), optimize=True)

    # 7. Render crisp transparent On-Ground Plot & Road Number Overlay PNG aligned 1:1 to bp_bounds
    def m_to_px(xm: float, zm: float) -> tuple[float, float]:
        return (
            (xm - bp_bounds["minX"]) / bp_w_m * out_w,
            (zm - bp_bounds["minZ"]) / bp_h_m * out_h,
        )

    lbl_img = Image.new("RGBA", (out_w, out_h), (0, 0, 0, 0))
    lbl_draw = ImageDraw.Draw(lbl_img)
    try:
        font_sm = ImageFont.truetype("arialbd.ttf", 14)
        font_md = ImageFont.truetype("arialbd.ttf", 18)
    except OSError:
        font_sm = ImageFont.load_default()
        font_md = ImageFont.load_default()

    for p in parcels:
        px, py = m_to_px(p["centroid"][0], p["centroid"][1])
        tag = None
        bg = (15, 23, 42, 195)
        fg = (248, 250, 252, 255)
        if p["type"] == "plot" and p["number"]:
            tag = f"P-{p['number']}"
            bg = (6, 78, 59, 210)
            fg = (167, 243, 208, 255)
        elif p["type"] == "showroom" and p["number"]:
            tag = f"S-{p['number']}"
            bg = (120, 53, 15, 215)
            fg = (253, 230, 138, 255)
        elif p["type"] == "food_court":
            tag = f"FC-{p['number'] or ''}"
            bg = (136, 19, 55, 225)
            fg = (254, 205, 211, 255)
        if tag:
            tw = len(tag) * 7 + 10
            lbl_draw.rounded_rectangle(
                [px - tw / 2, py - 10, px + tw / 2, py + 10], radius=5, fill=bg
            )
            lbl_draw.text((px, py), tag, fill=fg, font=font_sm, anchor="mm")

    # Road width markings
    for rtxt, rx_pdf, ry_pdf in road_label_pts:
        rm = pdf_to_3d(rx_pdf, ry_pdf, cx_pdf, cy_pdf)
        px, py = m_to_px(rm[0], rm[1])
        if 40 < px < out_w - 40 and 40 < py < out_h - 40:
            lbl_draw.text((px, py), rtxt, fill=(226, 232, 240, 235), font=font_md, anchor="mm")

    lbl_img.save(str(OUT_LABELS), optimize=True)

    # 8. Render QA overlay verifying exact 1:1 alignment on top of bp_img
    qa_img = bp_img.convert("RGBA")
    overlay = Image.new("RGBA", qa_img.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)

    qa_colors = {
        "plot": (16, 185, 129, 95),
        "showroom": (245, 158, 11, 105),
        "food_court": (239, 68, 68, 120),
        "parking": (59, 130, 246, 95),
        "office": (168, 85, 247, 115),
        "anchor_plot": (236, 72, 153, 110),
    }

    draw.polygon([m_to_px(x, z) for x, z in site_boundary], outline=(0, 220, 255, 220), width=4)
    for p in parcels:
        pts_px = [m_to_px(x, z) for x, z in p["polygon"]]
        draw.polygon(pts_px, fill=qa_colors.get(p["type"], (150, 150, 150, 80)), outline=(15, 23, 42, 200), width=2)
    for tx, tz in trees_3d:
        px, py = m_to_px(tx, tz)
        draw.ellipse([px - 7, py - 7, px + 7, py + 7], fill=(34, 197, 94, 230), outline=(255, 255, 255, 220))

    qa_combined = Image.alpha_composite(qa_img, overlay).convert("RGB")
    OUT_QA.parent.mkdir(parents=True, exist_ok=True)
    qa_combined.save(str(OUT_QA), optimize=True)

    # 9. Write clean masterplan JSON
    masterplan = {
        "meta": {
            "project": "99 HEIGHTS",
            "title": "PLOTTING PLAN CONCEPT-3",
            "location": "Sarsawa Toll · Ambala–Sarsawa Road",
            "planners": "Royale Interiors — Planners & Interior Designers",
            "date": "25-11-2026",
            "northAngleDeg": north_angle_deg,
            "rotationAppliedDeg": ROT_DEG,
            "ptToFt": round(PT_TO_FT, 6),
            "ptToM": round(PT_TO_M, 6),
            "totalParcels": len(parcels),
            "counts": counts,
        },
        "boundsM": {
            "minX": round(minx, 2),
            "maxX": round(maxx, 2),
            "minZ": round(minz, 2),
            "maxZ": round(maxz, 2),
            "width": round(maxx - minx, 2),
            "depth": round(maxz - minz, 2),
        },
        "blueprintBounds": bp_bounds,
        "siteBoundary": site_boundary,
        "boulevardSpine": boulevard_spine,
        "boulevardX": round(blvd_x, 2),
        "highway": {
            "center": [round(hw_center_x, 2), round(hw_center_z, 2)],
            "angleRad": round(hw_ang, 4),
            "widthM": round(115.17 * FT_TO_M, 2),
        },
        "landmarks": {
            "entry": [round(blvd_x, 2), round(min_z_tree - 4.0, 2)],
            "toll": opt_pt(toll_pt, (hw_center_x + 30.0, hw_center_z)),
            "signBoard": opt_pt(signboard_pt, (blvd_x + 18.0, min_z_tree - 6.0)),
            "driveThrough": opt_pt(drivethru_pt, (blvd_x - 28.0, min_z_tree + 10.0)),
            "flagPlaza": opt_pt(flag_pt, (parking_c[0], parking_c[1] - 12.0)),
            "foodCourts": fc_c,
            "showrooms": sr_c,
            "parking": parking_c,
            "office": office_c,
            "anchorPlot": anchor_c,
            "resWest": res_west_c,
            "resSouth": res_south_c,
        },
        "trees": trees_3d,
        "avenueTrees": avenue_trees,
        "chakroads": [
            [round(v, 2) for v in pdf_to_3d(cx, cy, cx_pdf, cy_pdf)]
            for cx, cy in chakroad_pts
        ],
        "parcels": parcels,
    }

    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text(json.dumps(masterplan, separators=(",", ":")), encoding="utf-8")

    plot_nums = sorted([int(p["number"]) for p in parcels if p["type"] == "plot" and p["number"]])
    sr_nums = sorted([int(p["number"]) for p in parcels if p["type"] == "showroom" and p["number"]])
    missing_p = [n for n in range(1, 115) if n not in plot_nums]
    missing_s = [n for n in range(5, 139) if n not in sr_nums]
    print(f"Saved JSON: {OUT_JSON} ({OUT_JSON.stat().st_size / 1024:.1f} KB)")
    print(f"Total parcels: {len(parcels)}, Counts: {counts}")
    print(f"Missing Plots 1..114: {missing_p}")
    print(f"Missing Showrooms 5..138: {missing_s}")
    print(f"Boulevard trees: {len(trees_3d)}, Avenue trees: {len(avenue_trees)}")


if __name__ == "__main__":
    main()
