import type { BankId, StatementRow } from './types';

export type RowKind = 'purchase' | 'bill' | 'charge' | 'transfer' | 'cash' | 'income';

export interface RowDescription {
  kind: RowKind;
  description: string;
}

const ACRONYMS = new Set([
  'KFC', 'PSO', 'KE', 'SSGC', 'MEPCO', 'LESCO', 'IESCO', 'SNGPL', 'PTCL', 'ATM', 'DHA', 'HBL', 'UBL', 'MCB',
]);

const CITY =
  /\s+(?:karachi(?: south)?|lahore|islamabad|rawalpindi|faisalabad|multan|gujrat|peshawar|quetta|hyderabad|sialkot|makkah|madinah|jeddah|riyadh|dubai)$/i;

/** What Meezan prints after a person's name: their wallet, a masked account, a reference */
const AFTER_NAME =
  /\s+(?:RAAST P[YK]|P[YK]\w*(?:x{2,}|\d{4,})|EasyPaisa|HBL KONNECT|NayaPay|JazzCash|SadaPay|XXXX|STAN\s*\(|\d{4}-|\S*\d{6,}).*$/i;

/** Bank text is mostly capitals. Words already in mixed case are left alone. */
function titleCase(text: string): string {
  return text
    .split(' ')
    .map(word =>
      ACRONYMS.has(word.toUpperCase())
        ? word.toUpperCase()
        : word === word.toUpperCase()
          ? word.toLowerCase().replace(/[a-z]/, c => c.toUpperCase())
          : word
    )
    .join(' ');
}

function merchant(text: string): string {
  const name = text.replace(/>.*$/, '').replace(/\s+0\d{8,}$/, '').trim();
  return titleCase(name.replace(CITY, '') || name);
}

function person(text: string): string {
  return titleCase(text.replace(/\s*\(ASAAN AC\)/i, '').trim());
}

function fallback(row: StatementRow): RowDescription {
  const text = titleCase(row.raw.replace(/\S*\d{6,}\S*/g, '').replace(/\s+/g, ' ').trim());
  return {
    kind: row.amount > 0 ? 'income' : 'purchase',
    description: text || 'Bank transaction',
  };
}

function describeMeezan(row: StatementRow): RowDescription {
  const { raw } = row;
  let m: RegExpMatchArray | null;

  if (/^Raast P2M/i.test(raw)) return { kind: 'purchase', description: 'Raast merchant payment' };
  // The opening words alone make it a transfer, even if the name is hard to pick out
  if (/^(?:Raast P2P|Money Transferred to|Money Received from|IBFT|Funds? Transfer)\b/i.test(raw)) {
    const name = raw.match(/\b(?:from|to) (.+)$/i)?.[1].replace(AFTER_NAME, '') ?? '';
    return { kind: 'transfer', description: person(name) || 'Bank transfer' };
  }
  if (/^Charges /i.test(raw)) return { kind: 'charge', description: 'Bank charges' };
  if ((m = raw.match(/^ADJUSTMENT Rev (.+?) \d/i))) {
    return { kind: 'bill', description: `${titleCase(m[1])} refund` };
  }
  // Card payments end in a country code: "… KARACHI PK POS Transaction STAN(…)"
  if ((m = raw.match(/^(?:Online Purchase |Bill paid )?(.+?) [A-Z]{2}(?: POS Transaction)? STAN\s*\(/))) {
    return { kind: 'purchase', description: merchant(m[1]) };
  }
  if ((m = raw.match(/^(?:Bill paid )?(.+?) 0\d{8,} STAN/i)) || (m = raw.match(/^Bill paid (.+?) STAN/i))) {
    return { kind: 'bill', description: titleCase(m[1]) };
  }
  return fallback(row);
}

function describeHbl(row: StatementRow): RowDescription {
  // Some names arrive with an ampersand still escaped
  const raw = row.raw.replace(/\\u0026/g, '&');
  let m: RegExpMatchArray | null;

  if (/^(?:Debit Card\/POS|D\. Card\/POS)/i.test(raw)) {
    m =
      raw.match(/PKR\s*[\d.,]+ \d{6} \d{4} \d{7} (.+)$/) ??
      raw.match(/^\D+\d+ ([^\d\s].*?) \d{7} /);
    return { kind: 'purchase', description: m ? merchant(m[1]) : 'Card payment' };
  }
  if (/^Salary Credit/i.test(raw)) return { kind: 'income', description: 'Salary' };
  if (/^C\.Card Bill/i.test(raw)) return { kind: 'bill', description: 'Credit card bill' };
  if (/^(?:Fee |With-Holding Tax|ATM Switch|Card Trxn Chgs|Dupl\. Card Chgs)/i.test(raw)) {
    return { kind: 'charge', description: 'Bank charges' };
  }
  if (/^(?:Funds Transfer|UtilityBill)/i.test(raw)) {
    // HBL files online shopping and bills under both headings, so look past them
    if ((m = raw.match(/ TXN ID-\s*\d+ (\S+) /))) {
      const shop = m[1].replace(/_Int$/i, '').replace(/_/g, ' ');
      return { kind: 'purchase', description: titleCase(shop) };
    }
    // Billers have a code such as SSGC0001 or UFONE001
    if ((m = raw.match(/ ([A-Z]{4,})\d{2,4}\b/))) {
      const topUp = /^(?:MBLINK|UFONE|JAZZ|ZONG|TELENOR)$/.test(m[1]);
      return { kind: 'bill', description: topUp ? 'Mobile top-up' : m[1] };
    }
    if (/^UtilityBill/i.test(raw) || / Utility Bill /i.test(raw)) {
      return { kind: 'bill', description: 'Utility bill' };
    }
  }
  if (/^Online Deposit/i.test(raw)) {
    m = raw.match(/^Online Deposit \S+ (?:\d{4} )?(\D.*?) C\d/i);
    return { kind: 'transfer', description: m ? person(m[1]) : 'Bank deposit' };
  }
  if (/^Funds Transfer/i.test(raw)) {
    m =
      raw.match(/^Funds Transfer \S+ (?:TO|FRM|FR) (\D+?) IBAN\b/i) ??
      raw.match(/ PK\d\d[A-Z]{4}\d+ (\D+)$/) ??
      raw.match(/Thru Digital Banking [A-Z]+ (\D+)$/i);
    if (m) return { kind: 'transfer', description: person(m[1]) };
    const party = raw.replace(/^.* (?:TO|FRM|FR) /, '');
    return { kind: 'transfer', description: party.match(/\d{10,}/)?.[0] ?? 'Bank transfer' };
  }
  return fallback(row);
}

/** Cash in and out, worded much the same by both banks. The fees for it are not cash. */
function describeCash({ raw }: StatementRow): RowDescription | null {
  if (/^(?:ATM|Cash)\b.*\b(?:charges|chgs|fee)\b/i.test(raw)) {
    return { kind: 'charge', description: 'Bank charges' };
  }
  if (/^(?:ATM\b.*\b(?:cash|withdrawal|wdl)|(?:Cheque )?Cash (?:withdrawal|wdl|paid))\b/i.test(raw)) {
    return { kind: 'cash', description: 'ATM withdrawal' };
  }
  if (/^Cash Deposit\b/i.test(raw)) return { kind: 'cash', description: 'Cash deposit' };
  return null;
}

/** Turns the bank's wording into a short description, and says what sort of row it is */
export function describeRow(bank: BankId, row: StatementRow): RowDescription {
  return describeCash(row) ?? (bank === 'meezan' ? describeMeezan(row) : describeHbl(row));
}
