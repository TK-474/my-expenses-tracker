'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Download, FileUp, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { Transaction } from '@/types';
import { useTransactions } from '@/context/transactions-context';
import { useNewEntry } from '@/components/new-entry';
import { DATE_RANGE_PRESETS, PAYMENT_METHODS } from '@/lib/constants';
import { resolvePreset, toInputDate } from '@/utils/dates';
import { downloadCsv } from '@/utils/csv';
import { cn } from '@/lib/utils';
import {
  formatCurrency,
  formatDayHeading,
  formatShortDate,
} from '@/utils/formatters';
import { Button } from '@/components/ui/button';
import { FilterSelect } from '@/components/filter-select';
import { BigAmount, CategoryIcon, PageHeader, Segmented } from '@/components/ledger';
import { SwipeRow } from '@/components/swipe-row';
import { TransactionDetailDialog } from '@/features/transactions/transaction-detail-dialog';
import { DeleteTransactionDialog } from '@/features/transactions/delete-transaction-dialog';

const RANGE_OPTIONS = [
  { value: 'all', label: 'All time' },
  ...DATE_RANGE_PRESETS.filter(p => p.value !== 'custom').map(p => ({
    value: p.value as string,
    label: p.label as string,
  })),
];

const DEFAULT_RANGE = 'thisMonth';

const METHOD_LABELS: Record<string, string> = {
  cash: 'Cash',
  card: 'Card',
  digital: 'Digital wallet',
  other: 'Other',
};

function paidWith(t: Transaction) {
  if (!t.paymentMethod) return '—';
  const method = METHOD_LABELS[t.paymentMethod] ?? t.paymentMethod;
  return t.bank ? `${method}, ${t.bank}` : method;
}

