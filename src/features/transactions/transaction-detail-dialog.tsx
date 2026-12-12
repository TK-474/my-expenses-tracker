'use client';

import { Pencil, Trash2 } from 'lucide-react';
import { Transaction, Category } from '@/types';
import { cn } from '@/lib/utils';
import { formatRelativeTime } from '@/utils/formatters';
import { Button } from '@/components/ui/button';
import { BigAmount, CategoryIcon } from '@/components/ledger';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const METHOD_LABELS: Record<string, string> = {
  cash: 'Cash',
  card: 'Card',
  digital: 'Digital wallet',
  other: 'Other',
};

interface TransactionDetailDialogProps {
  /** The transaction to show; null keeps the dialog closed */
  transaction: Transaction | null;
  categories: Category[];
  currency: string;
  onOpenChange: (open: boolean) => void;
  onEdit: (transaction: Transaction) => void;
  onDelete: (transaction: Transaction) => void;
}

/** Read-only detail view for a single entry, with edit/delete shortcuts */
export function TransactionDetailDialog({
  transaction,
  categories,
  currency,
  onOpenChange,
  onEdit,
  onDelete,
}: TransactionDetailDialogProps) {
  const category = transaction
    ? categories.find(c => c.name === transaction.category)
    : undefined;
  const isIncome = transaction?.type === 'income';

  return (
    <Dialog open={transaction != null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {transaction && (
          <>
            <DialogHeader>
              <div className="flex items-center gap-3">
                <CategoryIcon
                  icon={category?.icon}
                  color={category?.color}
                  fallback={isIncome ? '💰' : '📦'}
                  size="lg"
                />
                <div className="min-w-0">
                  <p className="text-[13px] text-muted-foreground">
                    {isIncome ? 'Income' : 'Expense'}, {transaction.category}
                  </p>
                  <DialogTitle className="text-xl">{transaction.description}</DialogTitle>
                </div>
              </div>
              <DialogDescription className="sr-only">
                Details for {transaction.description} in {transaction.category}
              </DialogDescription>
            </DialogHeader>

            <div className="rounded-3xl bg-panel px-5 py-4 text-panel-foreground">
              <BigAmount
                amount={transaction.amount}
                currency={currency}
                signed={isIncome}
                className={cn('text-[44px] leading-[50px] tracking-[-0.04em]', isIncome && 'text-panel-income')}
                symbolClassName="text-2xl text-panel-muted opacity-100"
              />
            </div>

            <dl className="divide-y divide-border rounded-3xl bg-muted/60 px-4 text-[15px]">
              <Row
                label="Date"
                value={new Date(transaction.date).toLocaleDateString('en-GB', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })}
              />
              {transaction.paymentMethod && (
                <Row
                  label={isIncome ? 'Received via' : 'Paid with'}
                  value={`${METHOD_LABELS[transaction.paymentMethod] ?? transaction.paymentMethod}${transaction.bank ? `, ${transaction.bank}` : ''}`}
                />
              )}
              <Row label="Added" value={formatRelativeTime(new Date(transaction.createdAt))} />
              {transaction.notes && (
                <div className="py-3">
                  <dt className="text-[13px] text-muted-foreground">Notes</dt>
                  <dd className="mt-1 whitespace-pre-wrap">{transaction.notes}</dd>
                </div>
              )}
            </dl>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <Button
                variant="ghost"
                size="lg"
                className="border border-danger/40 text-danger hover:bg-danger/10 hover:text-danger"
                onClick={() => onDelete(transaction)}
              >
                <Trash2 /> Delete
              </Button>
              <Button variant="saffron" size="lg" onClick={() => onEdit(transaction)}>
                <Pencil /> Edit
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right">{value}</dd>
    </div>
  );
}
