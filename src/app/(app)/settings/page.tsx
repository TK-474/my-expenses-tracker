'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CloudUpload, Download, Eraser, Sparkles } from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { useTransactions } from '@/context/transactions-context';
import { CURRENCIES } from '@/lib/constants';
import { recentImports, type ImportBatch } from '@/features/import/batches';
import { downloadCsv } from '@/utils/csv';
import { toInputDate } from '@/utils/dates';
import { formatDate } from '@/utils/formatters';
import { Button } from '@/components/ui/button';
import { PageHeader, Segmented } from '@/components/ledger';
import {
  setThemePreference,
  useThemePreference,
  type ThemePreference,
} from '@/components/theme-toggle';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

export default function SettingsPage() {
  const router = useRouter();
  const { user, signOut } = useAuth();
  const {
    transactions,
    settings,
    legacyLocalCount,
    setCurrency,
    loadSampleData,
    clearAllData,
    migrateLocalData,
    undoImport,
  } = useTransactions();
  const theme = useThemePreference();

  const [confirmClear, setConfirmClear] = useState(false);
  const [undoing, setUndoing] = useState<ImportBatch | null>(null);
  const [undoError, setUndoError] = useState('');
  const imports = useMemo(() => recentImports(transactions), [transactions]);
  const [busy, setBusy] = useState<string | null>(null);
  const initials = (user?.email ?? '?').slice(0, 2).toUpperCase();

  async function run(name: string, action: () => Promise<void>) {
    setBusy(name);
    try {
      await action();
    } catch (error) {
      console.error(error);
    } finally {
      setBusy(null);
    }
  }

  async function handleSignOut() {
    await signOut();
    router.replace('/login');
  }

  return (
    <div className="max-w-[760px] space-y-4 lg:space-y-5">
      <PageHeader title="Settings" back={{ href: '/dashboard', label: 'Summary' }} />

      {legacyLocalCount > 0 && (
        <section className="rounded-[26px] border-2 border-saffron bg-card p-5 lg:p-6">
          <h2 className="font-display text-lg font-bold">Entries found on this device</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {legacyLocalCount} {legacyLocalCount === 1 ? 'entry' : 'entries'} from
            before your ledger moved to the cloud {legacyLocalCount === 1 ? 'is' : 'are'} still
            stored in this browser. Bring them into your account so every device sees them.
          </p>
          <Button
            variant="saffron"
            className="mt-4"
            disabled={busy !== null}
            onClick={() => run('migrate', migrateLocalData)}
          >
            <CloudUpload />
            {busy === 'migrate' ? 'Importing…' : 'Import to my account'}
          </Button>
        </section>
      )}

      <section
        aria-label="Account"
        className="flex flex-wrap items-center gap-3.5 rounded-[26px] bg-panel px-5 py-[18px] text-panel-foreground lg:gap-4 lg:rounded-[28px] lg:px-[26px] lg:py-[22px]"
      >
        <span
          aria-hidden
          className="font-display flex size-[52px] shrink-0 items-center justify-center rounded-[18px] bg-saffron text-[19px] font-extrabold text-[#1d1530] lg:size-14 lg:text-xl"
        >
          {initials}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-semibold lg:text-[17px]">{user?.email}</p>
          <p className="mt-0.5 text-[13px] text-panel-muted lg:text-sm">Synced on every device you sign in on</p>
        </div>
        <button
          type="button"
          onClick={() => void handleSignOut()}
          className="press h-9 rounded-full border border-white/25 px-3.5 text-[13px] font-semibold hover:bg-white/10 lg:h-[42px] lg:rounded-[14px] lg:px-[18px] lg:text-sm"
        >
          Sign out
        </button>
      </section>

      <section aria-labelledby="pref-heading" className="rounded-3xl bg-card px-[18px] py-1 lg:rounded-[28px] lg:px-[26px] lg:py-2">
        <h2 id="pref-heading" className="mt-3 mb-1 text-[13px] font-medium text-muted-foreground lg:font-display lg:mt-4 lg:text-xl lg:font-bold lg:text-foreground">
          Preferences
        </h2>
        <div className="flex flex-wrap items-center gap-3 border-b border-border py-3.5">
          <div className="min-w-[140px] flex-1">
            <p className="text-base font-medium lg:text-[15px] lg:font-semibold">Currency</p>
            <p className="hidden text-[13px] text-muted-foreground lg:block">Used for every amount. Saved on this device.</p>
          </div>
          <Select value={settings.currency} onValueChange={setCurrency}>
            <SelectTrigger className="w-40" aria-label="Currency">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CURRENCIES.map(currency => (
                <SelectItem key={currency.value} value={currency.value}>
                  {currency.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-wrap items-center gap-3 py-3.5">
          <div className="min-w-[140px] flex-1">
            <p className="text-base font-medium lg:text-[15px] lg:font-semibold">Theme</p>
            <p className="text-[13px] text-muted-foreground">Auto follows your device.</p>
          </div>
          <Segmented<ThemePreference>
            label="Theme"
            size="sm"
            className="bg-muted"
            value={theme}
            onChange={setThemePreference}
            options={[
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
              { value: 'system', label: 'Auto' },
            ]}
          />
        </div>
      </section>

      <section aria-labelledby="data-heading" className="rounded-3xl bg-card px-[18px] pt-1 pb-[18px] lg:rounded-[28px] lg:px-[26px] lg:pb-[22px]">
        <h2 id="data-heading" className="mt-3 mb-1 text-[13px] font-medium text-muted-foreground lg:font-display lg:mt-4 lg:text-xl lg:font-bold lg:text-foreground">
          Your data
        </h2>
        <p className="mb-4 text-sm text-muted-foreground">
          Stored in your private Supabase account. Export a copy any time.
        </p>
        <div className="flex flex-wrap gap-2.5">
          <Button
            disabled={transactions.length === 0}
            onClick={() => downloadCsv(transactions, `transactions-${toInputDate(new Date())}.csv`)}
          >
            <Download /> Export CSV
          </Button>
          <Button
            variant="secondary"
            disabled={busy !== null}
            onClick={() => run('sample', loadSampleData)}
          >
            <Sparkles />
            {busy === 'sample' ? 'Loading…' : 'Load sample data'}
          </Button>
          <Button
            variant="outline"
            className="border-danger/40 text-danger hover:bg-danger/10 hover:text-danger"
            disabled={transactions.length === 0 || busy !== null}
            onClick={() => setConfirmClear(true)}
          >
            <Eraser /> Clear all data
          </Button>
        </div>

        {imports.length > 0 && (
          <div className="mt-5 border-t border-border pt-4">
            <h3 className="text-sm font-semibold">Imported statements</h3>
            <ul>
              {imports.map(batch => (
                <li key={batch.importId} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0 text-sm">
                    <span className="block truncate font-medium">
                      {batch.bank}, {batch.count} {batch.count === 1 ? 'entry' : 'entries'}
                    </span>
                    <span className="block text-[13px] text-muted-foreground">
                      Added {formatDate(batch.importedAt)}
                    </span>
                  </span>
                  <Button
                    variant="outline"
                    disabled={busy !== null}
                    aria-label={`Undo ${batch.bank} import from ${formatDate(batch.importedAt)}`}
                    onClick={() => {
                      setUndoError('');
                      setUndoing(batch);
                    }}
                  >
                    Undo
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section aria-labelledby="install-heading" className="rounded-3xl bg-card px-[18px] pt-1 pb-[18px] text-sm lg:rounded-[28px] lg:px-[26px] lg:pb-[22px]">
        <h2 id="install-heading" className="mt-3 mb-2 text-[13px] font-medium text-muted-foreground lg:font-display lg:mt-4 lg:text-xl lg:font-bold lg:text-foreground">
          Use it like an app
        </h2>
        <p className="leading-relaxed">
          <strong>On your phone:</strong>{' '}in Safari tap Share, then{' '}
          <strong>Add to Home Screen</strong>. On Android, use the browser menu.
          Ledger then opens full screen, without the browser bar.
        </p>
        <p className="mt-1.5 leading-relaxed">
          <strong>On desktop:</strong>{' '}click the install icon in Chrome or Edge&rsquo;s address bar.
        </p>
      </section>

      <Dialog open={!!undoing} onOpenChange={open => !open && setUndoing(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Undo this import?</DialogTitle>
            <DialogDescription>
              {undoing &&
                `${undoing.count} ${undoing.bank} ${undoing.count === 1 ? 'entry' : 'entries'} will be deleted, including any changes you made to them. You can import the statement again.`}
            </DialogDescription>
          </DialogHeader>
          {undoError && <p role="alert" className="text-sm font-medium text-danger">{undoError}</p>}
          <DialogFooter>
            <Button variant="ghost" size="lg" onClick={() => setUndoing(null)}>
              Keep them
            </Button>
            <Button
              variant="destructive"
              size="lg"
              disabled={busy !== null}
              onClick={() =>
                run('undo', async () => {
                  if (!undoing) return;
                  try {
                    await undoImport(undoing.importId);
                    setUndoing(null);
                  } catch (error) {
                    setUndoError('Couldn’t undo the import. Check your connection and try again.');
                    throw error;
                  }
                })
              }
            >
              {busy === 'undo' ? 'Undoing…' : 'Undo import'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmClear} onOpenChange={setConfirmClear}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete everything?</DialogTitle>
            <DialogDescription>
              All {transactions.length} entries will be permanently deleted from your
              account and categories reset to defaults. Consider exporting a CSV first.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" size="lg" onClick={() => setConfirmClear(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="lg"
              disabled={busy !== null}
              onClick={async () => {
                await run('clear', clearAllData);
                setConfirmClear(false);
              }}
            >
              {busy === 'clear' ? 'Deleting…' : 'Delete everything'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
