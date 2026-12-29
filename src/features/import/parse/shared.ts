import type { PdfItem, PdfLine, StatementRow } from '../types';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** "1,000.50", "PKR 1,000.50", "- PKR1,000.50" → number, or null when it isn't money */
export function parseMoney(text: string): number | null {
  const match = text.trim().match(/^([+-]?)\s*(?:PKR)?\s*(-?)([\d,]+(?:\.\d+)?)$/i);
  if (!match) return null;
  const value = Number(match[3].replace(/,/g, ''));
  if (!Number.isFinite(value)) return null;
  return match[1] === '-' || match[2] === '-' ? -value : value;
}

/** "06 Aug 2026" or "30-06-2026" → "YYYY-MM-DD", or null when it isn't a date */
export function parseDay(text: string): string | null {
  const named = text.trim().match(/^(\d{2}) ([A-Za-z]{3}) (\d{4})$/);
  if (named) {
    const month = MONTHS.indexOf(named[2].toLowerCase()) + 1;
    return month ? `${named[3]}-${String(month).padStart(2, '0')}-${named[1]}` : null;
  }
  const numeric = text.trim().match(/^(\d{2})-(\d{2})-(\d{4})$/);
  return numeric ? `${numeric[3]}-${numeric[2]}-${numeric[1]}` : null;
}

export function squeeze(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** The line holding `label`, and the line of values printed under it */
export function labelled(lines: PdfLine[], label: string) {
  const at = lines.findIndex(l => l.items.some(i => i.text === label));
  if (at === -1 || at + 1 >= lines.length) return null;
  const labels = lines[at].items;
  return {
    index: labels.findIndex(i => i.text === label),
    x: labels.find(i => i.text === label)!.x,
    values: lines[at + 1].items,
  };
}

/**
 * Walks a statement table. A line starting with a date opens a row; the
 * lines under it, page breaks included, continue its description.
 */
export function readTable(
  lines: PdfLine[],
  layout: {
    /** Everything left of this belongs to the date columns */
    descriptionFrom: number;
    /** Money starts right of this */
    moneyFrom: number;
    /** Page furniture: repeated headers, titles, footers */
    isFurniture: (line: PdfLine) => boolean;
    signedAmount: (amount: PdfItem, value: number) => number;
  }
): { rows: StatementRow[]; unreadable: string[] } {
  const found: { day: string; date: string; money: PdfItem[]; text: string[] }[] = [];

  for (const line of lines) {
    if (layout.isFurniture(line)) continue;
    const [first] = line.items;
    const date = first.x < 60 ? parseDay(first.text) : null;
    const isMoney = (i: PdfItem) => i.x > layout.moneyFrom && parseMoney(i.text) !== null;
    const current = found[found.length - 1];

    if (date) {
      const text = line.items.filter(i => i.x >= layout.descriptionFrom && !isMoney(i));
      found.push({
        date,
        day: first.text,
        money: line.items.filter(isMoney),
        text: text.map(i => i.text),
      });
    } else if (current) {
      current.text.push(...line.items.map(i => i.text));
    }
  }

  const rows: StatementRow[] = [];
  const unreadable: string[] = [];
  for (const { day, date, money, text } of found) {
    const raw = squeeze(text.join(' '));
    // Exactly an amount and a balance; anything else is a guess we don't make
    const value = money.length === 2 ? parseMoney(money[0].text) : null;
    if (!value) {
      unreadable.push(squeeze(`${day} ${raw}`));
      continue;
    }
    rows.push({
      date,
      amount: layout.signedAmount(money[0], value),
      balance: parseMoney(money[1].text)!,
      raw,
    });
  }
  return { rows, unreadable };
}
