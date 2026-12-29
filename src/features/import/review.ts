import type { Category, CreateTransactionInput, Transaction } from '@/types';
import { fromInputDate } from '@/utils/dates';
import type { BankId, Statement, StatementRow } from './types';
import { suggestCategory } from './categorize';
import { describeRow, type RowKind } from './describe';

export type ReviewGroup = 'ready' | 'people' | 'own' | 'duplicate' | 'cancelled';

export interface ReviewRow {
  /** Identifies the bank's transaction; saved with the entry */
  ref: string;
  group: ReviewGroup;
  selected: boolean;
  /** The bank's own wording */
  raw: string;
  input: CreateTransactionInput;
}

const DAY = 24 * 60 * 60 * 1000;
const BANK_LABELS: Record<BankId, string> = { meezan: 'Meezan', hbl: 'HBL' };

/** cyrb53: a small synchronous hash. crypto.subtle is missing over plain http. */
function hash(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/**
 * The same transaction gets the same reference from any statement it appears
 * in. The balance and wording are both needed: a payment, its reversal and a
 * second attempt can share a date, amount and balance.
 */
export function importRef(s: Statement, row: StatementRow): string {
  const wording = row.raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const digest = hash(`${row.amount.toFixed(2)}|${row.balance.toFixed(2)}|${wording}`);
  return `${s.bank}:${s.account.slice(-4)}:${row.date}:${digest}`;
}

interface Draft {
  row: StatementRow;
  ref: string;
  kind: RowKind;
  description: string;
  time: number;
}

/** Finds payments the bank later gave back. Each side of a pair maps to the other. */
function findReversals(drafts: Draft[], account: string): Map<Draft, Draft> {
  // Digit runs that say nothing about which payment it was: the account, and
  // the start of the user's card number, printed as "4000000+++++0000"
  const ignored = new Set([account]);
  for (const d of drafts) {
    for (const [, prefix] of d.row.raw.matchAll(/\b(\d{6,})\++/g)) ignored.add(prefix);
  }
  const numbers = (d: Draft) =>
    new Set((d.row.raw.match(/\d{6,}/g) ?? []).filter(n => !ignored.has(n)));
  const candidates = drafts.filter(d => d.kind !== 'transfer' && d.kind !== 'cash');
  const debits = candidates.filter(d => d.row.amount < 0);
  const other = new Map<Draft, Draft>();

  for (const credit of candidates) {
    if (credit.row.amount <= 0) continue;
    const creditNumbers = numbers(credit);
    let best: { debit: Draft; shared: number; gap: number } | null = null;
    for (const debit of debits) {
      const gap = credit.time - debit.time;
      if (other.has(debit) || debit.row.amount !== -credit.row.amount) continue;
      if (gap < 0 || gap > 10 * DAY) continue;
      const shared = [...numbers(debit)].filter(n => creditNumbers.has(n)).length;
      if (!shared) continue;
      // Two top-ups share a phone number, but only one shares the bank's reference too
      if (!best || shared > best.shared || (shared === best.shared && gap < best.gap)) {
        best = { debit, shared, gap };
      }
    }
    if (best) other.set(credit, best.debit).set(best.debit, credit);
  }
  return other;
}

/**
 * Pairs rows with entries typed by hand, each used once: closest date first,
 * and payments that stood before ones that were reversed.
 */
function findTyped(
  drafts: Draft[],
  transactions: Transaction[],
  reversals: Map<Draft, Draft>
): Set<Draft> {
  const key = (type: string, amount: number) => `${type}:${amount.toFixed(2)}`;
  const typed = new Map<string, Transaction[]>();
  for (const t of transactions) {
    if (t.importRef) continue;
    const k = key(t.type, t.amount);
    typed.set(k, [...(typed.get(k) ?? []), t]);
  }

  const pairs: { draft: Draft; entry: Transaction; gap: number }[] = [];
  for (const draft of drafts) {
    const { amount } = draft.row;
    for (const entry of typed.get(key(amount > 0 ? 'income' : 'expense', Math.abs(amount))) ?? []) {
      const gap = Math.round(Math.abs(draft.time - entry.date.getTime()) / DAY);
      if (gap <= 2) pairs.push({ draft, entry, gap });
    }
  }

  const matched = new Set<Draft>();
  const used = new Set<Transaction>();
  const order = (p: { draft: Draft; gap: number }) => (reversals.has(p.draft) ? 100 : 0) + p.gap;
  for (const { draft, entry } of pairs.sort((a, b) => order(a) - order(b))) {
    if (matched.has(draft) || used.has(entry)) continue;
    matched.add(draft);
    used.add(entry);
  }
  return matched;
}

export function buildReview(
  s: Statement,
  ctx: { ownName: string; transactions: Transaction[]; categories: Category[] }
): ReviewRow[] {
  const drafts: Draft[] = s.rows.map(row => ({
    row,
    ref: importRef(s, row),
    time: fromInputDate(row.date).getTime(),
    ...describeRow(s.bank, row),
  }));

  const importedRefs = new Set(ctx.transactions.map(t => t.importRef).filter(Boolean));
  const imported = new Set(drafts.filter(d => importedRefs.has(d.ref)));
  const reversals = findReversals(drafts, s.account);
  const typed = findTyped(
    drafts.filter(d => !imported.has(d)),
    ctx.transactions,
    reversals
  );
  const inLedger = (d: Draft) => imported.has(d) || typed.has(d);

  const firstName = ctx.ownName.trim().split(/\s+/)[0].toUpperCase();
  const mentionsOwner = (raw: string) =>
    firstName.length > 1 && raw.toUpperCase().split(/[^\p{L}\p{N}]+/u).includes(firstName);

  const groupOf = (d: Draft): ReviewGroup => {
    if (inLedger(d)) return 'duplicate';
    // Leaving out both sides is only right when neither is in the ledger yet
    const reversal = reversals.get(d);
    if (reversal && !inLedger(reversal)) return 'cancelled';
    if (d.kind === 'cash') return 'own';
    if (d.kind === 'transfer') return mentionsOwner(d.row.raw) ? 'own' : 'people';
    return 'ready';
  };

  const label = BANK_LABELS[s.bank];
  const bank =
    ctx.transactions.find(t => t.bank?.toLowerCase().includes(label.toLowerCase()))?.bank ?? label;

  return drafts
    .map((d): ReviewRow => {
      const group = groupOf(d);
      const type = d.row.amount > 0 ? 'income' : 'expense';
      const byCard = d.kind === 'purchase' && !/^Raast/i.test(d.row.raw);
      return {
        ref: d.ref,
        group,
        selected: group === 'ready',
        raw: d.row.raw,
        input: {
          type,
          amount: Math.abs(d.row.amount),
          description: d.description,
          category: suggestCategory(d.description, type, d.kind, ctx.transactions, ctx.categories),
          date: fromInputDate(d.row.date),
          paymentMethod: byCard ? 'card' : d.kind === 'cash' ? 'cash' : 'digital',
          bank,
          importRef: d.ref,
        },
      };
    })
    .sort((a, b) => b.input.date.getTime() - a.input.date.getTime());
}
