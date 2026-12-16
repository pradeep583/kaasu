// What goes into the PDF statement, and how its pages are drawn.
import type { Category, Transaction } from "@fin/shared";
import type { PageImage } from "./pdfFile";

export interface Statement {
  from: string;
  to: string;
  filterText: string;
  incomePaise: number;
  expensePaise: number;
  spentBy: [string, number][];
  earnedBy: [string, number][];
  rows: { date: string; category: string; note: string; tags: string; amountPaise: number }[];
}

const SOURCE = { LOAN: "Loan", GOAL: "Goal", SUBSCRIPTION: "Subscription" } as const;

/** Totals follow the same rule as Home: money moved between accounts or into goals is neither income nor expense. */
export function buildStatement(txns: Transaction[], categories: Category[], from: string, to: string, filterText: string): Statement {
  const names = new Map(categories.map((c) => [c.id, c.name]));
  const spent = new Map<string, number>();
  const earned = new Map<string, number>();
  const rows = [...txns]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((t) => {
      const category = (t.categoryId && names.get(t.categoryId)) || "No category";
      if (t.sourceType !== "GOAL" && category !== "Transfers") {
        const side = t.amountPaise < 0 ? spent : earned;
        side.set(category, (side.get(category) ?? 0) + Math.abs(t.amountPaise));
      }
      const source = t.sourceType ? ` [${SOURCE[t.sourceType]}]` : "";
      return { date: t.date, category, note: `${t.description}${source}${t.note ? ` — ${t.note}` : ""}`, tags: t.tags.map((g) => `#${g}`).join(" "), amountPaise: t.amountPaise };
    });
  const biggestFirst = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1]);
  const total = (m: Map<string, number>) => [...m.values()].reduce((s, v) => s + v, 0);
  return { from, to, filterText, incomePaise: total(earned), expensePaise: total(spent), spentBy: biggestFirst(spent), earnedBy: biggestFirst(earned), rows };
}

