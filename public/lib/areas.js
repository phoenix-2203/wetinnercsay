// Where you live decides which regulator and which order applies.
// Lagos: LASERC regulates the Lagos market. Elsewhere: NERC's order for your DisCo.

export const AREAS = [
  { id: 'lagos-ie', label: 'Lagos: Ikeja Electric area (Ikeja, Ikorodu, Oshodi, Shomolu, Abule Egba…)',
    city: 'Lagos', regulator: 'LASERC', disco: 'IE', files: ['data/lagos.json'], orders: ['laserc-ie-2026-10'] },
  { id: 'lagos-eko', label: 'Lagos: Eko area (Lagos Island, Ikoyi, VI, Lekki, Surulere, Apapa, Ojo…)',
    city: 'Lagos', regulator: 'LASERC', disco: 'Eko', files: ['data/lagos.json'], orders: ['laserc-epl-2026-11'] },
  { id: 'lagos', label: 'Lagos: not sure which DisCo',
    city: 'Lagos', regulator: 'LASERC', disco: null, files: ['data/lagos.json'],
    orders: ['laserc-ie-2026-10', 'laserc-epl-2026-11'] },
  { id: 'aedc', label: 'Abuja (FCT), Kogi, Nasarawa, Niger: AEDC', city: 'Abuja', regulator: 'NERC',
    disco: 'AEDC', files: ['data/nerc/aedc.json'] },
  { id: 'ibedc', label: 'Oyo, Ogun, Osun, Kwara: IBEDC', city: 'Ibadan', regulator: 'NERC',
    disco: 'IBEDC', files: ['data/nerc/ibedc.json'] },
  { id: 'bedc', label: 'Edo, Delta, Ondo, Ekiti: BEDC', city: 'Benin City', regulator: 'NERC',
    disco: 'BEDC', files: ['data/nerc/bedc.json'] },
  { id: 'phed', label: 'Rivers, Bayelsa, Cross River, Akwa Ibom: PHED', city: 'Port Harcourt',
    regulator: 'NERC', disco: 'PHED', files: ['data/nerc/phed.json'] },
  { id: 'eedc', label: 'Enugu, Anambra, Abia, Imo, Ebonyi: EEDC', city: 'Enugu', regulator: 'NERC',
    disco: 'EEDC', files: ['data/nerc/eedc.json'] },
  { id: 'kedco', label: 'Kano, Jigawa, Katsina: KEDCO', city: 'Kano', regulator: 'NERC',
    disco: 'KEDCO', files: ['data/nerc/kedco.json'] },
  { id: 'kaedc', label: 'Kaduna, Kebbi, Sokoto, Zamfara: Kaduna Electric', city: 'Kaduna',
    regulator: 'NERC', disco: 'KAEDC', files: ['data/nerc/kaedc.json'] },
  { id: 'jed', label: 'Plateau, Bauchi, Benue, Gombe: JED', city: 'Jos', regulator: 'NERC',
    disco: 'JED', files: ['data/nerc/jed.json'] },
  { id: 'yedc', label: 'Adamawa, Taraba, Borno, Yobe: YEDC', city: 'Yola', regulator: 'NERC',
    disco: 'YEDC', files: ['data/nerc/yedc.json'] },
];

export const byId = (id) => AREAS.find((a) => a.id === id);
