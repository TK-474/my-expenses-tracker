import type { CreateTransactionInput } from '@/types';

export class SaveError extends Error {
  /** False when the connection was too poor to tell, or to clean up */
  constructor(public nothingSaved: boolean, cause: unknown) {
    super('Could not save the import', { cause });
    this.name = 'SaveError';
  }
}

interface BatchStore {
  /** Adds entries, skipping ones already in the ledger; returns how many were new */
  insert: (inputs: CreateTransactionInput[]) => Promise<number>;
  remove: (importId: string) => Promise<void>;
}

/**
 * Saves an import as all or nothing. A failure doesn't prove nothing was
 * saved: the reply may have been lost after the entries went in. So a retry
 * must pass the same importId, which clears the earlier attempt first and
 * keeps Undo pointing at the right entries.
 */
export async function saveBatch(
  store: BatchStore,
  inputs: CreateTransactionInput[],
  importId: string,
  isRetry = false
): Promise<number> {
  try {
    if (isRetry) await store.remove(importId);
    return await store.insert(inputs.map(input => ({ ...input, importId })));
  } catch (error) {
    const cleaned = await store.remove(importId).then(
      () => true,
      () => false
    );
    throw new SaveError(cleaned, error);
  }
}
