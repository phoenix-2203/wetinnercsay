"""Download every order listed in scripts/sources.json into .cache/sources/.

Usage: python3 scripts/fetch_sources.py [--pin]

Each file is checked against the sha256 recorded in sources.json. With --pin,
missing hashes are filled in from the downloaded files (use once, then commit).
"""
import hashlib
import json
import pathlib
import sys
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
SOURCES = ROOT / "scripts" / "sources.json"
CACHE = ROOT / ".cache" / "sources"


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 16), b""):
            h.update(chunk)
    return h.hexdigest()


def fetch(src):
    dest = CACHE / f"{src['id']}.pdf"
    if not dest.exists():
        req = urllib.request.Request(src["url"], headers={"User-Agent": "wetinnercsay-build"})
        with urllib.request.urlopen(req, timeout=120) as r:
            dest.write_bytes(r.read())
    return dest


def main():
    pin = "--pin" in sys.argv
    CACHE.mkdir(parents=True, exist_ok=True)
    data = json.loads(SOURCES.read_text())
    bad = 0
    for group, items in data.items():
        if group.startswith("_"):
            continue
        for src in items:
            path = fetch(src)
            digest = sha256(path)
            if src.get("sha256") is None and pin:
                src["sha256"] = digest
                status = "pinned"
            elif src.get("sha256") == digest:
                status = "ok"
            else:
                status = "HASH MISMATCH" if src.get("sha256") else "unpinned"
                bad += src.get("sha256") is not None
            print(f"{status:14} {src['id']}  {digest[:12]}")
    if pin:
        SOURCES.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
