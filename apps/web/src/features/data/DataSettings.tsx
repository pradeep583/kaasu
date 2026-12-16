import { useRef, useState, type ChangeEvent } from "react";
import { Link } from "react-router-dom";
import { Download, FileText, Table, Upload } from "lucide-react";
import type { Account, Category } from "@fin/shared";
import { api } from "../../lib/api";
import { localToday } from "../../lib/format";
import { clearCache } from "../../lib/useCachedApi";
import { download, transactionsCsv, type CsvTxn } from "./csv";
import { PdfDownload } from "./PdfDownload";

interface Backup {
  accounts: Account[];
  categories: Category[];
  transactions: CsvTxn[];
  exportedAt?: string;
}

export function DataSettings() {
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ name: string; backup: Backup } | null>(null);
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const exportCsv = () =>
    run(async () => {
      const b = await api<Backup>("/backup");
      download(`kaasu-transactions-${localToday()}.csv`, "text/csv;charset=utf-8", "﻿" + transactionsCsv(b.transactions, b.accounts, b.categories));
    });

  const saveBackup = () =>
    run(async () => {
      const b = await api<Backup>("/backup");
      download(`kaasu-backup-${localToday()}.json`, "application/json", JSON.stringify(b));
    });

  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    setNote(null);
    setConfirm("");
    try {
      const backup = JSON.parse(await file.text()) as Backup;
      if (!Array.isArray(backup.accounts) || !Array.isArray(backup.transactions)) throw new Error();
      setPending({ name: file.name, backup });
    } catch {
      setPending(null);
      setError("That file isn't a Kaasu backup.");
    }
  }

  const restore = () =>
    run(async () => {
      const r = await api<{ transactions: number; accounts: number }>("/backup/restore", { method: "POST", body: { confirm: "REPLACE", backup: pending!.backup } });
      clearCache();
      setPending(null);
      setNote(`Restored ${r.accounts} ${r.accounts === 1 ? "account" : "accounts"} and ${r.transactions} transactions.`);
    });

  return (
    <section className="card stack">
      <h2>Your data</h2>
      <p className="muted">Take your data with you, or keep a copy somewhere safe.</p>
      <div className="row">
        <button onClick={() => void exportCsv()} disabled={busy}><Table size={16} aria-hidden />Export CSV</button>
        <PdfDownload />
        <Link to="/report" className="btn"><FileText size={16} aria-hidden />Monthly report</Link>
        <button onClick={() => void saveBackup()} disabled={busy}><Download size={16} aria-hidden />Download backup</button>
        <button onClick={() => input.current?.click()} disabled={busy}><Upload size={16} aria-hidden />Restore a backup</button>
        <input ref={input} type="file" accept="application/json,.json" hidden onChange={(e) => void pick(e)} aria-label="Backup file" />
      </div>
      <p className="muted small">A backup file isn't encrypted. Anyone who has it can read your transactions.</p>

      {pending && (
        <div className="restore-box" role="group" aria-label="Confirm restore">
          <p>
            <b>{pending.name}</b> has {pending.backup.transactions.length} transactions in {pending.backup.accounts.length} {pending.backup.accounts.length === 1 ? "account" : "accounts"}
            {pending.backup.exportedAt ? `, saved on ${new Date(pending.backup.exportedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}` : ""}.
          </p>
          <p>Restoring <b>replaces everything</b> you have now. Anything added since that backup is lost. Type REPLACE to confirm.</p>
          <div className="row">
            <input value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="REPLACE" aria-label="Type REPLACE to confirm" />
            <button className="danger" disabled={confirm !== "REPLACE" || busy} onClick={() => void restore()}>{busy ? "Restoring…" : "Replace my data"}</button>
            <button className="link" onClick={() => setPending(null)} disabled={busy}>Cancel</button>
          </div>
        </div>
      )}
      {note && <p className="pos" role="status">{note}</p>}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}
