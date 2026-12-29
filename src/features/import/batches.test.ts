import { expect, test } from 'vitest';
import type { Transaction } from '@/types';
import { chunk, recentImports } from './batches';

test('splits into chunks, with the remainder last', () => {
  const items = Array.from({ length: 1100 }, (_, i) => i);
  const chunks = chunk(items, 500);
  expect(chunks.map(c => c.length)).toEqual([500, 500, 100]);
  expect(chunks.flat()).toEqual(items);
});

const entry = (importId: string | undefined, day: number, bank = 'HBL'): Transaction => ({
  id: `${importId}${day}`, type: 'expense', amount: 1, description: 'x', category: 'Others', bank,
  date: new Date(2026, 0, 1), createdAt: new Date(2026, 7, day), updatedAt: new Date(2026, 7, day), importId,
});

test('lists imports newest first, ignoring entries typed by hand', () => {
  expect(recentImports([entry('a', 1), entry(undefined, 9), entry('b', 5, 'Meezan'), entry('a', 1)])).toEqual([
    { importId: 'b', bank: 'Meezan', count: 1, importedAt: new Date(2026, 7, 5) },
    { importId: 'a', bank: 'HBL', count: 2, importedAt: new Date(2026, 7, 1) },
  ]);
});
