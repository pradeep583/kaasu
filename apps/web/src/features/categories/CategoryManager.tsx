import { useState, type FormEvent } from "react";
import { Eye, EyeOff, Pencil, Plus, Trash2 } from "lucide-react";
import { categoryInputSchema, type Category } from "@fin/shared";
import { api, useApi } from "../../lib/api";
import { BottomSheet } from "../../components/BottomSheet";
import { CATEGORY_ICONS, CategoryIcon } from "../../components/icons";
import { useToast } from "../../components/Toast";
import { askConfirm } from "../../components/Dialog";

export const SWATCHES = ["#2f55d4", "#17795a", "#c0332a", "#c27a0e", "#7a3fb0", "#0e7490", "#b0307a", "#5b6b8c", "#d1561b", "#4d7c0f"];
const PICKABLE_ICONS = ["tag", "star", "heart", "car", "music", "book", "pizza", "baby", "dog", "wrench", "camera", "cake", "gift", "plane", "coffee", "dumbbell", "gamepad-2", "shirt", "house", "wallet", "piggy-bank", "sparkles", "bike", "smartphone"].filter((k) => CATEGORY_ICONS[k]);

interface Draft { id?: string; name: string; icon: string; color: string | null; isIncome: boolean; custom: boolean }

function CategoryForm({ draft, onSaved, onClose }: { draft: Draft; onSaved: () => void; onClose: () => void }) {
  const [name, setName] = useState(draft.name);
  const [icon, setIcon] = useState(draft.icon);
  const [color, setColor] = useState<string | null>(draft.color);
  const [isIncome, setIsIncome] = useState(draft.isIncome);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (draft.custom) {
      const parsed = categoryInputSchema.safeParse({ name, icon, color: color ?? undefined, isIncome });
      if (!parsed.success) return setError(parsed.error.issues[0]?.message === "String must contain at least 1 character(s)" ? "Give the category a name" : parsed.error.issues[0]?.message ?? "Check the details");
    }
    setSaving(true);
    try {
      if (draft.id) await api(`/categories/${draft.id}`, { method: "PATCH", body: draft.custom ? { name, icon, color, isIncome } : { color } });
      else await api("/categories", { method: "POST", body: { name, icon, color: color ?? undefined, isIncome } });
      onSaved();
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  }

  return (
    <form className="sub-form" onSubmit={submit} noValidate>
      {draft.custom ? (
        <>
          <label>Name<input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Pets, Side hustle, Kids" autoFocus /></label>
          <label className="check"><input type="checkbox" checked={isIncome} onChange={(e) => setIsIncome(e.target.checked)} /> This is a type of income</label>
          <fieldset className="seg-field">
            <legend>Icon</legend>
            <div className="icon-grid" role="radiogroup" aria-label="Icon">
              {PICKABLE_ICONS.map((k) => (
                <label key={k} className={icon === k ? "on" : ""} title={k}>
                  <input type="radio" name="icon" checked={icon === k} onChange={() => setIcon(k)} aria-label={k} />
                  <CategoryIcon name={name || "x"} icon={k} color={color} size={34} />
                </label>
              ))}
            </div>
          </fieldset>
        </>
      ) : (
        <p className="muted">{draft.name} is built in, so its name and icon stay fixed. You can change its color or hide it.</p>
      )}
      <fieldset className="seg-field">
        <legend>Color</legend>
        <div className="swatches" role="radiogroup" aria-label="Color">
          <label className={color === null ? "on auto" : "auto"}><input type="radio" name="color" checked={color === null} onChange={() => setColor(null)} />Auto</label>
          {SWATCHES.map((c) => (
            <label key={c} className={color === c ? "on" : ""} style={{ background: c }} title={c}>
              <input type="radio" name="color" checked={color === c} onChange={() => setColor(c)} aria-label={c} />
            </label>
          ))}
        </div>
      </fieldset>
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="form-actions">
        <span className="grow" />
        <button type="button" onClick={onClose}>Cancel</button>
        <button className="primary" disabled={saving}>{draft.id ? "Save changes" : "Add category"}</button>
      </div>
    </form>
  );
}

export function CategoryManager() {
  const cats = useApi<Category[]>("/categories");
  const toast = useToast();
  const [draft, setDraft] = useState<Draft | null>(null);
  const list = cats.data ?? [];
  const custom = list.filter((c) => c.isCustom);
  const builtIn = list.filter((c) => !c.isCustom);

  async function toggle(c: Category) {
    await api(`/categories/${c.id}`, { method: "PATCH", body: { hidden: !c.hidden } });
    toast({ message: c.hidden ? `${c.name} is back in your lists` : `${c.name} is hidden`, type: "info" });
    void cats.reload();
  }
  async function remove(c: Category) {
    try {
      await api(`/categories/${c.id}`, { method: "DELETE" });
      toast({ message: `Deleted ${c.name}` });
      void cats.reload();
    } catch (e) {
      toast({ message: (e as Error).message, type: "error" });
    }
  }

  const rowFor = (c: Category) => (
    <li key={c.id} className={`cat-row${c.hidden ? " is-hidden" : ""}`}>
      <CategoryIcon name={c.name} icon={c.icon} color={c.color} size={30} />
      <span className="cat-name">{c.name}{c.isIncome && <span className="muted small"> · income</span>}{c.hidden && <span className="conf">Hidden</span>}</span>
      <span className="row tight">
        <button type="button" className="icon-btn" onClick={() => void toggle(c)} aria-label={c.hidden ? `Show ${c.name}` : `Hide ${c.name}`}>{c.hidden ? <Eye size={16} aria-hidden /> : <EyeOff size={16} aria-hidden />}</button>
        <button type="button" className="icon-btn" onClick={() => setDraft({ id: c.id, name: c.name, icon: c.icon, color: c.color, isIncome: c.isIncome, custom: c.isCustom })} aria-label={`Edit ${c.name}`}><Pencil size={16} aria-hidden /></button>
        {c.isCustom && <button type="button" className="icon-btn" onClick={() => void askConfirm({ title: `Delete ${c.name}?`, body: "Its transactions are left without a category.", yes: "Delete", danger: true }).then((ok) => { if (ok) void remove(c); })} aria-label={`Delete ${c.name}`}><Trash2 size={16} aria-hidden /></button>}
      </span>
    </li>
  );

  return (
    <section className="card stack" aria-labelledby="cats-h">
      <div className="between"><h2 id="cats-h">Categories</h2><button type="button" onClick={() => setDraft({ name: "", icon: "tag", color: null, isIncome: false, custom: true })}><Plus size={16} aria-hidden /> New category</button></div>
      <p className="muted">Hide the ones you never use so pickers stay short. Hidden categories keep their past transactions.</p>
      {custom.length > 0 && <><h3 className="small muted">Yours</h3><ul className="cat-list">{custom.map(rowFor)}</ul></>}
      <h3 className="small muted">Built in</h3>
      <ul className="cat-list">{builtIn.map(rowFor)}</ul>
      <BottomSheet open={draft !== null} onClose={() => setDraft(null)} title={draft?.id ? `Edit ${draft.name}` : "New category"}>
        {draft && <CategoryForm key={draft.id ?? "new"} draft={draft} onClose={() => setDraft(null)} onSaved={() => { setDraft(null); void cats.reload(); }} />}
      </BottomSheet>
    </section>
  );
}
