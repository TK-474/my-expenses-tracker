'use client';

import { cn } from '@/lib/utils';

interface BudgetBarProps {
  spent: number;
  budget: number;
  className?: string;
}

/** Budget progress: ink fill, coral once the budget is passed */
export function BudgetBar({ spent, budget, className }: BudgetBarProps) {
  const ratio = budget > 0 ? spent / budget : 0;
  const width = Math.min(ratio, 1) * 100;

  return (
    <div
      className={cn('h-1.5 w-full overflow-hidden rounded-full bg-track', className)}
      role="progressbar"
      aria-valuenow={Math.round(ratio * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={cn(
          'h-full rounded-full transition-[width] duration-500',
          ratio > 1 ? 'bg-danger' : 'bg-primary'
        )}
        style={{ width: `${width}%` }}
      />
    </div>
  );
}
