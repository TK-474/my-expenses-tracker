/**
 * Supabase caps a single response (1,000 rows by default) without raising an
 * error, so anything that can outgrow that has to be read page by page.
 * `page` takes an inclusive range, like supabase-js's `.range(from, to)`.
 */
export async function fetchAllPages<T>(
  page: (from: number, to: number) => Promise<T[]>,
  size = 1000
): Promise<T[]> {
  const all: T[] = [];
  for (let from = 0; ; from += size) {
    const rows = await page(from, from + size - 1);
    all.push(...rows);
    if (rows.length < size) return all;
  }
}
