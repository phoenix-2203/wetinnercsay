"""Audit the site in a real browser.

  python3 scripts/audit_ui.py [--chrome /path/to/chrome]

Serves public/ locally (with Vercel-style clean URLs) and checks, in light
and dark mode and at phone to desktop widths:
  - every area with a real street, a street that isn't there and a vague word
  - no page errors, no 'undefined'/'NaN' on screen, no sideways scrolling
  - the money maths and the letter as a user sees them
  - script injection through the URL is shown as text, not run
  - text contrast (WCAG AA), image alt text, links and anchors
  - the theme toggle sticks after a reload
Prints findings and exits 1 if there are any.
"""
import asyncio
import functools
import http.server
import json
import pathlib
import socketserver
import sys
import threading
from urllib.parse import quote

from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PUB = ROOT / "public"
CHROME = sys.argv[sys.argv.index("--chrome") + 1] if "--chrome" in sys.argv else "/usr/bin/google-chrome"
findings = []


def flag(area, msg):
    findings.append(f"[{area}] {msg}")


HEADERS = [h for rule in json.loads((ROOT / "vercel.json").read_text()).get("headers", [])
           if rule["source"] == "/(.*)" for h in rule["headers"]]


class Clean(http.server.SimpleHTTPRequestHandler):
    """Serves like Vercel: clean URLs and the same security headers (CSP included)."""

    def end_headers(self):
        for h in HEADERS:
            self.send_header(h["key"], h["value"])
        super().end_headers()

    def translate_path(self, path):
        p = super().translate_path(path)
        if not pathlib.Path(p).exists() and pathlib.Path(p + ".html").exists():
            return p + ".html"
        return p

    def log_message(self, *a):
        pass


def serve():
    handler = functools.partial(Clean, directory=str(PUB))
    srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{srv.server_address[1]}"


def sample_streets():
    """One real street per area, taken from the data itself."""
    areas = {"lagos-ie": "laserc-ie-2026-10", "lagos-eko": "laserc-epl-2026-11", "lagos": None}
    out = {}
    lagos = json.loads((PUB / "data/lagos.json").read_text())
    for a, oid in areas.items():
        rows = [r for r in lagos["feeders"] if (oid is None or r["order"] == oid) and r["status"] == "compensate"]
        out[a] = rows[0]["streets"].split(",")[0].strip()
    for f in sorted((PUB / "data/nerc").glob("*.json")):
        d = json.loads(f.read_text())
        rows = sorted(d["feeders"], key=lambda r: r["status"] != "compensate")
        out[f.stem] = rows[0]["streets"].split(",")[0].strip() if rows else "Ogui Road"
    return out


CONTRAST_JS = """
() => {
  const lum = (c) => { const v = c.map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const rgb = (s) => (s.match(/[\\d.]+/g) || []).map(Number);
  const bgOf = (el) => { for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor);
      if (c.length >= 3 && (c[3] === undefined || c[3] > 0.5)) return c.slice(0, 3); } return [255, 255, 255]; };
  const bad = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  while (walker.nextNode()) {
    const t = walker.currentNode; const el = t.parentElement;
    if (!t.textContent.trim() || !el || seen.has(el)) continue; seen.add(el);
    const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none' || el.closest('[hidden],details:not([open]) > :not(summary)')) continue;
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
    const fg = rgb(cs.color).slice(0, 3); const bg = bgOf(el);
    const L1 = lum(fg), L2 = lum(bg); const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    const size = parseFloat(cs.fontSize); const bold = parseInt(cs.fontWeight) >= 700;
    const large = size >= 24 || (bold && size >= 18.66) || /Anton/.test(cs.fontFamily) && size >= 18.66;
    if (ratio < (large ? 3 : 4.5)) bad.push(`${ratio.toFixed(2)} "${t.textContent.trim().slice(0, 40)}"`);
  }
  return bad;
}
"""