export default function TransactionsPage() {
  const { hydrated, transactions, categories, settings } = useTransactions();
  const { openNew, openEdit } = useNewEntry();
  const currency = settings.currency;
  const money = (value: number) => formatCurrency(value, currency);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'expense' | 'income'>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [rangeFilter, setRangeFilter] = useState(DEFAULT_RANGE);
  const [methodFilter, setMethodFilter] = useState('all');
  const [bankFilter, setBankFilter] = useState('all');

  const [deleting, setDeleting] = useState<Transaction | null>(null);
  const [viewing, setViewing] = useState<Transaction | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const categoryByName = useMemo(
    () => new Map(categories.map(c => [c.name, c])),
    [categories]
  );
  // Category options narrow to the selected type
  const categoryOptions = [
    { value: 'all', label: 'Category' },
    ...(typeFilter === 'all' ? categories : categories.filter(c => c.type === typeFilter)).map(
      c => ({ value: c.name, label: `${c.icon ?? ''} ${c.name}`.trim() })
    ),
  ];
  const bankOptions = useMemo(() => {
    const banks = [...new Set(transactions.map(t => t.bank).filter(Boolean) as string[])].sort();
    return [{ value: 'all', label: 'Bank' }, ...banks.map(b => ({ value: b, label: b }))];
  }, [transactions]);

  const filtered = useMemo(() => {
    const range = rangeFilter === 'all' ? null : resolvePreset(rangeFilter);
    const query = search.trim().toLowerCase();
    return transactions.filter(t => {
      if (typeFilter !== 'all' && t.type !== typeFilter) return false;
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (methodFilter !== 'all' && t.paymentMethod !== methodFilter) return false;
      if (bankFilter !== 'all' && t.bank !== bankFilter) return false;
      if (range) {
        const date = new Date(t.date);
        if (date < range.start || date > range.end) return false;
      }
      if (
        query &&
        !t.description.toLowerCase().includes(query) &&
        !(t.notes ?? '').toLowerCase().includes(query) &&
        !t.category.toLowerCase().includes(query)
      )
        return false;
      return true;
    });
  }, [transactions, search, typeFilter, categoryFilter, rangeFilter, methodFilter, bankFilter]);

  const { incomeSum, expenseSum } = useMemo(() => {
    let incomeSum = 0;
    let expenseSum = 0;
    for (const t of filtered) {
      if (t.type === 'income') incomeSum += t.amount;
      else expenseSum += t.amount;
    }
    return { incomeSum, expenseSum };
  }, [filtered]);

  // Phone list: entries grouped by calendar day, newest first
  const days = useMemo(() => {
    const groups: { key: string; date: Date; items: Transaction[]; net: number }[] = [];
    for (const t of filtered) {
      const date = new Date(t.date);
      const key = toInputDate(date);
      let group = groups[groups.length - 1];
      if (!group || group.key !== key) {
        group = { key, date, items: [], net: 0 };
        groups.push(group);
      }
      group.items.push(t);
      group.net += t.type === 'income' ? t.amount : -t.amount;
    }
    return groups;
  }, [filtered]);

  const selected =
    filtered.find(t => t.id === selectedId) ?? filtered[0] ?? null;

  const isFiltering =
    search.trim() !== '' ||
    typeFilter !== 'all' ||
    categoryFilter !== 'all' ||
    rangeFilter !== DEFAULT_RANGE ||
    methodFilter !== 'all' ||
    bankFilter !== 'all';

  function handleTypeFilter(value: 'all' | 'expense' | 'income') {
    setTypeFilter(value);
    setCategoryFilter('all');
  }

  function clearFilters(range = DEFAULT_RANGE) {
    setSearch('');
    setTypeFilter('all');
    setCategoryFilter('all');
    setRangeFilter(range);
    setMethodFilter('all');
    setBankFilter('all');
  }

  const searchBox = (
    <label className="flex h-11 items-center gap-2 rounded-2xl bg-card px-3.5 text-muted-foreground lg:w-[300px] lg:rounded-[14px] lg:border lg:border-border">
      <Search className="size-[17px] shrink-0" strokeWidth={2.2} />
      <span className="sr-only">Search entries</span>
      <input
        type="search"
        value={search}
        onChange={e => setSearch(e.target.value)}
        placeholder="Search entries and notes"
        className="min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground lg:text-sm"
      />
    </label>
  );

  const emptyState = (
    <div className="rounded-3xl bg-card px-6 py-12 text-center">
      <p className="font-display text-xl font-bold">
        {transactions.length > 0 ? 'Nothing in this view' : 'No entries yet'}
      </p>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
        {transactions.length > 0
          ? 'Try a wider period or fewer filters.'
          : 'Record your first expense or income to see it here.'}
      </p>
      {transactions.length > 0 ? (
        <Button variant="outline" className="mt-4" onClick={() => clearFilters('all')}>
          Show everything
        </Button>
      ) : (
        <div className="mt-4 flex flex-wrap justify-center gap-2.5">
          <Button variant="saffron" onClick={() => openNew()}>
            <Plus /> New entry
          </Button>
          <Button asChild variant="outline">
            <Link href="/import">
              <FileUp /> Import statement
            </Link>
          </Button>
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-3 lg:space-y-5">
      <PageHeader
        title="Activity"
        actions={
          <div className="flex items-center gap-2.5">
            <div className="hidden lg:block">{searchBox}</div>
            <Button asChild variant="outline" className="h-11 rounded-[14px]">
              <Link href="/import">
                <FileUp /> Import statement
              </Link>
            </Button>
            <Button
              variant="outline"
              className="hidden h-11 rounded-[14px] lg:inline-flex"
              disabled={filtered.length === 0}
              onClick={() => downloadCsv(filtered, `transactions-${toInputDate(new Date())}.csv`)}
            >
              <Download /> Export CSV
            </Button>
          </div>
        }
      />

      <div className="lg:hidden">{searchBox}</div>

      {/* Filters */}
      <div className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
        <div className="flex shrink-0 gap-2 lg:hidden">
          {(['all', 'expense', 'income'] as const).map(type => (
            <button
              key={type}
              type="button"
              aria-pressed={typeFilter === type}
              onClick={() => handleTypeFilter(type)}
              className={cn(
                'press h-10 rounded-full px-4 text-sm',
                typeFilter === type
                  ? 'bg-primary font-semibold text-primary-foreground'
                  : 'bg-card font-medium'
              )}
            >
              {type === 'all' ? 'All' : type === 'expense' ? 'Expenses' : 'Income'}
            </button>
          ))}
        </div>
        <Segmented
          label="Entry type"
          className="hidden lg:inline-flex"
          value={typeFilter}
          onChange={handleTypeFilter}
          options={[
            { value: 'all', label: 'All' },
            { value: 'expense', label: 'Expenses' },
            { value: 'income', label: 'Income' },
          ]}
        />
        <FilterSelect
          label="Period"
          value={rangeFilter}
          onValueChange={setRangeFilter}
          options={RANGE_OPTIONS}
          active={rangeFilter !== 'all'}
        />
        <FilterSelect
          label="Category"
          value={categoryFilter}
          onValueChange={setCategoryFilter}
          options={categoryOptions}
          active={categoryFilter !== 'all'}
        />
        <FilterSelect
          label="Paid with"
          value={methodFilter}
          onValueChange={setMethodFilter}
          options={[
            { value: 'all', label: 'Paid with' },
            ...PAYMENT_METHODS.map(m => ({ value: m.value, label: METHOD_LABELS[m.value] ?? m.label })),
          ]}
          active={methodFilter !== 'all'}
        />
        {bankOptions.length > 1 && (
          <FilterSelect
            label="Bank"
            value={bankFilter}
            onValueChange={setBankFilter}
            options={bankOptions}
            active={bankFilter !== 'all'}
          />
        )}
        {isFiltering && (
          <button
            type="button"
            onClick={() => clearFilters()}
            className="h-10 shrink-0 px-2 text-sm font-semibold text-link"
          >
            Clear
          </button>
        )}
      </div>

      {!hydrated ? (
        <p className="py-12 text-center text-sm text-muted-foreground">Loading your entries…</p>
      ) : filtered.length === 0 ? (
        emptyState
      ) : (
        <>
          {/* ---------- Phones: totals strip + day groups ---------- */}
          <div className="space-y-3 lg:hidden">
            <section
              aria-label="Totals for these entries"
              className="grid grid-cols-3 gap-2 rounded-[22px] bg-panel px-[18px] py-3.5 text-panel-foreground"
            >
              <Figure label="Entries" value={String(filtered.length)} />
              <Figure label="Money in" value={stripSymbol(money(incomeSum))} className="text-panel-income" />
              <Figure label="Money out" value={stripSymbol(money(expenseSum))} />
            </section>

            {days.map(day => (
              <section key={day.key} aria-label={formatDayHeading(day.date)}>
                <div className="flex items-baseline justify-between px-1.5 pt-1 pb-2">
                  <h2 className="font-display text-base font-bold">{formatDayHeading(day.date)}</h2>
                  <span
                    className={cn(
                      'tabular text-sm font-semibold',
                      day.net > 0 ? 'text-income' : 'text-muted-foreground'
                    )}
                  >
                    {day.net > 0 ? '+' : day.net < 0 ? '−' : ''}
                    {money(Math.abs(day.net))}
                  </span>
                </div>
                <ul className="overflow-hidden rounded-[22px] bg-card">
                  {day.items.map(t => {
                    const category = categoryByName.get(t.category);
                    const isIncome = t.type === 'income';
                    return (
                      <li key={t.id}>
                        <SwipeRow
                          actions={[
                            {
                              label: 'Edit',
                              icon: <Pencil className="size-[18px]" />,
                              onClick: () => openEdit(t),
                              className: 'bg-[#1d1530] dark:bg-[#3a2f57]',
                            },
                            {
                              label: 'Delete',
                              icon: <Trash2 className="size-[18px]" />,
                              onClick: () => setDeleting(t),
                              className: 'bg-[#c23a1f]',
                            },
                          ]}
                        >
                          <button
                            type="button"
                            onClick={() => setViewing(t)}
                            className="flex w-full items-center gap-3 px-4 py-3 text-left"
                          >
                            <CategoryIcon
                              icon={category?.icon}
                              color={category?.color}
                              fallback={isIncome ? '💰' : '📦'}
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[15px] font-semibold">
                                {t.description}
                              </span>
                              <span className="block truncate text-[13px] text-muted-foreground">
                                {t.category}
                                {t.bank ? `, ${t.bank}` : ''}
                              </span>
                            </span>
                            <span className={cn('tabular text-base font-bold', isIncome && 'text-income')}>
                              {isIncome ? '+' : ''}
                              {money(t.amount)}
                            </span>
                          </button>
                        </SwipeRow>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>

          {/* ---------- Wide screens: table + detail panel ---------- */}
          <div className="hidden items-start gap-5 lg:flex">
            <section aria-label="Entries" className="min-w-0 flex-[2] rounded-[28px] bg-card p-2">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] border-separate border-spacing-0 text-sm">
                  <thead>
                    <tr className="text-left text-xs text-muted-foreground">
                      <th scope="col" className="w-[12%] border-b px-4 py-2.5 font-medium">Date</th>
                      <th scope="col" className="w-[34%] border-b px-4 py-2.5 font-medium">Description</th>
                      <th scope="col" className="w-[20%] border-b px-4 py-2.5 font-medium">Category</th>
                      <th scope="col" className="w-[18%] border-b px-4 py-2.5 font-medium">Paid with</th>
                      <th scope="col" className="w-[16%] border-b px-4 py-2.5 text-right font-medium">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map(t => {
                      const isIncome = t.type === 'income';
                      const active = selected?.id === t.id;
                      const cell = cn('border-b border-border/70 px-4 py-3', active && 'bg-accent');
                      return (
                        <tr
                          key={t.id}
                          onClick={() => setSelectedId(t.id)}
                          className="cursor-pointer hover:[&>*]:bg-muted/50"
                        >
                          <td className={cn(cell, active ? 'font-semibold' : 'text-muted-foreground')}>
                            {formatShortDate(new Date(t.date))}
                          </td>
                          <th scope="row" className={cn(cell, 'text-left font-semibold')}>
                            <button
                              type="button"
                              className="text-left focus-visible:underline focus-visible:outline-none"
                              onClick={e => {
                                e.stopPropagation();
                                setSelectedId(t.id);
                              }}
                            >
                              {t.description}
                            </button>
                          </th>
                          <td className={cell}>{t.category}</td>
                          <td className={cn(cell, 'whitespace-nowrap text-muted-foreground')}>{paidWith(t)}</td>
                          <td className={cn(cell, 'tabular text-right font-bold', isIncome && 'text-income')}>
                            {isIncome ? '+' : ''}
                            {money(t.amount)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="text-[13px] text-muted-foreground">
                      <td className="border-t-[1.5px] border-foreground px-4 py-3.5 whitespace-nowrap">
                        {filtered.length} {filtered.length === 1 ? 'entry' : 'entries'}
                      </td>
                      <th scope="row" className="border-t-[1.5px] border-foreground px-4 py-3.5 text-left font-medium">
                        {money(incomeSum)} in, {money(expenseSum)} out
                      </th>
                      <td className="border-t-[1.5px] border-foreground px-4 py-3.5" />
                      <td className="border-t-[1.5px] border-foreground px-4 py-3.5 text-right">Net</td>
                      <td
                        className={cn(
                          'tabular border-t-[1.5px] border-foreground px-4 py-3.5 text-right text-[17px] font-extrabold',
                          incomeSum - expenseSum >= 0 ? 'text-income' : 'text-danger'
                        )}
                      >
                        {incomeSum - expenseSum >= 0 ? '+' : '−'}
                        {money(Math.abs(incomeSum - expenseSum))}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>

            {selected && (
              <aside
                aria-labelledby="detail-title"
                className="sticky top-8 flex min-w-[300px] flex-1 flex-col gap-[18px] rounded-[28px] bg-panel p-6 text-panel-foreground"
              >
                <div className="flex items-center gap-3">
                  <CategoryIcon
                    icon={categoryByName.get(selected.category)?.icon}
                    color={categoryByName.get(selected.category)?.color}
                    fallback={selected.type === 'income' ? '💰' : '📦'}
                    size="lg"
                  />
                  <h2 id="detail-title" className="font-display text-xl leading-6 font-bold tracking-[-0.02em]">
                    {selected.description}
                  </h2>
                </div>
                <BigAmount
                  amount={selected.amount}
                  currency={currency}
                  signed={selected.type === 'income'}
                  className={cn(
                    'text-5xl leading-[52px] tracking-[-0.04em]',
                    selected.type === 'income' && 'text-panel-income'
                  )}
                  symbolClassName="text-2xl text-panel-muted opacity-100"
                />
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-3 border-t border-white/10 pt-4 text-sm">
                  <DetailRow label="Type" value={selected.type === 'income' ? 'Income' : 'Expense'} />
                  <DetailRow label={selected.type === 'income' ? 'Source' : 'Category'} value={selected.category} />
                  <DetailRow
                    label="Date"
                    value={new Date(selected.date).toLocaleDateString('en-GB', {
                      weekday: 'long',
                      day: 'numeric',
                      month: 'long',
                    })}
                  />
                  <DetailRow
                    label={selected.type === 'income' ? 'Received via' : 'Paid with'}
                    value={selected.paymentMethod ? METHOD_LABELS[selected.paymentMethod] : '—'}
                  />
                  {selected.bank && <DetailRow label="Bank" value={selected.bank} />}
                  <DetailRow label="Notes" value={selected.notes || 'None'} muted={!selected.notes} />
                </dl>
                <div className="flex gap-2.5 pt-1">
                  <Button variant="saffron" className="h-12 flex-1 rounded-[15px] text-[15px]" onClick={() => openEdit(selected)}>
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    className="h-12 flex-1 rounded-[15px] border border-[#ff8a70]/50 text-[15px] text-[#ff9f88] hover:bg-[#ff8a70]/10 hover:text-[#ffb4a3]"
                    onClick={() => setDeleting(selected)}
                  >
                    Delete
                  </Button>
                </div>
              </aside>
            )}
          </div>
        </>
      )}

      <TransactionDetailDialog
        transaction={viewing}
        categories={categories}
        currency={currency}
        onOpenChange={open => {
          if (!open) setViewing(null);
        }}
        onEdit={t => {
          setViewing(null);
          openEdit(t);
        }}
        onDelete={t => {
          setViewing(null);
          setDeleting(t);
        }}
      />
      <DeleteTransactionDialog transaction={deleting} onOpenChange={() => setDeleting(null)} />
    </div>
  );
}

function stripSymbol(formatted: string) {
  return formatted.replace(/^[^\d-]+/, '');
}

function Figure({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-panel-muted">{label}</p>
      <p className={cn('tabular mt-0.5 truncate text-lg leading-[22px] font-bold', className)}>{value}</p>
    </div>
  );
}

function DetailRow({ label, value, muted = false }: { label: string; value: string; muted?: boolean }) {
  return (
    <>
      <dt className="text-panel-muted">{label}</dt>
      <dd className={cn('text-right', muted && 'text-panel-muted/70')}>{value}</dd>
    </>
  );
}
