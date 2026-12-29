import { expect, test } from 'vitest';
import type { CreateTransactionInput } from '@/types';
import { SaveError, saveBatch } from './save-batch';

const input = (ref: string): CreateTransactionInput => ({
  type: 'expense', amount: 1, description: ref, category: 'Others', date: new Date(2026, 0, 1), importRef: ref,
});

/** A ledger that skips known references, like the real one, and can lose its connection */
function ledger() {
  const rows: CreateTransactionInput[] = [];
  const state = { rows, loseReply: false, offline: false };
  return {
    state,
    insert: async (inputs: CreateTransactionInput[]) => {
      const fresh = inputs.filter(i => !rows.some(r => r.importRef === i.importRef));
      rows.push(...fresh);
      if (state.loseReply) throw new Error('reply lost');
      return fresh.length;
    },
    remove: async (importId: string) => {
      if (state.offline) throw new Error('offline');
      rows.splice(0, rows.length, ...rows.filter(r => r.importId !== importId));
    },
  };
}

test('saves every entry under the import', async () => {
  const l = ledger();
  expect(await saveBatch(l, [input('a'), input('b')], 'one')).toBe(2);
  expect(l.state.rows.map(r => r.importId)).toEqual(['one', 'one']);
});

test('a failed save is cleaned up, and says so', async () => {
  const l = ledger();
  l.state.loseReply = true;
  await expect(saveBatch(l, [input('a')], 'one')).rejects.toMatchObject({ nothingSaved: true });
  expect(l.state.rows).toEqual([]);
});

test('admits when a failed save could not be cleaned up, and a retry still adds each entry once', async () => {
  const l = ledger();
  l.state.loseReply = true;
  const first = saveBatch(l, [input('a'), input('b')], 'one');
  l.state.offline = true;
  await expect(first).rejects.toBeInstanceOf(SaveError);
  await expect(first).rejects.toMatchObject({ nothingSaved: false });
  expect(l.state.rows).toHaveLength(2);

  Object.assign(l.state, { loseReply: false, offline: false });
  const edited = { ...input('a'), category: 'Shopping' };
  expect(await saveBatch(l, [edited, input('b')], 'one', true)).toBe(2);
  expect(l.state.rows.map(r => r.category)).toEqual(['Shopping', 'Others']);
});
