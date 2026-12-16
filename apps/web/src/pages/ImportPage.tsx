import { CoinLoader } from "../components/Coins";
import { formatDate } from "../lib/format";
import { Select } from "../components/Select";
import { useState, type ChangeEvent } from "react";
import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import { DATE_FORMATS, formatINR, type Account, type ColumnMapping, type ImportPreview } from "@fin/shared";
import { api, useApi } from "../lib/api";
import { AccountForm } from "../components/AccountForm";
import { PasswordInput } from "../components/PasswordInput";

interface Template { id: string; bankName: string; mapping: ColumnMapping }

/** Pull the header row out of the CSV text so the mapping step can offer column choices. */
function headersOf(csv: string): string[] {
  const first = csv.replace(/^﻿/, "").split(/\r?\n/).find((l) => l.trim());
  if (!first) return [];
  const out: string[] = [];
  let cur = "", q = false;
  for (const ch of first) {
    if (ch === '"') q = !q;
    else if (ch === "," && !q) { out.push(cur.trim()); cur = ""; }
    else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

/** Look at the first data row's date to pick a format. Ambiguous day/month values stay India-first (DD/MM). */
function guessDateFormat(csv: string, headers: string[], dateHeader: string | undefined): ColumnMapping["dateFormat"] {
  const lines = csv.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  const idx = dateHeader ? headers.indexOf(dateHeader) : -1;
  if (lines.length < 2 || idx < 0) return "DD/MM/YYYY";
  const cells: string[] = [];
  let cur = "", q = false;
  for (const ch of lines[1]) {
    if (ch === '"') q = !q;
    else if (ch === "," && !q) { cells.push(cur.trim()); cur = ""; }
    else cur += ch;
  }
  cells.push(cur.trim());
  const v = cells[idx] ?? "";
  if (/^\d{4}-\d{1,2}-\d{1,2}/.test(v)) return "YYYY-MM-DD";
  if (/^\d{1,2}-[A-Za-z]{3}-\d{2,4}/.test(v)) return "DD-Mon-YYYY";
  if (/^\d{1,2}-\d{1,2}-\d{2,4}/.test(v)) return "DD-MM-YYYY";
  const us = v.match(/^(\d{1,2})\/(\d{1,2})\/\d{2,4}/);
  if (us && Number(us[2]) > 12 && Number(us[1]) <= 12) return "MM/DD/YYYY"; // second part can only be a day
  return "DD/MM/YYYY";
}

/** Guess the column mapping from common bank header names so most users just confirm it. */
function guessMapping(headers: string[]): Partial<ColumnMapping> {
  const find = (re: RegExp) => headers.find((h) => re.test(h));
  const debit = find(/withdraw|debit|\bdr\b/i);
  const credit = find(/deposit|credit|\bcr\b/i);
  const amount = debit || credit ? undefined : find(/^amount$|^amt\b/i);
  return {
    date: find(/^(txn |transaction |posting )?date$/i) ?? find(/date/i),
    description: find(/narration|description|particulars|details|remarks/i),
    debit,
    credit,
    amount,
  };
}

export function ImportPage() {
  const accounts = useApi<Account[]>("/accounts");
  const templates = useApi<Template[]>("/mapping-templates");
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [picked, setAccountId] = useState("");
  // With only one account there is nothing to choose.
  const accountId = picked || (accounts.data?.length === 1 ? accounts.data[0]!.id : "");
  const [csv, setCsv] = useState("");
  const [fileName, setFileName] = useState("");
  const [map, setMap] = useState<Partial<ColumnMapping>>({ dateFormat: "DD/MM/YYYY" });
  const [bankName, setBankName] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [result, setResult] = useState<{ imported: number; skippedDuplicates: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [locked, setLocked] = useState<File | null>(null);
  const [password, setPassword] = useState("");

  const headers = headersOf(csv);

  function clearFile() {
    setFileName("");
    setCsv("");
  }

  async function openPdf(f: File, pdfPassword?: string) {
    setReading(true);
    setError(null);
    try {
      const { readPdf } = await import("../features/import/readPdf");
      const text = await readPdf(f, pdfPassword);
      setLocked(null);
      setPassword("");
      setFileName(f.name);
      setCsv(text);
    } catch (e) {
      clearFile();
      setLocked((e as { needsPassword?: boolean }).needsPassword ? f : null);
      setError((e as Error).message);
    } finally {
      setReading(false);
    }
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    setLocked(null);
    setPassword("");
    if (f.size > 5_000_000) return setError("File is larger than 5 MB.");
    setError(null);
    if (/\.pdf$/i.test(f.name) || f.type === "application/pdf") return openPdf(f);
    const text = await f.text();
    const rows = text.split(/\r?\n/).filter((l) => l.trim()).length;
    if (headersOf(text).length < 2 || rows < 2) {
      clearFile();
      return setError("That doesn't look like a bank statement. Choose a PDF, or a CSV file with column names on the first line and at least one transaction.");
    }
    setFileName(f.name);
    setCsv(text);
  }

  function applyTemplate(id: string) {
    const t = templates.data?.find((x) => x.id === id);
    if (t) {
      setMap(t.mapping);
      setBankName(t.bankName);
    }
  }

  const mappingReady = Boolean(map.date && map.description && (map.amount || map.debit || map.credit));
  const body = () => ({ accountId, csv, mapping: map });

  async function runPreview() {
    setBusy(true);
    setError(null);
    try {
      setPreview(await api<ImportPreview>("/imports/preview", { method: "POST", body: body() }));
      setStep(3);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function commit() {
    setBusy(true);
    setError(null);
    try {
      setResult(await api("/imports/commit", { method: "POST", body: { ...body(), bankName: bankName || undefined } }));
      setStep(4);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const colSelect = (key: "date" | "description" | "amount" | "debit" | "credit", label: string, optional = false) => (
    <label>
      {label}
      <Select value={map[key] ?? ""} onChange={(e) => setMap({ ...map, [key]: e.target.value || undefined })}>
        <option value="">{optional ? "— none —" : "Choose column"}</option>
        {headers.map((h) => <option key={h} value={h}>{h}</option>)}
      </Select>
    </label>
  );

  if (accounts.data && accounts.data.length === 0) {
    return (
      <>
        <h1>Import</h1>
        <div className="card"><p>Add an account first.</p><AccountForm onCreated={() => void accounts.reload()} /></div>
      </>
    );
  }

  return (
    <>
      <h1>Import a bank statement</h1>
      <p className="muted">Choose a PDF or CSV statement from your bank. You never need your banking password.</p>
      <ol className="stepper" aria-label="Import progress">
        {["Upload", "Map columns", "Preview", "Done"].map((label, i) => (
          <li key={label} className={step > i + 1 ? "done" : step === i + 1 ? "now" : ""} aria-current={step === i + 1 ? "step" : undefined}>
            <span className="n">{step > i + 1 ? <Check size={14} strokeWidth={3} aria-hidden /> : i + 1}</span>{label}
          </li>
        ))}
      </ol>
      {error && <p className="error" role="alert">{error}</p>}

      {step === 1 && (
        <div className="card stack">
          <label>Account
            <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              <option value="">Choose account</option>
              {accounts.data?.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
          </label>
          <label>Statement (PDF or CSV)<input type="file" accept=".csv,.pdf,text/csv,application/pdf" onChange={onFile} /></label>
          {reading && <CoinLoader label="Reading the PDF…" />}
          {locked && (
            <form className="row" onSubmit={(e) => { e.preventDefault(); if (password) void openPdf(locked, password); }}>
              <PasswordInput autoComplete="off" placeholder="PDF password" aria-label="PDF password" value={password} onChange={(e) => setPassword(e.target.value)} />
              <button disabled={!password || reading}>Open PDF</button>
            </form>
          )}
          {fileName && <p className="muted small">{fileName} · {headers.length} columns found</p>}
          <button className="primary" disabled={!accountId || !headers.length} onClick={() => { const g = guessMapping(headers); setMap({ ...g, dateFormat: guessDateFormat(csv, headers, g.date) }); setStep(2); }}>Next</button>
        </div>
      )}

      {step === 2 && (
        <div className="card stack">
          {templates.data && templates.data.length > 0 && (
            <label>Use a saved bank template
              <Select value={templateId} onChange={(e) => { setTemplateId(e.target.value); applyTemplate(e.target.value); }}>
                <option value="">— choose —</option>
                {templates.data.map((t) => <option key={t.id} value={t.id}>{t.bankName}</option>)}
              </Select>
            </label>
          )}
          <div className="grid2">
            {colSelect("date", "Date column")}
            {colSelect("description", "Description column")}
            {colSelect("amount", "Amount (signed) — or use debit/credit", true)}
            {colSelect("debit", "Debit / withdrawal column", true)}
            {colSelect("credit", "Credit / deposit column", true)}
            <label>Date format
              <Select value={map.dateFormat ?? DATE_FORMATS[0]!} onChange={(e) => setMap({ ...map, dateFormat: e.target.value as ColumnMapping["dateFormat"] })}>
                {DATE_FORMATS.map((f) => <option key={f}>{f}</option>)}
              </Select>
            </label>
          </div>
          <label>Save as template (optional)<input placeholder="e.g. HDFC savings" value={bankName} onChange={(e) => setBankName(e.target.value)} /></label>
          <div className="row"><button onClick={() => setStep(1)}>Back</button><button className="primary" disabled={!mappingReady || busy} onClick={() => void runPreview()}>Preview</button></div>
        </div>
      )}

      {step === 3 && preview && (
        <div className="card stack">
          <p><strong>{preview.total}</strong> rows read · <strong>{preview.duplicates}</strong> already imported (will be skipped) · <strong>{preview.errors.length}</strong> unreadable</p>
          {preview.errors.length > 0 && <ul className="error small">{preview.errors.map((e) => <li key={e}>{e}</li>)}</ul>}
          <div className="table-wrap">
            <table><thead><tr><th>Date</th><th>Description</th><th className="num">Amount</th><th /></tr></thead>
              <tbody>{preview.rows.map((r, i) => (
                <tr key={i} className={r.duplicate ? "dup" : ""}><td>{formatDate(r.date)}</td><td>{r.description}</td><td className={`num ${r.amountPaise < 0 ? "neg" : "pos"}`}>{formatINR(r.amountPaise)}</td><td className="muted small">{r.duplicate ? "duplicate" : r.suggestedCategoryId ? "auto-categorized" : "needs review"}</td></tr>
              ))}</tbody></table>
          </div>
          {preview.total > preview.rows.length && <p className="muted small">Showing the first {preview.rows.length} rows.</p>}
          <div className="row"><button onClick={() => setStep(2)}>Back</button><button className="primary" disabled={busy || preview.total - preview.duplicates === 0} onClick={() => void commit()}>Import {preview.total - preview.duplicates} transactions</button></div>
        </div>
      )}

      {step === 4 && result && (
        <div className="card stack">
          <p>Imported <strong>{result.imported}</strong> transactions ({result.skippedDuplicates} duplicates skipped).</p>
          <div className="row"><Link to="/transactions?needsReview=true" className="btn primary">Review uncategorized</Link><Link to="/subscriptions" className="btn">See subscriptions</Link></div>
        </div>
      )}
    </>
  );
}
