'use client';

import { cn } from '@/lib/utils';

export interface IncomeExpensePoint {
  label: string;
  income: number;
  expense: number;
  /** Highlight (e.g. the current month) */
  emphasis?: boolean;
}

interface IncomeExpenseChartProps {
  points: IncomeExpensePoint[];
  formatValue: (value: number) => string;
}

/** Paired monthly bars, money in vs money out; past months recede */
export function IncomeExpenseChart({ points, formatValue }: IncomeExpenseChartProps) {
  const max = Math.max(...points.flatMap(p => [p.income, p.expense]), 1);
  const pct = (value: number) => `${Math.max((value / max) * 100, value > 0 ? 2 : 0)}%`;

  return (
    <div className="space-y-3">
      <div className="flex gap-4 text-[13px] text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px] bg-income" aria-hidden />
          Money in
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px] bg-primary" aria-hidden />
          Money out
        </span>
      </div>
      <div
        className="flex h-40 items-end gap-2 border-b border-border sm:gap-3"
        role="img"
        aria-label={points
          .map(p => `${p.label}: in ${formatValue(p.income)}, out ${formatValue(p.expense)}`)
          .join('; ')}
      >
        {points.map((point, i) => (
          <div
            key={point.label}
            className={cn(
              'flex h-full flex-1 items-end justify-center gap-1',
              !point.emphasis && 'opacity-40'
            )}
          >
            <div
              className="bar-grow w-full max-w-4 rounded-t-[5px] bg-income"
              style={{ height: pct(point.income), '--stagger': i } as React.CSSProperties}
              title={`${point.label} in: ${formatValue(point.income)}`}
            />
            <div
              className="bar-grow w-full max-w-4 rounded-t-[5px] bg-primary"
              style={{ height: pct(point.expense), '--stagger': i } as React.CSSProperties}
              title={`${point.label} out: ${formatValue(point.expense)}`}
            />
          </div>
        ))}
      </div>
      <div className="flex gap-2 sm:gap-3" aria-hidden>
        {points.map(point => (
          <span
            key={point.label}
            className={cn(
              'flex-1 text-center text-xs',
              point.emphasis ? 'font-semibold text-foreground' : 'text-muted-foreground'
            )}
          >
            {point.label}
          </span>
        ))}
      </div>
    </div>
  );
}
