# Statement Import Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Upload a Meezan or HBL statement, review the entries found, and add the chosen ones to the ledger.

**Architecture:** A file becomes text (CSV string or positioned PDF lines), a per-bank pure function turns that into a `Statement`, and `buildReview` turns the statement plus existing transactions into grouped review rows. The `/import` page renders those and saves through the existing transactions context. All parsing is client-side.

**Tech Stack:** Next.js 16, React 19, Supabase, `pdfjs-dist` 6 (legacy build), Vitest.

**Spec:** `docs/superpowers/specs/2026-12-29-statement-import-design.md`

## Global Constraints

- Statement files and passwords never leave the browser and are never stored or logged.
- Never commit real statement data: no real names, account numbers, phone numbers or passwords. Fixtures are invented.
- Amounts stay positive in the database; `type` carries direction. Dates go through `fromInputDate` / `toInputDate`.
- Must work over plain-http LAN: no `crypto.subtle`.
- Dark-mode-first, phone-first; reuse `PageHeader`, `CategoryIcon`, `Button`, `Dialog`.
- Work on branch `statement-import`. Applying the migration to the live database, pushing and deploying each need the user's explicit OK. The migration goes live before the code does.

## Review Focus

1. Two genuinely separate payments of the same amount on the same day: both stay in Ready (Task 4).
2. One hand-typed entry and two matching statement rows: only one is flagged (Task 4).
3. A row whose amount cannot be read: the review reports it instead of dropping it (Task 2).
4. A double tap on Add, or a retry after a failed save: no duplicates (Task 5).
5. Wrong password, scanned PDF, or another bank's file: a specific message, and the user can try again (Tasks 3 and 6).

## File map

| File | Responsibility |
|---|---|
| `src/features/import/types.ts` | Shared types, `ImportError` |
| `src/features/import/parse/meezan.ts`, `hbl.ts` | Text → `Statement` |
| `src/features/import/parse/pdf-lines.ts` | PDF → positioned lines |
| `src/features/import/parse/index.ts` | Detect the bank, dispatch, verify totals |
| `src/features/import/describe.ts`, `categorize.ts`, `review.ts` | Clean names, suggest categories, group rows |
| `src/app/(app)/import/page.tsx`, `src/features/import/*.tsx` | Upload and review UI |

---

### Task 1: Load every transaction, and store import details

**Files:** Modify `package.json`, `src/services/db.ts`, `src/types/transaction.ts`, `supabase/schema.sql`. Create `vitest.config.ts` (alias `@` → `src`), `src/services/fetch-all.ts`, `supabase/migrations/20261229000000_statement_import.sql`. Test `src/services/fetch-all.test.ts`.

**Interfaces — Produces:**
- `fetchAllPages<T>(page: (from: number, to: number) => Promise<T[]>, size?: number): Promise<T[]>` (size defaults to 1000)
- `importId?: string` and `importRef?: string` on `Transaction` and `CreateTransactionInput`
- npm script `test`: `vitest run`

- [ ] **Step 1:** Run `npm i -D vitest` and add the config and script.
- [ ] **Step 2: Write the failing test**

```ts
const source = Array.from({ length: 2300 }, (_, i) => i);
const page = async (from: number, to: number) => source.slice(from, to + 1);
test('reads past the 1000-row cap', async () => {
  expect(await fetchAllPages(page)).toEqual(source);
});
test('stops cleanly on an exact multiple', async () => {
  expect(await fetchAllPages(async (f, t) => source.slice(0, 2000).slice(f, t + 1))).toHaveLength(2000);
});
```

- [ ] **Step 3:** Run `npm test`. Expected: FAIL, `fetchAllPages` not found.
- [ ] **Step 4:** Implement it (loop until a page is shorter than `size`). Use it in `db.fetchTransactions` with `.range(from, to)`, adding `.order('id')` as a final tiebreak so pages never overlap.
- [ ] **Step 5:** Write the migration, and mirror the columns and indexes in `schema.sql`:

```sql
alter table public.transactions add column import_id uuid, add column import_ref text;
create unique index transactions_user_import_ref_idx on public.transactions (user_id, import_ref);
create index transactions_user_import_idx on public.transactions (user_id, import_id);
```

The unique index is deliberately not partial: nulls never conflict, and upsert needs a plain index.
- [ ] **Step 6:** Map both columns in `TransactionRow` and `mapTransaction`. In `transactionToRow`, include each key only when it is set, so ordinary entry saving works before the migration is live.
- [ ] **Step 7:** Run `npm test && npx tsc --noEmit && npm run lint`. Expected: all pass. Commit.

