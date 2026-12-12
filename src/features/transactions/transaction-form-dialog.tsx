'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { XIcon } from 'lucide-react';
import { Transaction, TransactionType } from '@/types';
import { useTransactions } from '@/context/transactions-context';
import { PAYMENT_METHODS, CURRENCIES } from '@/lib/constants';
import { cn } from '@/lib/utils';
import { toInputDate, fromInputDate } from '@/utils/dates';
import { Segmented } from '@/components/ledger';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';

/** Fields that can pre-fill a new entry (e.g. logging a subscription payment) */
export type TransactionDefaults = Partial<
  Pick<
    Transaction,
    'type' | 'amount' | 'description' | 'category' | 'paymentMethod' | 'bank' | 'notes'
  >
>;

interface TransactionFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** When set, the dialog edits this transaction instead of creating one */
  transaction?: Transaction | null;
  /** Pre-fill values for a new entry; ignored when editing */
  defaults?: TransactionDefaults;
}

const METHOD_LABELS: Record<string, string> = {
  cash: 'Cash',
  card: 'Card',
  digital: 'Digital wallet',
  other: 'Other',
};

/**
 * iOS Safari doesn't shrink the page when the keyboard opens; it slides the
 * whole page up instead, which pushes the top of a full-height sheet (the
 * amount) off screen. While the sheet is open, mirror the part of the screen
 * that is actually visible into CSS variables so the sheet can sit exactly
 * above the keyboard.
 */
function useVisibleViewport(active: boolean) {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!active || !vv) return;
    const root = document.documentElement;
    const update = () => {
      root.style.setProperty('--vv-top', `${vv.offsetTop}px`);
      root.style.setProperty('--vv-height', `${vv.height}px`);
      // Keyboard up: the home-indicator gap below the Save button isn't needed
      root.toggleAttribute('data-keyboard-open', window.innerHeight - vv.height > 120);
    };
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
      root.style.removeProperty('--vv-top');
      root.style.removeProperty('--vv-height');
      root.removeAttribute('data-keyboard-open');
    };
  }, [active]);
}

export function TransactionFormDialog({
  open,
  onOpenChange,
  transaction,
  defaults,
}: TransactionFormDialogProps) {
  const amountRef = useRef<HTMLInputElement>(null);
  useVisibleViewport(open);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        variant="drawer"
        showCloseButton={false}
        onOpenAutoFocus={e => {
          // Jump straight to the amount when adding; leave focus alone when editing
          if (!transaction) {
            e.preventDefault();
            amountRef.current?.focus({ preventScroll: true });
          }
        }}
      >
        {/* Radix unmounts the content when closed, so the form state below
            initializes fresh on every open */}
        <TransactionForm
          key={transaction?.id ?? 'new'}
          transaction={transaction}
          defaults={defaults}
          onOpenChange={onOpenChange}
          amountRef={amountRef}
        />
      </DialogContent>
    </Dialog>
  );
}

interface FormState {
  type: TransactionType;
  amount: string;
  description: string;
  category: string;
  date: string;
  paymentMethod: string;
  bank: string;
  notes: string;
}

/** Group digits as the user types, keeping up to two decimals */
function formatAmountInput(raw: string): string {
  const cleaned = raw.replace(/[^\d.]/g, '');
  const [int = '', ...rest] = cleaned.split('.');
  const decimals = rest.join('').slice(0, 2);
  const grouped = int.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return cleaned.includes('.') ? `${grouped || '0'}.${decimals}` : grouped;
}

