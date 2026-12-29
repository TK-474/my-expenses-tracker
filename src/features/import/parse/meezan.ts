import type { PdfLine, Statement, StatementRow } from '../types';
import { labelled, parseDay, parseMoney, readTable, squeeze } from './shared';

function parseCsv(text: string): string[][] {
  const records: string[][] = [];
  let record: string[] = [];
  let field = '';
  let quoted = false;
  const input = text.replace(/^\uFEFF/, '');

  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (quoted) {
      if (char === '"' && input[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"' && field === '') quoted = true;
    else if (char === ',') {
      record.push(field);
      field = '';
    } else if (char === '\n') {
      records.push([...record, field]);
      record = [];
      field = '';
    } else if (char !== '\r') field += char;
  }
  if (field || record.length) records.push([...record, field]);
  return records;
}

export function parseMeezanCsv(text: string): Statement {
  const records = parseCsv(text);
  const header = records.findIndex(r => r[0].trim() === 'Booking Date');
  const top = records.slice(0, header);
  const summary = (label: string) =>
    parseMoney(top.find(r => r[0].trim() === label)?.[1] ?? '') ?? NaN;

  const rows: StatementRow[] = [];
  const unreadable: string[] = [];
  for (const record of records.slice(header + 1)) {
    if (record.every(f => !f.trim())) continue;
    const [day, , , description = '', debit = '', credit = '', balance = ''] = record;
    const date = parseDay(day);
    const raw = squeeze(description);
    const amount = (parseMoney(credit) ?? 0) - (parseMoney(debit) ?? 0);
    const printed = parseMoney(balance);
    if (!date || !amount || printed === null) {
      unreadable.push(squeeze(`${day} ${raw}`));
      continue;
    }
    rows.push({ date, amount, balance: printed, raw });
  }

  return {
    bank: 'meezan',
    account: top[0]?.[0].trim() ?? '',
    opening: summary('Opening Balance'),
    closing: summary('Closing Balance'),
    rows,
    unreadable,
  };
}

export function parseMeezanPdf(lines: PdfLine[]): Statement {
  const under = (label: string) => {
    const found = labelled(lines, label);
    return found?.values.find(i => Math.abs(i.x - found.x) < 4)?.text ?? '';
  };

  return {
    bank: 'meezan',
    account: under('Account Number'),
    holder: under('Account Title') || undefined,
    opening: parseMoney(under('Opening Balance')) ?? NaN,
    closing: parseMoney(under('Closing Balance')) ?? NaN,
    ...readTable(lines, {
      descriptionFrom: 80,
      moneyFrom: 270,
      // The footer sits below 30 and carries the print date
      isFurniture: line =>
        line.y < 30 ||
        line.items.some(i => i.text === 'Account Statement' || i.text === 'Available Balance'),
      signedAmount: (_, value) => value,
    }),
  };
}
