# WetinNERCSay

**Type your street and see what Nigeria's electricity regulators' own orders say about your power supply: your feeder, your band, the hours it promised and delivered, and whether the order says customers should be compensated. Every answer shows the row from the official order it came from.**

"Wetin NERC say?" is Pidgin for "what does NERC say?".

[![WetinNERCSay landing page: "Light no dey? Wetin NERC say?" with a street search, and 232 feeders marked compensate customers, showing the Osborne Road row from LASERC's November 2026 order](docs/screens/landing.png)](https://wetinnercsay.vercel.app/)

| | |
|---|---|
| **Try it** | **[wetinnercsay.vercel.app](https://wetinnercsay.vercel.app/app?area=lagos-eko&q=Osborne%20Road)**, no sign-up · or run it locally (see [Run it](#run-it)) |
| **Data** | 11 regulator orders, 2,832 feeder rows, 232 marked "compensate customers", each with a picture of its row |
| **Check it** | `npm test` (28 tests) · `npm run verify` re-downloads every order and re-reads anchor rows from the PDFs |
| **Built for** | Zura Hack Beta Edition, December 2026 · Social impact track |
| **Builder** | ph0enix ([@phoenix-2203](https://github.com/phoenix-2203)) |

Jump to: [The problem](#the-problem) · [One search, start to finish](#one-search-start-to-finish) · [What it covers](#what-it-covers) · [What makes it different](#what-makes-it-different) · [How the data is read](#how-the-data-is-read) · [Limits](#limits) · [Run it](#run-it) · [Credits](#credits)

## The problem

Every month NERC, and LASERC in Lagos, publish an order that checks each electricity feeder against its band. A Band A feeder must average 20 hours of supply a day. Feeders that fall short are listed by name, with the streets they serve, the hours they actually delivered, and a remark such as **COMPENSATE CUSTOMERS**.

That is exactly what a customer needs to complain, but almost nobody sees it:

- The orders are PDFs on regulator websites. NERC's are **scanned images**, so the text can't even be searched.
- A customer knows their street, not their feeder's code (`132KV GIS DAWAKI TS_33KV FDR D2_M42_K6`).
- Without the order's row in hand, a complaint is the customer's word against the DisCo's.

## One search, start to finish

```mermaid
sequenceDiagram
    actor You
    participant App as WetinNERCSay (in your browser)
    participant Data as Rows read from the orders
    You->>App: Area: Abuja (AEDC). Street: "1st Avenue"
    App->>Data: Whole-word match, only in AEDC's order
    Data-->>App: D2_M42_K6, Gwarinpa, 18.81 h, COMPENSATE CUSTOMERS (ORDER/NERC/2026/122, p11, row 1)
    App-->>You: Answer card + the row as printed + link to page 11
    You->>App: Optional: Band A, paid ₦10,000, got 30 kWh
    App-->>You: Should buy 44.4 kWh · ₦3,243.63 not turned into units
    App-->>You: Complaint to AEDC in English or Pidgin, with order, page and row
```

What you get back, always in this order:

1. **Feeders that mention your street** in your own DisCo's order, compensation rows first. Each card shows the band, the hours promised and delivered, the order's remark, and **a picture of the row cut from the order**, with the order number, page, row, effective date and a link to that page of the PDF.
2. **What your money should buy** at each band, using your DisCo's rates plus 7.5% VAT. Add what you paid and the units you got, and it shows how much of the payment was not turned into units.
3. **A complaint, ready to send**, in English or Pidgin, built only from facts on screen. It asks for the compensation or a breakdown of deductions and names the escalation route (LASERC in Lagos, NERC's Forum Office elsewhere) after 15 working days. Under it are your DisCo's complaint email and phone, taken only from its own website with the date we checked, a **Send by email** button that opens your mail app with the letter filled in, and the NERC Forum Offices in your DisCo's area for the next step ([`public/data/contacts.json`](public/data/contacts.json)).
4. **The rules that apply wherever you live**, each with its source: band hours, MAP meter refunds as tokens by the 4th (NERC/2026/025), a past tenant's debt is not yours (CPR 2023, reg. 29(3)).

If the orders don't name your street, you still get 2 to 4, plus "did you mean" suggestions. There is never an empty page.

**Your meter** ([`/meter`](https://wetinnercsay.vercel.app/meter)). Most prepaid meters keep the balance inside the meter, so no app can read it. The meter page does three things:
- **Balance code:** type your meter number and get its balance-check code, its keypad pairing steps and its preloaded units. These are copied word for word from the codes Eko DisCo publishes for the meters it installs, with the source shown. Meters it doesn't recognise get honest advice instead of a guess.
- **What does my home use:** list your appliances (how many, hours a day, watts) and get kWh a day, the monthly cost at your DisCo's band tariff, and how many days the units on your meter would last. Fridges and freezers start from the yearly use the Energy Commission of Nigeria measured in Abuja homes (fridge 420 kWh, fridge-freezer 698 kWh, deep freezer 756 kWh); other appliances start from Penn State's typical wattages, low end of each range. Air conditioners and pumps have no default: you type the watts from the label. Once you log two meter readings, it compares the list with what your meter really used and says which way it is off.
- **Check it with your meter:** log a few meter readings and the tokens you load. It works out your daily use, an estimate of what's left and roughly when you'll run out. Your entries are saved only in your browser.

On a phone:

| Osborne Road, Lagos | 1st Avenue, Abuja | Enugu |
|---|---|---|
| ![Two Osborne Road feeders marked compensate customers, each with the row from LASERC/MKTR/018/2026](docs/screens/lagos-osborne.png) | ![Feeder D2_M42_K6, 18.81 hours, with the row from NERC's scanned order ORDER/NERC/2026/122](docs/screens/abuja-1st-avenue.png) | ![Notice explaining that NERC's Enugu order repeats Benin DisCo's tables](docs/screens/enugu-notice.png) |

The look (Lagos danfo yellow and black, Anton, Bricolage Grotesque, Geist Mono), the mark and the link-preview cover are in [`docs/brand/`](docs/brand).

## What it covers

| Area | Regulator | Order | Rows | Compensate |
|---|---|---|---:|---:|
| Lagos, Ikeja Electric area | LASERC | LASERC/MKTR/016 (Oct 2026) | 384 | 43 |
| Lagos, Eko area | LASERC | LASERC/MKTR/018/2026 (Nov 2026) | 430 | 70 |
| FCT, Kogi, Nasarawa, Niger (AEDC) | NERC | ORDER/NERC/2026/122 (Dec 2026) | 384 | 25 |
| Oyo, Ogun, Osun, Kwara (IBEDC) | NERC | ORDER/NERC/2026/126 | 402 | 33 |
| Edo, Delta, Ondo, Ekiti (BEDC) | NERC | December 2026 order | 265 | 28 |
| Kano, Jigawa, Katsina (KEDCO) | NERC | ORDER/NERC/2026/130 | 211 | 15 |
| Rivers, Bayelsa, Cross River, Akwa Ibom (PHED) | NERC | ORDER/NERC/2026/131 | 239 | 8 |
| Plateau, Bauchi, Benue, Gombe (JED) | NERC | ORDER/NERC/2026/128 | 189 | 9 |
| Adamawa, Taraba, Borno, Yobe (YEDC) | NERC | ORDER/NERC/2026/132 | 136 | 1 |
| Kaduna, Kebbi, Sokoto, Zamfara (KAEDC) | NERC | ORDER/NERC/2026/129 | 192 | 0 |
| Enugu, Anambra, Abia, Imo, Ebonyi (EEDC) | NERC | ORDER/NERC/2026/124 | 0, see below | 0 |

Every order is listed with its URL and SHA-256 in [`scripts/sources.json`](scripts/sources.json).

**Two findings along the way.** LASERC's website lists a November 2026 order for Ikeja Electric, but the link serves the October order byte for byte, so October is the newest IE order the app can use; IE users see a note saying so.

**And:** NERC's December 2026 order for Enugu DisCo (EEDC) prints Benin DisCo's (BEDC) feeder tables, row for row: Warri, Sapele and Benin City feeders. The app shows no Enugu feeders from it and tells EEDC users why. `npm run verify` re-checks this from the two PDFs.

## What makes it different

- **It shows the source, not just an answer.** Every feeder card carries the picture of its row, cut from the regulator's own PDF, so a customer or a DisCo officer can check it in seconds.
- **It reads NERC's scanned orders.** OpenCV finds each table's ruled lines and tesseract reads one column at a time ([`scripts/build_nerc.py`](scripts/build_nerc.py)).
- **It searches by street, inside your own area.** City first, whole words only: "Wuse" never matches "Wusu", and "1st Avenue" never matches "First Baptist Church".
- **It ends in an action.** A complaint in English or Pidgin that cites the order, page and row.
- **It never makes up a fact.** No language model writes any part of an answer. The letter is filled from the row and the numbers you typed. It does not promise a compensation amount, because the orders don't state one.

## How the data is read

| Step | LASERC (Lagos) | NERC (other states) |
|---|---|---|
| Source | Text PDFs | Scanned PDFs |
| Download and pin | [`fetch_sources.py`](scripts/fetch_sources.py) checks SHA-256 | same |
| Find the tables | pdfplumber's ruled tables | OpenCV: long horizontal and vertical strokes give every row and column edge |
| Read the cells | pdfplumber cell text | tesseract on each column strip, words placed by their centre |
| Name the columns | header keywords (S/N, FEEDER, BAND, STREETS, REMARK…) | same |
| Row picture | header strip plus the row, cut from the page | same, from the 300 dpi scan |
| Output | [`public/data/lagos.json`](public/data/lagos.json) | [`public/data/nerc/*.json`](public/data/nerc) |

The site is static: plain HTML, CSS and JavaScript in [`public/`](public), with no build step and no server. `/` is the landing page and `/app` is the tool; both have light and dark mode. Search, maths and the letter are pure functions in [`public/lib/`](public/lib) so they can be tested in Node.

## Limits

- **A street can be served by several feeders**, and the orders list only major streets. The app shows every feeder that names your street; your DisCo, or your bill, can confirm which one is yours.
- **NERC rows are read by OCR.** Feeder names and streets can carry small misreadings. The row picture next to each card is the original, and it wins.
- **It does not say how much compensation you are owed.** The orders mark feeders for compensation but don't state amounts per customer.
- **Band B to E rates** for NERC DisCos come from the September 2026 orders, as tabulated in the naija-grid dataset. AEDC's December order was checked and matches. Band A is ₦209.50 everywhere checked.
- **Not covered yet:** unmetered energy caps, NERC's December order for Eko DisCo's areas outside Lagos, and the 2026 orders of state regulators other than LASERC.
- Not an official NERC or LASERC service.

## Run it

Needs Node 18+ and Python 3.10+. Viewing the site needs neither.

```bash
git clone https://github.com/phoenix-2203/wetinnercsay && cd wetinnercsay
npm start            # serves public/ at http://localhost:8000
npm test             # 28 tests: search rules, unit maths, data integrity, meter, appliances, contacts
```

Rebuild the data from the regulators' files and re-check it:

```bash
pip install -r requirements.txt      # plus the tesseract binary: apt install tesseract-ocr
python3 scripts/fetch_sources.py     # downloads the 11 orders, checks SHA-256
python3 scripts/build_laserc.py      # Lagos (about 30 s)
python3 scripts/build_nerc.py        # NERC scans (about 3 min on 2 cores)
npm run verify                       # fresh download + anchor rows re-read from the PDFs
npm run audit                        # every row, search, number and page checked; see below
```

`npm run audit` runs two checkers and prints anything it finds:

- [`scripts/audit.mjs`](scripts/audit.mjs) checks every row (names, bands, hours, pictures, S/N gaps), that every "compensate" feeder is found by its own street in its own area and never leaks into another area, the unit maths, every letter in both languages, that every number in the README, CLAIMS.md and the landing page matches the data, and wording we've ruled out.
- [`scripts/audit_ocr.py`](scripts/audit_ocr.py) (`npm run audit:ocr`) reads the hours on every NERC 'compensate' row a second time, at 400 dpi and one cell at a time, and lists any disagreement with the app's data.
- [`scripts/audit_ui.py`](scripts/audit_ui.py) opens the site in Chrome: every area with a real street, a missing street and a vague word; 320 to 1280 px in light and dark; text contrast; image alt text; links; the maths and letter as a user sees them; and a script-injection attempt through the URL.

What backs each statement in this README is listed in [CLAIMS.md](CLAIMS.md). Hard questions (Is the OCR right? Is the data current? What if my street isn't listed?) are answered in [docs/QA.md](docs/QA.md).

### Updating each month

Add the new orders' URLs to [`scripts/sources.json`](scripts/sources.json), then run `fetch_sources.py --pin`, `build_laserc.py`, `build_nerc.py`, `npm run audit` and `npm run verify`. If a regulator changes its table layout, the audit's S/N-gap and recall checks flag the rows that went missing.

## Credits

All code in this repo was written during Zura Hack Beta Edition (7 to 20 December 2026).

- **Source documents:** NERC (nerc.gov.ng) and LASERC (laserc.com.ng) supplementary tariff orders.
- **Band B to E tariff table for NERC DisCos:** [naija-grid](https://github.com/Godzilla-lab/naija-grid) dataset, `data/reference/tariffs_non_md.csv`, CC BY 4.0.
- **Libraries and tools:** pdfplumber, pypdfium2, OpenCV, tesseract (via pytesseract), Pillow, Node's built-in test runner. Hosted on Vercel.
- **AI tools:** built with help from Claude (Anthropic) for research, code and writing. The app itself uses no AI at runtime.

## Licence

MIT, see [LICENSE](LICENSE). The orders themselves belong to NERC and LASERC.
