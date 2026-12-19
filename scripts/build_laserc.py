"""Build public/data/lagos.json and the row images from the LASERC orders.

LASERC tariff orders are text PDFs with ruled tables, so the rows come out
of pdfplumber directly. For every row we also save a picture of that exact
row (with the table's header strip on top), cut from the order itself.

Usage: python3 scripts/fetch_sources.py && python3 scripts/build_laserc.py
"""
import json
import pathlib
import re

import pdfplumber
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
CACHE = ROOT / ".cache" / "sources"
OUT = ROOT / "public" / "data" / "lagos.json"
ROWS = ROOT / "public" / "rows"
DPI = 110

COLUMNS = [  # (key, header keywords) — first match wins
    ("sn", ["S/N"]),
    ("min_hours", ["MIN. SUPPLY", "MIN SUPPLY"]),
    ("streets", ["STREETS", "POPULAR AREAS"]),
    ("hours", ["PERFORMANCE", "AVAILABILITY", "AVAILABILIT"]),
    ("band", ["BAND"]),
    ("location", ["LOCATION"]),
    ("feeder", ["FEEDER"]),
    ("remark", ["REMARK", "COMMENT"]),
]


def clean(s):
    return re.sub(r"\s+", " ", (s or "").replace("\n", " ")).strip()


def header_key(text):
    t = clean(text).upper()
    for key, words in COLUMNS:
        if any(w in t for w in words):
            return key
    return None


def cell_text(page, bbox):
    return clean(page.crop(bbox).extract_text())


def parse_table(page, table):
    rows = table.rows
    if len(rows) < 2:
        return None
    keys = {header_key(cell_text(page, b)) for b in rows[0].cells if b}
    if not {"sn", "feeder", "band"} <= keys:
        return None
    if "remark" in keys:
        kind = "flagged"
    elif "min_hours" in keys:
        kind = "list"
    else:
        return None
    measured = ""
    for bbox in rows[0].cells:
        if bbox and header_key(cell_text(page, bbox)) == "hours":
            measured = cell_text(page, bbox)
    # Values come from pdfplumber's own cell text (it copes with rows whose
    # dividing line is missing); positions come from the row boxes.
    index = {}
    for i, bbox in enumerate(rows[0].cells):
        if bbox is not None:
            key = header_key(cell_text(page, bbox))
            if key and key not in index.values():
                index[i] = key
    out = []
    for row, values in zip(rows[1:], table.extract()[1:]):
        rec = {}
        for i, key in index.items():
            if i < len(values) and values[i]:
                rec[key] = clean(values[i])
        if not rec.get("sn", "").isdigit() or not rec.get("feeder"):
            continue
        rec["_bbox"] = row.bbox
        out.append(rec)
    return {"kind": kind, "measured": measured, "header_bbox": rows[0].bbox, "rows": out}


def crop(img, bbox, page_w):
    scale = img.width / page_w
    x0, top, x1, bottom = bbox
    pad = 2
    return img.crop((int((x0 - pad) * scale), int((top - pad) * scale),
                     int((x1 + pad) * scale), int((bottom + pad) * scale)))


def row_image(img, page, header_bbox, row_bbox, dest):
    head = crop(img, header_bbox, page.width)
    body = crop(img, row_bbox, page.width)
    w = max(head.width, body.width)
    out = Image.new("RGB", (w, head.height + body.height), "white")
    out.paste(head, (0, 0))
    out.paste(body, (0, head.height))
    dest.parent.mkdir(parents=True, exist_ok=True)
    out.save(dest, "WEBP", quality=62, method=6)


def classify(rec):
    remark = rec.get("remark", "").upper()
    if "COMPENSATE" in remark:
        return "compensate"
    if "APPROVED FOR BAND" in remark or "UPGRADE" in remark:
        return "upgrade"
    if "DOWNGRADE" in remark or "MIGRATE" in remark:
        return "downgrade"
    return "list" if not remark else "other"


def to_hours(s):
    try:
        return float(s)
    except (TypeError, ValueError):
        return None


def build_order(src):
    pdf = pdfplumber.open(CACHE / f"{src['id']}.pdf")
    feeders = []
    measured = ""
    for pno, page in enumerate(pdf.pages, start=1):
        parsed = [p for p in (parse_table(page, t) for t in page.find_tables()) if p]
        if not parsed:
            continue
        img = page.to_image(resolution=DPI).original.convert("RGB")
        for tab in parsed:
            if tab["kind"] == "flagged" and tab["measured"]:
                measured = tab["measured"]
            for rec in tab["rows"]:
                status = classify(rec) if tab["kind"] == "flagged" else "list"
                section = {"compensate": "comp", "list": "list"}.get(status, status)
                rid = f"{src['id']}-{section}-{rec['sn']}"
                rel = f"rows/{src['id']}/{section}-{rec['sn']}.webp"
                row_image(img, page, tab["header_bbox"], rec["_bbox"], ROOT / "public" / rel)
                feeders.append({
                    "id": rid,
                    "order": src["id"],
                    "section": section,
                    "sn": int(rec["sn"]),
                    "feeder": rec["feeder"],
                    "location": rec.get("location", ""),
                    "streets": rec.get("streets", ""),
                    "band": rec.get("band", ""),
                    "hours_text": rec.get("hours", ""),
                    "hours": to_hours(rec.get("hours")),
                    "min_hours": to_hours(rec.get("min_hours")),
                    "remark": rec.get("remark", ""),
                    "status": status,
                    "page": pno,
                    "img": rel,
                })
    order = {k: src[k] for k in ("id", "regulator", "disco", "disco_short", "title",
                                  "order_no", "effective", "url", "sha256")}
    order["measured"] = clean(measured)
    order["pages"] = len(pdf.pages)
    if src.get("notice"):
        order["notice"] = src["notice"]
    return order, feeders


def main():
    sources = json.loads((ROOT / "scripts" / "sources.json").read_text())["lagos"]
    orders, feeders = [], []
    for src in sources:
        order, rows = build_order(src)
        orders.append(order)
        feeders.extend(rows)
        counts = {}
        for r in rows:
            counts[r["status"]] = counts.get(r["status"], 0) + 1
        print(src["id"], counts)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({"orders": orders, "feeders": feeders},
                              ensure_ascii=False, separators=(",", ":")))
    print("wrote", OUT.relative_to(ROOT), len(feeders), "rows")


if __name__ == "__main__":
    main()
