import { expect, test } from 'vitest';
import { parseHblPdf } from './hbl';
import { HBL_PDF, line } from './fixtures';

test('reads an HBL PDF, taking direction from the column', () => {
  const s = parseHblPdf(HBL_PDF);
  expect(s).toMatchObject({
    bank: 'hbl', account: '00000000005678', holder: 'Sample',
    opening: -50, closing: 2350, unreadable: [],
  });
  expect(s.rows).toEqual([
    {
      date: '2026-06-30', amount: -100, balance: 2350,
      raw: 'Debit Card/POS 000000000001 4000000+++++0000 30/06 000000000002 PKR 100.00 000003 3006 4000000 KFC Karachi',
    },
    { date: '2026-06-28', amount: 2500, balance: 2450, raw: 'Salary Credit 0000000000000000 SAMPLE' },
  ]);
});

test('reports rows without a readable amount instead of dropping them', () => {
  const s = parseHblPdf([
    ...HBL_PDF,
    line(2, 700, [42, 78, '27-06-2026'], [99, 134, '27-06-2026'], [155, 284, 'Mystery row'], [510, 550, '-50.00']),
  ]);
  expect(s.rows).toHaveLength(2);
  expect(s.unreadable).toEqual(['27-06-2026 Mystery row']);
});
