import type { Transaction } from '@/types';

export function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  return chunks;
}

export interface ImportBatch {
  importId: string;
  bank: string;
  count: number;
  importedAt: Date;
}

/** Past statement imports, newest first, worked out from the entries they added */
export function recentImports(transactions: Transaction[]): ImportBatch[] {
  const batches = new Map<string, ImportBatch>();
  for (const t of transactions) {
    if (!t.importId) continue;
    const batch = batches.get(t.importId);
    if (batch) batch.count++;
    else {
      batches.set(t.importId, {
        importId: t.importId,
        bank: t.bank ?? 'Bank',
        count: 1,
        importedAt: t.createdAt,
      });
    }
  }
  return [...batches.values()].sort((a, b) => b.importedAt.getTime() - a.importedAt.getTime());
}