async def page_checks(pg, label, width):
    # Row pictures load lazily: scroll through the page so they all load.
    await pg.evaluate("""async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) {
        window.scrollTo(0, y); await new Promise(r => setTimeout(r, 40)); } window.scrollTo(0, 0); }""")
    await pg.wait_for_timeout(400)
    sw = await pg.evaluate("document.documentElement.scrollWidth")
    if sw > width + 1:
        flag("layout", f"{label}: page is {sw}px wide at {width}px (sideways scroll)")
    txt = await pg.evaluate("document.body.innerText")
    for bad in ("undefined", "NaN", "[object Object]", "null h"):
        if bad in txt:
            flag("text", f"{label}: '{bad}' shown on screen")
    imgs = await pg.evaluate("""[...document.images].filter(i => i.getBoundingClientRect().width > 0)
        .map(i => ({src: i.getAttribute('src'), alt: i.getAttribute('alt'), ok: i.complete && i.naturalWidth > 0,
                    hidden: !!i.closest('[aria-hidden=true]')}))""")
    for i in imgs:
        if i["alt"] is None and not i["hidden"]:
            flag("a11y", f"{label}: image without alt {i['src']}")
        if not i["ok"]:
            flag("images", f"{label}: image failed to load {i['src']}")


async def main():
    srv, base = serve()
    streets = sample_streets()
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])

        async def open_page(url, width=390, scheme="light"):
            ctx = await b.new_context(viewport={"width": width, "height": 900}, color_scheme=scheme)
            pg = await ctx.new_page()
            errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
            await pg.goto(url)
            await pg.wait_for_timeout(700)
            return ctx, pg, errs

        # 1. every area: a real street, a miss and a vague word
        for area, street in streets.items():
            for q, kind in ((street, "real"), ("Zzyzx Close", "miss"), ("Road", "vague")):
                url = f"{base}/app?area={area}&q={quote(q)}"
                ctx, pg, errs = await open_page(url)
                await pg.wait_for_selector("#answer .panel", timeout=8000)
                label = f"/app {area} '{q}'"
                await page_checks(pg, label, 390)
                if errs:
                    flag("errors", f"{label}: {errs[:2]}")
                hits = await pg.locator(".hit").count()
                if kind == "real" and area != "eedc" and hits == 0:
                    flag("search", f"{label}: a street from this area's own order found nothing")
                if kind != "real" and hits:
                    flag("search", f"{label}: {hits} cards for a {kind} query")
                if area == "eedc" and not await pg.locator(".note.warn").count():
                    flag("eedc", "Enugu notice missing")
                await ctx.close()

        # 2. sizes and themes, landing and app
        for path in ("/", "/app?area=lagos-eko&q=Osborne%20Road", "/app", "/meter?meter=43901234567"):
            for width in (320, 390, 768, 1280):
                for scheme in ("light", "dark"):
                    ctx, pg, errs = await open_page(base + path, width, scheme)
                    label = f"{path} {width}px {scheme}"
                    await page_checks(pg, label, width)
                    if errs:
                        flag("errors", f"{label}: {errs[:2]}")
                    if width in (390, 1280):
                        for c in (await pg.evaluate(CONTRAST_JS))[:3]:
                            flag("contrast", f"{label}: {c}")
                    await ctx.close()

        # 3. money and letter as a user sees them
        ctx, pg, errs = await open_page(base + "/app")
        await pg.select_option("#area", "lagos-eko")
        await pg.fill("#street", "Osborne Road")
        await pg.click("summary")
        await pg.select_option("#band", "A")
        await pg.fill("#amount", "10000")
        await pg.fill("#units", "30")
        await pg.press("#street", "Enter")
        await pg.wait_for_selector("#letterText", timeout=8000)
        body = await pg.evaluate("document.body.innerText")
        for want in ("44.4 kWh", "₦3,243.63"):
            if want not in body:
                flag("money", f"expected '{want}' on screen")
        en = await pg.input_value("#letterText")
        await pg.click("button[data-lang=pcm]")
        pcm = await pg.input_value("#letterText")
        if en == pcm or "Abeg" not in pcm:
            flag("letter", "Pidgin tab does not switch the letter")
        if "3,243.63" not in en:
            flag("letter", "letter does not carry the shortfall")
        uses = pg.locator("button[data-use]")
        if await uses.count() > 1:
            await uses.nth(1).click()
            await pg.wait_for_timeout(200)
            if await pg.input_value("#letterText") == pcm:
                flag("letter", "'Use this feeder' does not change the letter")
        await ctx.close()

        # 4. script injection through the URL
        evil = "<img src=x onerror=window.__pwned=1>"
        ctx, pg, errs = await open_page(f"{base}/app?area=lagos&q={quote(evil)}")
        await pg.wait_for_timeout(500)
        if await pg.evaluate("window.__pwned === 1"):
            flag("security", "query in the URL ran as HTML")
        await ctx.close()
        ctx, pg, errs = await open_page(f"{base}/app?area=nonsense&q=x")
        if errs:
            flag("errors", f"unknown area in URL: {errs[:1]}")
        await ctx.close()

        # 5. landing: links, anchors, the search form
        ctx, pg, errs = await open_page(base + "/", 1280)
        links = await pg.evaluate("[...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href'))")
        for h in set(links):
            if h.startswith("#"):
                if not await pg.locator(h).count():
                    flag("links", f"landing anchor {h} has no target")
            elif not h.startswith("http"):
                r = await pg.request.get(f"{base}/{h.lstrip('./')}")
                if r.status != 200:
                    flag("links", f"landing link {h} returns {r.status}")
        await pg.select_option("#area", "aedc")
        await pg.fill("input[name=q]", "1st Avenue")
        await pg.press("input[name=q]", "Enter")
        await pg.wait_for_selector(".hit", timeout=8000)
        if "/app" not in pg.url:
            flag("landing", "search form did not open /app")
        await ctx.close()

        # 6. the meter page: a known code, an unknown meter, and the estimate
        ctx, pg, errs = await open_page(base + "/meter")
        await pg.fill("#meterNo", "45123456789")
        await pg.click("#codeForm button")
        await pg.wait_for_selector(".lcd", timeout=5000)
        if (await pg.inner_text(".lcd")).strip() != "009 ↩":
            flag("meter", "45… meter should show balance code 009 ↩")
        await pg.fill("#meterNo", "77712345678")
        await pg.click("#codeForm button")
        await pg.wait_for_timeout(300)
        if await pg.locator(".lcd").count():
            flag("meter", "unknown meter still shows a code")
        for d, ty, k in (("2026-12-01", "reading", "50"), ("2026-12-05", "token", "44.4"), ("2026-12-11", "reading", "60.4")):
            await pg.fill("#logDate", d)
            await pg.select_option("#logType", ty)
            await pg.fill("#logKwh", k)
            await pg.click("#logForm button[type=submit]")
        body = await pg.evaluate("document.body.innerText")
        if "3.4" not in body:
            flag("meter", "estimate should show 3.4 kWh a day")
        await pg.reload()
        await pg.wait_for_timeout(300)
        if await pg.locator("table.log tbody tr").count() != 3:
            flag("meter", "log not kept after reload")
        await pg.click("#clearLog")
        if await pg.locator("table.log tbody tr").count():
            flag("meter", "'Clear all' left entries")
        if errs:
            flag("errors", f"/meter: {errs[:2]}")
        await ctx.close()

        # 7. theme toggle sticks
        ctx, pg, errs = await open_page(base + "/", 1280, "light")
        await pg.click("#theme")
        await pg.reload()
        await pg.wait_for_timeout(300)
        if await pg.evaluate("document.documentElement.dataset.theme") != "dark":
            flag("theme", "dark choice not kept after reload")
        await ctx.close()
        await b.close()
    srv.shutdown()

    uniq = list(dict.fromkeys(findings))
    findings[:] = uniq
    if findings:
        print(f"{len(findings)} finding(s):\n")
        for f in findings:
            print(f"- {f}")
        sys.exit(1)
    print("No findings in the browser audit.")


if __name__ == "__main__":
    asyncio.run(main())
