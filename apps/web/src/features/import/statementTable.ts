// Turns the loose words of a PDF page back into the statement table, as CSV for the normal import steps.

/** One piece of text and where it sits on the page. `y` grows upwards, as in PDF. */
export interface Word {
  text: string;
  x: number;
  y: number;
  width: number;
}

interface Cell { text: string; left: number; right: number }
interface Column extends Cell { kind: "date" | "description" | "money" | "other" }

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DATE = /^(\d{1,2})[\/\-. ](\d{1,2}|[A-Za-z]{3,9})[\/\-. ,]+(\d{2}|\d{4})$|^(\d{4})-(\d{2})-(\d{2})$/;
const MONEY = /^-?\(?(?:₹|rs\.?|inr)?\s*\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?\)?(?:\s*(?:cr|dr)\.?)?$|^-?\d+\.\d{2}(?:\s*(?:cr|dr)\.?)?$/i;

/** Any date style as DD/MM/YYYY, or null if it isn't a date. */
export function readDate(text: string): string | null {
  const m = text.trim().match(DATE);
  if (!m) return null;
  const [day, monthText, yearText] = m[4] ? [m[6]!, m[5]!, m[4]] : [m[1]!, m[2]!, m[3]!];
  const month = /^\d+$/.test(monthText) ? Number(monthText) : MONTHS.indexOf(monthText.slice(0, 3).toLowerCase()) + 1;
  if (month < 1 || month > 12 || Number(day) < 1 || Number(day) > 31) return null;
  const year = yearText.length === 2 ? `20${yearText}` : yearText;
  return `${day.padStart(2, "0")}/${String(month).padStart(2, "0")}/${year}`;
}

/** Words on the same line, left to right; words that nearly touch are one cell. */
export function toLines(words: Word[]): Cell[][] {
  const rows: { y: number; words: Word[] }[] = [];
  for (const w of [...words].filter((w) => w.text.trim()).sort((a, b) => b.y - a.y)) {
    const row = rows[rows.length - 1];
    if (row && Math.abs(row.y - w.y) <= 3) row.words.push(w);
    else rows.push({ y: w.y, words: [w] });
  }
  return rows.map((row) => {
    const cells: Cell[] = [];
    for (const w of row.words.sort((a, b) => a.x - b.x)) {
      const last = cells[cells.length - 1];
      if (last && w.x - last.right < 5) {
        last.text += (w.x - last.right > 1 ? " " : "") + w.text.trim();
        last.right = w.x + w.width;
      } else cells.push({ text: w.text.trim(), left: w.x, right: w.x + w.width });
    }
    return cells;
  });
}

function kindOf(title: string): Column["kind"] {
  if (/narration|description|particulars|details|remarks/i.test(title)) return "description";
  if (/date|\bdt\b/i.test(title)) return "date";
  if (/debit|credit|withdraw|deposit|amount|\bamt\b|balance|^(dr|cr)\.?$/i.test(title)) return "money";
  return "other";
}

/** The heading line of the table: it names a date, a description and at least one amount. */
function asHeader(cells: Cell[]): Column[] | null {
  const columns = cells.map((c) => ({ ...c, kind: kindOf(c.text) }));
  const has = (k: Column["kind"]) => columns.some((c) => c.kind === k);
  return has("date") && has("description") && has("money") ? columns : null;
}

/** Which column a cell belongs to. Amounts are usually right-aligned under their heading, text left-aligned. */
function columnFor(cell: Cell, columns: Column[]): number {
  if (MONEY.test(cell.text)) {
    const centre = (c: Cell) => (c.left + c.right) / 2;
    let best = -1, distance = Infinity;
    columns.forEach((col, i) => {
      if (col.kind !== "money") return;
      const d = Math.min(Math.abs(cell.right - col.right), Math.abs(centre(cell) - centre(col)));
      if (d < distance) [best, distance] = [i, d];
    });
    // A reference number far to the left of every amount column isn't an amount.
    if (best >= 0 && distance < 60) return best;
  }
  let at = 0;
  columns.forEach((col, i) => {
    if (cell.left >= col.left - 12) at = i;
  });
  return at;
}

const quote = (s: string) => `"${s.replace(/"/g, '""')}"`;

/** CSV of the transaction table across all pages, or null if no such table can be found. */
export function statementToCsv(pages: Word[][]): string | null {
  let columns: Column[] | null = null;
  const rows: string[][] = [];
  for (const page of pages) {
    let current: string[] | null = null; // a row that may continue onto the next line
    for (const cells of toLines(page)) {
      const header = asHeader(cells);
      if (header) {
        columns ??= header;
        current = null;
        continue;
      }
      if (!columns) continue;
      const values = columns.map(() => "");
      for (const cell of cells) {
        const i = columnFor(cell, columns);
        values[i] = values[i] ? `${values[i]} ${cell.text}` : cell.text;
      }
      const dateAt = columns.findIndex((c) => c.kind === "date");
      const textAt = columns.findIndex((c) => c.kind === "description");
      const date = readDate(values[dateAt]!);
      const hasMoney = columns.some((c, i) => c.kind === "money" && MONEY.test(values[i]!));
      if (date && hasMoney) {
        values[dateAt] = date;
        current = values;
        rows.push(values);
      } else if (current && values[textAt] && values.every((v, i) => i === textAt || !v)) {
        current[textAt] = `${current[textAt]} ${values[textAt]}`.trim();
      } else {
        current = null;
      }
    }
  }
  if (!columns || !rows.length) return null;
  // The import steps choose columns by name, so every name must be different.
  const seen = new Map<string, number>();
  const names = columns.map((c) => {
    const n = (seen.get(c.text) ?? 0) + 1;
    seen.set(c.text, n);
    return n > 1 ? `${c.text} ${n}` : c.text;
  });
  return [names, ...rows].map((r) => r.map(quote).join(",")).join("\n");
}
