import { expect, test } from 'vitest';
import type { Category, Transaction } from '@/types';
import { DEFAULT_CATEGORIES, DEFAULT_INCOME_CATEGORIES } from '@/lib/constants';
import { suggestCategory } from './categorize';

const now = new Date(2026, 7, 1, 12);
const categories: Category[] = [...DEFAULT_CATEGORIES, ...DEFAULT_INCOME_CATEGORIES].map((c, i) => ({
  ...c, id: String(i), createdAt: now, updatedAt: now,
}));
const past = (description: string, category: string, day: number, type: Transaction['type'] = 'expense'): Transaction => ({
  id: `${description}${day}`, type, amount: 1, description, category,
  date: new Date(2026, 7, day, 12), createdAt: now, updatedAt: now,
});

test.each([
  ['KFC', 'Food & Dining'],
  ['Food Panda', 'Food & Dining'],
  ['Costa Coffee', 'Food & Dining'],
  ['PSO Service Station 28', 'Transportation'],
  ['Jazz Prepaid', 'Utilities'],
  ['SSGC', 'Utilities'],
  ['021 Pharmacy', 'Healthcare'],
  ['Kababjees', 'Food & Dining'],
  ['Khaadi', 'Shopping'],
  ['Daraz', 'Shopping'],
  ['Sunny Medico', 'Healthcare'],
  ['Something Else', 'Others'],
])('files %s under %s', (description, category) => {
  expect(suggestCategory(description, 'expense', 'purchase', [], categories)).toBe(category);
});

test('money in: salary, refunds of purchases, and everything else', () => {
  expect(suggestCategory('Salary', 'income', 'income', [], categories)).toBe('Salary');
  expect(suggestCategory('KFC', 'income', 'purchase', [], categories)).toBe('Refund');
  expect(suggestCategory('Sample Friend', 'income', 'transfer', [], categories)).toBe('Other income');
});

test("the user's latest choice for the same description wins", () => {
  const history = [past('KFC', 'Others', 1), past('kfc', 'Entertainment', 9), past('KFC', 'Shopping', 5)];
  expect(suggestCategory('KFC', 'expense', 'purchase', history, categories)).toBe('Entertainment');
});

test('history of the other direction, or in a deleted category, is ignored', () => {
  const history = [past('KFC', 'Gift', 9, 'income'), past('KFC', 'Deleted one', 8)];
  expect(suggestCategory('KFC', 'expense', 'purchase', history, categories)).toBe('Food & Dining');
});

test('never returns a category the user no longer has', () => {
  const only = categories.filter(c => c.name === 'Education');
  expect(suggestCategory('KFC', 'expense', 'purchase', [], only)).toBe('Education');
});
