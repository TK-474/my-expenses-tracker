'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { CircleCheck, TriangleAlert, Undo2 } from 'lucide-react';
import { useTransactions } from '@/context/transactions-context';
import { formatCurrency, formatDate } from '@/utils/formatters';
import { fromInputDate, startOfMonth } from '@/utils/dates';
import { generateId } from '@/utils/uuid';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ledger';
import { isBalanced } from '@/features/import/parse';
import { buildReview, type ReviewRow } from '@/features/import/review';
import { SaveError } from '@/features/import/save-batch';
import type { Statement } from '@/features/import/types';
import { UploadStep } from '@/features/import/upload-step';
import { ReviewList } from '@/features/import/review-list';
import { EditRowDialog } from '@/features/import/edit-row-dialog';

const BANK_NAMES = { meezan: 'Meezan', hbl: 'HBL' } as const;
const entries = (n: number) => `${n} ${n === 1 ? 'entry' : 'entries'}`;

type Step =
  | { name: 'upload'; notice?: string }
  | { name: 'review'; statement: Statement; importId: string }
  | { name: 'done'; importId: string; added: number; skipped: number; hasOlder: boolean };

export default function ImportPage() {
  const { hydrated, transactions, categories, settings, importTransactions, undoImport } =
    useTransactions();
  const [step, setStep] = useState<Step>({ name: 'upload' });
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [editing, setEditing] = useState<ReviewRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const saving = useRef(false);
  const saveFailed = useRef(false);

  const onSelect = useCallback((refs: string[], selected: boolean) => {
    const changed = new Set(refs);
    setRows(prev =>
      prev.map(r => (changed.has(r.ref) && r.selected !== selected ? { ...r, selected } : r))
    );
  }, []);

  const chosen = useMemo(() => rows.filter(r => r.selected), [rows]);

  function handleRead(statement: Statement, ownName: string) {
    setRows(buildReview(statement, { ownName, transactions, categories }));
    setError('');
    saveFailed.current = false;
    setStep({ name: 'review', statement, importId: generateId() });
  }

  /** One action at a time, however fast the button is tapped */
  async function once(action: () => Promise<void>, failure: (error: unknown) => string) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      console.error(e);
      setError(failure(e));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  const save = (importId: string) =>
    once(async () => {
      const isRetry = saveFailed.current;
      saveFailed.current = true; // until proven otherwise
      const added = await importTransactions(chosen.map(r => r.input), importId, isRetry);
      saveFailed.current = false;
      const thisMonth = startOfMonth();
      setStep({
        name: 'done',
        importId,
        added,
        skipped: chosen.length - added,
        hasOlder: chosen.some(r => r.input.date < thisMonth),
      });
      setRows([]);
    }, e =>
      e instanceof SaveError && !e.nothingSaved
        ? 'The connection dropped, so some entries may have been saved. Trying again is safe and won’t add anything twice.'
        : 'Couldn’t add these entries. Nothing was saved. Check your connection and try again.');

  const undo = (importId: string, count: number) =>
    once(async () => {
      await undoImport(importId);
      setStep({ name: 'upload', notice: `Import undone. ${entries(count)} removed.` });
    }, () => 'Couldn’t undo the import. Try again, or undo it later from Settings.');

  return (
    <div
      className="max-w-[760px] space-y-4 lg:space-y-5"
      // Tells UpdateWatcher not to reload mid-import
      data-hold-reload={step.name === 'done' ? undefined : ''}
    >
      <PageHeader
        title="Import statement"
        back={{ href: '/transactions', label: 'Activity' }}
      />

      {step.name === 'upload' &&
        (!hydrated ? (
          <p className="py-12 text-center text-sm text-muted-foreground">Loading your entries…</p>
        ) : categories.length === 0 ? (
          <p role="alert" className="rounded-3xl bg-card p-6 text-sm">
            Your entries couldn’t be loaded, so duplicates can’t be spotted. Check your
            connection and reload the page.
          </p>
        ) : (
          <>
            {step.notice && (
              <p role="status" className="px-1 text-sm font-medium">{step.notice}</p>
            )}
            <UploadStep onRead={handleRead} />
          </>
        ))}

      {step.name === 'review' && (
        <>
          <StatementSummary
            statement={step.statement}
            chosen={chosen}
            currency={settings.currency}
          />
          <ReviewList
            rows={rows}
            categories={categories}
            currency={settings.currency}
            onSelect={onSelect}
            onEdit={setEditing}
          />
          <Button
            variant="ghost"
            className="w-full text-muted-foreground"
            disabled={busy}
            onClick={() => setStep({ name: 'upload' })}
          >
            Choose another file
          </Button>

          <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+5.75rem)] z-30 lg:bottom-6">
            {error && (
              <p role="alert" className="mb-2 rounded-2xl bg-card px-4 py-3 text-sm font-medium text-danger shadow-lg">
                {error}
              </p>
            )}
            <Button
              variant="saffron"
              size="lg"
              className="h-14 w-full shadow-lg disabled:opacity-100 disabled:brightness-75"
              disabled={busy || chosen.length === 0}
              onClick={() => void save(step.importId)}
            >
              {busy ? 'Adding…' : `Add ${entries(chosen.length)}`}
            </Button>
          </div>

          <EditRowDialog
            row={editing}
            categories={categories}
            currency={settings.currency}
            onClose={() => setEditing(null)}
            onSave={next => {
              setRows(prev => prev.map(r => (r.ref === next.ref ? next : r)));
              setEditing(null);
            }}
          />
        </>
      )}

      {step.name === 'done' && (
        <section className="rounded-3xl bg-card p-6 lg:rounded-[28px] lg:p-7">
          <h2 role="status" className="font-display text-2xl font-extrabold tracking-tight">
            Added {entries(step.added)}
          </h2>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {step.skipped > 0 && `${entries(step.skipped)} skipped: already in your ledger. `}
            {step.hasOlder &&
              'Activity opens on this month, so change its period to see older entries. '}
            You can also undo this later from Settings.
          </p>
          {error && <p role="alert" className="mt-3 text-sm font-medium text-danger">{error}</p>}
          <div className="mt-5 flex flex-wrap gap-2.5">
            <Button asChild size="lg" variant="saffron">
              <Link href="/transactions">View activity</Link>
            </Button>
            <Button
              size="lg"
              variant="outline"
              disabled={busy}
              onClick={() => void undo(step.importId, step.added)}
            >
              <Undo2 /> {busy ? 'Undoing…' : 'Undo import'}
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}

function StatementSummary({
  statement,
  chosen,
  currency,
}: {
  statement: Statement;
  chosen: ReviewRow[];
  currency: string;
}) {
  const balanced = isBalanced(statement);
  const days = statement.rows.map(r => r.date).sort();
  const total = (type: 'income' | 'expense') =>
    formatCurrency(
      chosen.reduce((sum, r) => (r.input.type === type ? sum + r.input.amount : sum), 0),
      currency
    );

  return (
    <section
      aria-label="Statement summary"
      className="space-y-3 rounded-[22px] bg-panel px-[18px] py-4 text-panel-foreground"
    >
      <div>
        <p className="font-display text-lg font-bold">
          {BANK_NAMES[statement.bank]}
          {statement.account && ` ••${statement.account.slice(-4)}`}
        </p>
        {days.length > 0 && (
          <p className="text-[13px] text-panel-muted">
            {formatDate(fromInputDate(days[0]))} to {formatDate(fromInputDate(days[days.length - 1]))}
          </p>
        )}
      </div>
      <dl className="grid grid-cols-2 gap-2">
        <div className="min-w-0">
          <dt className="text-xs text-panel-muted">Selected, money out</dt>
          <dd className="tabular truncate text-lg font-bold">{total('expense')}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-panel-muted">Selected, money in</dt>
          <dd className="tabular truncate text-lg font-bold text-panel-income">{total('income')}</dd>
        </div>
      </dl>
      <p className="flex items-start gap-2 text-[13px]">
        {balanced ? (
          <>
            <CircleCheck className="mt-px size-4 shrink-0 text-panel-income" />
            Matches closing balance
          </>
        ) : (
          <>
            <TriangleAlert className="mt-px size-4 shrink-0 text-[#ffb4a3]" />
            These rows don’t add up to the closing balance. Check them before adding.
          </>
        )}
      </p>
      {statement.unreadable.length > 0 && (
        <div className="text-[13px]">
          <p className="font-semibold">Couldn’t read these, so add them by hand:</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-panel-muted">
            {statement.unreadable.map((text, i) => (
              <li key={i} className="break-words">{text}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
