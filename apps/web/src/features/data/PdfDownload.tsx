import { useState, type FormEvent } from "react";
import { Download } from "lucide-react";
import type { Category, TransactionPage } from "@fin/shared";
import { api, useApi } from "../../lib/api";
import { localToday } from "../../lib/format";
import { isNativeApp, shareFile } from "../../lib/native";
import { BottomSheet } from "../../components/BottomSheet";
import { Select } from "../../components/Select";
import { DateField } from "../../components/DateField";
import { categoryPicture } from "../../components/CategoryPicker";
import { useToast } from "../../components/Toast";
import type { TagCount } from "../transactions/TagManager";
import { buildPdf, toBase64 } from "./pdfFile";
import { buildStatement, drawStatement } from "./statement";

type Range = "this" | "last" | "custom";

const iso = (d: Date) => d.toISOString().slice(0, 10);
function monthRange(today: string, back: number) {
  const [y, m] = today.split("-").map(Number) as [number, number];
  return { from: iso(new Date(Date.UTC(y, m - 1 - back, 1))), to: iso(new Date(Date.UTC(y, m - back, 0))) };
}

async function everything(query: URLSearchParams) {
  const items: TransactionPage["items"] = [];
  let cursor: number | null = 0;
  while (cursor !== null) {
    query.set("cursor", String(cursor));
    const page: TransactionPage = await api<TransactionPage>(`/transactions?${query}`);
    items.push(...page.items);
    cursor = page.nextCursor;
  }
  return items;
}

async function save(filename: string, bytes: Uint8Array) {
  if (isNativeApp()) return shareFile(filename, toBase64(bytes), "base64");
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

interface Start { from?: string; to?: string; categoryId?: string; tag?: string }

function PdfForm({ start, onDone }: { start: Start; onDone: () => void }) {
  const today = localToday();
  const toast = useToast();
  const categories = useApi<Category[]>("/categories");
  const tags = useApi<TagCount[]>("/transactions/tags");
  const [range, setRange] = useState<Range>(start.from || start.to ? "custom" : "this");
  const [from, setFrom] = useState(start.from ?? monthRange(today, 0).from);
  const [to, setTo] = useState(start.to ?? today);
  const [categoryId, setCategoryId] = useState(start.categoryId ?? "");
  const [tag, setTag] = useState(start.tag ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const dates = range === "custom" ? { from, to } : monthRange(today, range === "last" ? 1 : 0);
    if (!dates.from || !dates.to) return setError("Choose both dates.");
    if (dates.from > dates.to) return setError("The first date is after the last one.");
    setBusy(true);
    setError(null);
    try {
      const query = new URLSearchParams({ from: dates.from, to: dates.to, limit: "200", sort: "date_asc" });
      if (categoryId) query.set("categoryId", categoryId);
      if (tag) query.set("tag", tag);
      const cats = categories.data ?? [];
      const filterText = [categoryId && `Category: ${categoryId === "none" ? "No category" : cats.find((c) => c.id === categoryId)?.name}`, tag && `Tag: #${tag}`].filter(Boolean).join(" · ");
      const statement = buildStatement(await everything(query), cats, dates.from, dates.to, filterText);
      await save(`kaasu-${dates.from}-to-${dates.to}.pdf`, buildPdf(await drawStatement(statement)));
      if (!isNativeApp()) toast({ message: "PDF downloaded" });
      onDone();
    } catch (err) {
      toast({ message: `Couldn't make the PDF: ${(err as Error).message}`, type: "error" });
      setBusy(false);
    }
  }

  return (
    <form className="plan-form" onSubmit={submit} noValidate>
      <div className="seg" role="radiogroup" aria-label="Dates">
        {([["this", "This month"], ["last", "Last month"], ["custom", "Custom"]] as const).map(([value, label]) => (
          <label key={value}><input type="radio" name="pdf-range" checked={range === value} onChange={() => { setRange(value); setError(null); }} />{label}</label>
        ))}
      </div>
      {range === "custom" && (
        <div className="form-grid">
          <label>From<DateField aria-label="From date" value={from} onChange={(e) => { setFrom(e.target.value); setError(null); }} /></label>
          <label>To<DateField aria-label="To date" value={to} onChange={(e) => { setTo(e.target.value); setError(null); }} /></label>
        </div>
      )}
      {error && <p className="field-error" role="alert">{error}</p>}
      <label>Category
        <Select icon={categoryPicture(categories.data ?? [])} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <option value="">Every category</option>
          <option value="none">No category yet</option>
          {categories.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
      </label>
      <label>Tag
        <Select value={tag} onChange={(e) => setTag(e.target.value)}>
          <option value="">Any tag</option>
          {tags.data?.map((t) => <option key={t.tag} value={t.tag}>#{t.tag}</option>)}
        </Select>
      </label>
      <div className="form-actions"><button type="submit" className="primary" disabled={busy || !categories.data}><Download size={16} aria-hidden />{busy ? "Making PDF…" : "Download PDF"}</button></div>
    </form>
  );
}

/** The button and the sheet it opens. `start` carries over the filters already on screen. */
export function PdfDownload({ start = {}, className, label = "Download PDF" }: { start?: Start; className?: string; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)} aria-label="Download PDF" title="Download PDF"><Download size={16} aria-hidden />{label}</button>
      <BottomSheet open={open} onClose={() => setOpen(false)} title="Download PDF">
        {open && <PdfForm start={start} onDone={() => setOpen(false)} />}
      </BottomSheet>
    </>
  );
}
