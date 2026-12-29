import { expect, test } from 'vitest';
import type { StatementRow } from '../types';
import { parseMeezanCsv, parseMeezanPdf } from './meezan';
import { MEEZAN_CSV, MEEZAN_PDF, line } from './fixtures';

const norm = (r: StatementRow) => ({ ...r, raw: r.raw.replace(/[^A-Za-z0-9]/g, '') });

test('reads a Meezan CSV', () => {
  const s = parseMeezanCsv(MEEZAN_CSV);
  expect(s).toMatchObject({
    bank: 'meezan', account: '00000000001234', opening: 1000, closing: 1250.5, unreadable: [],
  });
  expect(s.rows).toHaveLength(2);
  expect(s.rows[0]).toEqual({
    date: '2026-08-06', amount: -249.5, balance: 750.5,
    raw: 'Online Purchase KFC>0210000000 PK STAN(000001)',
  });
  expect(s.rows[1].amount).toBe(500);
});

test('keeps commas and escaped quotes inside a quoted CSV field', () => {
  const s = parseMeezanCsv(MEEZAN_CSV.replace('from SAMPLE FRIEND', 'from SAMPLE, ""A"" FRIEND'));
  expect(s.rows[1].raw).toContain('from SAMPLE, "A" FRIEND');
  expect(s.rows[1].amount).toBe(500);
});

test('reports CSV rows without a readable amount instead of dropping them', () => {
  const s = parseMeezanCsv(MEEZAN_CSV + '08 Aug 2026,08 Aug 2026,,Mystery row,,,1250.50\n');
  expect(s.rows).toHaveLength(2);
  expect(s.unreadable).toEqual(['08 Aug 2026 Mystery row']);
});

test('reads the same transactions from the PDF, across page breaks and wrapped references', () => {
  const pdf = parseMeezanPdf(MEEZAN_PDF);
  expect(pdf).toMatchObject({
    bank: 'meezan', account: '00000000001234', holder: 'SAMPLE PERSON',
    opening: 1000, closing: 1250.5, unreadable: [],
  });
  expect(pdf.rows.map(norm)).toEqual(parseMeezanCsv(MEEZAN_CSV).rows.map(norm));
});

test('reports PDF rows without a readable amount instead of dropping them', () => {
  const s = parseMeezanPdf([
    ...MEEZAN_PDF,
    line(3, 700, [49, 94, '08 Aug 2026'], [116, 247, 'Mystery row'], [480, 543, 'PKR1,250.50']),
    line(3, 680, [116, 247, 'second line']),
  ]);
  expect(s.rows).toHaveLength(2);
  expect(s.unreadable).toEqual(['08 Aug 2026 Mystery row second line']);
});

test('a stray quote inside a description does not swallow the rows after it', () => {
  const s = parseMeezanCsv(MEEZAN_CSV.replace('Online Purchase KFC', 'Online Purchase 12" KFC'));
  expect(s.rows).toHaveLength(2);
  expect(s.rows[0].raw).toContain('12" KFC');
});
