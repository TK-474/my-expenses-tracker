'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Plus, Sparkles } from 'lucide-react';
import { useTransactions } from '@/context/transactions-context';
import { useAuth } from '@/context/auth-context';
import { useNewEntry } from '@/components/new-entry';
import {
  lastMonths,
  startOfMonth,
  endOfMonth,
  startOfDay,
  endOfDay,
  resolvePreset,
  fromInputDate,
  type DateRange,
} from '@/utils/dates';
import { cn } from '@/lib/utils';
import {
  formatCurrency,
  formatDate,
  formatDayLabel,
  formatShortDate,
} from '@/utils/formatters';
import { PAYMENT_METHODS } from '@/lib/constants';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FilterSelect } from '@/components/filter-select';
import {
  BigAmount,
  CategoryIcon,
  PaceBar,
  SectionTitle,
  Segmented,
} from '@/components/ledger';
import { IncomeExpenseChart } from '@/components/charts/income-expense-chart';
import { BudgetBar } from '@/features/categories/budget-bar';

const FALLBACK_COLORS = ['#8b7fd6', '#f4b740', '#ff7a6e', '#4fd1c1', '#f48fb1', '#7edc9c'];

const RANGE_OPTIONS = [
  { label: 'This month', value: 'thisMonth' },
  { label: 'Last month', value: 'lastMonth' },
  { label: 'Last 7 days', value: 'last7days' },
  { label: 'Last 30 days', value: 'last30days' },
  { label: 'This year', value: 'thisYear' },
  { label: 'All time', value: 'allTime' },
  { label: 'Custom range', value: 'custom' },
];

const WEEKDAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export default function DashboardPage() {
  const { hydrated, transactions, categories, settings, loadSampleData } =
    useTransactions();
  const { user } = useAuth();
  const { openNew, openEdit } = useNewEntry();
  const [seeding, setSeeding] = useState(false);
  const [rangeFilter, setRangeFilter] = useState('thisMonth');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [breakdown, setBreakdown] = useState<'expense' | 'income'>('expense');

  const currency = settings.currency;
  const money = (value: number) => formatCurrency(value, currency);
  const now = new Date();
  const categoryByName = useMemo(
    () => new Map(categories.map(c => [c.name, c])),
    [categories]
  );

  // Resolve the selected filter into a concrete range (null = all time) and a label
  const { range, rangeLabel } = useMemo<{
    range: DateRange | null;
    rangeLabel: string;
  }>(() => {
    if (rangeFilter === 'allTime') return { range: null, rangeLabel: 'All time' };
    if (rangeFilter === 'custom') {
      const start = customStart ? startOfDay(fromInputDate(customStart)) : null;
      const end = customEnd ? endOfDay(fromInputDate(customEnd)) : null;
      if (start && end && start <= end) {
        return {
          range: { start, end },
          rangeLabel: `${formatDate(start)} – ${formatDate(end)}`,
        };
      }
      return { range: null, rangeLabel: 'Custom range' };
    }
    return {
      range: resolvePreset(rangeFilter),
      rangeLabel: RANGE_OPTIONS.find(o => o.value === rangeFilter)?.label ?? '',
    };
  }, [rangeFilter, customStart, customEnd]);

  // Equal-length window immediately preceding the range, for comparisons
  const prevRange = useMemo<DateRange | null>(() => {
    if (!range) return null;
    const span = range.end.getTime() - range.start.getTime();
    return { start: new Date(range.start.getTime() - span), end: range.start };
  }, [range]);

  const stats = useMemo(() => {
    const monthStart = startOfMonth(now);
    const monthEnd = endOfMonth(now);
    const dayStart = startOfDay(now);
    const weekStart = startOfDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay()));

    let periodIncome = 0;
    let periodExpense = 0;
    let prevIncome = 0;
    let prevExpense = 0;
    let todayExpense = 0;
    let todayCount = 0;
    const week = [0, 0, 0, 0, 0, 0, 0];
    const expenseByCategory = new Map<string, number>();
    const incomeByCategory = new Map<string, number>();
    const monthByCategory = new Map<string, number>();

    for (const t of transactions) {
      const date = new Date(t.date);
      const isIncome = t.type === 'income';

      if (!range || (date >= range.start && date <= range.end)) {
        const map = isIncome ? incomeByCategory : expenseByCategory;
        map.set(t.category, (map.get(t.category) ?? 0) + t.amount);
        if (isIncome) periodIncome += t.amount;
        else periodExpense += t.amount;
      }
      if (prevRange && date >= prevRange.start && date < prevRange.end) {
        if (isIncome) prevIncome += t.amount;
        else prevExpense += t.amount;
      }
      if (isIncome) continue;
      // Budgets are a monthly, expense-only concept
      if (date >= monthStart && date <= monthEnd) {
        monthByCategory.set(t.category, (monthByCategory.get(t.category) ?? 0) + t.amount);
      }
      if (date >= dayStart) {
        todayExpense += t.amount;
        todayCount += 1;
      }
      if (date >= weekStart) week[date.getDay()] += t.amount;
    }

    const trendPoints = lastMonths(6).map((month, i, arr) => {
      let income = 0;
      let expense = 0;
      for (const t of transactions) {
        const d = new Date(t.date);
        if (d >= month.start && d <= month.end) {
          if (t.type === 'income') income += t.amount;
          else expense += t.amount;
        }
      }
      return { label: month.label, income, expense, emphasis: i === arr.length - 1 };
    });

    return {
      periodIncome,
      periodExpense,
      prevIncome,
      prevExpense,
      todayExpense,
      todayCount,
      week,
      expenseByCategory,
      incomeByCategory,
      monthByCategory,
      trendPoints,
      recent: transactions.slice(0, 6),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transactions, range, prevRange]);

  // Monthly budgets: what's left, and the pace bar's segments
  const budget = useMemo(() => {
    const budgeted = categories
      .filter(c => c.type === 'expense' && c.budget != null && c.budget > 0)
      .map(c => ({ category: c, spent: stats.monthByCategory.get(c.name) ?? 0 }));
    const total = budgeted.reduce((sum, b) => sum + b.category.budget!, 0);
    const spent = budgeted.reduce((sum, b) => sum + b.spent, 0);
    const segments = budgeted
      .filter(b => b.spent > 0)
      .sort((a, b) => b.spent - a.spent)
      .map((b, i) => ({
        label: b.category.name,
        value: b.spent,
        color: b.category.color ?? FALLBACK_COLORS[i % FALLBACK_COLORS.length],
      }));
    const ranked = [...budgeted].sort(
      (a, b) => b.spent / b.category.budget! - a.spent / a.category.budget!
    );
    return { budgeted: ranked, total, spent, left: total - spent, segments };
  }, [categories, stats.monthByCategory]);

  const monthLabel = now.toLocaleDateString('en-GB', { month: 'long' });
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const dayFraction = now.getDate() / daysInMonth;
  const usedFraction = budget.total > 0 ? budget.spent / budget.total : 0;
  const pace =
    usedFraction > 1
      ? { label: 'Over budget', className: 'bg-[#ff8a70]/20 text-[#ffb4a3]' }
      : usedFraction > dayFraction + 0.05
        ? { label: 'Ahead of pace', className: 'bg-saffron/20 text-saffron' }
        : { label: 'On track', className: 'bg-saffron/15 text-saffron' };
  const monthSpent = [...stats.monthByCategory.values()].reduce((a, b) => a + b, 0);

  const incomeDelta =
    stats.prevIncome > 0 ? (stats.periodIncome - stats.prevIncome) / stats.prevIncome : null;
  const expenseDelta =
    stats.prevExpense > 0 ? (stats.periodExpense - stats.prevExpense) / stats.prevExpense : null;

  const breakdownRows = useMemo(() => {
    const source = breakdown === 'expense' ? stats.expenseByCategory : stats.incomeByCategory;
    const rows = [...source.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
    const max = rows[0]?.[1] ?? 1;
    return rows.map(([name, value], i) => ({
      name,
      value,
      pct: (value / max) * 100,
      icon: categoryByName.get(name)?.icon,
      color: categoryByName.get(name)?.color ?? FALLBACK_COLORS[i % FALLBACK_COLORS.length],
    }));
  }, [breakdown, stats.expenseByCategory, stats.incomeByCategory, categoryByName]);

  const weekMax = Math.max(...stats.week, 1);
  const weekTotal = stats.week.reduce((a, b) => a + b, 0);
  const todayIndex = now.getDay();
  const initials = (user?.email ?? '?').slice(0, 2).toUpperCase();

  if (hydrated && transactions.length === 0) {
    return (
      <div className="mx-auto max-w-xl py-10">
        <div className="rounded-[28px] bg-panel p-7 text-panel-foreground">
          <p className="text-sm text-panel-muted">{monthLabel}</p>
          <h1 className="font-display mt-1 text-4xl font-extrabold tracking-[-0.03em]">
            A fresh start
          </h1>
          <p className="mt-3 text-panel-muted">
            Nothing recorded yet. Add your first entry, or load a few months of
            sample data to see how everything fits together.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button variant="saffron" size="lg" onClick={() => openNew()}>
              <Plus /> First entry
            </Button>
            <Button
              size="lg"
              className="bg-white/10 text-white hover:bg-white/15"
              disabled={seeding}
              onClick={async () => {
                setSeeding(true);
                await loadSampleData().catch(console.error);
                setSeeding(false);
              }}
            >
              <Sparkles /> {seeding ? 'Loading…' : 'Load sample data'}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const rangeControls = (
    <div className="flex flex-wrap items-center gap-2">
      <FilterSelect
        label="Period"
        value={rangeFilter}
        onValueChange={setRangeFilter}
        options={RANGE_OPTIONS}
      />
      {rangeFilter === 'custom' && (
        <div className="flex items-center gap-2">
          <Input
            type="date"
            aria-label="Start date"
            className="h-10 w-auto rounded-full"
            value={customStart}
            max={customEnd || undefined}
            onChange={e => setCustomStart(e.target.value)}
          />
          <span className="text-sm text-muted-foreground">to</span>
          <Input
            type="date"
            aria-label="End date"
            className="h-10 w-auto rounded-full"
            value={customEnd}
            min={customStart || undefined}
            onChange={e => setCustomEnd(e.target.value)}
          />
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-4 lg:space-y-5">
      <header className="flex items-end justify-between gap-3 px-1">
        <div>
          <h1 className="font-display text-[30px] leading-[34px] font-extrabold tracking-[-0.03em] lg:text-[38px] lg:leading-[42px]">
            {monthLabel}
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground lg:text-[15px]">
            {now.toLocaleDateString('en-GB', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
          </p>
        </div>
        <div className="hidden lg:block">{rangeControls}</div>
        <Link
          href="/settings"
          aria-label="Settings and account"
          className="press flex size-[42px] items-center justify-center rounded-full bg-[#e4def2] text-[15px] font-semibold text-[#1d1530] lg:hidden dark:bg-[#2b2240] dark:text-[#efeaf8]"
        >
          {initials}
        </Link>
      </header>

      <div className="px-1 lg:hidden">{rangeControls}</div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-5">
        {/* Hero: left to spend this month */}
        <section
          aria-labelledby="left-heading"
          className="rise-in flex flex-col gap-3 rounded-[28px] bg-panel px-[22px] pt-[22px] pb-5 text-panel-foreground lg:col-span-2 lg:gap-3.5 lg:px-7 lg:py-[26px]"
        >
          <h2 id="left-heading" className="text-sm text-panel-muted lg:text-[15px]">
            {budget.total > 0 ? 'Left to spend this month' : 'Spent this month'}
          </h2>
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <BigAmount
              amount={budget.total > 0 ? budget.left : monthSpent}
              currency={currency}
              className={cn(
                'text-[50px] leading-[54px] tracking-[-0.04em] sm:text-[56px] lg:text-[72px] lg:leading-[74px]',
                budget.left < 0 && 'text-[#ffb4a3]'
              )}
              symbolClassName="text-[24px] text-panel-muted opacity-100 lg:text-[32px]"
            />
            {budget.total > 0 && (
              <p className="hidden items-center gap-2 text-sm text-panel-muted lg:flex">
                <span className={cn('inline-flex h-[26px] items-center rounded-full px-2.5 text-[13px] font-semibold', pace.className)}>
                  {pace.label}
                </span>
                of {money(budget.total)} budgeted
              </p>
            )}
          </div>

          {budget.total > 0 ? (
            <>
              <PaceBar
                segments={budget.segments}
                total={budget.total}
                dayFraction={dayFraction}
                tickLabel={`Day ${now.getDate()}`}
                axis={[
                  `1 ${now.toLocaleDateString('en-GB', { month: 'short' })}`,
                  `${daysInMonth} ${now.toLocaleDateString('en-GB', { month: 'short' })}`,
                ]}
              />
              <div className="flex flex-wrap items-center gap-2 lg:hidden">
                <span className={cn('inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold', pace.className)}>
                  {pace.label}
                </span>
                <span className="text-[13px] text-panel-muted">
                  {Math.round(usedFraction * 100)}% of budgets used,{' '}
                  {Math.round(dayFraction * 100)}% of month gone
                </span>
              </div>
              {budget.segments.length > 0 && (
                <ul className="hidden grid-cols-3 gap-x-5 gap-y-2.5 border-t border-white/10 pt-3.5 lg:grid">
                  {budget.segments.slice(0, 6).map(segment => (
                    <li key={segment.label} className="flex items-center gap-2 text-[13px] text-panel-muted">
                      <span aria-hidden className="size-[9px] shrink-0 rounded-[3px]" style={{ backgroundColor: segment.color }} />
                      <span className="min-w-0 flex-1 truncate">{segment.label}</span>
                      <span className="tabular font-semibold text-white">{money(segment.value)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <p className="text-sm text-panel-muted">
              Give your categories a monthly budget to see what&rsquo;s left and
              whether you&rsquo;re on pace.{' '}
              <Link href="/categories" className="font-semibold text-saffron underline-offset-2 hover:underline">
                Set budgets
              </Link>
            </p>
          )}

          <div className="grid grid-cols-2 gap-3 border-t border-white/10 pt-3.5 lg:hidden">
            <div>
              <p className="text-[13px] text-panel-muted">Money in</p>
              <p className="tabular mt-0.5 text-xl font-bold text-panel-income">{money(stats.periodIncome)}</p>
            </div>
            <div>
              <p className="text-[13px] text-panel-muted">Money out</p>
              <p className="tabular mt-0.5 text-xl font-bold">{money(stats.periodExpense)}</p>
            </div>
            {rangeFilter !== 'thisMonth' && (
              <p className="col-span-2 -mt-1 text-xs text-panel-muted/80">{rangeLabel}</p>
            )}
          </div>
        </section>

        {/* Totals (wide screens) */}
        <section aria-label="Totals" className="hidden flex-col rounded-[28px] bg-card px-6 py-1.5 lg:flex">
          <TotalRow
            label="Money in"
            value={money(stats.periodIncome)}
            valueClassName="text-income"
            note={deltaNote(incomeDelta, 'more', 'less', rangeLabel)}
          />
          <TotalRow
            label="Money out"
            value={money(stats.periodExpense)}
            note={deltaNote(expenseDelta, 'more', 'less', rangeLabel)}
          />
          <TotalRow
            label="Spent today"
            value={money(stats.todayExpense)}
            note={
              stats.todayCount === 0
                ? 'Nothing yet today'
                : stats.todayCount === 1
                  ? '1 entry'
                  : `${stats.todayCount} entries`
            }
            last
          />
        </section>

        {/* This week (phones) */}
        <section aria-labelledby="week-heading" className="rounded-3xl bg-card px-[18px] pt-[18px] pb-3.5 lg:hidden">
          <SectionTitle
            id="week-heading"
            action={<span className="tabular text-[15px] font-semibold text-muted-foreground">{money(weekTotal)}</span>}
          >
            This week
          </SectionTitle>
          <div
            role="img"
            aria-label={`Daily spending this week, Sunday to Saturday. Today ${money(stats.week[todayIndex])}.`}
            className="mt-3.5 grid h-24 grid-cols-7 items-end gap-2.5"
          >
            {stats.week.map((value, i) => {
              const isToday = i === todayIndex;
              const future = i > todayIndex;
              return (
                <div key={i} className="flex h-full flex-col items-center justify-end gap-1">
                  {isToday && value > 0 && (
                    <span className="tabular text-[11px] leading-[13px] font-bold">
                      {formatCurrency(value, currency).replace(/^[^\d]+/, '')}
                    </span>
                  )}
                  <div
                    className={cn(
                      'bar-grow w-full rounded-lg',
                      isToday ? 'bg-saffron' : value > 0 ? 'bg-[#d3cbe8] dark:bg-[#3d3358]' : 'bg-track',
                      future && 'opacity-50'
                    )}
                    style={{
                      height: value > 0 ? `${Math.max((value / weekMax) * 74, 6)}px` : '4px',
                      '--stagger': i,
                    } as React.CSSProperties}
                  />
                </div>
              );
            })}
          </div>
          <div className="mt-1.5 grid grid-cols-7 gap-2.5 text-center text-xs text-muted-foreground" aria-hidden>
            {WEEKDAY_LETTERS.map((letter, i) => (
              <span key={i} className={cn(i === todayIndex && 'font-semibold text-foreground')}>
                {letter}
              </span>
            ))}
          </div>
        </section>

        {/* Budgets: swipeable tiles on phones */}
        <section aria-labelledby="budgets-heading-m" className="space-y-2.5 lg:hidden">
          <SectionTitle
            id="budgets-heading-m"
            className="px-1"
            action={<Link href="/categories" className="text-sm font-semibold text-link">See all</Link>}
          >
            Budgets
          </SectionTitle>
          {budget.budgeted.length === 0 ? (
            <EmptyBudgets />
          ) : (
            <div className="no-scrollbar -mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1">
              {budget.budgeted.slice(0, 8).map(({ category, spent }) => {
                const over = spent > category.budget!;
                return (
                  <Link
                    key={category.id}
                    href="/categories"
                    className="press flex w-[148px] shrink-0 flex-col gap-2.5 rounded-[22px] bg-card p-3.5"
                  >
                    <CategoryIcon icon={category.icon} color={category.color} size="sm" />
                    <div>
                      <p className="truncate text-sm font-semibold">{category.name}</p>
                      <p className={cn('tabular mt-0.5 text-[13px] font-semibold', over ? 'text-danger' : 'text-muted-foreground')}>
                        {over
                          ? `${money(spent - category.budget!)} over`
                          : `${money(category.budget! - spent)} left`}
                      </p>
                    </div>
                    <BudgetBar spent={spent} budget={category.budget!} />
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {/* Budgets list (wide screens) */}
        <section aria-labelledby="budgets-heading" className="hidden flex-col gap-4 rounded-[28px] bg-card px-6 py-[22px] lg:flex">
          <SectionTitle
            id="budgets-heading"
            action={<Link href="/categories" className="text-sm font-semibold text-link">Manage</Link>}
          >
            Budgets
          </SectionTitle>
          {budget.budgeted.length === 0 ? (
            <EmptyBudgets />
          ) : (
            budget.budgeted.slice(0, 5).map(({ category, spent }) => {
              const over = spent > category.budget!;
              return (
                <div key={category.id} className="space-y-[7px]">
                  <div className="flex justify-between gap-2 text-sm">
                    <span className="truncate font-medium">{category.name}</span>
                    <span className={cn('tabular shrink-0 font-semibold', over ? 'text-danger' : 'text-muted-foreground')}>
                      {over
                        ? `${money(spent - category.budget!)} over`
                        : `${money(category.budget! - spent)} left`}
                    </span>
                  </div>
                  <BudgetBar spent={spent} budget={category.budget!} className="h-2" />
                </div>
              );
            })
          )}
        </section>

        {/* Where it went */}
        <section aria-labelledby="where-heading" className="flex flex-col gap-3.5 rounded-3xl bg-card px-[18px] py-[18px] lg:rounded-[28px] lg:px-6 lg:py-[22px]">
          <SectionTitle
            id="where-heading"
            action={
              <Segmented
                label="Breakdown type"
                size="sm"
                className="bg-muted"
                value={breakdown}
                onChange={setBreakdown}
                options={[
                  { value: 'expense', label: 'Spending' },
                  { value: 'income', label: 'Income' },
                ]}
              />
            }
          >
            Where it went
          </SectionTitle>
          {breakdownRows.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No {breakdown === 'expense' ? 'spending' : 'income'} in this period.
            </p>
          ) : (
            <ul className="space-y-3">
              {breakdownRows.map(row => (
                <li key={row.name} className="grid grid-cols-[minmax(0,8rem)_1fr_auto] items-center gap-2.5 text-sm">
                  <span className="flex min-w-0 items-center gap-1.5">
                    {row.icon && <span aria-hidden>{row.icon}</span>}
                    <span className="truncate">{row.name}</span>
                  </span>
                  <span className="h-2.5 rounded-full bg-track">
                    <span className="block h-2.5 rounded-full" style={{ width: `${row.pct}%`, backgroundColor: row.color }} />
                  </span>
                  <span className="tabular text-right font-semibold">{money(row.value)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Six months */}
        <section aria-labelledby="six-heading" className="flex flex-col gap-3 rounded-3xl bg-card px-[18px] py-[18px] lg:rounded-[28px] lg:px-6 lg:py-[22px]">
          <SectionTitle id="six-heading">Six months</SectionTitle>
          <IncomeExpenseChart points={stats.trendPoints} formatValue={money} />
        </section>

        {/* Recent (phones) */}
        <section aria-labelledby="recent-heading-m" className="space-y-2.5 lg:hidden">
          <SectionTitle
            id="recent-heading-m"
            className="px-1"
            action={<Link href="/transactions" className="text-sm font-semibold text-link">See all</Link>}
          >
            Recent
          </SectionTitle>
          <ul className="rounded-3xl bg-card py-1">
            {stats.recent.map(t => {
              const category = categoryByName.get(t.category);
              const isIncome = t.type === 'income';
              return (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => openEdit(t)}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-muted/60"
                  >
                    <CategoryIcon icon={category?.icon} color={category?.color} fallback={isIncome ? '💰' : '📦'} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold">{t.description}</span>
                      <span className="block text-[13px] text-muted-foreground">{t.category}</span>
                    </span>
                    <span className="text-right">
                      <span className={cn('tabular block text-base font-bold', isIncome && 'text-income')}>
                        {isIncome ? '+' : ''}
                        {money(t.amount)}
                      </span>
                      <span className="block text-xs text-muted-foreground">{formatDayLabel(new Date(t.date))}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Latest entries (wide screens) */}
        <section aria-labelledby="latest-heading" className="hidden rounded-[28px] bg-card px-2 pt-[22px] pb-2 lg:col-span-3 lg:block">
          <SectionTitle
            id="latest-heading"
            className="px-4 pb-3"
            action={<Link href="/transactions" className="text-sm font-semibold text-link">Open Activity</Link>}
          >
            Latest entries
          </SectionTitle>
          <table className="w-full border-separate border-spacing-0 text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th scope="col" className="w-[13%] border-b px-4 py-2.5 font-medium">Date</th>
                <th scope="col" className="w-[33%] border-b px-4 py-2.5 font-medium">Description</th>
                <th scope="col" className="w-[21%] border-b px-4 py-2.5 font-medium">Category</th>
                <th scope="col" className="w-[19%] border-b px-4 py-2.5 font-medium">Paid with</th>
                <th scope="col" className="w-[14%] border-b px-4 py-2.5 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              {stats.recent.map((t, i) => {
                const category = categoryByName.get(t.category);
                const isIncome = t.type === 'income';
                const last = i === stats.recent.length - 1;
                const cell = cn('px-4 py-3', !last && 'border-b border-border/70');
                return (
                  <tr
                    key={t.id}
                    onClick={() => openEdit(t)}
                    className="cursor-pointer hover:bg-muted/50"
                  >
                    <td className={cn(cell, 'text-muted-foreground')}>{formatShortDate(new Date(t.date))}</td>
                    <th scope="row" className={cn(cell, 'text-left font-semibold')}>{t.description}</th>
                    <td className={cell}>
                      <span className="inline-flex items-center gap-2">
                        <span aria-hidden className="size-2 rounded-[3px]" style={{ backgroundColor: category?.color ?? '#9a93a8' }} />
                        {t.category}
                      </span>
                    </td>
                    <td className={cn(cell, 'text-muted-foreground')}>
                      {methodLabel(t.paymentMethod)}
                      {t.bank ? `, ${t.bank}` : ''}
                    </td>
                    <td className={cn(cell, 'tabular text-right font-semibold', isIncome && 'text-income')}>
                      {isIncome ? '+' : ''}
                      {money(t.amount)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}

function methodLabel(method?: string) {
  if (!method) return '—';
  if (method === 'digital') return 'Digital wallet';
  if (method === 'card') return 'Card';
  return PAYMENT_METHODS.find(m => m.value === method)?.label ?? method;
}

function deltaNote(delta: number | null, up: string, down: string, rangeLabel: string) {
  if (delta === null) return rangeLabel;
  const pct = Math.abs(Math.round(delta * 100));
  return `${pct}% ${delta >= 0 ? up : down} than the period before`;
}

function TotalRow({
  label,
  value,
  note,
  valueClassName,
  last = false,
}: {
  label: string;
  value: string;
  note: string;
  valueClassName?: string;
  last?: boolean;
}) {
  return (
    <div className={cn('py-[18px]', !last && 'border-b border-border')}>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className={cn('tabular mt-1 text-[30px] leading-[34px] font-extrabold tracking-[-0.03em]', valueClassName)}>
        {value}
      </p>
      <p className="mt-1 text-[13px] text-muted-foreground">{note}</p>
    </div>
  );
}

function EmptyBudgets() {
  return (
    <div className="rounded-[22px] bg-card p-5 text-center lg:bg-transparent lg:p-2">
      <p className="text-sm text-muted-foreground">
        No budgets yet. Give a category a monthly limit to track it here.
      </p>
      <Button asChild variant="outline" className="mt-3">
        <Link href="/categories">
          Set up budgets <ArrowRight />
        </Link>
      </Button>
    </div>
  );
}
