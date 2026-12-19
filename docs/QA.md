# Hard questions, with answers

Questions a judge, a DisCo or a doubtful user could ask, answered from what is in this repo. Where an answer points at a limit, the limit is stated as it is.

## Is it right?

**1. NERC's orders are scans. How do you know the OCR read them correctly?**
In three ways. Every answer shows a picture of the row cut from the regulator's own page, so the reader never has to trust our text. All 77 hours figures on NERC "compensate" rows were read a second time at 400 dpi, one cell at a time: 72 agreed with the first read and none disagreed. The other 5, which the second read couldn't place, were checked by eye against their row pictures and were all correct (`npm run audit:ocr`, CLAIMS.md). And `npm run audit` checks every one of the 2,832 rows for gaps in the S/N run, impossible hours, bands that don't match their minimum hours, and OCR noise.

**2. Where can OCR still be wrong?**
In feeder names and street lists: a word can come out in the wrong order ("GWARINPA 132KV KATAMPE…") or with a dropped hyphen ("EGBA33"). Search still finds those rows, and the picture beside each card shows the original. The Lagos orders are text PDFs, so their rows are read without OCR.

**3. What does "232 feeders" mean, exactly?**
232 rows in the 10 orders we can use are marked "compensate customers" (or, once, "downgrade to Band B and compensation"). 113 are in Lagos (LASERC) and 119 in nine NERC DisCo areas. `npm run audit` fails if the landing page, README or CLAIMS.md ever shows a number that doesn't match the data.

**4. Is the data current?**
NERC's December 2026 orders, which measure 1 to 21 November, are the newest. Lagos has Eko's November order and Ikeja Electric's October order. LASERC's website lists a November order for IE, but the link serves the October file byte for byte, and IE users are told so. `npm run verify` re-checks that.

**5. Why are there no Enugu feeders?**
NERC's December order for Enugu DisCo (ORDER/NERC/2026/124) prints Benin DisCo's feeder tables, row for row. Showing them would give Enugu users someone else's answer, so the app withholds them and explains why. `npm run verify` re-checks this from both PDFs.

**6. Where do the tariff figures come from?**
For Lagos, from the tariff tables in the two LASERC orders (text PDFs). For the NERC DisCos, Band A is ₦209.50, and Bands B to E come from the September 2026 orders as tabulated in the naija-grid dataset (CC BY 4.0). AEDC's December order was checked by OCR and matches. Yola has no Band E feeders, so it has no Band E rate.

**7. Is the 7.5% VAT right for every receipt?**
VAT in Nigeria is 7.5% and the maths adds it on top of the unit price. If a receipt shows something else, the shortfall line asks the DisCo for the breakdown rather than accusing it of anything.

## Does it help?

**8. My street isn't in the order. What then?**
The orders list only major streets. The app never shows an empty page. If no feeder lists every word you typed, it says which word it left out and shows feeders that list the rest. If nothing matches at all, it suggests nearby names. Either way, you still get your band's unit maths, the rules and a complaint letter.

**9. Several feeders mention my street. Which is mine?**
All of them are shown, "compensate" first. A long road can be served by several feeders. Your DisCo can confirm which one is yours, and some bills print it. The letter cites whichever card you pick.

**10. How much compensation will I get?**
The orders mark feeders for compensation but don't state an amount per customer, so the app doesn't guess one. The letter asks the DisCo how and when the compensation will be applied.

**11. Will a DisCo take the letter seriously?**
It cites the regulator's own order, page and row, asks for a reference number, and names the deadline (15 working days) and the next step (the NERC Forum Office, or LASERC in Lagos). Those rules are on nerc.gov.ng and in the complaints standards; the rules section of every answer quotes them with sources.

**11b. Where do I send it?**
Under the letter. The app shows your DisCo's complaint email and phone, copied only from the DisCo's own website, with the link and the date we checked (19 December 2026). "Send by email" opens your own mail app with the letter in it; nothing is sent until you press send there. If the letter is too long for a mail link, it is copied so you can paste it. EEDC's site was down and YEDC lists phones only, so for those the app says so and points you to the number on your bill. For the next step it lists the NERC Forum Offices in your DisCo's area, from nerc.gov.ng. LASERC had no public complaints contact on its site when we checked, so for Lagos the app says that rather than guess.

**12. Is the Pidgin right?**
It was drafted by the builder. A native speaker should read it before it is relied on; that review is on the to-do list.

**13. Does it work on a cheap phone on 3G?**
A Lagos search downloads about 260 KB in total, gzipped: the page (about 20 KB), fonts (95 KB), the Lagos data (38 KB) and about eight row pictures (about 13 KB each). There are no frameworks and no server calls beyond those files. The browser audit checks every page from 320 px wide.

**14a. Can the app see my meter balance?**
No. Most prepaid meters keep the balance inside the meter, and a token only works one way, so no outside app can read it unless the meter is a smart meter that reports back. The meter page helps in two ways. It gives you your meter's balance code, taken only from codes a DisCo publishes (so far, Eko's list for the meters it installs). And it estimates how long your units will last from readings you type in, saved only in your browser.

**14b. Is the appliance estimate a guess?**
It is a starting estimate, and it says so. You list what you run: how many, hours a day, and watts. Fridges and freezers start from the yearly use the Energy Commission of Nigeria measured in Abuja homes, spread over the day, because they switch on and off by themselves. Other appliances start from Penn State's typical wattages, at the low end of each range. Air conditioners and pumps have no default, because sizes vary too much: you type the watts from the label, and until you do the page says they are not counted. Hours are only a first guess, and every number can be changed. Once you log two meter readings, the page puts the list next to what your meter really used and says whether the list is too high or too low.

## Is it safe?

**14. What happens to what I type?**
Nothing leaves your browser. The search runs on files published with the site, and the Content-Security-Policy stops the page from contacting any other server.

**15. Could someone use the page to attack its visitors?**
The browser audit tries a script-injection query through the URL on every run; it is shown as text, not run. Everything inserted into the page is escaped.

**16. Is it official?**
No, and the page says so on every screen. It reads the regulators' public orders and links to each one.

## Is it new, and will it last?

**17. Don't street-lookup tools already exist?**
For some cities, yes. What this adds is the regulator's own row as proof on every answer, NERC's scanned orders read for nine DisCo areas, the money check and a complaint that cites the order. It is honest about what it doesn't do: it doesn't state compensation amounts.

**18. Did you use AI?**
Claude helped with research, code and writing, as the README credits, and as Zura's rules allow. The app itself uses no AI. Every fact on screen comes from an order row, a published rule or the numbers you type.

**19. Was it built during the hackathon?**
Yes. The first commit is 18 December 2026, and every commit since is public.

**20. What does it cost to run, and who pays?**
It is a static site on Vercel's free tier, with no servers or databases, so running it costs nothing. It could be offered to consumer groups, estate associations and reporters who already help people complain.

**21. How is it updated each month?**
Add the new orders' URLs to `scripts/sources.json`, then run `fetch_sources.py --pin`, `build_laserc.py`, `build_nerc.py`, `npm run audit` and `npm run verify`. The audit catches a changed table layout: rows go missing and the S/N gaps check flags them.

**22. What isn't covered?**
- Energy caps for unmetered customers.
- NERC's order for Eko DisCo's areas outside Lagos.
- State regulators other than LASERC.
- Electricity operators in Lagos that have not moved under LASERC.
- Enugu, for the reason in question 5.
