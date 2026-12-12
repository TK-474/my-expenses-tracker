'use client';

import { useMemo, useState } from 'react';
import { Ban, ChevronRight, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { Subscription } from '@/types';
import { useTransactions } from '@/context/transactions-context';
import { useNewEntry } from '@/components/new-entry';
import { SUBSCRIPTIONS_CATEGORY } from '@/lib/constants';
import { cn } from '@/lib/utils';
import { formatCurrency } from '@/utils/formatters';
import { daysUntilRenewal, nextRenewal } from '@/utils/subscriptions';
import { Button } from '@/components/ui/button';
import { BigAmount, PageHeader, SectionTitle } from '@/components/ledger';
import { SwipeRow } from '@/components/swipe-row';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { SubscriptionFormDialog } from '@/features/subscriptions/subscription-form-dialog';

const METHOD_LABELS: Record<string, string> = {
  cash: 'Cash',
  card: 'Card',
  digital: 'Digital wallet',
  other: 'Other',
};

function renewalText(sub: Subscription, long = false) {
  const days = daysUntilRenewal(sub);
  const date = nextRenewal(sub);
  if (days === 0) return 'Renews today';
  if (days === 1) return 'Renews tomorrow';
  if (days <= 7) {
    return long
      ? `Renews in ${days} days, ${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`
      : `Renews in ${days} days`;
  }
  return `Renews ${date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    ...(date.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }),
  })}`;
}

function inDaysText(days: number) {
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return `In ${days} days`;
}

export default function SubscriptionsPage() {
  const { hydrated, subscriptions, settings, updateSubscription, deleteSubscription } =
    useTransactions();
  const { openNew } = useNewEntry();
  const currency = settings.currency;
  const money = (value: number) => formatCurrency(value, currency);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Subscription | null>(null);
  const [deleting, setDeleting] = useState<Subscription | null>(null);
  const [showCancelled, setShowCancelled] = useState(false);

  const { active, cancelled, monthlyBurn, yearlyTotal, upcoming } = useMemo(() => {
    const active = subscriptions
      .filter(s => s.status === 'active')
      .sort((a, b) => daysUntilRenewal(a) - daysUntilRenewal(b));
    return {
      active,
      cancelled: subscriptions.filter(s => s.status === 'cancelled'),
      // Each cadence counts toward its own figure; yearly plans aren't spread monthly
      monthlyBurn: active.filter(s => s.cadence === 'monthly').reduce((sum, s) => sum + s.amount, 0),
      yearlyTotal: active.filter(s => s.cadence === 'yearly').reduce((sum, s) => sum + s.amount, 0),
      upcoming: active.filter(s => daysUntilRenewal(s) <= 30),
    };
  }, [subscriptions]);

  const next = active[0];

  function openNewSub() {
    setEditing(null);
    setFormOpen(true);
  }
  function edit(sub: Subscription) {
    setEditing(sub);
    setFormOpen(true);
  }
  function setStatus(sub: Subscription, status: Subscription['status']) {
    updateSubscription({ id: sub.id, status }).catch(console.error);
  }
  function logPayment(sub: Subscription) {
    openNew({
      type: 'expense',
      amount: sub.amount,
      description: sub.name,
      category: SUBSCRIPTIONS_CATEGORY.name,
      paymentMethod: sub.paymentMethod,
      bank: sub.bank,
    });
  }
  const method = (sub: Subscription) =>
    sub.paymentMethod
      ? `${METHOD_LABELS[sub.paymentMethod]}${sub.bank ? `, ${sub.bank}` : ''}`
      : 'No payment method';

  return (
    <div className="space-y-3.5 lg:space-y-5">
      <PageHeader
        title="Recurring"
        actions={
          <Button
            onClick={openNewSub}
            aria-label="New subscription"
            className="size-[42px] rounded-full bg-panel p-0 text-panel-foreground hover:bg-panel/90 lg:h-11 lg:w-auto lg:rounded-[15px] lg:px-[18px] lg:text-[15px]"
          >
            <Plus className="size-5 text-saffron" strokeWidth={2.6} />
            <span className="hidden lg:inline">New subscription</span>
          </Button>
        }
      />

      {!hydrated ? (
        <p className="py-12 text-center text-sm text-muted-foreground">Loading…</p>
      ) : subscriptions.length === 0 ? (
        <div className="rounded-[28px] bg-panel p-7 text-panel-foreground">
          <h2 className="font-display text-2xl font-extrabold tracking-[-0.02em]">Nothing recurring yet</h2>
          <p className="mt-2 max-w-md text-panel-muted">
            Add the services you pay for regularly to see your monthly total and
            what renews next.
          </p>
          <Button variant="saffron" size="lg" className="mt-5" onClick={openNewSub}>
            <Plus /> Add a subscription
          </Button>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-4 lg:flex-row lg:gap-5">
            {/* Hero */}
            <section
              aria-labelledby="burn-heading"
              className="flex flex-col gap-1.5 rounded-[28px] bg-panel px-[22px] py-5 text-panel-foreground lg:flex-[2] lg:gap-2 lg:px-7 lg:py-[26px]"
            >
              <h2 id="burn-heading" className="text-sm text-panel-muted lg:text-[15px]">
                {monthlyBurn > 0 || yearlyTotal === 0 ? 'Every month' : 'Yearly plans'}
              </h2>
              <BigAmount
                amount={monthlyBurn > 0 || yearlyTotal === 0 ? monthlyBurn : yearlyTotal}
                currency={currency}
                className="text-[46px] leading-[50px] tracking-[-0.04em] lg:text-[68px] lg:leading-[72px]"
                symbolClassName="text-2xl text-panel-muted opacity-100 lg:text-[30px]"
              />
              {monthlyBurn > 0 && yearlyTotal > 0 && (
                <p className="tabular text-sm text-panel-muted lg:text-[15px]">
                  Plus {money(yearlyTotal)} a year in yearly plans
                </p>
              )}
              {next && (
                <p className="mt-2.5 flex flex-wrap items-center gap-2 text-[13px] text-panel-muted lg:hidden">
                  <span className="inline-flex h-[26px] items-center rounded-full bg-saffron px-2.5 font-bold text-[#1d1530]">
                    {inDaysText(daysUntilRenewal(next))}
                  </span>
                  {next.name} renews, {money(next.amount)}
                </p>
              )}
              <div className="mt-3.5 hidden grid-cols-3 gap-4 border-t border-white/10 pt-4 lg:grid">
                <Stat label="Active" value={String(active.length)} />
                <Stat label="Over a year" value={money(monthlyBurn * 12 + yearlyTotal)} />
                <Stat label="Cancelled" value={String(cancelled.length)} />
              </div>
            </section>

            {/* Next 30 days (wide screens) */}
            <section
              aria-labelledby="next-heading"
              className="hidden flex-col gap-3.5 rounded-[28px] bg-card px-6 py-[22px] lg:flex lg:flex-1"
            >
              <SectionTitle id="next-heading">Next 30 days</SectionTitle>
              {upcoming.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing renews in the next month.</p>
              ) : (
                upcoming.slice(0, 5).map(sub => {
                  const days = daysUntilRenewal(sub);
                  const date = nextRenewal(sub);
                  const soon = days <= 3;
                  return (
                    <div key={sub.id} className="flex items-center gap-3.5">
                      <div
                        className={cn(
                          'font-display flex size-12 shrink-0 flex-col items-center justify-center rounded-[14px] leading-none',
                          soon ? 'bg-saffron text-[#1d1530]' : 'bg-muted'
                        )}
                      >
                        <span className="text-lg font-extrabold">{date.getDate()}</span>
                        <span className="mt-0.5 text-[11px] font-semibold">
                          {date.toLocaleDateString('en-GB', { month: 'short' })}
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-semibold">{sub.name}</p>
                        <p className={cn('text-[13px]', soon ? 'text-danger' : 'text-muted-foreground')}>
                          {inDaysText(days)}
                        </p>
                      </div>
                      <span className="tabular text-[15px] font-bold">{money(sub.amount)}</span>
                    </div>
                  );
                })
              )}
            </section>
          </div>

          <p className="px-1.5 text-[13px] text-muted-foreground lg:text-sm">
            These don&rsquo;t go into Activity on their own. Tap Log when a charge
            actually goes through.
          </p>

          {active.length > 0 && (
            <>
              {/* Phones: one list, swipe for more */}
              <ul className="overflow-hidden rounded-3xl bg-card lg:hidden">
                {active.map(sub => {
                  const soon = daysUntilRenewal(sub) <= 3;
                  return (
                    <li key={sub.id}>
                      <SwipeRow
                        actions={[
                          { label: 'Edit', icon: <Pencil className="size-[18px]" />, onClick: () => edit(sub), className: 'bg-[#1d1530] dark:bg-[#3a2f57]' },
                          { label: 'Cancel', icon: <Ban className="size-[18px]" />, onClick: () => setStatus(sub, 'cancelled'), className: 'bg-[#6a6378]' },
                          { label: 'Delete', icon: <Trash2 className="size-[18px]" />, onClick: () => setDeleting(sub), className: 'bg-[#c23a1f]' },
                        ]}
                      >
                        <div className="flex items-center gap-3 py-2.5 pr-3 pl-4">
                          <button
                            type="button"
                            onClick={() => edit(sub)}
                            className="flex min-w-0 flex-1 items-center gap-3 text-left"
                          >
                            <Monogram name={sub.name} />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[15px] font-semibold">{sub.name}</span>
                              <span className={cn('block text-[13px]', soon ? 'font-semibold text-danger' : 'text-muted-foreground')}>
                                {renewalText(sub)}
                              </span>
                            </span>
                            <span className="text-right">
                              <span className="tabular block text-[15px] font-bold">{money(sub.amount)}</span>
                              <span className="block text-xs text-muted-foreground">
                                {sub.cadence === 'yearly' ? 'a year' : 'a month'}
                              </span>
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => logPayment(sub)}
                            aria-label={`Log payment for ${sub.name}`}
                            className="press h-[34px] rounded-full bg-muted px-3 text-[13px] font-bold"
                          >
                            Log
                          </button>
                        </div>
                      </SwipeRow>
                    </li>
                  );
                })}
              </ul>

              {/* Wide screens: cards */}
              <div className="hidden grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4 lg:grid">
                {active.map(sub => {
                  const soon = daysUntilRenewal(sub) <= 3;
                  return (
                    <article key={sub.id} className="flex flex-col gap-3.5 rounded-3xl bg-card p-5">
                      <div className="flex items-center gap-3">
                        <Monogram name={sub.name} large />
                        <div className="min-w-0 flex-1">
                          <h3 className="truncate text-base font-semibold">{sub.name}</h3>
                          <p className="truncate text-[13px] text-muted-foreground">{method(sub)}</p>
                        </div>
                        <div className="flex">
                          <IconButton label={`Edit ${sub.name}`} onClick={() => edit(sub)}><Pencil /></IconButton>
                          <IconButton label={`Cancel ${sub.name}`} onClick={() => setStatus(sub, 'cancelled')}><Ban /></IconButton>
                          <IconButton label={`Delete ${sub.name}`} onClick={() => setDeleting(sub)} danger><Trash2 /></IconButton>
                        </div>
                      </div>
                      <div>
                        <p className="tabular text-[30px] leading-[34px] font-extrabold tracking-[-0.03em]">
                          {money(sub.amount)}
                          <span className="ml-1.5 font-sans text-sm font-medium tracking-normal text-muted-foreground">
                            {sub.cadence === 'yearly' ? 'a year' : 'a month'}
                          </span>
                        </p>
                        <p className={cn('mt-1 text-[13px]', soon ? 'font-semibold text-danger' : 'text-muted-foreground')}>
                          {renewalText(sub, true)}
                        </p>
                      </div>
                      <Button variant="secondary" className="h-10 rounded-[13px]" onClick={() => logPayment(sub)}>
                        Log payment
                      </Button>
                    </article>
                  );
                })}
              </div>
            </>
          )}

          {cancelled.length > 0 && (
            <section aria-label="Cancelled subscriptions" className="space-y-3">
              <button
                type="button"
                aria-expanded={showCancelled}
                onClick={() => setShowCancelled(v => !v)}
                className="press flex min-h-[52px] w-full items-center gap-2 rounded-[20px] bg-card px-[18px] text-left text-[15px] font-medium lg:hidden"
              >
                <span className="flex-1">Cancelled</span>
                <span className="tabular font-bold text-muted-foreground">{cancelled.length}</span>
                <ChevronRight className={cn('size-4 text-muted-foreground transition-transform', showCancelled && 'rotate-90')} strokeWidth={2.6} />
              </button>
              <h2 className="font-display hidden text-xl font-bold tracking-[-0.02em] text-muted-foreground lg:block">
                Cancelled
              </h2>
              <div className={cn('grid gap-2.5 lg:grid lg:grid-cols-[repeat(auto-fill,minmax(260px,1fr))] lg:gap-4', !showCancelled && 'hidden')}>
                {cancelled.map(sub => (
                  <article
                    key={sub.id}
                    className="flex items-center gap-3 rounded-[22px] border-[1.5px] border-dashed border-border px-5 py-4"
                  >
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-[15px] font-semibold text-muted-foreground">{sub.name}</h3>
                      <p className="tabular text-[13px] text-muted-foreground">
                        {money(sub.amount)} {sub.cadence === 'yearly' ? 'a year' : 'a month'}
                      </p>
                    </div>
                    <Button variant="outline" size="sm" className="rounded-xl" onClick={() => setStatus(sub, 'active')}>
                      <RotateCcw /> Reactivate
                    </Button>
                    <IconButton label={`Delete ${sub.name}`} onClick={() => setDeleting(sub)} danger><Trash2 /></IconButton>
                  </article>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      <SubscriptionFormDialog open={formOpen} onOpenChange={setFormOpen} subscription={editing} />

      <Dialog open={!!deleting} onOpenChange={() => setDeleting(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete this subscription?</DialogTitle>
            <DialogDescription>
              {deleting && (
                <>
                  &ldquo;{deleting.name}&rdquo; will be removed. Payments you
                  already logged stay in Activity. This can&rsquo;t be undone.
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
                if (deleting) await deleteSubscription(deleting.id).catch(console.error);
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

function Monogram({ name, large = false }: { name: string; large?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        'font-display flex shrink-0 items-center justify-center bg-[#ece7fb] font-extrabold text-[#4a2fb8] dark:bg-[#2e2450] dark:text-[#c4b5ff]',
        large ? 'size-[42px] rounded-[14px] text-lg' : 'size-10 rounded-[13px] text-[17px]'
      )}
    >
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[13px] text-panel-muted">{label}</p>
      <p className="tabular mt-0.5 text-[22px] font-bold">{value}</p>
    </div>
  );
}

function IconButton({
  label,
  onClick,
  danger = false,
  children,
}: {
  label: string;
  onClick: () => void;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        'flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted [&_svg]:size-4',
        danger ? 'hover:text-danger' : 'hover:text-foreground'
      )}
    >
      {children}
    </button>
  );
}