### Task 2: Read Meezan and HBL statement text

**Files:** Create `src/features/import/types.ts`, `parse/meezan.ts`, `parse/hbl.ts`. Test `parse/meezan.test.ts`, `parse/hbl.test.ts`.

**Interfaces — Produces:**

```ts
export type BankId = 'meezan' | 'hbl';
export interface StatementRow { date: string /* YYYY-MM-DD */; amount: number /* signed, out is negative */; balance: number; raw: string /* single-spaced */ }
export interface Statement { bank: BankId; account: string; holder?: string; opening: number; closing: number; rows: StatementRow[]; unreadable: string[] }
export interface PdfLine { page: number; y: number; items: { x: number; right: number; text: string }[] } // top to bottom, left to right
export type ImportErrorCode = 'password-needed' | 'password-wrong' | 'unsupported' | 'empty';
export class ImportError extends Error { constructor(public code: ImportErrorCode) }
export function parseMeezanCsv(text: string): Statement;
export function parseMeezanPdf(lines: PdfLine[]): Statement;
export function parseHblPdf(lines: PdfLine[]): Statement;
```

**Layouts seen in the real files:**
- *Meezan CSV:* BOM; line 1 is the account number; then `Opening Balance,PKR      1000.00`, `Closing Balance,…`, `Currency,…`; header `Booking Date,Value Date,Doc No,Description,Debit,Credit,Available Balance`; dates `06 Aug 2026`. No holder name. Quoted fields must be supported.
- *Meezan PDF:* a row starts with a `DD Mon YYYY` item at x < 60. Amounts look like `- PKR1,234.00` / `+ PKR5,000.00`, balance `PKR…`. Description lines continue below, with x from about 80 and right edge below 260. Ignore the title, repeated headers and the footer (y < 30, which also contains a date). Values for `Account Title`, `Account Number`, `Opening Balance`, `Closing Balance` sit on the line below their labels at the same x.
- *HBL PDF:* a row starts with a `DD-MM-YYYY` item at x < 60, then value date, description (x ≈ 155), one amount, balance. Direction comes from the column: amount right edge left of the `Credit` header's x (≈ 382) is a debit, otherwise a credit. Newest first. `Account Title:` is inline; the other header values sit on the line below their labels, right-aligned under wide columns. A balance may be negative.

- [ ] **Step 1: Write failing tests** with invented data in these exact layouts. Build `PdfLine`s with a small helper `line(y, [x, right, text], …)`. Assert:

```ts
// Meezan CSV
expect(s).toMatchObject({ bank: 'meezan', opening: 1000, closing: 1250.5, unreadable: [] });
expect(s.rows[0]).toEqual({ date: '2026-08-06', amount: -249.5, balance: 750.5, raw: 'Online Purchase KFC>0210000000 PK STAN(000001)' });
expect(s.rows[1].amount).toBe(500);
// Meezan PDF: the same two transactions give the same rows once non-alphanumerics are stripped from raw
expect(pdf.rows.map(norm)).toEqual(csv.rows.map(norm));
expect(pdf.holder).toBe('SAMPLE PERSON');
// HBL
expect(h.rows.map(r => r.amount)).toEqual([-100, 2500]); // same format, different columns
expect(h.rows[0].date).toBe('2026-06-30');
```

Also: a wrapped Meezan reference at x = 82 is kept in `raw`; the footer date does not become a row; a description continuing on the next page after repeated headers stays with its row; and for each parser a dated row without a readable amount goes into `unreadable`, not `rows` (Review Focus 3).
- [ ] **Step 2:** Run `npm test`. Expected: FAIL, modules missing.
- [ ] **Step 3:** Implement the three parsers.
- [ ] **Step 4:** Run `npm test`. Expected: PASS. Commit.

### Task 3: Open real files in the browser

**Files:** Modify `package.json`. Create `parse/pdf-lines.ts`, `parse/index.ts`. Test `parse/index.test.ts`, `parse/real-files.test.ts`.

**Interfaces — Consumes:** Task 2. **Produces:**
- `extractPdfLines(data: Uint8Array, password?: string): Promise<PdfLine[]>`
- `parseStatement(file: File, password?: string): Promise<Statement>`
- `isBalanced(s: Statement): boolean` (|opening + sum − closing| < 0.01, and `unreadable` is empty)

- [ ] **Step 1:** Run `npm i pdfjs-dist@^6.5.438`.
- [ ] **Step 2: Write failing tests**