/** ₹ with Indian grouping. Its own formatter: a saved statement shows amounts even while the screen hides them. */
export const rupees = (paise: number) =>
  `${paise < 0 ? "−" : ""}₹${(Math.abs(paise) / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const day = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

const W = 595;
const H = 842;
const M = 36;
const SCALE = 2.5;
const INK = "#101b3a";
const MUTED = "#4a5677";
const RULE = "#c7d0e2";
const ACCENT = "#1f43c4";

/** Draws the statement and returns one JPEG per page. */
export async function drawStatement(s: Statement): Promise<PageImage[]> {
  await document.fonts?.ready;
  const family = getComputedStyle(document.body).fontFamily || "sans-serif";
  const canvases: HTMLCanvasElement[] = [];
  let ctx!: CanvasRenderingContext2D;
  let y = 0;

  function newPage() {
    const c = document.createElement("canvas");
    c.width = W * SCALE;
    c.height = H * SCALE;
    ctx = c.getContext("2d")!;
    ctx.scale(SCALE, SCALE);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);
    ctx.textBaseline = "top";
    canvases.push(c);
    y = M;
  }
  const font = (size: number, weight = 400) => {
    ctx.font = `${weight} ${size}px ${family}`;
  };
  function text(value: string, x: number, top: number, color = INK, align: CanvasTextAlign = "left") {
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(value, x, top);
  }
  const line = (top: number, color = RULE) => {
    ctx.fillStyle = color;
    ctx.fillRect(M, top, W - M * 2, 0.6);
  };
  /** Break a cell's text into lines that fit its width; a word too long for a line is split. */
  function wrap(value: string, width: number): string[] {
    const lines: string[] = [];
    let current = "";
    for (let word of value.split(/\s+/).filter(Boolean)) {
      const joined = current ? `${current} ${word}` : word;
      if (ctx.measureText(joined).width <= width) {
        current = joined;
        continue;
      }
      if (current) lines.push(current);
      while (word.length > 1 && ctx.measureText(word).width > width) {
        let cut = word.length - 1;
        while (cut > 1 && ctx.measureText(word.slice(0, cut)).width > width) cut--;
        lines.push(word.slice(0, cut));
        word = word.slice(cut);
      }
      current = word;
    }
    if (current) lines.push(current);
    return lines.length ? lines.slice(0, 4) : [""];
  }
  const room = (need: number, again?: () => void) => {
    if (y + need <= H - M - 16) return;
    newPage();
    again?.();
  };

  newPage();
  font(22, 700);
  text("Kaasu", M, y, ACCENT);
  font(10);
  text("Statement", W - M, y + 8, MUTED, "right");
  y += 30;
  font(12, 600);
  text(`${day(s.from)} to ${day(s.to)}`, M, y);
  y += 17;
  if (s.filterText) {
    font(10);
    text(s.filterText, M, y, MUTED);
    y += 15;
  }
  y += 8;

  const third = (W - M * 2) / 3;
  const summary: [string, number][] = [["Total income", s.incomePaise], ["Total expense", s.expensePaise], ["Balance", s.incomePaise - s.expensePaise]];
  summary.forEach(([label, value], i) => {
    font(10);
    text(label, M + third * i, y, MUTED);
    font(15, 700);
    text(rupees(value), M + third * i, y + 15);
  });
  y += 42;
  line(y);
  y += 14;

  function totals(title: string, list: [string, number][]) {
    if (!list.length) return;
    room(48);
    font(12, 700);
    text(title, M, y);
    y += 20;
    for (const [name, value] of list) {
      room(17);
      font(10);
      text(name, M, y + 3);
      text(rupees(value), W - M, y + 3, INK, "right");
      line(y + 17);
      y += 18;
    }
    y += 12;
  }
  totals("Expense by category", s.spentBy);
  totals("Income by category", s.earnedBy);

  // Date, category, note, tags, amount
  const columns = [{ x: M, w: 62 }, { x: M + 68, w: 92 }, { x: M + 166, w: 180 }, { x: M + 352, w: 84 }];
  const header = () => {
    font(9, 700);
    ["Date", "Category", "Note", "Tags"].forEach((h, i) => text(h, columns[i]!.x, y, MUTED));
    text("Amount", W - M, y, MUTED, "right");
    y += 14;
    line(y, INK);
    y += 4;
  };
  room(60);
  font(12, 700);
  text(`Transactions (${s.rows.length})`, M, y);
  y += 20;
  header();
  for (const r of s.rows) {
    font(9);
    const cells = [day(r.date), r.category, r.note, r.tags].map((value, i) => wrap(value, columns[i]!.w));
    const height = Math.max(...cells.map((c) => c.length)) * 12 + 6;
    room(height, header);
    font(9);
    cells.forEach((lines, i) => lines.forEach((l, n) => text(l, columns[i]!.x, y + 2 + n * 12, i === 3 ? ACCENT : INK)));
    font(9, 600);
    text(`${r.amountPaise > 0 ? "+" : ""}${rupees(r.amountPaise)}`, W - M, y + 2, r.amountPaise > 0 ? "#146a4e" : INK, "right");
    y += height;
    line(y - 2);
  }
  if (!s.rows.length) {
    font(10);
    text("No transactions in this range.", M, y + 4, MUTED);
  }

  const out: PageImage[] = [];
  for (const [i, c] of canvases.entries()) {
    ctx = c.getContext("2d")!;
    font(8);
    text(`Page ${i + 1} of ${canvases.length}`, W - M, H - M + 6, MUTED, "right");
    const blob = await new Promise<Blob | null>((done) => c.toBlob(done, "image/jpeg", 0.9));
    if (!blob) throw new Error("This device couldn't draw the page");
    out.push({ jpeg: new Uint8Array(await blob.arrayBuffer()), width: c.width, height: c.height });
  }
  return out;
}
