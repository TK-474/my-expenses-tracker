import type { Category, Transaction, TransactionType } from '@/types';
import type { RowKind } from './describe';

const KEYWORDS: Record<TransactionType, [RegExp, string][]> = {
  expense: [
    [/\b(kfc|food|foods|panda|coffee|cafe|caffee|restaurant|pizza|burger|bakery|bake|nandos|tim hortons|chicken|kitchen|grill|mcdonalds?|kababjees|sabroso|croissant|chai|tea|juice|fried|delizia|xanders|hankers|yofroyo|bar b q|shereen|sheereen)\b/i, 'Food & Dining'],
    [/\b(pso|shell|total parco|attock|petrol|service station|standard services|careem|uber|indrive|yango|bykea)\b/i, 'Transportation'],
    [/\b(pharma|pharmacy|medical|hospital|clinic|lab|dental|chemist|medico)\b/i, 'Healthcare'],
    [/\b(jazz|zong|ufone|telenor|ssgc|sngpl|ke|k-electric|mepco|lesco|iesco|ptcl|top-up|stormfiber|nayatel|utility)\b/i, 'Utilities'],
    [/\b(netflix|spotify|youtube|icloud|apple\.com|openai|claude)\b/i, 'Subscriptions'],
    [/\b(steamgames\.com|cinema|cinepax|nueplex|playstation)\b/i, 'Entertainment'],
    [/\b(school|university|college|academy)\b/i, 'Education'],
    [/\b(mart|store|stores|super|imtiaz|outfitters|diners|linen|daraz|shop|big buy|khaadi|sapphire|edenrobe|safinaz|jamshed|bata|stylo|ndure|al-?mirah|al karam|beechtree|hemani|saeed ghani|scents|basket)\b/i, 'Shopping'],
  ],
  income: [
    [/\bsalary\b/i, 'Salary'],
    [/\b(profit|interest)\b/i, 'Interest'],
    [/\brefund\b/i, 'Refund'],
  ],
};

export function suggestCategory(
  description: string,
  type: TransactionType,
  kind: RowKind,
  history: Transaction[],
  categories: Category[]
): string {
  const usable = categories.filter(c => c.type === type).map(c => c.name);
  const wanted = description.trim().toLowerCase();

  let latest: Transaction | undefined;
  for (const t of history) {
    if (t.type !== type || t.description.trim().toLowerCase() !== wanted) continue;
    if (!usable.includes(t.category)) continue;
    if (!latest || t.date > latest.date) latest = t;
  }
  if (latest) return latest.category;

  const guesses = KEYWORDS[type].filter(([p]) => p.test(description)).map(([, name]) => name);
  // Money coming back on a card or bill is a refund, whoever the shop is
  if (type === 'income' && (kind === 'purchase' || kind === 'bill')) guesses.unshift('Refund');
  guesses.push(type === 'income' ? 'Other income' : 'Others');
  return guesses.find(name => usable.includes(name)) ?? usable[0] ?? guesses[guesses.length - 1];
}