```ts
await expect(parseStatement(new File(['a,b\n1,2'], 'x.csv'))).rejects.toMatchObject({ code: 'unsupported' });
await expect(parseStatement(new File([''], 'x.csv'))).rejects.toMatchObject({ code: 'empty' });
expect((await parseStatement(new File([meezanCsv], 'any-name.csv'))).bank).toBe('meezan');
expect(isBalanced(statement)).toBe(true);
expect(isBalanced({ ...statement, closing: 1 })).toBe(false);
```

- [ ] **Step 3:** Implement. Detect by content, never filename: `%PDF` marks a PDF; the Meezan header row or `Booking Date` + `Available Balance` marks Meezan; `HBL Mobile` marks HBL. A PDF with no text is `unsupported`. Import `pdfjs-dist/legacy/build/pdf.mjs` dynamically inside `extractPdfLines` so other pages don't load it, with the worker from `new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url)`. Map `PasswordException` code 1 → `password-needed`, 2 → `password-wrong`. pdf.js detaches the buffer it is given, so pass a copy to allow a retry. Group items by rounded y.
- [ ] **Step 4:** Add `real-files.test.ts`, skipped unless `STATEMENT_FILE` is set (`STATEMENT_PASSWORD` optional). It asserts `isBalanced` and prints only the row count.
- [ ] **Step 5:** Run it on the user's three local samples. Expected: balanced, with 140 (Meezan CSV), 143 (Meezan PDF) and 825 (HBL) rows. Never write the paths' contents or the password to a file.
- [ ] **Step 6:** Run `npm test && npm run build`. Expected: pass. Commit.

### Task 4: Turn rows into a review

**Files:** Create `describe.ts`, `categorize.ts`, `review.ts` and a test beside each, all in `src/features/import/`.

**Interfaces — Consumes:** `Statement`, `StatementRow`. **Produces:**

```ts
export type RowKind = 'purchase' | 'bill' | 'charge' | 'transfer' | 'cash' | 'income';
export function describeRow(bank: BankId, row: StatementRow): { kind: RowKind; description: string };
export function suggestCategory(description: string, type: TransactionType, kind: RowKind, history: Transaction[], categories: Category[]): string;
export type ReviewGroup = 'ready' | 'people' | 'own' | 'duplicate' | 'cancelled';
export interface ReviewRow { ref: string; group: ReviewGroup; selected: boolean; raw: string; input: CreateTransactionInput }
export function importRef(s: Statement, row: StatementRow): string;
export function buildReview(s: Statement, ctx: { ownName: string; transactions: Transaction[]; categories: Category[] }): ReviewRow[]; // newest first
```

- [ ] **Step 1: Write failing `describeRow` tests**

| Bank | Raw | Kind | Description |
|---|---|---|---|
| meezan | `Online Purchase FOOD PANDA>KARACHI PK STAN(000001)` | purchase | Food Panda |
| meezan | `Online Purchase KFC 0210000000 PK STAN(000002)` | purchase | KFC |
| meezan | `COSTA COFFEE KARACHI PK POS Transaction STAN(000003)` | purchase | Costa Coffee |
| meezan | `Bill paid Jazz Prepaid 03000000000 STAN (000004)` | bill | Jazz Prepaid |
| meezan | `Zong Weekly Premium 03000000000 STAN (000005)` | bill | Zong Weekly Premium |
| meezan | `Raast P2P Fund transfer to SAMPLE FRIEND PK00HABBxxxx0000 AMEZNPKKA000` | transfer | Sample Friend |
| meezan | `Raast P2P Fund transfer - - from SAMPLE FRIEND RAAST PYxxxx0000 X000` | transfer | Sample Friend |
| meezan | `Money Transferred to SAMPLE FRIEND EasyPaisa-Telenor Bank STAN(000006)` | transfer | Sample Friend |
| meezan | `Money Received from SAMPLE FRIEND 0000-****000000 STAN (000008)` | transfer | Sample Friend |
| meezan | `Bill paid SHAKE N BAKE KARACHI PK POS Transaction STAN(000009)` | purchase | Shake N Bake |
| meezan | `Raast P2M to MID PK00NBPAxxxx0000 X000` | purchase | Raast merchant payment |
| meezan | `Charges Taxes Plus FED STAN(000007)` | charge | Bank charges |
| hbl | `Debit Card/POS 000000000001 4000000+++++0000 21/06 000000000002 PKR 100.00 000003 2106 4000000 FOOD PANDA KARACHI` | purchase | Food Panda |
| hbl | `Debit Card/POS 000000000001 STEAMGAMES.COM 4100000 BELLEVUE TRANSACTION AMT USD 30.00 …` | purchase | Steamgames.com |
| hbl | `Funds Transfer SM000 TO SAMPLE FRIEND IBAN XXXX-0000 Thru Raast X000` | transfer | Sample Friend |
| hbl | `UtilityBill Paid 000 FRM 000 TO HBL 000 SSGC0001 000 thru Digital Banking` | bill | SSGC |
| hbl | `ATM Cash Paid 000 HBL 0000 000` | cash | ATM withdrawal |
| hbl | `Salary Credit 000 SAMPLE EMPLOYER …` | income | Salary |
| hbl | `C.Card Bill Paid …` | bill | Credit card bill |
| hbl | `Online Deposit 000 0016 SAMPLE FRIEND C000 03000000000 02` | transfer | Sample Friend |
| hbl | `Cash Deposit 000 SELF A000 03000000000` | cash | Cash deposit |
| hbl | `Fee Fund Transfer …`, `With-Holding Tax …`, `ATM Switch Fee …`, `Card Trxn Chgs …`, `Dupl. Card Chgs …` | charge | Bank charges |

