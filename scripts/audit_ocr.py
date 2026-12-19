"""Second, independent read of the numbers that matter in NERC's scans.

  python3 scripts/audit_ocr.py

For every 'compensate' row read from a NERC scan, re-render its page at
400 dpi, find the same table, and OCR the S/N and hours cells one at a time
(digits only). Any row whose hours disagree with the app's data is printed
with both readings, so a person can settle it from the row picture.
"""
import json
import pathlib
import re
import sys

import numpy as np
import pypdfium2 as pdfium
import pytesseract
from PIL import Image

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import build_nerc as b  # noqa: E402

ROOT = b.ROOT
DPI = 400


def cell(gray, horiz, x0, x1, y0, y1, whitelist=None, psm=7):
    strip = gray[y0 + 3:y1 - 2, x0 + 4:x1 - 3].copy()
    strip[horiz[y0 + 3:y1 - 2, x0 + 4:x1 - 3] > 0] = 255
    img = Image.fromarray(np.pad(strip, 20, constant_values=255))
    wl = f" -c tessedit_char_whitelist={whitelist}" if whitelist else ""
    out = pytesseract.image_to_string(img, config=f"--psm {psm}{wl}").strip()
    if not out and psm == 7:  # a lone digit reads better as a single character
        out = pytesseract.image_to_string(img, config=f"--psm 10{wl}").strip()
    return out


def main():
    disagree, checked = [], 0
    for f in sorted((ROOT / "public/data/nerc").glob("*.json")):
        d = json.loads(f.read_text())
        rows = [r for r in d["feeders"] if r["status"] == "compensate" and r["hours"] is not None]
        if not rows:
            continue
        oid = d["orders"][0]["id"]
        pdf = pdfium.PdfDocument(str(b.CACHE / f"{oid}.pdf"))
        for page in sorted({r["page"] for r in rows}):
            gray = np.array(pdf[page - 1].render(scale=DPI / 72).to_pil().convert("L"))
            want = [r for r in rows if r["page"] == page]
            for ys, xs, horiz in b.find_tables(gray):
                text = b.read_table(gray, ys, xs, horiz)
                keys = b.header_of(text, len(xs) - 1)
                if not keys or "remark" not in keys.values():
                    continue
                c_sn = next(c for c, k in keys.items() if k == "sn")
                c_h = next((c for c, k in keys.items() if k == "hours"), None)
                c_f = next(c for c, k in keys.items() if k == "feeder")
                if c_h is None:
                    continue
                for r in range(1, len(ys) - 1):
                    sn = re.sub(r"\D", "", cell(gray, horiz, xs[c_sn], xs[c_sn + 1], ys[r], ys[r + 1], "0123456789"))
                    name = set(re.findall(r"[A-Z0-9]{3,}", cell(gray, horiz, xs[c_f], xs[c_f + 1], ys[r], ys[r + 1]).upper()))
                    # Same S/N and at least one shared word in the feeder name:
                    # a page can hold two tables that both start at 1.
                    match = [w for w in want if sn and w["sn"] == int(sn)
                             and name & set(re.findall(r"[A-Z0-9]{3,}", w["feeder"].upper()))]
                    if not match:
                        # S/N unreadable (a lone 4 or 6 often is): fall back to a
                        # feeder name that matches exactly one row on this page.
                        by_name = [w for w in want if name and len(name & set(re.findall(r"[A-Z0-9]{3,}", w["feeder"].upper()))) >= max(1, min(2, len(name)))]
                        if len(by_name) != 1:
                            continue
                        match = by_name
                    h = cell(gray, horiz, xs[c_h], xs[c_h + 1], ys[r], ys[r + 1], "0123456789.")
                    row = match[0]
                    want.remove(row)
                    checked += 1
                    try:
                        second = float(h)
                    except ValueError:
                        second = None
                    if second is None or abs(second - row["hours"]) > 0.005:
                        disagree.append(f"{row['id']}: app {row['hours']} / second read '{h}'  ({row['img']})")
            for row in want:
                disagree.append(f"{row['id']}: second read could not find S/N {row['sn']} on page {page}")
    print(f"Second read of {checked} 'compensate' hours figures.")
    for d_ in disagree:
        print(" -", d_)
    sys.exit(1 if disagree else 0)


if __name__ == "__main__":
    main()
