import { useState, type KeyboardEvent, type ReactNode } from "react";
import { Check } from "lucide-react";
import { Popup } from "./Popup";

export interface Option { value: string; label: string; icon?: ReactNode; disabled?: boolean }

/** A list to choose one thing from, with a search box when the list is long. */
export function OptionSheet({ title, options, value, onPick, onClose }: { title: string; options: Option[]; value: string; onPick: (v: string) => void; onClose: () => void }) {
  const [find, setFind] = useState("");
  const shown = options.filter((o) => o.label.toLowerCase().includes(find.trim().toLowerCase()));
  const current = shown.some((o) => o.value === value) ? value : shown[0]?.value;

  function arrows(e: KeyboardEvent<HTMLUListElement>) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const items = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    items[Math.max(0, Math.min(items.length - 1, at + (e.key === "ArrowDown" ? 1 : -1)))]?.focus();
  }

  return (
    <Popup title={title} onClose={onClose}>
      {options.length > 10 && <input className="opt-search" type="search" aria-label="Search the list" placeholder="Search" value={find} onChange={(e) => setFind(e.target.value)} />}
      <ul className="opt-list" role="listbox" aria-label={title} onKeyDown={arrows}>
        {shown.map((o) => (
          <li key={o.value}>
            <button type="button" role="option" aria-selected={o.value === value} data-autofocus={o.value === current || undefined} disabled={o.disabled} onClick={() => onPick(o.value)}>
              {o.icon}
              <span>{o.label}</span>
              {o.value === value && <Check size={18} aria-hidden />}
            </button>
          </li>
        ))}
        {!shown.length && <li className="opt-empty">Nothing matches "{find}".</li>}
      </ul>
    </Popup>
  );
}
