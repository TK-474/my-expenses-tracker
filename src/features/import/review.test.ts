import { expect, test } from 'vitest';
import type { Category, Transaction } from '@/types';
import { DEFAULT_CATEGORIES, DEFAULT_INCOME_CATEGORIES } from '@/lib/constants';
import type { Statement, StatementRow } from './types';
import { parseMeezanCsv, parseMeezanPdf } from './parse/meezan';
import { MEEZAN_CSV, MEEZAN_PDF } from './parse/fixtures';
import { buildReview, importRef } from './review';

const now = new Date(2026, 7, 1, 12);
const categories: Category[] = [...DEFAULT_CATEGORIES, ...DEFAULT_INCOME_CATEGORIES].map((c, i) => ({
  ...c, id: String(i), createdAt: now, updatedAt: now,
}));
let balance = 100000;
const row = (day: number, amount: number, raw: string): StatementRow => ({
  date: `2026-08-${String(day).padStart(2, '0')}`, amount, balance: (balance += amount), raw,
});
const statement = (...rows: StatementRow[]): Statement => ({
  bank: 'meezan', account: '00000000001234', opening: 0, closing: 0, rows, unreadable: [],
});
const typed = (day: number, amount: number, extra: Partial<Transaction> = {}): Transaction => ({
  id: `t${day}`, type: 'expense', amount, description: 'typed by hand', category: 'Others',
  date: new Date(2026, 7, day, 12), createdAt: now, updatedAt: now, ...extra,
});
const review = (s: Statement, transactions: Transaction[] = [], ownName = 'Sample Person') =>
  buildReview(s, { ownName, transactions, categories });
const groups = (...args: Parameters<typeof review>) => review(...args).map(r => r.group).sort();

const topUp = (day: number, id: string) => row(day, -660, `Zong Weekly Premium 03000000000 STAN (${id})`);
const toFriend = row(3, -5000, 'Raast P2P Fund transfer to OTHER FRIEND PK00HABBxxxx0000 AMEZNPKKA000000001');

test('only ready rows start selected, newest first', () => {
  const rows = review(statement(topUp(1, '000001'), toFriend));
  expect(rows.map(r => [r.group, r.selected])).toEqual([['people', false], ['ready', true]]);
  expect(rows[1].input).toMatchObject({
    type: 'expense', amount: 660, description: 'Zong Weekly Premium', category: 'Utilities',
    paymentMethod: 'digital', bank: 'Meezan', date: new Date(2026, 7, 1, 12),
  });
});

test('transfers to the account holder are their own', () => {
  const own = row(3, -5000, 'Money Transferred to SAMPLE HBL KONNECT STAN(000001)');
  expect(groups(statement(own))).toEqual(['own']);
  expect(groups(statement(own), [], '')).toEqual(['people']);
  expect(groups(statement(row(3, -5, 'Money Transferred to SAMPLESON KHAN HBL KONNECT STAN(000001)')))).toEqual(['people']);
});

test('ATM cash is not counted as spending', () => {
  const s: Statement = { ...statement(row(3, -40000, 'ATM Cash Paid 000 HBL 0000 000')), bank: 'hbl' };
  expect(groups(s)).toEqual(['own']);
});

test('a payment and its reversal cancel out, even when the reversal is worded differently', () => {
  expect(groups(statement(
    row(4, -2921, 'Online Purchase KFC 0210000000 PK STAN(000011)'),
    row(4, 2921, 'Online Purchase KFC 0210000000 PK STAN(000011)'),
  ))).toEqual(['cancelled', 'cancelled']);
  expect(groups(statement(
    row(6, -1000, 'Bill paid Jazz Prepaid 03000000000 STAN (000411)'),
    row(7, 1000, 'ADJUSTMENT Rev JAZZ 000411 000411'),
  ))).toEqual(['cancelled', 'cancelled']);
});

test('one reversal cancels only one of two equal payments', () => {
  const rows = review(statement(
    topUp(15, '000671'), topUp(15, '000852'), row(16, 660, 'ADJUSTMENT Rev ZONG 000671 000671'),
  ));
  expect(rows.filter(r => r.group === 'cancelled')).toHaveLength(2);
  expect(rows.find(r => r.group === 'ready')!.raw).toContain('000852');
});

test('money sent to a friend and sent back is not a reversal', () => {
  const back = row(4, 5000, 'Raast P2P Fund transfer - - from OTHER FRIEND RAAST PYxxxx0000 AMEZNPKKA000000001');
  expect(groups(statement(toFriend, back))).toEqual(['people', 'people']);
});

const paid = row(4, -2921, 'Online Purchase KFC 0210000000 PK STAN(000011)');
const refunded = row(5, 2921, 'Online Purchase KFC 0210000000 PK STAN(000011)');

test('a refund still counts when its payment is already in the ledger', () => {
  const s = statement(paid, refunded);
  const result = (entry: Transaction) => review(s, [entry]).map(r => [r.input.type, r.group, r.selected]);
  const expected = [['income', 'ready', true], ['expense', 'duplicate', false]];
  expect(result(typed(4, 2921, { importRef: importRef(s, paid) }))).toEqual(expected);
  expect(result(typed(4, 2921))).toEqual(expected);
});

test('a reversed payment does not use up the hand-typed entry of a real one', () => {
  const real = row(6, -2921, 'Online Purchase KFC 0210000000 PK STAN(000012)');
  const rows = review(statement(paid, refunded, real), [typed(4, 2921)]);
  expect(rows.map(r => r.group)).toEqual(['duplicate', 'cancelled', 'cancelled']);
});

test('two real payments of the same amount on one day are both kept', () => {
  expect(groups(statement(topUp(15, '000001'), topUp(15, '000002')))).toEqual(['ready', 'ready']);
});

test('one hand-typed entry accounts for only one of two matching rows', () => {
  expect(groups(statement(topUp(15, '000001'), topUp(15, '000002')), [typed(15, 660)])).toEqual(['duplicate', 'ready']);
});

test('hand-typed entries match within two days, same direction only', () => {
  const s = statement(topUp(15, '000001'));
  expect(groups(s, [typed(17, 660)])).toEqual(['duplicate']);
  expect(groups(s, [typed(18, 660)])).toEqual(['ready']);
  expect(groups(s, [typed(15, 660, { type: 'income' })])).toEqual(['ready']);
});

test('an imported row is recognised even after the entry was edited', () => {
  const s = statement(topUp(15, '000001'));
  const edited = typed(28, 1, { importRef: importRef(s, s.rows[0]) });
  expect(groups(s, [edited])).toEqual(['duplicate']);
});

test('the same transaction has one reference in the CSV and the PDF', () => {
  const [csv, pdf] = [parseMeezanCsv(MEEZAN_CSV), parseMeezanPdf(MEEZAN_PDF)];
  expect(csv.rows.map(r => importRef(csv, r))).toEqual(pdf.rows.map(r => importRef(pdf, r)));
});

test('a payment, its reversal and a second attempt have different references', () => {
  const base = { date: '2026-08-04', raw: 'Zong Weekly Premium STAN (000001)' };
  const s = statement(
    { ...base, amount: -660, balance: 340 },
    { ...base, amount: 660, balance: 1000 },
    { ...base, amount: -660, balance: 340, raw: 'Zong Weekly Premium STAN (000002)' },
  );
  expect(new Set(s.rows.map(r => importRef(s, r))).size).toBe(3);
});

test("uses the user's own label for the bank", () => {
  const rows = review(statement(topUp(15, '000001')), [typed(1, 5, { bank: 'Meezan Bank' })]);
  expect(rows[0].input.bank).toBe('Meezan Bank');
});
