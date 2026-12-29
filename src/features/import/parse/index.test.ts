import { expect, test } from 'vitest';
import { isBalanced, parseLines, parseStatement } from './index';
import { HBL_PDF, MEEZAN_CSV, MEEZAN_PDF, line } from './fixtures';

const file = (content: string, name = 'x.csv') => new File([content], name);

test('rejects files it does not know', async () => {
  await expect(parseStatement(file('a,b\n1,2'))).rejects.toMatchObject({ code: 'unsupported' });
});

test('rejects empty files, and statements with no transactions', async () => {
  await expect(parseStatement(file(''))).rejects.toMatchObject({ code: 'empty' });
  const noRows = MEEZAN_CSV.split('\n').slice(0, 5).join('\n');
  await expect(parseStatement(file(noRows))).rejects.toMatchObject({ code: 'empty' });
});

test('recognises a bank by content, not by file name', async () => {
  expect((await parseStatement(file(MEEZAN_CSV, 'anything.txt'))).bank).toBe('meezan');
  expect(parseLines(MEEZAN_PDF).bank).toBe('meezan');
  expect(parseLines(HBL_PDF).bank).toBe('hbl');
});

test('rejects a PDF from another bank, or one with no text in it', () => {
  expect(() => parseLines([line(1, 700, [40, 90, 'Some other bank'])])).toThrow('unsupported');
  expect(() => parseLines([])).toThrow('unsupported');
});

test('checks the rows add up to the closing balance', async () => {
  const statement = await parseStatement(file(MEEZAN_CSV));
  expect(isBalanced(statement)).toBe(true);
  expect(isBalanced({ ...statement, closing: 1 })).toBe(false);
  expect(isBalanced({ ...statement, opening: NaN })).toBe(false);
  expect(isBalanced({ ...statement, unreadable: ['08 Aug 2026 Mystery'] })).toBe(false);
});
