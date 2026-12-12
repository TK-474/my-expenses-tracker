'use client';

import { useMemo, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Category, TransactionType } from '@/types';
import { useTransactions } from '@/context/transactions-context';
import { startOfMonth, endOfMonth } from '@/utils/dates';
import { cn } from '@/lib/utils';
import { formatCurrency } from '@/utils/formatters';
import { Button } from '@/components/ui/button';
import { CategoryIcon, PageHeader, Segmented } from '@/components/ledger';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { CategoryFormDialog } from '@/features/categories/category-form-dialog';
import { BudgetBar } from '@/features/categories/budget-bar';

export default function CategoriesPage() {
  const { hydrated, transactions, categories, settings, deleteCategory } = useTransactions();
  const currency = settings.currency;
  const money = (value: number) => formatCurrency(value, currency);

  const [view, setView] = useState<TransactionType>('expense');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);

  // This month's total and entry counts per category name
  const stats = useMemo(() => {
    const monthStart = startOfMonth();
    const monthEnd = endOfMonth();
    const map = new Map<string, { monthTotal: number; monthCount: number; count: number }>();
    for (const t of transactions) {
      const entry = map.get(t.category) ?? { monthTotal: 0, monthCount: 0, count: 0 };
      entry.count += 1;
      const date = new Date(t.date);
      if (date >= monthStart && date <= monthEnd) {
        entry.monthTotal += t.amount;
        entry.monthCount += 1;
      }
      map.set(t.category, entry);
    }
    return map;
  }, [transactions]);

  const shown = useMemo(() => {
    const list = categories.filter(c => c.type === view);
    if (view === 'income') return list;
    // Budgeted categories first, the tightest at the top; unbudgeted after
    const ratio = (c: Category) =>
      c.budget ? (stats.get(c.name)?.monthTotal ?? 0) / c.budget : -1;
    return [...list].sort((a, b) => ratio(b) - ratio(a));
  }, [categories, view, stats]);

  const overview = useMemo(() => {
    const budgeted = categories.filter(c => c.type === 'expense' && c.budget && c.budget > 0);
    const total = budgeted.reduce((sum, c) => sum + c.budget!, 0);
    const spent = budgeted.reduce((sum, c) => sum + (stats.get(c.name)?.monthTotal ?? 0), 0);
    const over = budgeted.filter(c => (stats.get(c.name)?.monthTotal ?? 0) > c.budget!).length;
    const unbudgeted = categories.filter(c => c.type === 'expense' && !(c.budget && c.budget > 0)).length;
    return { total, spent, over, unbudgeted };
  }, [categories, stats]);

  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const dayFraction = now.getDate() / daysInMonth;
  const usedFraction = overview.total > 0 ? overview.spent / overview.total : 0;
  const daysLeft = daysInMonth - now.getDate();
  const deletingCount = deleting ? stats.get(deleting.name)?.count ?? 0 : 0;

  function openNew() {
    setEditing(null);
    setFormOpen(true);
  }
  function edit(category: Category) {
    setEditing(category);
    setFormOpen(true);
  }

  return (
    <div className="space-y-3.5 lg:space-y-5">
      <PageHeader
        title="Budgets"
        actions={
          <>
            <Segmented
              label="Category type"
              className="hidden lg:inline-flex"
              value={view}
              onChange={setView}
              options={[
                { value: 'expense', label: 'Spending' },
                { value: 'income', label: 'Income sources' },
              ]}
            />
            <Button
              onClick={openNew}
              aria-label={view === 'income' ? 'New income source' : 'New category'}
              className="size-[42px] rounded-full bg-panel p-0 text-panel-foreground hover:bg-panel/90 lg:h-11 lg:w-auto lg:rounded-[15px] lg:px-[18px] lg:text-[15px]"
            >
              <Plus className="size-5 text-saffron" strokeWidth={2.6} />
              <span className="hidden lg:inline">{view === 'income' ? 'New source' : 'New category'}</span>
            </Button>
          </>
        }
      />

      <Segmented
        label="Category type"
        className="flex w-full rounded-[18px] lg:hidden"
        value={view}
        onChange={setView}
        options={[
          { value: 'expense', label: 'Spending' },
          { value: 'income', label: 'Income sources' },
        ]}
      />

      {view === 'expense' && overview.total > 0 && (
        <section
          aria-labelledby="overview-heading"
          className="flex flex-col gap-2.5 rounded-[26px] bg-panel px-5 py-[18px] text-panel-foreground lg:flex-row lg:flex-wrap lg:items-center lg:gap-x-12 lg:gap-y-6 lg:rounded-[28px] lg:px-7 lg:py-[26px]"
        >
          <div className="flex min-w-0 flex-col gap-2.5 lg:flex-[1_1_360px] lg:gap-3">
            <h2 id="overview-heading" className="hidden text-[15px] text-panel-muted lg:block">
              Spent against budgets this month
            </h2>
            <div className="flex items-baseline justify-between gap-3">
              <p className="tabular text-[26px] leading-[30px] font-extrabold tracking-[-0.03em] lg:text-[52px] lg:leading-[56px] lg:tracking-[-0.04em]">
                {money(overview.spent)}{' '}
                <span className="font-sans text-[15px] font-medium tracking-normal text-panel-muted lg:text-[22px]">
                  of {money(overview.total)}
                </span>
              </p>
              <span
                className={cn(
                  'inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-xs font-semibold lg:hidden',
                  usedFraction > 1
                    ? 'bg-[#ff8a70]/20 text-[#ffb4a3]'
                    : 'bg-saffron/15 text-saffron'
                )}
              >
                {usedFraction > 1 ? 'Over budget' : usedFraction > dayFraction + 0.05 ? 'Ahead of pace' : 'On track'}
              </span>
            </div>
            <div className="relative pt-1">
              <div className="h-2.5 rounded-full bg-panel-track lg:h-3">
                <div
                  className="fill-x h-full rounded-full bg-white"
                  style={{ width: `${Math.min(usedFraction, 1) * 100}%` }}
                />
              </div>
              <div
                aria-hidden
                className="absolute top-0 -ml-px h-[18px] w-[3px] rounded-full bg-saffron lg:h-5"
                style={{ left: `${dayFraction * 100}%` }}
              />
            </div>
            <p className="text-[13px] text-panel-muted">
              {overview.over > 0
                ? `${overview.over} ${overview.over === 1 ? 'category' : 'categories'} over, `
                : ''}
              {daysLeft} {daysLeft === 1 ? 'day' : 'days'} to go. The saffron line marks today.
            </p>
          </div>
          <div className="hidden grid-cols-3 gap-4 lg:grid lg:flex-[1_1_300px]">
            <Stat label="Left" value={money(Math.max(overview.total - overview.spent, 0))} />
            <Stat label="Over budget" value={String(overview.over)} danger={overview.over > 0} />
            <Stat label="No budget set" value={String(overview.unbudgeted)} />
          </div>
        </section>
      )}

      {!hydrated ? (
        <p className="py-12 text-center text-sm text-muted-foreground">Loading…</p>
      ) : shown.length === 0 ? (
        <div className="rounded-3xl bg-card px-6 py-10 text-center">
          <p className="font-display text-xl font-bold">
            {view === 'income' ? 'No income sources yet' : 'No categories yet'}
          </p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
            {view === 'income'
              ? 'Add one to sort the money coming in.'
              : 'Add a category to group your spending and give it a budget.'}
          </p>
          <Button variant="saffron" className="mt-4" onClick={openNew}>
            <Plus /> {view === 'income' ? 'New source' : 'New category'}
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-[repeat(auto-fill,minmax(250px,1fr))] lg:gap-4">
          {shown.map(category => {
            const stat = stats.get(category.name);
            const spent = stat?.monthTotal ?? 0;
            const monthCount = stat?.monthCount ?? 0;
            const isIncome = category.type === 'income';
            const hasBudget = !isIncome && category.budget != null && category.budget > 0;
            const over = hasBudget && spent > category.budget!;
            return (
              <article
                key={category.id}
                className="flex min-w-0 flex-col gap-2.5 rounded-[22px] bg-card p-3.5 lg:gap-3 lg:rounded-3xl lg:px-5 lg:py-[18px]"
              >
                <div className="flex items-start justify-between gap-1 lg:items-center lg:gap-3">
                  <CategoryIcon icon={category.icon} color={category.color} fallback={isIncome ? '💰' : '📦'} />
                  <div className="hidden min-w-0 flex-1 lg:block">
                    <h3 className="truncate text-[15px] font-semibold">{category.name}</h3>
                    <p className="text-xs text-muted-foreground">
                      {monthCount === 0 ? 'Nothing this month' : `${monthCount} ${monthCount === 1 ? 'entry' : 'entries'} this month`}
                    </p>
                  </div>
                  <div className="flex items-center">
                    <button
                      type="button"
                      aria-label={`Edit ${category.name}`}
                      onClick={() => edit(category)}
                      className="flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <Pencil className="size-[15px]" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${category.name}`}
                      onClick={() => setDeleting(category)}
                      className="flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-danger"
                    >
                      <Trash2 className="size-[15px]" />
                    </button>
                  </div>
                </div>
                <div className="lg:hidden">
                  <h3 className="truncate text-sm font-semibold">{category.name}</h3>
                </div>
                <p className={cn('tabular text-[15px] leading-[19px] font-bold lg:text-[26px] lg:leading-[30px] lg:font-extrabold lg:tracking-[-0.03em]', isIncome && 'text-income')}>
                  {isIncome ? '+' : ''}
                  {money(spent)}
                </p>
                {hasBudget ? (
                  <>
                    <BudgetBar spent={spent} budget={category.budget!} className="lg:h-2" />
                    <p className={cn('tabular text-xs leading-4 font-semibold lg:text-[13px]', over ? 'text-danger' : 'text-muted-foreground')}>
                      {over
                        ? `${money(spent - category.budget!)} over ${money(category.budget!)}`
                        : `${money(category.budget! - spent)} left of ${money(category.budget!)}`}
                    </p>
                  </>
                ) : isIncome ? (
                  <p className="text-xs text-muted-foreground lg:text-[13px]">Received this month</p>
                ) : (
                  <button
                    type="button"
                    onClick={() => edit(category)}
                    className="text-left text-xs font-semibold text-link lg:text-[13px]"
                  >
                    No budget yet. Set one
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}

      <CategoryFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        category={editing}
        defaultType={view}
      />

      <Dialog open={!!deleting} onOpenChange={() => setDeleting(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete this category?</DialogTitle>
            <DialogDescription>
              {deleting && (
                <>
                  &ldquo;{deleting.name}&rdquo; will be deleted.
                  {deletingCount > 0 && (
                    <>
                      {' '}
                      Its {deletingCount} {deletingCount === 1 ? 'entry keeps' : 'entries keep'} the
                      label but won&rsquo;t match a category any more.
                    </>
                  )}
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" size="lg" onClick={() => setDeleting(null)}>
              Keep it
            </Button>
            <Button
              variant="destructive"
              size="lg"
              onClick={async () => {
                if (deleting) await deleteCategory(deleting.id).catch(console.error);
                setDeleting(null);
              }}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Stat({ label, value, danger = false }: { label: string; value: string; danger?: boolean }) {
  return (
    <div>
      <p className="text-[13px] text-panel-muted">{label}</p>
      <p className={cn('tabular mt-1 text-2xl font-bold', danger && 'text-[#ff9f88]')}>{value}</p>
    </div>
  );
}
