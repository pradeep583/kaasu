import { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { Category } from "@fin/shared";
import { CategoryIcon } from "./icons";
import { OptionSheet } from "./OptionSheet";

/** A category button that opens the list of categories, each with its icon. */
export function CategoryPicker({ value, categories, onChange, label, iconOnly = false }: { value: string | null; categories: Category[]; onChange: (id: string | null) => void; label: string; iconOnly?: boolean }) {
  const [open, setOpen] = useState(false);
  const current = categories.find((c) => c.id === value) ?? null;
  const options = [
    { value: "", label: "No category", icon: <CategoryIcon size={32} /> },
    ...categories.filter((c) => !c.hidden || c.id === value).map((c) => ({ value: c.id, label: c.name, icon: <CategoryIcon name={c.name} icon={c.icon} color={c.color} size={32} /> })),
  ];

  return (
    <>
      <button type="button" className={iconOnly ? "picker-btn icon-only" : "picker-btn"} onClick={() => setOpen(true)} aria-haspopup="listbox" aria-expanded={open} aria-label={label}>
        <CategoryIcon name={current?.name} icon={current?.icon} color={current?.color} size={iconOnly ? 38 : 22} />
        {!iconOnly && <><span className={current ? "" : "muted"}>{current ? current.name : "Choose"}</span><ChevronDown size={14} aria-hidden className="muted" /></>}
      </button>
      {open && (
        <OptionSheet title="Category" options={options} value={value ?? ""} onClose={() => setOpen(false)} onPick={(v) => { onChange(v || null); setOpen(false); }} />
      )}
    </>
  );
}

/** The picture for a category choice in a dropdown. */
export const categoryPicture = (categories: Category[] | null | undefined) => (id: string) => {
  const c = categories?.find((x) => x.id === id);
  return c ? <CategoryIcon name={c.name} icon={c.icon} color={c.color} size={28} /> : null;
};
