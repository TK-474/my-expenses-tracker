'use client';

import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { Transaction } from '@/types';
import {
  TransactionFormDialog,
  type TransactionDefaults,
} from '@/features/transactions/transaction-form-dialog';

interface EntryState {
  open: boolean;
  transaction: Transaction | null;
  defaults?: TransactionDefaults;
}

interface NewEntryContextValue {
  /** Open the entry form for a new transaction, optionally pre-filled */
  openNew: (defaults?: TransactionDefaults) => void;
  /** Open the entry form to edit an existing transaction */
  openEdit: (transaction: Transaction) => void;
}

const NewEntryContext = createContext<NewEntryContextValue | null>(null);

/** One shared entry form for the whole app, opened from the + button or any page */
export function NewEntryProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<EntryState>({ open: false, transaction: null });

  const openNew = useCallback((defaults?: TransactionDefaults) => {
    setState({ open: true, transaction: null, defaults });
  }, []);
  const openEdit = useCallback((transaction: Transaction) => {
    setState({ open: true, transaction });
  }, []);
  const value = useMemo(() => ({ openNew, openEdit }), [openNew, openEdit]);

  return (
    <NewEntryContext.Provider value={value}>
      {children}
      <TransactionFormDialog
        open={state.open}
        onOpenChange={open => setState(prev => ({ ...prev, open }))}
        transaction={state.transaction}
        defaults={state.defaults}
      />
    </NewEntryContext.Provider>
  );
}

export function useNewEntry() {
  const ctx = useContext(NewEntryContext);
  if (!ctx) throw new Error('useNewEntry must be used inside NewEntryProvider');
  return ctx;
}
