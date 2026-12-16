import { useState } from "react";
import { Check, Pencil, Trash2, X } from "lucide-react";
import { api, useApi } from "../../lib/api";
import { askConfirm } from "../../components/Dialog";
import { useToast } from "../../components/Toast";

export interface TagCount { tag: string; count: number }

const uses = (n: number) => `${n} ${n === 1 ? "transaction" : "transactions"}`;

/** Every tag in use, with renaming and removing. `onChanged` gets the old name and the new one (null = removed). */
export function TagManager({ onChanged, onPick }: { onChanged: (from: string, to: string | null) => void; onPick: (tag: string) => void }) {
  const tags = useApi<TagCount[]>("/transactions/tags");
  const toast = useToast();
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function send(path: string, body: unknown, from: string, to: string | null) {
    try {
      await api(path, { method: "POST", body });
      toast({ message: to ? "Tag renamed" : "Tag deleted" });
      setEditing(null);
      onChanged(from, to);
      void tags.reload();
    } catch (e) {
      toast({ message: (e as Error).message, type: "error" });
    }
  }

  function rename(from: string) {
    const to = name.trim().replace(/^#/, "");
    if (!to) return setError("Type a tag name.");
    if (to === from) return setEditing(null);
    void send("/transactions/tags/rename", { from, to }, from, to);
  }

  async function remove(t: TagCount) {
    if (await askConfirm({ title: `Delete #${t.tag}?`, body: `It is removed from ${uses(t.count)}. The transactions themselves stay.`, yes: "Delete", danger: true })) {
      void send("/transactions/tags/delete", { tag: t.tag }, t.tag, null);
    }
  }

  if (tags.error) return <p className="field-error" role="alert">{tags.error}</p>;
  if (!tags.data) return <p className="muted" role="status">Loading tags…</p>;
  if (tags.data.length === 0) return <p className="muted">No tags yet. Add one under More details when you add or edit a transaction.</p>;

  return (
    <ul className="tag-list">
      {tags.data.map((t) => (
        <li key={t.tag}>
          {editing === t.tag ? (
            <form onSubmit={(e) => { e.preventDefault(); rename(t.tag); }}>
              <input autoFocus value={name} onChange={(e) => { setName(e.target.value); setError(null); }} maxLength={30} aria-label={`New name for ${t.tag}`} aria-invalid={Boolean(error)} />
              <button type="submit" className="icon-btn" aria-label="Save name"><Check size={18} aria-hidden /></button>
              <button type="button" className="icon-btn" aria-label="Cancel" onClick={() => setEditing(null)}><X size={18} aria-hidden /></button>
              {error && <span className="field-error" role="alert">{error}</span>}
            </form>
          ) : (
            <>
              <button type="button" className="tag-chip" onClick={() => onPick(t.tag)}>#{t.tag}</button>
              <span className="muted small">{uses(t.count)}</span>
              <button type="button" className="icon-btn" aria-label={`Rename ${t.tag}`} onClick={() => { setEditing(t.tag); setName(t.tag); setError(null); }}><Pencil size={16} aria-hidden /></button>
              <button type="button" className="icon-btn" aria-label={`Delete ${t.tag}`} onClick={() => void remove(t)}><Trash2 size={16} aria-hidden /></button>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}
