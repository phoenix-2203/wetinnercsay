// Rules that hold whatever your street. Each has its source so it can be checked.

export const BAND_HOURS = { A: 20, B: 16, C: 12, D: 8, E: 4 };

export const RULES = [
  {
    id: 'bands',
    title: 'What your band promises',
    text: 'Band A feeders must average at least 20 hours of supply a day, Band B 16, Band C 12, Band D 8 and Band E 4. The regulator checks each feeder every month. A Band A feeder that falls short is either moved to a lower band or listed for customer compensation.',
    source: 'Service-level tables in every NERC and LASERC supplementary order, e.g. ORDER/NERC/2026/122, Appendix 3',
  },
  {
    id: 'map-refund',
    title: 'Meter (MAP) refunds come as tokens by the 4th',
    text: 'If you paid for your own meter under the Meter Asset Provider scheme, your DisCo must send your monthly refund as an energy token no later than the 4th day of every month, and may not use it to settle old debts. Each DisCo must also run an email address for customers who have not received their refund.',
    source: 'NERC Order NERC/2026/025, signed 27 February 2026, in force from 1 March 2026',
  },
  {
    id: 'debt',
    title: 'A past tenant’s debt is not yours',
    text: 'A DisCo may not move an outstanding debt from a former occupant onto a new customer at the same premises.',
    source: 'NERC Customer Protection Regulations 2023, Regulation 29(3)',
  },
  {
    id: 'route',
    title: 'Where to complain, and how long they have',
    text: 'Complain to your DisCo’s Customer Complaints Unit first, in writing, and keep the reference number. It has 15 working days to resolve it (one billing cycle for meter accuracy or bill reconciliation), and may ask, in writing and with reasons, for at most 15 more. If it fails, or you are not satisfied, take it to the regulator.',
    nerc: 'Outside Lagos, that is your nearest NERC Forum Office, which must acknowledge an appeal within 3 working days. If you disagree with the Forum’s decision, you can ask NERC to review it within 10 working days.',
    lagos: 'In Lagos, the regulator is the Lagos State Electricity Regulatory Commission (LASERC), which set up Electricity Complaints Resolution Panels in October 2026 for complaints a DisCo has not resolved.',
    source: 'NERC Customer Complaints Handling Standards and Procedures; nerc.gov.ng/faq/complaints-and-redress-procedure; LASERC announcement, October 2026',
  },
];
