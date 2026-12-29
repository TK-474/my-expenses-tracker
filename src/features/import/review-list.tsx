'use client';

import { memo, useMemo, useState } from 'react';
import { Check, ChevronDown, Minus } from 'lucide-react';
import type { Category } from '@/types';
import { cn } from '@/lib/utils';
import { formatCurrency, formatShortDate } from '@/utils/formatters';
import { CategoryIcon } from '@/components/ledger';
import type { ReviewGroup, ReviewRow } from './review';

const GROUPS: { id: ReviewGroup; title: string; hint?: string }[] = [
  { id: 'ready', title: 'Ready to add' },
  {
    id: 'people',
    title: 'To and from people',
    hint: 'Tick the ones that were really spending or income, such as rent or a tutor.',
  },
  {
    id: 'own',
    title: 'Between your own accounts, and cash',
    hint: 'Moving money isn’t spending. Add cash when you spend it.',
  },
  {
    id: 'duplicate',
    title: 'Already added?',
    hint: 'These match entries already in your ledger.',
  },
  {
    id: 'cancelled',
    title: 'Cancelled out',
    hint: 'Payments your bank reversed, with their refunds.',
  },
];

interface ReviewListProps {
  rows: ReviewRow[];
  categories: Category[];
  currency: string;
  onSelect: (refs: string[], selected: boolean) => void;
  onEdit: (row: ReviewRow) => void;
}

export function ReviewList({ rows, ...rest }: ReviewListProps) {
  return (
    <div className="space-y-3">
      {GROUPS.map(group => {
        const members = rows.filter(r => r.group === group.id);
        return members.length > 0 ? (
          <Group key={group.id} {...group} rows={members} {...rest} />
        ) : null;
      })}
    </div>
  );
}

function monthOf(row: ReviewRow) {
  return new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' }).format(row.input.date);
}

function Group({
  id,
  title,
  hint,
  rows,
  categories,
  currency,
  onSelect,
  onEdit,
}: Omit<ReviewListProps, 'rows'> & {
  id: ReviewGroup;
  title: string;
  hint?: string;
  rows: ReviewRow[];
}) {
  const [open, setOpen] = useState(id === 'ready');
  const chosen = rows.filter(r => r.selected).length;
  const byName = useMemo(() => new Map(categories.map(c => [c.name, c])), [categories]);

  const months = useMemo(() => {
    const found = new Map<string, ReviewRow[]>();
    for (const row of rows) {
      const month = monthOf(row);
      const list = found.get(month);
      if (list) list.push(row);
      else found.set(month, [row]);
    }
    return [...found];
  }, [rows]);

  return (
    <section aria-label={title} className="overflow-hidden rounded-3xl bg-card">
      <div className="flex items-center pr-4">
        <SelectAll label={title} rows={rows} onSelect={onSelect} />
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(o => !o)}
          className="flex min-h-16 min-w-0 flex-1 items-center gap-3 py-2.5 text-left"
        >
          <span className="min-w-0 flex-1">
            <span className="block font-display text-base leading-5 font-bold">
              {title} <span className="tabular font-semibold text-muted-foreground">{rows.length}</span>
            </span>
            <span className="mt-0.5 block text-[13px] text-muted-foreground">
              {chosen === 0 ? 'None selected' : `${chosen} selected`}
            </span>
          </span>
          <ChevronDown
            className={cn('size-5 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')}
          />
        </button>
      </div>

      {open && (
        <div className="border-t border-border pb-1">
          {hint && <p className="px-4 pt-3 text-[13px] text-muted-foreground">{hint}</p>}
          {months.map(([month, list]) => (
            <div key={month}>
              {months.length > 1 && (
                <div className="flex items-center border-b border-border/60">
                  <SelectAll label={`${title}, ${month}`} rows={list} onSelect={onSelect} />
                  <h3 className="flex-1 text-sm font-semibold">{month}</h3>
                  <span className="tabular pr-4 text-[13px] text-muted-foreground">{list.length}</span>
                </div>
              )}
              <ul>
                {list.map(row => (
                  <Row
                    key={row.ref}
                    row={row}
                    category={byName.get(row.input.category)}
                    currency={currency}
                    onSelect={onSelect}
                    onEdit={onEdit}
                  />
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function SelectAll({
  label,
  rows,
  onSelect,
}: {
  label: string;
  rows: ReviewRow[];
  onSelect: ReviewListProps['onSelect'];
}) {
  const chosen = rows.filter(r => r.selected).length;
  const all = chosen === rows.length;
  return (
    <Tick
      label={`Select all: ${label}`}
      state={all ? true : chosen > 0 ? 'mixed' : false}
      onClick={() => onSelect(rows.map(r => r.ref), !all)}
    />
  );
}

/** A 24px box with a comfortable thumb-sized target around it */
function Tick({
  label,
  state,
  onClick,
}: {
  label: string;
  state: boolean | 'mixed';
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={state}
      aria-label={label}
      onClick={onClick}
      className="group flex size-12 shrink-0 items-center justify-center outline-none"
    >
      <span
        className={cn(
          'flex size-6 items-center justify-center rounded-lg border-2 transition-colors group-focus-visible:ring-[3px] group-focus-visible:ring-ring/50',
          state ? 'border-saffron bg-saffron text-[#1d1530]' : 'border-muted-foreground/50'
        )}
      >
        {state === 'mixed' ? (
          <Minus className="size-4" strokeWidth={3} />
        ) : state ? (
          <Check className="size-4" strokeWidth={3} />
        ) : null}
      </span>
    </button>
  );
}

// A yearly statement has hundreds of rows; only the one that changed re-renders
const Row = memo(function Row({
  row,
  category,
  currency,
  onSelect,
  onEdit,
}: {
  row: ReviewRow;
  category?: Category;
  currency: string;
  onSelect: ReviewListProps['onSelect'];
  onEdit: ReviewListProps['onEdit'];
}) {
  const { input } = row;
  const isIncome = input.type === 'income';
  const date = formatShortDate(input.date);
  return (
    <li className="flex items-center">
      <Tick
        label={`${input.description}, ${date}, ${formatCurrency(input.amount, currency)}`}
        state={row.selected}
        onClick={() => onSelect([row.ref], !row.selected)}
      />
      <button
        type="button"
        onClick={() => onEdit(row)}
        className={cn(
          'flex min-w-0 flex-1 items-center gap-3 py-2.5 pr-4 text-left transition-opacity',
          !row.selected && 'opacity-65'
        )}
      >
        <CategoryIcon size="sm" icon={category?.icon} color={category?.color} fallback={isIncome ? '💰' : '📦'} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold">{input.description}</span>
          <span className="block truncate text-[13px] text-muted-foreground">
            {date}, {input.category}
          </span>
        </span>
        <span className={cn('tabular text-[15px] font-bold', isIncome && 'text-income')}>
          {isIncome ? '+' : ''}
          {formatCurrency(input.amount, currency)}
        </span>
      </button>
    </li>
  );
});