Anything unrecognised: `income` for money in, `purchase` for money out, using the title-cased raw text with digit runs of 6+ removed; never an empty description (fallback `Bank transaction`). HBL transfers with a phone or account number but no name use that number. An HBL `Funds Transfer … MBLINK05 03…` is a `bill`, "Mobile top-up".

- [ ] **Step 2: Write failing `suggestCategory` tests.** History wins over keywords, ignoring case and using the latest matching entry of the same type. Then: `KFC`, `Food Panda`, `Costa Coffee` → Food & Dining; `PSO` → Transportation; `Jazz Prepaid`, `SSGC` → Utilities; `… Pharmacy` → Healthcare; `Salary` → Salary; money in with kind `purchase` or `bill` (an unpaired reversal) → Refund; unknown → Others / Other income. A category the user has deleted is never returned; the last resort is their first category of that type.
- [ ] **Step 3: Write failing `buildReview` tests**, one each:
  - only `ready` rows are selected
  - a transfer whose raw text contains the first word of `ownName` as a whole word → `own`; an empty `ownName` matches nothing
  - a payment and its equal, opposite reversal → both `cancelled`
  - a transfer to a friend and an equal transfer back → `people`, not `cancelled`
  - two same-day 660 top-ups with different references → both `ready` (Review Focus 1)
  - one hand-typed 660 entry and two matching rows → exactly one `duplicate` (Review Focus 2)
  - a hand-typed entry 2 days away is a duplicate; 3 days away is not
  - an existing `importRef` → `duplicate`, even if the user edited that entry's amount
  - the same transaction from CSV and PDF text → equal `ref`; a payment, its reversal and a re-payment of the same amount → three different refs
- [ ] **Step 4:** Run `npm test`. Expected: FAIL.
- [ ] **Step 5:** Implement.
  - `importRef`: `` `${bank}:${account.slice(-4)}:${date}:${hash}` ``, where `hash` is a synchronous 53-bit string hash (cyrb53) of amount and balance to 2 decimals plus `raw` upper-cased with non-alphanumerics removed.
  - *Reversals:* pair a credit with an earlier-or-same-day debit of equal amount within 10 days when the two share a digit run of 6+ (ignoring the account number and `4000000`), neither is a `transfer`, and neither is already paired. Prefer the nearest date.
  - *Hand-typed duplicates:* only entries without an `importRef`; each can be matched once, nearest date first.
  - `input.paymentMethod`: `card` for purchases, `cash` for cash, otherwise `digital`. `input.bank`: the user's existing label containing `Meezan` or `HBL` (any case), else exactly that.
- [ ] **Step 6:** Run `npm test`. Expected: PASS. Commit.

### Task 5: Save and undo an import

**Files:** Modify `src/services/db.ts`, `src/context/transactions-context.tsx`. Create `src/features/import/batches.ts`. Test `src/features/import/batches.test.ts`.

**Interfaces — Consumes:** Task 1 fields. **Produces:**
- `db.importTransactions(inputs, userId): Promise<number>` and `db.deleteImport(importId): Promise<void>`
- context `importTransactions(inputs: CreateTransactionInput[]): Promise<{ importId: string; added: number }>` and `undoImport(importId: string): Promise<void>`
- `chunk<T>(items: T[], size: number): T[][]`
- `recentImports(transactions: Transaction[]): { importId: string; bank: string; count: number; importedAt: Date }[]` (newest first)

