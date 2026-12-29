export type BankId = 'meezan' | 'hbl';

export interface StatementRow {
  /** YYYY-MM-DD */
  date: string;
  /** Signed: money out is negative */
  amount: number;
  /** Balance the bank printed beside the row. Not always right, so never rely on it alone. */
  balance: number;
  /** The bank's own description, single-spaced */
  raw: string;
}

export interface Statement {
  bank: BankId;
  account: string;
  holder?: string;
  opening: number;
  closing: number;
  rows: StatementRow[];
  /** Lines that look like transactions but couldn't be read */
  unreadable: string[];
}

/** One visual line of a PDF. Lines run top to bottom, items left to right. */
export interface PdfLine {
  page: number;
  y: number;
  items: PdfItem[];
}

export interface PdfItem {
  x: number;
  right: number;
  text: string;
}

export type ImportErrorCode =
  | 'password-needed'
  | 'password-wrong'
  | 'unsupported'
  | 'empty';

export class ImportError extends Error {
  constructor(public code: ImportErrorCode) {
    super(code);
    this.name = 'ImportError';
  }
}
