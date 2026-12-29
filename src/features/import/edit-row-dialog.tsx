'use client';

import { useState } from 'react';
import type { Category, TransactionType } from '@/types';
import { cn } from '@/lib/utils';
import { formatCurrency, formatDate } from '@/utils/formatters';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ledger';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { suggestCategory } from './categorize';
import type { ReviewRow } from './review';

interface EditRowDialogProps {
  /** The row to change; null keeps the dialog closed */
  row: ReviewRow | null;
  categories: Category[];
  currency: string;
  onClose: () => void;
  onSave: (row: ReviewRow) => void;
}

export function EditRowDialog({ row, onClose, ...rest }: EditRowDialogProps) {
  return (
    <Dialog open={!!row} onOpenChange={open => !open && onClose()}>
      <DialogContent>
        {row && <EditRow key={row.ref} row={row} onClose={onClose} {...rest} />}
      </DialogContent>
    </Dialog>
  );
}

function EditRow({
  row,
  categories,
  currency,
  onClose,
  onSave,
}: EditRowDialogProps & { row: ReviewRow }) {
  const [type, setType] = useState(row.input.type);
  const [description, setDescription] = useState(row.input.description);
  const [category, setCategory] = useState(row.input.category);

  function changeType(next: TransactionType) {
    if (next === type) return;
    setType(next);
    // Categories belong to one direction, so the old choice no longer fits
    setCategory(suggestCategory(description, next, 'transfer', [], categories));
  }

  return (
    <form
      className="grid gap-4"
      onSubmit={e => {
        e.preventDefault();
        onSave({
          ...row,
          selected: true,
          input: { ...row.input, type, category, description: description.trim() },
        });
      }}
    >
      <DialogHeader>
        <DialogTitle>{formatCurrency(row.input.amount, currency)}</DialogTitle>
        <DialogDescription className="break-words">
          {formatDate(row.input.date)}. From your bank: {row.raw || 'no description'}
        </DialogDescription>
      </DialogHeader>

      <Segmented
        label="Entry type"
        className="flex bg-muted"
        value={type}
        onChange={changeType}
        options={[
          { value: 'expense', label: 'Expense' },
          {
            value: 'income',
            label: 'Income',
            activeClassName: 'bg-income text-white dark:text-[#0f0b18]',
          },
        ]}
      />

      <label className="block">
        <span className="mb-1.5 block text-[13px] text-muted-foreground">Description</span>
        <input
          value={description}
          onChange={e => setDescription(e.target.value)}
          className="h-12 w-full rounded-2xl bg-muted px-4 text-base outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        />
      </label>

      <div>
        <p id="row-category" className="mb-2 text-[13px] text-muted-foreground">
          {type === 'income' ? 'Source' : 'Category'}
        </p>
        <div role="radiogroup" aria-labelledby="row-category" className="flex flex-wrap gap-1.5">
          {categories
            .filter(c => c.type === type)
            .map(c => (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={category === c.name}
                onClick={() => setCategory(c.name)}
                className={cn(
                  'press h-9 rounded-full px-3 text-[13px] font-semibold transition-colors',
                  category === c.name ? 'bg-primary text-primary-foreground' : 'bg-muted'
                )}
              >
                {c.icon && <span aria-hidden className="mr-1">{c.icon}</span>}
                {c.name}
              </button>
            ))}
        </div>
      </div>

      <DialogFooter>
        <Button type="button" variant="ghost" size="lg" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" size="lg" disabled={!description.trim()}>
          Save and select
        </Button>
      </DialogFooter>
    </form>
  );
}
