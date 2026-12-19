"""Build public/data/nerc.json and row images from NERC's monthly tariff orders.

NERC publishes these orders as scanned PDFs, so there is no text to read.
For each page we:
  1. render it at 300 dpi,
  2. find the table's ruled lines with OpenCV (long horizontal and vertical
     strokes), which gives every row and column boundary,
  3. read the header cells to learn which column is which,
  4. OCR the page once with tesseract and drop each word into the cell its
     centre falls in,
  5. save a picture of each row (header strip on top), cut from the scan.

Usage: python3 scripts/build_nerc.py [ID ...]   (default: every NERC source)
"""
import json
import pathlib
import re
import shutil
import sys
from concurrent.futures import ProcessPoolExecutor

import cv2
import numpy as np
import pypdfium2 as pdfium
import pytesseract
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
CACHE = ROOT / ".cache" / "sources"
OUT_DIR = ROOT / "public" / "data" / "nerc"
DPI = 300
IMG_SCALE = 110 / DPI

COLUMNS = [
    ("sn", ["S/N", "SN", "S/NO"]),
    ("min_hours", ["MIN. SUPPLY", "MIN SUPPLY", "MINIMUM", "DURATION"]),
    ("streets", ["STREETS", "POPULAR", "AREAS"]),
    ("hours", ["AVAILABILITY", "PERFORMANCE", "AVERAGE", "1ST", "21ST"]),
    ("band", ["BAND"]),
    ("location", ["LOCATION", "DESCRIPTION"]),
    ("feeder", ["FEEDER"]),
    ("remark", ["COMMENT", "REMARK"]),
    ("region", ["REGION", "BUSINESS", "STATE"]),
]


def clean(s):
    s = re.sub(r"(?<=[A-Za-z])\](?=[A-Za-z])", "J", s or "")  # OCR reads J as ]
    s = re.sub(r"[\[\]{}|]", " ", s)
    return re.sub(r"\s+", " ", s).strip(" |_.,;:")


def header_key(text):
    t = clean(text).upper()
    for key, words in COLUMNS:
        if any(w in t for w in words):
            return key
    return None


def line_positions(mask, axis, min_frac):
    """Centres of runs of rows (axis=1) or columns (axis=0) that are mostly ink."""
    counts = mask.sum(axis=axis) / 255
    size = mask.shape[axis]
    hits = np.where(counts > size * min_frac)[0]
    out = []
    for i in hits:
        if out and i - out[-1][-1] <= 3:
            out[-1].append(i)
        else:
            out.append([i])
    return [int(np.mean(g)) for g in out]


