import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { isBalanced, parseStatement } from './index';

/**
 * Checks a real statement kept outside the repo. Prints counts only:
 *   STATEMENT_FILE=… STATEMENT_PASSWORD=… npm test -- real-files
 */
const path = process.env.STATEMENT_FILE;

test.skipIf(!path)('a real statement reads completely', async () => {
  const file = new File([readFileSync(path!)], 'statement');
  const statement = await parseStatement(file, process.env.STATEMENT_PASSWORD);
  console.log(`${statement.bank}: ${statement.rows.length} rows`);
  expect(isBalanced(statement)).toBe(true);
});