function TransactionForm({
  transaction,
  defaults,
  onOpenChange,
  amountRef,
}: {
  transaction?: Transaction | null;
  defaults?: TransactionDefaults;
  onOpenChange: (open: boolean) => void;
  amountRef: React.RefObject<HTMLInputElement | null>;
}) {
  const { categories, settings, addTransaction, updateTransaction } =
    useTransactions();

  const initialType: TransactionType =
    transaction?.type ?? defaults?.type ?? 'expense';
  const firstOfType = (type: TransactionType) =>
    categories.find(c => c.type === type)?.name ?? '';

  const [form, setForm] = useState<FormState>(() =>
    transaction
      ? {
          type: transaction.type,
          amount: formatAmountInput(String(transaction.amount)),
          description: transaction.description,
          category: transaction.category,
          date: toInputDate(new Date(transaction.date)),
          paymentMethod: transaction.paymentMethod ?? 'card',
          bank: transaction.bank ?? '',
          notes: transaction.notes ?? '',
        }
      : {
          type: initialType,
          amount: defaults?.amount != null ? formatAmountInput(String(defaults.amount)) : '',
          description: defaults?.description ?? '',
          category: defaults?.category ?? firstOfType(initialType),
          date: toInputDate(new Date()),
          paymentMethod: defaults?.paymentMethod ?? 'card',
          bank: defaults?.bank ?? '',
          notes: defaults?.notes ?? '',
        }
  );
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const isIncome = form.type === 'income';
  const showBank = form.paymentMethod === 'card' || form.paymentMethod === 'digital';
  const currencySymbol =
    CURRENCIES.find(c => c.value === settings.currency)?.symbol ?? '$';
  const typeCategories = useMemo(
    () => categories.filter(c => c.type === form.type),
    [categories, form.type]
  );

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm(prev => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors(prev => ({ ...prev, [key]: undefined }));
  }

  function selectType(type: TransactionType) {
    setForm(prev => {
      if (prev.type === type) return prev;
      // Category lists differ by type; keep the current one only if it still fits
      const stillValid = categories.some(
        c => c.type === type && c.name === prev.category
      );
      return {
        ...prev,
        type,
        category: stillValid ? prev.category : firstOfType(type),
      };
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const nextErrors: typeof errors = {};
    const amount = parseFloat(form.amount.replace(/,/g, ''));
    if (!form.amount || isNaN(amount) || amount <= 0) {
      nextErrors.amount = 'Enter an amount greater than zero';
    }
    if (!form.description.trim()) {
      nextErrors.description = 'Add a short description';
    }
    if (!form.category) {
      nextErrors.category = isIncome ? 'Pick a source' : 'Pick a category';
    }
    if (!form.date) {
      nextErrors.date = 'Pick a date';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const input = {
      type: form.type,
      amount,
      description: form.description.trim(),
      category: form.category,
      date: fromInputDate(form.date),
      paymentMethod: form.paymentMethod as Transaction['paymentMethod'],
      // Bank only applies to card and digital wallet payments; cleared otherwise
      bank: showBank ? form.bank.trim() || undefined : undefined,
      notes: form.notes.trim() || undefined,
    };

    setSaving(true);
    setSubmitError('');
    try {
      if (transaction) {
        await updateTransaction({ id: transaction.id, ...input });
      } else {
        await addTransaction(input);
      }
      onOpenChange(false);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not save the entry.');
    } finally {
      setSaving(false);
    }
  }

  const title = transaction
    ? 'Edit entry'
    : isIncome
      ? 'New income'
      : 'New expense';
  const saveLabel = saving
    ? 'Saving…'
    : transaction
      ? 'Save changes'
      : isIncome
        ? 'Save income'
        : 'Save expense';
  const selectedChip = isIncome
    ? 'bg-income text-white dark:text-[#0f0b18]'
    : 'bg-primary text-primary-foreground';

  return (
    <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col" noValidate>
      {/* Header */}
      <div className="shrink-0 px-4 pt-2 sm:px-7 sm:pt-7">
        <div aria-hidden className="mx-auto mb-1 h-1.5 w-10 rounded-full bg-border sm:hidden" />
        <div className="grid grid-cols-[1fr_auto_1fr] items-center sm:flex sm:justify-between">
          <DialogClose
            type="button"
            className="justify-self-start py-2.5 text-[15px] font-medium text-muted-foreground sm:hidden"
          >
            Cancel
          </DialogClose>
          <DialogTitle className="text-[19px] sm:text-[26px]">{title}</DialogTitle>
          <DialogClose
            type="button"
            aria-label="Close"
            className="hidden size-10 items-center justify-center rounded-full bg-card text-foreground sm:flex"
          >
            <XIcon className="size-[18px]" strokeWidth={2.4} />
          </DialogClose>
          <span className="sm:hidden" />
        </div>
        <DialogDescription className="sr-only">
          {transaction ? 'Change this entry and save.' : 'Record money in or out.'}
        </DialogDescription>
      </div>

      {/* Body */}
      <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto px-4 pt-3 pb-4 sm:px-7 sm:pt-5">
        <Segmented
          label="Entry type"
          className="flex w-full rounded-[18px]"
          value={form.type}
          onChange={selectType}
          options={[
            { value: 'expense', label: 'Expense' },
            {
              value: 'income',
              label: 'Income',
              activeClassName: 'bg-income text-white dark:text-[#0f0b18]',
            },
          ]}
        />

        <label className="block rounded-3xl bg-panel px-5 pt-4 pb-3.5 text-panel-foreground">
          <span className="text-[13px] text-panel-muted">Amount</span>
          <span className="mt-0.5 flex items-baseline gap-1.5">
            <span className="font-display text-[28px] font-semibold text-panel-muted/70">
              {currencySymbol}
            </span>
            <input
              ref={amountRef}
              inputMode="decimal"
              autoComplete="off"
              placeholder="0"
              value={form.amount}
              onChange={e => set('amount', formatAmountInput(e.target.value))}
              aria-invalid={!!errors.amount}
              aria-describedby={errors.amount ? 'amount-error' : undefined}
              className={cn(
                'tabular w-full min-w-0 bg-transparent p-0 text-[56px] leading-[64px] font-extrabold tracking-[-0.04em] outline-none placeholder:text-panel-muted/40',
                isIncome ? 'text-panel-income' : 'text-panel-foreground'
              )}
            />
          </span>
          {errors.amount && (
            <span id="amount-error" className="mt-1 block text-[13px] text-[#ffb4a3]">
              {errors.amount}
            </span>
          )}
        </label>

        <div className="rounded-3xl bg-card px-[18px]">
          <Field label="Description" error={errors.description} htmlFor="entry-description">
            <input
              id="entry-description"
              value={form.description}
              placeholder={isIncome ? 'Where did it come from?' : 'What was it for?'}
              onChange={e => set('description', e.target.value)}
              aria-invalid={!!errors.description}
              className="w-full bg-transparent text-[17px] leading-6 outline-none placeholder:text-muted-foreground/70"
            />
          </Field>

          <div className="border-b border-border py-3.5">
            <p className="mb-2 text-[13px] text-muted-foreground" id="entry-category-label">
              {isIncome ? 'Source' : 'Category'}
            </p>
            {typeCategories.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No {isIncome ? 'income sources' : 'categories'} yet. Add one under Budgets.
              </p>
            ) : (
              <div
                role="radiogroup"
                aria-labelledby="entry-category-label"
                className="flex flex-wrap gap-1.5"
              >
                {typeCategories.map(category => {
                  const active = form.category === category.name;
                  return (
                    <button
                      key={category.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => set('category', category.name)}
                      className={cn(
                        'press h-9 rounded-full px-3 text-[13px] font-semibold transition-colors',
                        active ? selectedChip : 'bg-muted text-foreground'
                      )}
                    >
                      {category.icon && <span aria-hidden className="mr-1">{category.icon}</span>}
                      {category.name}
                    </button>
                  );
                })}
              </div>
            )}
            {errors.category && (
              <p className="mt-1.5 text-[13px] text-danger">{errors.category}</p>
            )}
          </div>

          <div className="border-b border-border py-3.5">
            <p className="mb-2 text-[13px] text-muted-foreground" id="entry-method-label">
              {isIncome ? 'Received via' : 'Paid with'}
            </p>
            <div role="radiogroup" aria-labelledby="entry-method-label" className="flex flex-wrap gap-1.5">
              {PAYMENT_METHODS.map(method => {
                const active = form.paymentMethod === method.value;
                return (
                  <button
                    key={method.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => set('paymentMethod', method.value)}
                    className={cn(
                      'press h-9 rounded-full px-3 text-[13px] font-semibold transition-colors',
                      active ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground'
                    )}
                  >
                    {METHOD_LABELS[method.value] ?? method.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className={cn('grid gap-4 border-b border-border', showBank && 'grid-cols-2')}>
            {showBank && (
              <Field
                label={isIncome ? 'Landed in' : form.paymentMethod === 'card' ? 'Bank' : 'Bank or wallet'}
                htmlFor="entry-bank"
                bare
              >
                <input
                  id="entry-bank"
                  value={form.bank}
                  placeholder={form.paymentMethod === 'card' ? 'HBL, Meezan…' : 'SadaPay, JazzCash…'}
                  onChange={e => set('bank', e.target.value)}
                  className="w-full bg-transparent text-[17px] leading-6 outline-none placeholder:text-muted-foreground/70"
                />
              </Field>
            )}
            <Field label="Date" error={errors.date} htmlFor="entry-date" bare>
              <input
                id="entry-date"
                type="date"
                value={form.date}
                onChange={e => set('date', e.target.value)}
                aria-invalid={!!errors.date}
                className="w-full bg-transparent text-[17px] leading-6 outline-none"
              />
            </Field>
          </div>

          <Field label="Notes" htmlFor="entry-notes" bare>
            <textarea
              id="entry-notes"
              rows={2}
              value={form.notes}
              placeholder="Optional"
              onChange={e => set('notes', e.target.value)}
              className="block w-full resize-none bg-transparent text-[17px] leading-6 outline-none placeholder:text-muted-foreground/70"
            />
          </Field>
        </div>

        {submitError && (
          <p role="alert" className="rounded-2xl bg-danger/10 px-4 py-3 text-sm text-danger">
            {submitError}
          </p>
        )}
      </div>

      {/* Footer */}
      <div className="shrink-0 border-t border-border/60 bg-background px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+1rem)] in-data-keyboard-open:pb-3 sm:flex sm:items-center sm:gap-3 sm:px-7 sm:pb-6">
        <span className="hidden flex-1 text-[13px] text-muted-foreground sm:block">
          Enter saves, Esc closes
        </span>
        <DialogClose
          type="button"
          className="hidden h-12 rounded-2xl px-5 text-[15px] font-semibold text-muted-foreground hover:text-foreground sm:block"
        >
          Cancel
        </DialogClose>
        <button
          type="submit"
          disabled={saving}
          className={cn(
            'press font-display h-14 w-full rounded-[20px] text-lg font-bold tracking-[-0.01em] text-[#1d1530] transition-[filter] hover:brightness-105 disabled:opacity-60 sm:h-12 sm:w-auto sm:rounded-2xl sm:px-6 sm:text-[17px]',
            isIncome ? 'bg-panel-income' : 'bg-saffron'
          )}
        >
          {saveLabel}
        </button>
      </div>
    </form>
  );
}

function Field({
  label,
  htmlFor,
  error,
  bare = false,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  /** Omit the bottom rule (the parent row draws it) */
  bare?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={cn('flex flex-col gap-1 pt-3.5 pb-3', !bare && 'border-b border-border')}>
      <label htmlFor={htmlFor} className="text-[13px] text-muted-foreground">
        {label}
      </label>
      {children}
      {error && <p className="text-[13px] text-danger">{error}</p>}
    </div>
  );
}
