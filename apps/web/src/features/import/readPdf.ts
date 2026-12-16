// Reads a PDF statement on this device (nothing is uploaded) and returns its transaction table as CSV.
// Loaded only when someone picks a PDF. The "legacy" build is for older Android web views.
import { GlobalWorkerOptions, getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import PdfWorker from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker";
import { statementToCsv, type Word } from "./statementTable";

const MAX_PAGES = 100;

export class PdfError extends Error {
  constructor(message: string, public needsPassword = false) {
    super(message);
  }
}

export async function readPdf(file: File, password?: string): Promise<string> {
  GlobalWorkerOptions.workerPort ??= new PdfWorker();
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()), password, isEvalSupported: false });
  try {
    const pdf = await task.promise;
    const pages: Word[][] = [];
    for (let n = 1; n <= Math.min(pdf.numPages, MAX_PAGES); n++) {
      const content = await (await pdf.getPage(n)).getTextContent();
      pages.push(content.items.flatMap((i) => ("str" in i ? [{ text: i.str, x: i.transform[4] as number, y: i.transform[5] as number, width: i.width }] : [])));
    }
    if (!pages.some((p) => p.some((w) => w.text.trim()))) throw new PdfError("This PDF is a scanned picture, so there's no text to read. Download the CSV from your bank instead.");
    const csv = statementToCsv(pages);
    if (!csv) throw new PdfError("Couldn't find a table of transactions in this PDF. Download the CSV from your bank instead.");
    return csv;
  } catch (e) {
    if (e instanceof PdfError) throw e;
    if ((e as Error).name === "PasswordException") {
      throw new PdfError(password ? "That password didn't open the PDF." : "This PDF is locked. Enter its password. Your bank's email usually says what it is.", true);
    }
    throw new PdfError("Couldn't open this PDF. It may be damaged.");
  } finally {
    void task.destroy();
  }
}
