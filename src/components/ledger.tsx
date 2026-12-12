'use client';

import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatCurrency } from '@/utils/formatters';

/* ------------------------------------------------------------------ */
/* Page header                                                         */
/* ------------------------------------------------------------------ */

export function PageHeader({
  title,
  subtitle,
  actions,
  back,
  className,
}: {
  title: string;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  /** Phone-only back link shown above the title */
  back?: { href: string; label: string };
  className?: string;
}) {
  return (
    <header className={cn('flex flex-wrap items-end justify-between gap-3 px-1', className)}>
      <div className="min-w-0">
        {back && (
          <Link
            href={back.href}
            className="-ml-1.5 mb-1 inline-flex h-10 items-center gap-0.5 text-[15px] font-semibold text-link lg:hidden"
          >
            <ChevronLeft className="size-5" strokeWidth={2.4} />
            {back.label}
          </Link>
        )}
        <h1 className="font-display text-[30px] leading-[34px] font-extrabold tracking-[-0.03em] lg:text-[38px] lg:leading-[42px]">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-0.5 text-sm text-muted-foreground lg:text-[15px]">{subtitle}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

/* ------------------------------------------------------------------ */
/* Category icon: the category's emoji on a tile tinted by its colour  */
/* ------------------------------------------------------------------ */

export function CategoryIcon({
  icon,
  color,
  fallback = '📦',
  size = 'md',
  className,
}: {
  icon?: string;
  color?: string;
  fallback?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const tint = color ?? '#9a93a8';
  return (
    <span
      aria-hidden
      className={cn(
        'flex shrink-0 items-center justify-center',
        size === 'sm' && 'size-9 rounded-xl text-base',
        size === 'md' && 'size-10 rounded-[13px] text-lg',
        size === 'lg' && 'size-11 rounded-[14px] text-xl',
        className
      )}
      style={{ backgroundColor: `color-mix(in srgb, ${tint} 22%, transparent)` }}
    >
      {icon ?? fallback}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Segmented control                                                   */
/* ------------------------------------------------------------------ */

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  /** Classes for this option when selected (defaults to ink) */
  activeClassName?: string;
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
  size = 'md',
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  className?: string;
  size?: 'sm' | 'md';
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn('inline-flex rounded-2xl bg-card p-1', className)}
    >
      {options.map(option => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={cn(
              'press flex-1 rounded-xl px-3.5 font-medium whitespace-nowrap transition-colors',
              size === 'md' ? 'h-9 text-sm' : 'h-8 text-[13px]',
              active
                ? cn('font-semibold', option.activeClassName ?? 'bg-primary text-primary-foreground')
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Amounts                                                             */
/* ------------------------------------------------------------------ */

/** Splits "Rs 1,450" into its symbol and figure so the symbol can be set smaller */
export function splitAmount(amount: number, currency: string) {
  const formatted = formatCurrency(Math.abs(amount), currency);
  const match = formatted.match(/^([^\d]*?)\s*([\d.,]+)\s*([^\d]*)$/);
  const sign = amount < 0 ? '−' : '';
  if (!match) return { sign, symbol: '', figure: formatted };
  return { sign, symbol: (match[1] || match[3]).trim(), figure: match[2] };
}

export function BigAmount({
  amount,
  currency,
  className,
  symbolClassName,
  signed = false,
}: {
  amount: number;
  currency: string;
  className?: string;
  symbolClassName?: string;
  /** Show a leading + for positive values */
  signed?: boolean;
}) {
  const { sign, symbol, figure } = splitAmount(amount, currency);
  return (
    <span className={cn('tabular font-extrabold', className)}>
      {sign || (signed && amount > 0 ? '+' : '')}
      {symbol && (
        <span className={cn('mr-1 font-semibold opacity-75', symbolClassName)}>{symbol}</span>
      )}
      {figure}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Pace bar: budget used by category vs. how far through the month     */
/* ------------------------------------------------------------------ */

export function PaceBar({
  segments,
  total,
  dayFraction,
  tickLabel,
  axis,
  className,
  height = 12,
}: {
  segments: { label: string; value: number; color: string }[];
  /** The whole bar's worth (total monthly budget) */
  total: number;
  /** 0–1: how far through the month today is */
  dayFraction: number;
  tickLabel: string;
  axis?: [string, string];
  className?: string;
  height?: number;
}) {
  const used = segments.reduce((sum, s) => sum + s.value, 0);
  const usedPct = total > 0 ? Math.round((used / total) * 100) : 0;
  const tickLeft = `${Math.min(Math.max(dayFraction, 0), 1) * 100}%`;
  return (
    <div className={cn('relative pt-[22px]', className)}>
      <span
        className="tabular absolute top-0 -translate-x-1/2 text-xs leading-[14px] font-bold whitespace-nowrap text-saffron"
        style={{ left: tickLeft }}
      >
        {tickLabel}
      </span>
      <div
        role="img"
        aria-label={`${usedPct}% of budgets used; ${Math.round(dayFraction * 100)}% of the month gone`}
        className="fill-x flex gap-0.5 overflow-hidden rounded-full bg-panel-track"
        style={{ height }}
      >
        {segments.map(segment => (
          <div
            key={segment.label}
            title={segment.label}
            style={{
              width: `${total > 0 ? Math.min((segment.value / total) * 100, 100) : 0}%`,
              backgroundColor: segment.color,
            }}
          />
        ))}
      </div>
      <div
        aria-hidden
        className="absolute -ml-px w-[3px] rounded-full bg-saffron"
        style={{ left: tickLeft, top: 17, height: height + 10 }}
      />
      {axis && (
        <div className="mt-2 flex justify-between text-xs text-panel-muted/80">
          <span>{axis[0]}</span>
          <span>{axis[1]}</span>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Section heading used inside pages                                   */
/* ------------------------------------------------------------------ */

export function SectionTitle({
  children,
  action,
  id,
  className,
}: {
  children: React.ReactNode;
  action?: React.ReactNode;
  id?: string;
  className?: string;
}) {
  return (
    <div className={cn('flex items-center justify-between gap-3', className)}>
      <h2
        id={id}
        className="font-display text-lg leading-[22px] font-bold tracking-[-0.02em] lg:text-xl"
      >
        {children}
      </h2>
      {action}
    </div>
  );
}
