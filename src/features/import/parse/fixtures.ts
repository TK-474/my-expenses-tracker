import type { PdfLine } from '../types';

/** Invented statements in the banks' real layouts. Never put real data here. */

type Item = [x: number, right: number, text: string];

export function line(page: number, y: number, ...items: Item[]): PdfLine {
  return { page, y, items: items.map(([x, right, text]) => ({ x, right, text })) };
}

export const MEEZAN_CSV = `\uFEFF00000000001234,
Opening Balance,PKR      1000.00
Closing Balance,PKR      1250.50
Currency,Pakistan Rupee(PKR)
Booking Date,Value Date,Doc No,Description,Debit,Credit,Available Balance
06 Aug 2026,06 Aug 2026,FT00001,Online Purchase KFC>0210000000                       PK STAN(000001),249.50,,750.50
07 Aug 2026,07 Aug 2026,,"Raast P2P Fund transfer - - from SAMPLE FRIEND RAAST PYxxxx0000 XBANK000000000000000000000000000",,500.00,1250.50
`;

const meezanHeader = (page: number, y: number) =>
  line(page, y, [45, 97, 'Booking Date'], [169, 213, 'Description'], [307, 330, 'Credit'], [408, 428, 'Debit'], [483, 551, 'Available Balance']);

export const MEEZAN_PDF: PdfLine[] = [
  line(1, 789, [425, 571, 'Account Statement']),
  line(1, 750, [28, 73, 'Account Title'], [156, 212, 'Account Number'], [283, 301, 'IBAN']),
  line(1, 742, [28, 71, 'SAMPLE PERSON'], [156, 210, '00000000001234'], [283, 383, 'PK00MEZN0000000000001234']),
  line(1, 682, [28, 86, 'Opening Balance'], [156, 210, 'Closing Balance'], [283, 311, 'Address']),
  line(1, 674, [28, 78, 'PKR1,000.00'], [156, 205, 'PKR1,250.50']),
  meezanHeader(1, 556),
  line(1, 531, [49, 94, '06 Aug 2026'], [116, 247, 'Online Purchase KFC>0210000000'], [387, 439, '- PKR249.50'], [480, 543, 'PKR750.50']),
  line(1, 511, [148, 214, 'PK STAN(000001)']),
  line(1, 480, [49, 94, '07 Aug 2026'], [135, 228, 'Raast P2P Fund transfer -'], [284, 343, '+ PKR500.00'], [480, 543, 'PKR1,250.50']),
  line(1, 25, [33, 38, '1'], [52, 122, '29 Dec 2026, 12:12']),
  line(2, 789, [425, 571, 'Account Statement']),
  meezanHeader(2, 756),
  line(2, 731, [135, 228, '- from SAMPLE FRIEND']),
  line(2, 711, [145, 218, 'RAAST PYxxxx0000']),
  line(2, 691, [82, 270, 'XBANK000000000000000000000000000']),
  line(2, 25, [33, 38, '2'], [52, 122, '29 Dec 2026, 12:12']),
];

export const HBL_PDF: PdfLine[] = [
  line(1, 749, [38, 289, 'Account Activity generated through HBL Mobile']),
  line(1, 725, [38, 89, 'Account Title: Sample']),
  line(1, 676, [42, 94, 'Account Number'], [113, 157, 'CNIC Number'], [184, 239, 'Account Currency'], [255, 308, 'Opening Balance'], [405, 455, 'Closing Balance']),
  line(1, 664, [42, 96, '00000000005678'], [113, 163, '0000000000000'], [184, 198, 'PKR'], [362, 397, '-50.00'], [510, 550, '2,350.00']),
  line(1, 634, [42, 82, 'Transaction']),
  line(1, 626, [42, 57, 'Date'], [99, 134, 'Value Date'], [155, 194, 'Description'], [311, 329, 'Debit'], [382, 402, 'Credit'], [453, 480, 'Balance']),
  line(1, 614, [42, 78, '30-06-2026'], [99, 134, '30-06-2026'], [155, 295, 'Debit Card/POS 000000000001'], [348, 375, '100.00'], [510, 550, '2,350.00']),
  line(1, 606, [155, 296, '4000000+++++0000 30/06 000000000002 PKR']),
  line(2, 761, [42, 82, 'Transaction']),
  line(2, 753, [42, 57, 'Date'], [99, 134, 'Value Date'], [155, 194, 'Description'], [311, 329, 'Debit'], [382, 402, 'Credit'], [453, 480, 'Balance']),
  line(2, 741, [155, 299, '100.00 000003 3006 4000000 KFC Karachi']),
  line(2, 730, [42, 78, '28-06-2026'], [99, 134, '29-06-2026'], [155, 284, 'Salary Credit 0000000000000000 SAMPLE'], [414, 446, '2,500.00'], [510, 550, '2,450.00']),
];
