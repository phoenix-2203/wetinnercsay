// Drafts a complaint from facts already on screen. Every fact in it comes from
// the order row or the numbers the user typed; nothing is added.

const fmt = (n) => `₦${Number(n).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function draftLetter({ lang = 'en', disco, regulator, street, row, order, money }) {
  const facts = [];
  const pid = lang === 'pcm';
  if (row && order) {
    const ref = `${order.order_no}, page ${row.page}, row ${row.sn}`;
    const who = order.order_no.includes(order.regulator) ? (pid ? 'The order' : 'Order') : `${order.regulator} order`;
    const down = /DOWNGRADE TO BAND ([A-E])/i.exec(row.remark || '');
    if (row.status === 'compensate' && down) {
      facts.push(pid
        ? `${who} ${ref} say feeder ${row.feeder} (${row.location}) go drop to Band ${down[1]} and customers suppose get compensation. E deliver ${row.hours_text} hours a day, but Band ${row.band || 'A'} suppose give at least 20.`
        : `${who} ${ref} moves feeder ${row.feeder} (${row.location}) down to Band ${down[1]} and lists its customers for compensation. It delivered ${row.hours_text} hours a day against the Band ${row.band || 'A'} minimum of 20.`);
    } else if (row.status === 'compensate') {
      facts.push(pid
        ? `${who} ${ref} list feeder ${row.feeder} (${row.location}) among feeders wey customers suppose get compensation. E deliver ${row.hours_text} hours a day, but Band ${row.band || 'A'} suppose give at least 20.`
        : `${who} ${ref} lists feeder ${row.feeder} (${row.location}) among the feeders whose customers are to be compensated. It delivered ${row.hours_text} hours a day against the Band ${row.band || 'A'} minimum of 20.`);
    } else {
      facts.push(pid
        ? `${who} ${ref} put feeder ${row.feeder} (${row.location}) for Band ${row.band}${row.min_hours ? `, wey suppose give at least ${row.min_hours} hours light every day` : ''}.`
        : `${who} ${ref} places feeder ${row.feeder} (${row.location}) in Band ${row.band}${row.min_hours ? `, with a minimum of ${row.min_hours} hours of supply a day` : ''}.`);
    }
  }
  if (money?.gap > 1) {
    facts.push(pid
      ? `I pay ${fmt(money.amount)} for Band ${money.band}. For ${fmt(money.rate)}/kWh plus 7.5% VAT, e suppose give me ${money.want.toFixed(1)} kWh, but na ${money.units} kWh I get. ${fmt(money.gap)} no turn to units.`
      : `I paid ${fmt(money.amount)} at Band ${money.band}. At ${fmt(money.rate)}/kWh plus 7.5% VAT that should buy ${money.want.toFixed(1)} kWh, but I received ${money.units} kWh. ${fmt(money.gap)} of my payment was not converted to units.`);
  }
  const asks = [];
  if (row?.status === 'compensate') {
    asks.push(pid ? 'Make una tell me how and when una go pay the compensation wey the order talk.'
      : 'Please tell me how and when the compensation set out in the order will be applied to my account.');
  }
  if (money?.gap > 1) {
    asks.push(pid ? 'Make una show me breakdown of wetin una remove from my payment.'
      : 'Please send me a breakdown of every deduction from my payment.');
  }
  if (!asks.length) {
    asks.push(pid ? 'Make una confirm which feeder and band dey serve my address, and wetin una dey do to meet am.'
      : 'Please confirm which feeder and band serve my address, and what you are doing to meet that band’s minimum hours.');
  }
  const escalate = regulator === 'LASERC' ? 'LASERC (the Lagos State Electricity Regulatory Commission)' : 'the NERC Forum Office';
  if (pid) {
    return `To: ${disco} Customer Care
Subject: Complaint about my light supply, ${street}

Good day,

I dey write about my electricity supply for ${street}, account/meter number: [put your number].

${facts.map((f) => `- ${f}`).join('\n')}

${asks.join(' ')}

Abeg give me ticket number. If una no resolve am inside 15 working days, I go carry am go ${escalate}.

Thank you,
[Your name]
[Your phone number]`;
  }
  return `To: ${disco} Customer Care
Subject: Complaint about electricity supply at ${street}

Dear Sir/Madam,

I am writing about the electricity supply to my premises at ${street}, account/meter number: [your number].

${facts.map((f) => `- ${f}`).join('\n')}

${asks.join(' ')}

Please give me a complaint reference number. If this is not resolved within 15 working days, I will escalate it to ${escalate}.

Yours faithfully,
[Your name]
[Your phone number]`;
}