- [ ] **Step 1:** Write failing tests: `chunk` of 1,100 by 500 gives sizes 500, 500, 100; `recentImports` groups by `importId`, ignores entries without one, and sorts newest first.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL. Implement both functions, then rerun. Expected: PASS.
- [ ] **Step 3:** Implement the db methods. Import upserts in chunks of 500 with `{ onConflict: 'user_id,import_ref', ignoreDuplicates: true }` plus `.select('id')`, and counts the returned rows. This makes a double tap or retry harmless (Review Focus 4).
- [ ] **Step 4:** Implement the context methods. `importTransactions` uses one `generateId()` for the batch and refreshes afterwards. If a later chunk fails, it deletes that batch before rethrowing, so an import is all or nothing.
- [ ] **Step 5:** Run `npm test && npx tsc --noEmit && npm run lint`. Commit.

### Task 6: The import screen

**Files:** Create `src/app/(app)/import/page.tsx`, `src/features/import/upload-step.tsx`, `review-list.tsx`, `edit-row-dialog.tsx`. Modify `src/app/(app)/transactions/page.tsx`, `src/app/(app)/settings/page.tsx`, `src/components/update-watcher.tsx`, `src/lib/constants.ts`, `README.md`.

**Interfaces — Consumes:** `parseStatement`, `isBalanced`, `buildReview`, context `importTransactions` / `undoImport`, `recentImports`.

- [ ] **Step 1: Entry points.** An "Import statement" button in Activity's header, visible on phones too (the current actions are desktop-only), and in its empty state. Both link to `/import`, whose `PageHeader` has a back link to Activity.
- [ ] **Step 2: Upload step.** File input accepting `.pdf,.csv,application/pdf,text/csv`. A "Name on the account" field saved per device as `STORAGE_KEYS.IMPORT_NAME`, filled from the PDF when it has one, with the hint "Used to spot transfers between your own accounts". The password field appears only when needed, with `autoComplete="off"`, and is cleared after a successful read. Copy (Review Focus 5):
  - `password-needed`: "This PDF is locked. Enter its password to open it. It stays on this device."
  - `password-wrong`: "That password didn't work. Try again."
  - `unsupported`: "This doesn't look like a Meezan or HBL statement. Scanned PDFs can't be read."
  - `empty`: "No transactions found in this file."
  - anything else: "Couldn't read this file. Try downloading it from your bank again."
- [ ] **Step 3: Review list.** Layout and group titles as in the spec's sketch. Ready is open, with month subheadings and select-all per month and for the whole group. Other groups are collapsed, each with a count and its own select-all. Rows have a 44px checkbox target; tapping the rest opens the edit dialog (description, category, income/expense; changing direction resets the category to a valid one). Show "Matches closing balance" when `isBalanced`; otherwise "These rows don't add up to the closing balance. Check them before adding.", listing any `unreadable` text.
- [ ] **Step 4: Save.** The sticky button above the phone tab bar reads "Add N entries" ("Add 1 entry"), is disabled at 0 and while saving, and keeps the review on failure with the error shown. On success: "Added N entries", with **Undo import** and **View activity**.
- [ ] **Step 5: Protect the review.** Put `data-hold-reload` on the page container while a file is loaded and unsaved, and make `UpdateWatcher.tryReload` also return early when `[data-hold-reload]` exists.
- [ ] **Step 6: Settings.** Under "Your data", list `recentImports` (bank, count, date), each with Undo behind a confirmation dialog like Clear all data. Update the README features list.
- [ ] **Step 7:** Run `npm test && npx tsc --noEmit && npm run lint && npm run build`. Expected: all pass. Commit.

### Task 7: Prove it end to end

- [ ] **Step 1:** Ask the user's OK, then apply the migration to the live database and confirm both columns and indexes exist.
- [ ] **Step 2:** With the user signed in on the dev server at phone width in dark mode, open all three samples without saving. Expected: each reports a matching balance; the locked PDF asks for its password; a wrong one can be retried.
- [ ] **Step 3:** With the user's OK, add two rows from the Meezan CSV, then open the Meezan PDF. Expected: both sit under "Already added?". Undo the import and confirm both are gone.
- [ ] **Step 4:** Check the network panel. Expected: no request contains the file or password.
- [ ] **Step 5:** Ask the user before pushing or deploying. After the deploy, they try one PDF on their iPhone, because pdf.js on iOS Safari can't be proven from this Mac.