def find_tables(gray):
    """Return [(ys, xs)] for each ruled table on the page, top to bottom."""
    h, w = gray.shape
    ink = cv2.adaptiveThreshold(gray, 255, cv2.ADAPTIVE_THRESH_MEAN_C,
                                cv2.THRESH_BINARY_INV, 25, 15)
    horiz = cv2.morphologyEx(ink, cv2.MORPH_OPEN,
                             cv2.getStructuringElement(cv2.MORPH_RECT, (w // 8, 1)))
    vert = cv2.morphologyEx(ink, cv2.MORPH_OPEN,
                            cv2.getStructuringElement(cv2.MORPH_RECT, (1, 25)))
    grid = cv2.dilate(horiz | vert, np.ones((5, 5), np.uint8))
    n, _, stats, _ = cv2.connectedComponentsWithStats(grid)
    tables = []
    for i in range(1, n):
        x, y, bw, bh, _ = stats[i]
        if bw < w * 0.4 or bh < 40:
            continue
        ys = [y + v for v in line_positions(horiz[y:y + bh, x:x + bw], 1, 0.5)]
        xs = [x + v for v in line_positions(vert[y:y + bh, x:x + bw], 0, 0.5)]
        if len(ys) >= 2 and len(xs) >= 4:
            tables.append((ys, xs, horiz))
    tables.sort(key=lambda t: t[0][0])
    return tables


def ocr_column(gray, horiz, x0, x1, y0, y1):
    """OCR one column strip; returns [(centre_y, top, left, word)]."""
    strip = gray[y0:y1, x0:x1].copy()
    strip[horiz[y0:y1, x0:x1] > 0] = 255
    img = Image.fromarray(cv2.copyMakeBorder(strip, 10, 10, 10, 10, cv2.BORDER_CONSTANT, value=255))
    d = pytesseract.image_to_data(img, config="--psm 6", output_type=pytesseract.Output.DICT)
    out = []
    for i, t in enumerate(d["text"]):
        t = t.strip()
        if not t or float(d["conf"][i]) < 10:
            continue
        top = d["top"][i] - 10 + y0
        out.append((top + d["height"][i] / 2, top, d["left"][i], t))
    return out


def cell_of(v, edges):
    for i in range(len(edges) - 1):
        if edges[i] <= v < edges[i + 1]:
            return i
    return None


def join_words(ws):
    ws.sort(key=lambda w: (round(w[1] / 25), w[2]))
    return clean(" ".join(w[3] for w in ws))


def read_table(gray, ys, xs, horiz):
    cells = {}
    for c in range(len(xs) - 1):
        for cy, top, left, t in ocr_column(gray, horiz, xs[c] + 4, xs[c + 1] - 3, ys[0], ys[-1]):
            r = cell_of(cy, ys)
            if r is not None:
                cells.setdefault((r, c), []).append((cy, top, left, t))
    return {k: join_words(v) for k, v in cells.items()}


def header_of(text, ncols):
    keys = {}
    for c in range(ncols):
        k = header_key(text.get((0, c), ""))
        if k and k not in keys.values():
            keys[c] = k
    return keys if {"sn", "feeder"} <= set(keys.values()) else None


def read_page(pdf_path, pno, carry=None):
    pdf = pdfium.PdfDocument(str(pdf_path))
    pil = pdf[pno].render(scale=DPI / 72).to_pil().convert("L")
    gray = np.array(pil)
    out = []
    for ys, xs, horiz in find_tables(gray):
        text = read_table(gray, ys, xs, horiz)
        keys = header_of(text, len(xs) - 1)
        if keys:
            first, header_y = 1, (ys[0], ys[1])
            measured = next((text.get((0, c), "") for c, k in keys.items() if k == "hours"), "")
            carry = {"keys": keys, "ncols": len(xs) - 1, "header": None, "measured": measured}
        elif carry and carry["ncols"] == len(xs) - 1:
            keys, first, header_y, measured = carry["keys"], 0, None, carry["measured"]
        else:
            continue
        rows = []
        for r in range(first, len(ys) - 1):
            rec = {k: text.get((r, c), "") for c, k in keys.items()}
            raw = rec.get("sn", "")
            for a, b in (("l", "1"), ("I", "1"), ("|", "1"), (")", "1"), ("]", "1"), ("O", "0"), ("o", "0"), ("S", "5")):
                raw = raw.replace(a, b)
            sn = re.sub(r"\D", "", raw)
            # Some feeders have short names ("GSM"), so only drop rows with no name at all.
            if len(re.sub(r"[^A-Za-z0-9]", "", rec.get("feeder", ""))) < 2:
                continue
            rec["sn"] = sn
            rec["_y"] = (ys[r], ys[r + 1])
            rows.append(rec)
        # Fill a missing or garbled S/N from its neighbours (rows run in order).
        for i, rec in enumerate(rows):
            if not rec["sn"]:
                if i and rows[i - 1]["sn"]:
                    rec["sn"] = str(int(rows[i - 1]["sn"]) + 1)
        for i in range(len(rows) - 2, -1, -1):
            if not rows[i]["sn"] and rows[i + 1]["sn"]:
                rows[i]["sn"] = str(int(rows[i + 1]["sn"]) - 1)
        rows = [r for r in rows if r["sn"]]
        # OCR sometimes drops a digit ("11" read as "1"). If a row's S/N breaks
        # the run but its neighbours agree on what it should be, use that.
        for i in range(1, len(rows) - 1):
            prev, nxt = int(rows[i - 1]["sn"]), int(rows[i + 1]["sn"])
            if nxt == prev + 2 and int(rows[i]["sn"]) != prev + 1:
                rows[i]["sn"] = str(prev + 1)
        # First and last rows only have one neighbour: trust it when the two
        # next rows agree with each other (n, n+1) and this row breaks the run.
        if len(rows) >= 3:
            a, b = int(rows[1]["sn"]), int(rows[2]["sn"])
            if b == a + 1 and int(rows[0]["sn"]) != a - 1 and a > 1:
                rows[0]["sn"] = str(a - 1)
            y, z = int(rows[-3]["sn"]), int(rows[-2]["sn"])
            if z == y + 1 and int(rows[-1]["sn"]) != z + 1:
                rows[-1]["sn"] = str(z + 1)
        out.append({"page": pno + 1, "keys": sorted(set(keys.values())), "measured": measured,
                    "header_y": header_y, "x": (xs[0], xs[-1]), "rows": rows, "_carry": carry})
    return out, carry


def save_row_images(pil, page, order_id, section_of, header_img):
    x0, x1 = page["x"][0] - 4, page["x"][1] + 4
    if page["header_y"]:
        header_img = pil.crop((x0, page["header_y"][0] - 4, x1, page["header_y"][1] + 2))
    out = []
    for rec in page["rows"]:
        body = pil.crop((x0, rec["_y"][0] - 2, x1, rec["_y"][1] + 4))
        head = header_img if header_img is not None and header_img.width == body.width else None
        hh = head.height if head is not None else 0
        img = Image.new("L", (body.width, hh + body.height), 255)
        if head is not None:
            img.paste(head, (0, 0))
        img.paste(body, (0, hh))
        img = img.resize((int(img.width * IMG_SCALE * 1.25), int(img.height * IMG_SCALE * 1.25)),
                         Image.LANCZOS)
        stem = f"{section_of(rec)}-{rec['sn']}-p{page['page']}"
        while stem in page.setdefault("_seen", set()) or (ROOT / "public" / f"rows/{order_id}/{stem}.webp").exists():
            stem += "x"
        page["_seen"].add(stem)
        rec["_stem"] = stem
        rel = f"rows/{order_id}/{stem}.webp"
        (ROOT / "public" / rel).parent.mkdir(parents=True, exist_ok=True)
        img.save(ROOT / "public" / rel, "WEBP", quality=60, method=6)
        out.append(rel)
    return out, header_img


def classify(rec):
    remark = rec.get("remark", "").upper()
    if "COMPENS" in remark:
        return "compensate"
    if "UPGRADE" in remark or "APPROVED FOR BAND" in remark:
        return "upgrade"
    if "DOWNGRADE" in remark or "MIGRAT" in remark:
        return "downgrade"
    return "list" if "remark" not in rec else ("other" if remark else "list")


def to_hours(s):
    m = re.search(r"\d{1,2}(?:\.\d+)?", s or "")
    if not m:
        return None
    v = float(m.group())
    return v if 0 <= v <= 24 else None


# NERC's service bands: minimum average hours of supply a day.
BAND_BY_HOURS = {20.0: "A", 16.0: "B", 12.0: "C", 8.0: "D", 4.0: "E"}


def band_of(s):
    m = re.search(r"\b([A-E])\b", (s or "").upper())
    return m.group(1) if m else ""


def build_order(src):
    path = CACHE / f"{src['id']}.pdf"
    pdf = pdfium.PdfDocument(str(path))
    feeders, measured, carry, header_img = [], "", None, None
    for pno in range(len(pdf)):
        pages, carry = read_page(path, pno, carry)
        if not pages:
            continue
        pil = pdf[pno].render(scale=DPI / 72).to_pil().convert("L")
        for page in pages:
            has_remark = "remark" in page["keys"]
            if has_remark and page["measured"] and not measured:
                measured = page["measured"]

            def section_of(rec, has_remark=has_remark):
                st = classify(rec) if has_remark else "list"
                return {"compensate": "comp"}.get(st, st)

            imgs, header_img = save_row_images(pil, page, src["id"], section_of, header_img)
            for rec, rel in zip(page["rows"], imgs):
                status = classify(rec) if has_remark else "list"
                feeders.append({
                    "id": f"{src['id']}-{rec['_stem']}",
                    "order": src["id"],
                    "section": section_of(rec),
                    "sn": int(rec["sn"]),
                    "feeder": clean(rec.get("feeder", "")),
                    "location": clean(rec.get("location", "")),
                    "region": clean(rec.get("region", "")),
                    "streets": clean(rec.get("streets", "")),
                    "band": band_of(rec.get("band", "")) or BAND_BY_HOURS.get(to_hours(rec.get("min_hours")), ""),
                    "hours_text": clean(rec.get("hours", "")),
                    "hours": to_hours(rec.get("hours")),
                    "min_hours": to_hours(rec.get("min_hours")),
                    "min_from_band": False,
                    "remark": clean(rec.get("remark", "")),
                    "status": status,
                    "page": page["page"],
                    "img": rel,
                    "ocr": True,
                })
    order = {k: src[k] for k in ("id", "regulator", "disco", "disco_short", "title",
                                  "order_no", "effective", "states", "url", "sha256")}
    order["measured"] = clean(measured)
    order["pages"] = len(pdf)
    return order, feeders


def finish(rows):
    """Fill a list row's minimum hours from its band when OCR could not read
    the digit (Band E's lone "4" is often missed). Marked min_from_band."""
    for r in rows:
        if r["section"] == "list" and r["min_hours"] is None and r["band"] in BAND_BY_HOURS.values():
            r["min_hours"] = {v: k for k, v in BAND_BY_HOURS.items()}[r["band"]]
            r["min_from_band"] = True
    return rows


def run(src):
    order, rows = build_order(src)
    rows = finish(rows)
    if src.get("known_issue"):
        # The order's tables are not this DisCo's; keep the order, drop its rows.
        order["known_issue"] = src["known_issue"]
        order["rows_dropped"] = len(rows)
        shutil.rmtree(ROOT / "public" / "rows" / src["id"], ignore_errors=True)
        rows = []
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    (OUT_DIR / f"{src['disco_short'].lower()}.json").write_text(
        json.dumps({"orders": [order], "feeders": rows}, ensure_ascii=False, separators=(",", ":")))
    counts = {}
    for r in rows:
        counts[r["status"]] = counts.get(r["status"], 0) + 1
    return src["id"], counts


def main():
    sources = json.loads((ROOT / "scripts" / "sources.json").read_text())["nerc"]
    wanted = set(sys.argv[1:])
    todo = [s for s in sources if not wanted or s["disco_short"] in wanted or s["id"] in wanted]
    with ProcessPoolExecutor(max_workers=2) as ex:
        for sid, counts in ex.map(run, todo):
            print(sid, counts)


if __name__ == "__main__":
    main()
