"""Check the app's claims against the regulators' own files, from scratch.

  python3 scripts/verify.py

1. Downloads every order in scripts/sources.json again (into a temp folder,
   ignoring any cache) and checks each SHA-256 matches what the app was built from.
2. Re-reads anchor rows straight from the PDFs and checks the app's data agrees:
   - LASERC/MKTR/018/2026 (Eko Power): the Alagbon Local Osborne feeder,
     Osborne Road, 19.86 h, COMPENSATE CUSTOMERS.
   - ORDER/NERC/2026/122 (AEDC), a scan: feeder D2_M42_K6, Gwarinpa,
     18.81 h, COMPENSATE CUSTOMERS (re-OCR'd from page 11).
   - EEDC's order really repeats BEDC's feeder table (page 11 OCR text matches).
   - LASERC's 'November 2026' IE link really serves the October order.
Exits non-zero if anything disagrees.
"""
import hashlib
import json
import pathlib
import sys
import tempfile
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
PUB = ROOT / "public"
failures = []


def check(ok, what):
    print(("PASS " if ok else "FAIL ") + what)
    if not ok:
        failures.append(what)


def download(url, dest):
    req = urllib.request.Request(url, headers={"User-Agent": "wetinnercsay-verify"})
    with urllib.request.urlopen(req, timeout=120) as r:
        dest.write_bytes(r.read())
    return hashlib.sha256(dest.read_bytes()).hexdigest()


def ocr_page(pdf, pno):
    import pypdfium2 as pdfium
    import pytesseract
    img = pdfium.PdfDocument(str(pdf))[pno - 1].render(scale=300 / 72).to_pil()
    return pytesseract.image_to_string(img, config="--psm 6")


def main():
    sources = json.loads((ROOT / "scripts" / "sources.json").read_text())
    tmp = pathlib.Path(tempfile.mkdtemp(prefix="wetinnercsay-verify-"))
    files = {}
    for group in ("lagos", "nerc"):
        for src in sources[group]:
            path = tmp / f"{src['id']}.pdf"
            digest = download(src["url"], path)
            files[src["id"]] = path
            check(digest == src["sha256"], f"{src['order_no']} downloads with the pinned SHA-256 ({digest[:12]})")

    # 1. Lagos text PDF: read the row with pdfplumber.
    import pdfplumber
    lagos = json.loads((PUB / "data" / "lagos.json").read_text())
    app_row = next(r for r in lagos["feeders"] if r["order"] == "laserc-epl-2026-11"
                   and "LOCAL_OSBORNE" in r["feeder"] and r["status"] == "compensate")
    page = pdfplumber.open(files["laserc-epl-2026-11"]).pages[app_row["page"] - 1]
    found = False
    for table in page.extract_tables():
        for row in table:
            cells = " ".join((c or "").replace("\n", " ") for c in row)
            if "OSBORNE" in cells and "LOCAL" in cells and "19.86" in cells and "COMPENSATE" in cells:
                found = row[0] == str(app_row["sn"])
    check(found, f"LASERC/MKTR/018/2026 p{app_row['page']} row {app_row['sn']}: Osborne Road feeder, 19.86 h, compensate")
    check(app_row["hours"] == 19.86, "app data has 19.86 h for that row")
    check((PUB / app_row["img"]).exists(), "its row picture exists")

    # 2. AEDC scan: OCR the page again and look for the row.
    aedc = json.loads((PUB / "data" / "nerc" / "aedc.json").read_text())
    app_row = next(r for r in aedc["feeders"] if "D2_M42_K6" in r["feeder"] and r["status"] == "compensate")
    text = ocr_page(files["nerc-aedc-2026-12"], app_row["page"])
    line = next((l for l in text.splitlines() if "D2_M42_K6" in l), "")
    check("18.81" in line and "COMPENSATE" in line and "GWARINPA" in line,
          f"ORDER/NERC/2026/122 p{app_row['page']}: D2_M42_K6, Gwarinpa, 18.81 h, compensate (whole-page OCR)")
    check("1ST AVENUE" in app_row["streets"], "app data lists 1st Avenue among that feeder's streets")
    check(app_row["hours"] == 18.81, "app data has 18.81 h for that row")

    # 3. EEDC's order repeats BEDC's table.
    a = ocr_page(files["nerc-bedc-2026-12"], 11)
    b = ocr_page(files["nerc-eedc-2026-12"], 11)
    same = sum(1 for l in a.splitlines() if l.strip() and l in b.splitlines())
    check(same >= 15 and "SAPELE" in b.upper(),
          f"EEDC order page 11 repeats BEDC's page 11 ({same} identical OCR lines, mentions Sapele)")

    # 4. LASERC's "November 2026" IE order links to the October order.
    ie = next(s for s in sources["lagos"] if s["id"] == "laserc-ie-2026-10")
    if ie.get("notice_check_url"):
        digest = download(ie["notice_check_url"], tmp / "ie-november-link.pdf")
        check(digest == ie["sha256"], "LASERC's 'November 2026' IE link serves the October order (same SHA-256)")

    print(f"\n{len(failures)} failure(s)")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
