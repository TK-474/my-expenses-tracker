import { ImportError, type PdfLine, type Statement } from '../types';
import { parseHblPdf } from './hbl';
import { parseMeezanCsv, parseMeezanPdf } from './meezan';
import { extractPdfLines } from './pdf-lines';

/** Picks the reader by what the page says, never by file name */
export function parseLines(lines: PdfLine[]): Statement {
  const has = (test: (text: string) => boolean) =>
    lines.some(l => l.items.some(i => test(i.text)));

  if (has(t => t === 'Booking Date') && has(t => t === 'Available Balance')) {
    return parseMeezanPdf(lines);
  }
  if (has(t => t.includes('HBL Mobile'))) return parseHblPdf(lines);
  throw new ImportError('unsupported');
}

/** Reads a bank statement. The file and password never leave this device. */
export async function parseStatement(file: File, password?: string): Promise<Statement> {
  const data = new Uint8Array(await file.arrayBuffer());
  if (data.length === 0) throw new ImportError('empty');

  let statement: Statement;
  if (new TextDecoder().decode(data.subarray(0, 1024)).includes('%PDF')) {
    statement = parseLines(await extractPdfLines(data, password));
  } else {
    const text = new TextDecoder().decode(data);
    if (!/^"?Booking Date"?,.*Available Balance/m.test(text)) {
      throw new ImportError('unsupported');
    }
    statement = parseMeezanCsv(text);
  }

  if (statement.rows.length === 0 && statement.unreadable.length === 0) {
    throw new ImportError('empty');
  }
  return statement;
}

/** Opening balance plus every row equals the closing balance: nothing was missed */
export function isBalanced(statement: Statement): boolean {
  const total = statement.rows.reduce((sum, row) => sum + row.amount, statement.opening);
  return statement.unreadable.length === 0 && Math.abs(total - statement.closing) < 0.01;
}
