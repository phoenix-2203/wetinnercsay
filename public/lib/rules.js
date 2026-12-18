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
    text: 'If you paid for your own meter under the Meter Asset Provider scheme, your DisCo must refund you in energy tokens no later than the 4th day of every month. It may not set the refund off against old debts.',
    source: 'NERC Order NERC/2026/025 on MAP refunds',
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
    text: 'Complain to your DisCo first and keep the ticket number. It has 15 working days to resolve it. If it does not, or you are not satisfied, take it to the regulator’s Forum Office for your area.',
    lagos: 'In Lagos, the regulator is the Lagos State Electricity Regulatory Commission (LASERC); escalate unresolved complaints to LASERC.',
    source: 'NERC Customer Complaints Handling: Standards and Procedures; NERC Forum Office process',
  },
];
