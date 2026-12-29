import type { PdfLine, Statement } from '../types';
import { labelled, parseMoney, readTable } from './shared';

export function parseHblPdf(lines: PdfLine[]): Statement {
  // Values sit right-aligned under wide columns, so match them by order
  const under = (label: string) => {
    const found = labelled(lines, label);
    return found?.values[found.index]?.text ?? '';
  };
  const title = lines
    .flatMap(l => l.items)
    .find(i => i.text.startsWith('Account Title:'))
    ?.text.slice('Account Title:'.length)
    .trim();
  const creditColumn =
    lines.flatMap(l => l.items).find(i => i.text === 'Credit')?.x ?? 382;

  return {
    bank: 'hbl',
    account: under('Account Number'),
    holder: title || undefined,
    opening: parseMoney(under('Opening Balance')) ?? NaN,
    closing: parseMoney(under('Closing Balance')) ?? NaN,
    ...readTable(lines, {
      descriptionFrom: 150,
      moneyFrom: 305,
      isFurniture: line =>
        line.items[0].text === 'Transaction' || line.items.some(i => i.text === 'Value Date'),
      // Amounts carry no sign: only the column says which way the money went
      signedAmount: (amount, value) => (amount.right < creditColumn ? -value : value),
    }),
  };
}
