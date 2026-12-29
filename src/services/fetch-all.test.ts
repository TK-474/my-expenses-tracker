import { expect, test } from 'vitest';
import { fetchAllPages } from './fetch-all';

const source = Array.from({ length: 2300 }, (_, i) => i);

test('reads past the 1000-row cap', async () => {
  const page = async (from: number, to: number) => source.slice(from, to + 1);
  expect(await fetchAllPages(page)).toEqual(source);
});

test('stops cleanly on an exact multiple', async () => {
  const page = async (from: number, to: number) =>
    source.slice(0, 2000).slice(from, to + 1);
  expect(await fetchAllPages(page)).toHaveLength(2000);
});
