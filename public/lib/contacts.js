// Where to send the letter. Contacts come from data/contacts.json (each DisCo's own site).

export const EMAIL = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;

// A mailto link with the letter in it. Mail apps cut long links, so past `max`
// characters the body is left out and the caller copies the letter instead.
export function mailto(to, subject, body, max = 1900) {
  const base = `mailto:${to}?subject=${encodeURIComponent(subject)}`;
  const full = `${base}&body=${encodeURIComponent(body)}`;
  return full.length <= max ? { href: full, fits: true } : { href: base, fits: false };
}

export const telHref = (phone) => 'tel:' + phone.replace(/\(.*\)/, '').replace(/[^\d+]/g, '');

// Same subject line the letter itself carries (lib/letter.js).
export function subjectFor(lang, street) {
  if (lang === 'pcm') return street ? `Complaint about my light supply, ${street}` : 'Complaint about my light supply';
  return street ? `Complaint about electricity supply at ${street}` : 'Complaint about electricity supply';
}
