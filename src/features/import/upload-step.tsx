'use client';

import { useEffect, useRef, useState } from 'react';
import { FileUp, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { STORAGE_KEYS } from '@/lib/constants';
import { parseStatement } from './parse';
import { ImportError, type ImportErrorCode, type Statement } from './types';

const MESSAGES: Record<ImportErrorCode, string> = {
  'password-needed':
    'This PDF is locked. Enter its password to open it. It stays on this device.',
  'password-wrong': "That password didn't work. Try again.",
  unsupported: "This doesn't look like a Meezan or HBL statement. Scanned PDFs can't be read.",
  empty: 'No transactions found in this file.',
};
const UNKNOWN_ERROR = "Couldn't read this file. Try downloading it from your bank again.";

const FIELD =
  'h-12 w-full rounded-2xl bg-muted px-4 text-base outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50';

/** Choose a statement, unlock it if needed, and read it on this device */
export function UploadStep({
  onRead,
}: {
  onRead: (statement: Statement, ownName: string) => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState<ImportErrorCode | 'unknown' | null>(null);
  const [reading, setReading] = useState(false);

  useEffect(() => {
    setName(localStorage.getItem(STORAGE_KEYS.IMPORT_NAME) ?? '');
  }, []);

  const locked = problem === 'password-needed' || problem === 'password-wrong';

  async function read(target: File, secret?: string) {
    setReading(true);
    try {
      const statement = await parseStatement(target, secret);
      const typed = name.trim();
      const remembered = typed || statement.holder || '';
      if (remembered) localStorage.setItem(STORAGE_KEYS.IMPORT_NAME, remembered);
      setPassword('');
      onRead(statement, statement.holder ?? typed);
    } catch (error) {
      setProblem(error instanceof ImportError ? error.code : 'unknown');
    } finally {
      setReading(false);
    }
  }

  return (
    <form
      onSubmit={e => {
        e.preventDefault();
        if (file && password) void read(file, password);
      }}
      className="space-y-5 rounded-3xl bg-card p-5 lg:rounded-[28px] lg:p-7"
    >
      <div>
        <h2 className="font-display text-xl font-bold">Choose a statement</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Meezan PDF or CSV, or HBL PDF. The file is read on this device and never uploaded.
        </p>
      </div>

      <label className="block">
        <span className="mb-1.5 block text-sm font-semibold">Name on the account</span>
        <input
          value={name}
          onChange={e => setName(e.target.value)}
          autoComplete="name"
          aria-describedby="import-name-hint"
          className={FIELD}
        />
        <span id="import-name-hint" className="mt-1.5 block text-[13px] text-muted-foreground">
          Used to spot transfers between your own accounts.
        </span>
      </label>

      <input
        ref={fileInput}
        type="file"
        accept=".pdf,.csv,application/pdf,text/csv"
        aria-label="Statement file"
        className="sr-only"
        tabIndex={-1}
        onChange={e => {
          const chosen = e.target.files?.[0];
          e.target.value = ''; // so choosing the same file again still counts
          if (!chosen) return;
          setFile(chosen);
          setPassword('');
          setProblem(null);
          void read(chosen);
        }}
      />

      {problem && (
        <p
          role={locked ? 'status' : 'alert'}
          className={
            problem === 'password-needed'
              ? 'text-sm font-medium'
              : 'text-sm font-medium text-danger'
          }
        >
          {problem === 'unknown' ? UNKNOWN_ERROR : MESSAGES[problem]}
        </p>
      )}

      {locked && (
        <>
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">PDF password</span>
            <input
              type="password"
              value={password}
              autoFocus
              autoComplete="off"
              onChange={e => setPassword(e.target.value)}
              className={FIELD}
            />
          </label>
          <Button
            type="submit"
            size="lg"
            variant="saffron"
            className="w-full sm:w-auto"
            disabled={!password || reading}
          >
            <Lock /> {reading ? 'Opening…' : 'Open statement'}
          </Button>
        </>
      )}

      <Button
        type="button"
        size="lg"
        variant={locked ? 'ghost' : 'saffron'}
        className="w-full sm:w-auto"
        disabled={reading}
        onClick={() => fileInput.current?.click()}
      >
        <FileUp />
        {reading && !locked ? 'Reading…' : file ? 'Choose another file' : 'Choose file'}
      </Button>
    </form>
  );
}
