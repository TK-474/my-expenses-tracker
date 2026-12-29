import { expect, test } from 'vitest';
import type { BankId } from './types';
import { describeRow, type RowKind } from './describe';

const cases: [BankId, number, string, RowKind, string][] = [
  ['meezan', -1, 'Online Purchase FOOD PANDA>KARACHI PK STAN(000001)', 'purchase', 'Food Panda'],
  ['meezan', -1, 'Online Purchase KFC 0210000000 PK STAN(000002)', 'purchase', 'KFC'],
  ['meezan', -1, 'COSTA COFFEE KARACHI PK POS Transaction STAN(000003)', 'purchase', 'Costa Coffee'],
  ['meezan', -1, 'Bill paid Jazz Prepaid 03000000000 STAN (000004)', 'bill', 'Jazz Prepaid'],
  ['meezan', -1, 'Zong Weekly Premium 03000000000 STAN (000005)', 'bill', 'Zong Weekly Premium'],
  ['meezan', -1, 'Raast P2P Fund transfer to SAMPLE FRIEND PK00HABBxxxx0000 AMEZNPKKA000', 'transfer', 'Sample Friend'],
  ['meezan', 1, 'Raast P2P Fund transfer - - from SAMPLE FRIEND RAAST PYxxxx0000 X000', 'transfer', 'Sample Friend'],
  ['meezan', -1, 'Money Transferred to SAMPLE FRIEND EasyPaisa-Telenor Bank STAN(000006)', 'transfer', 'Sample Friend'],
  ['meezan', -1, 'Money Transferred to SAMPLE FRIEND HBL KONNECT STAN(000006)', 'transfer', 'Sample Friend'],
  ['meezan', 1, 'Money Received from SAMPLE FRIEND 0000-****000000 STAN (000008)', 'transfer', 'Sample Friend'],
  ['meezan', -1, 'Bill paid SHAKE N BAKE KARACHI PK POS Transaction STAN(000009)', 'purchase', 'Shake N Bake'],
  ['meezan', -1, 'Raast P2M to MID PK00NBPAxxxx0000 X000', 'purchase', 'Raast merchant payment'],
  ['meezan', -1, 'Charges Taxes Plus FED STAN(000007)', 'charge', 'Bank charges'],
  ['hbl', -1, 'Debit Card/POS 000000000001 4000000+++++0000 21/06 000000000002 PKR 100.00 000003 2106 4000000 FOOD PANDA KARACHI', 'purchase', 'Food Panda'],
  ['hbl', -1, 'Debit Card/POS 000000000001 STEAMGAMES.COM 4100000 BELLEVUE TRANSACTION AMT USD 30.00 USD AMT 30.00', 'purchase', 'Steamgames.com'],
  ['hbl', -1, 'Debit Card/POS 000000000001', 'purchase', 'Card payment'],
  ['hbl', 1, 'D. Card/POS Rev. 000000000001 4000000+++++0000 22/01 000000000002 PKR 200.00 000004 2201 4000000 SAMPLE CAFE KARACHI', 'purchase', 'Sample Cafe'],
  ['hbl', -1, 'Funds Transfer SM000 TO SAMPLE FRIEND IBAN XXXX-0000 Thru Raast X000', 'transfer', 'Sample Friend'],
  ['hbl', 1, 'Funds Transfer SM000 FR SAMPLE FRIEND IBAN XXXX-0000 Thru Raast X000', 'transfer', 'Sample Friend'],
  ['hbl', -1, 'Funds Transfer 0000000000000000 TO MEZ 00000000000001 000000000002 Thru Digital Banking MBL PK00MEZN0000000000000001 SAMPLE F', 'transfer', 'Sample F'],
  ['hbl', -1, 'Funds Transfer 0000000000000000 TO 03000000000 000000000002 Thru Digital Banking', 'transfer', '03000000000'],
  ['hbl', -1, 'Funds Transfer 0000000000000000 FRM 00000000000001 TO HBL 00000000000002 MBLINK05 03000000000 thru Digital Banking', 'bill', 'Mobile top-up'],
  ['hbl', -1, 'Funds Transfer 0000000000000000 FRM 00000000000001 TO HBL 00000000000002 UFONE001 03000000000 thru Digital Banking', 'bill', 'Mobile top-up'],
  ['hbl', -1, 'Funds Transfer 0000000000000000 TXN ID- 0000000000 SASTA_TICKET 00000000000001 TO 00000000000002 thru Online transaction', 'purchase', 'Sasta Ticket'],
  ['hbl', 1, 'Funds Transfer 0000000000000000 TXN ID- 0000000000 Daraz_Int 00000000000002 TO 00000000000001 thru Online transaction', 'purchase', 'Daraz'],
  ['hbl', -1, 'Funds Transfer 0000000000000000 0000000 00000000000 CDRC0001 FRM 00000000000001 TO HBL 00000000000002', 'bill', 'CDRC'],
  ['hbl', -1, 'UtilityBill Paid 0000000000000000 TXN ID- 0000000000 SASTA_TICKET 00000000000001 TO 00000000000002 thru Online transaction', 'purchase', 'Sasta Ticket'],
  ['hbl', -1, 'Funds Transfer 0000000000000000 Utility Bill Payme 00000000000001 O HBL 00000000000002 00000000000003 thru OPENAPI', 'bill', 'Utility bill'],
  ['hbl', 1, 'Funds Transfer SM000 FR SAMPLE \\u0026 SONS IBAN XXXX-0000 Thru Raast X000', 'transfer', 'Sample & Sons'],
  ['hbl', -1, 'UtilityBill Paid 000 FRM 000 TO HBL 000 SSGC0001 000 thru Digital Banking', 'bill', 'SSGC'],
  ['hbl', -1, 'ATM Cash Paid 000 HBL 0000 000', 'cash', 'ATM withdrawal'],
  ['hbl', 1, 'Salary Credit 000 SAMPLE EMPLOYER Salary Transfer', 'income', 'Salary'],
  ['hbl', -1, 'C.Card Bill Paid 860+++++00000000 Thru Digital Banking', 'bill', 'Credit card bill'],
  ['hbl', 1, 'Online Deposit 000 0016 SAMPLE FRIEND C000 03000000000 02', 'transfer', 'Sample Friend'],
  ['hbl', 1, 'Cash Deposit 000 SELF A000 03000000000', 'cash', 'Cash deposit'],
  ['hbl', -1, 'Fee Fund Transfer Mobile Wallet IBFT CHARGES', 'charge', 'Bank charges'],
  ['hbl', -1, 'With-Holding Tax 000 03% SALES TAX', 'charge', 'Bank charges'],
  ['hbl', -1, 'ATM Switch Fee 000 000', 'charge', 'Bank charges'],
  ['hbl', -1, 'ATM SWITCH TRANSACTION FEE 000', 'charge', 'Bank charges'],
  ['hbl', -1, 'Card Trxn Chgs 000 RATE 4.00% + FED', 'charge', 'Bank charges'],
  ['hbl', -1, 'Dupl. Card Chgs 000', 'charge', 'Bank charges'],
  ['hbl', 1, 'PROFIT PAID 000000000001', 'income', 'Profit Paid'],
  ['hbl', -1, 'CHEQUE 000000000001', 'purchase', 'Cheque'],
  ['hbl', -1, '000000000001', 'purchase', 'Bank transaction'],
];

test.each(cases)('%s %d %s', (bank, amount, raw, kind, description) => {
  expect(describeRow(bank, { date: '2026-08-01', amount, balance: 0, raw })).toEqual({ kind, description });
});
