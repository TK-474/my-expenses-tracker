import { ImportError, type PdfItem, type PdfLine } from '../types';

/**
 * Reads a PDF's text with its positions, entirely on this device.
 * pdf.js is large, so it is only downloaded when a PDF is opened. The legacy
 * build is used because it also runs on older iPhones.
 */
export async function extractPdfLines(
  data: Uint8Array,
  password?: string
): Promise<PdfLine[]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  if (typeof window !== 'undefined') {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/legacy/build/pdf.worker.min.mjs',
      import.meta.url
    ).toString();
  }

  const task = pdfjs.getDocument({ data, password, verbosity: 0 });
  try {
    const document = await task.promise;
    const lines: PdfLine[] = [];
    for (let page = 1; page <= document.numPages; page++) {
      const content = await (await document.getPage(page)).getTextContent();
      const byHeight = new Map<number, PdfItem[]>();
      for (const item of content.items) {
        if (!('str' in item) || !item.str.trim()) continue;
        const [x, y] = [item.transform[4], Math.round(item.transform[5])];
        const items = byHeight.get(y) ?? [];
        items.push({ x, right: x + item.width, text: item.str.trim() });
        byHeight.set(y, items);
      }
      for (const [y, items] of [...byHeight].sort((a, b) => b[0] - a[0])) {
        lines.push({ page, y, items: items.sort((a, b) => a.x - b.x) });
      }
    }
    return lines;
  } catch (error) {
    if (error instanceof Error && error.name === 'PasswordException') {
      const { code } = error as Error & { code?: number };
      throw new ImportError(
        code === pdfjs.PasswordResponses.INCORRECT_PASSWORD
          ? 'password-wrong'
          : 'password-needed'
      );
    }
    throw error;
  } finally {
    await task.destroy();
  }
}
