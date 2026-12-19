# Claims and how to check them

Each statement the README, video or pitch makes, what backs it, and a command or file to check it.

| Claim | Evidence | Check |
|---|---|---|
| The app reads 11 regulator orders | URL, order number and SHA-256 of each in `scripts/sources.json` | `npm run verify` (downloads all 11 again, compares hashes) |
| 2,832 feeder rows, 232 marked "compensate customers", 14 upgrades | `public/data/lagos.json`, `public/data/nerc/*.json` | `node -e` over the JSON, or `npm test` (data integrity) |
| Every hours figure on a NERC 'compensate' row matches the scan (77 rows) | 72 agree with an independent second OCR read at 400 dpi, cell by cell; the other 5 (where the second read couldn't place the row) were checked by eye against their row pictures | `npm run audit:ocr` |
| Every row has a picture cut from its order | `img` field on every row; files in `public/rows/` | `npm test`: "every row has its order, a picture on disk…" |
| Osborne Road, Ikoyi: feeder ALAGBON LOCAL T1 OSBORNE, 19.86 h, compensate customers | LASERC/MKTR/018/2026, page 7, row 47 | `npm run verify` re-reads the row with pdfplumber |
| 1st Avenue, Gwarinpa: feeder D2_M42_K6, 18.81 h, compensate customers | ORDER/NERC/2026/122, page 11, row 1 (scan) | `npm run verify` re-OCRs page 11 |
| NERC's EEDC December 2026 order repeats BEDC's feeder tables | Page 11 of both orders | `npm run verify` (37 identical OCR lines on our run; mentions Sapele) |
| LASERC's 'November 2026' IE order link serves the October order | Same SHA-256 as LASERC/MKTR/016 | `npm run verify` |
| ₦10,000 at Band A buys 44.4 kWh | ₦209.50/kWh plus 7.5% VAT, `public/lib/money.js` | `npm test` (money) |
| ₦5,000 at Band A with 4.5 kWh received leaves ₦3,986.54 unaccounted | same formula | `npm test` (money) |
| Band A is ₦209.50 per kWh | LASERC orders' tariff tables (text); AEDC December order page 7 (OCR) | `public/data/tariffs.json` source notes |
| Bands A to E promise 20, 16, 12, 8, 4 hours a day | Service-level appendices of every order (e.g. ORDER/NERC/2026/122, Appendix 3) | row pictures in `public/rows/` |
| MAP refunds are due as tokens by the 4th of each month, not offset against old debts | NERC Order NERC/2026/025 | quoted in `public/lib/rules.js` |
| A former occupant's debt can't be moved to a new customer | NERC Customer Protection Regulations 2023, reg. 29(3) | `public/lib/rules.js` |
| A DisCo has 15 working days to resolve a complaint before escalation | NERC customer complaints standards; Forum Office process | `public/lib/rules.js` |
| Balance and pairing codes are copied word for word from Eko DisCo's published list | `public/data/meter-codes.json`, with its source URL and check date | compare with ekedp.com/metering; `npm test` (balance) |
| The units estimate counts tokens loaded between readings and never goes below zero | `public/lib/balance.js` | `npm test` (balance) |
| Street matching is whole-word and city first | `public/lib/search.js` | `npm test` (search) |
| No AI writes any part of an answer at runtime | `public/` has no network calls besides its own JSON and images | read `public/app.js` |

## Wording we use, and wording we don't

**Use:** "As far as public sources show (December 2026), the first tool that answers your electricity question from NERC's and LASERC's own orders and shows you the official row."

**Don't use:**

- "first to look up feeders by street": other tools already do this for Lagos.
- "you will be paid", or any compensation amount: the orders don't state amounts per customer.
- "official", "NERC-approved" or "LASERC-approved": it is neither.
- "all of Nigeria": EEDC's rows are withheld, and state regulators other than LASERC aren't covered.
- "illegal" about any DisCo practice.
- Any legal cap on how much a DisCo may deduct for debt: none was found.
