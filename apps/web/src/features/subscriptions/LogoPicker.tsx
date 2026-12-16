import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { SERVICE_CATALOG, type ServiceEntry } from "@fin/shared";
import { ServiceLogo } from "./ServiceLogo";

export function searchServices(query: string, list: ServiceEntry[] = SERVICE_CATALOG): ServiceEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return list;
  return list.filter((s) => [s.name, s.key, ...(s.aliases ?? [])].some((w) => w.toLowerCase().includes(q)));
}

/** Searchable grid of popular services. Choosing one fills the name, logo and website. */
export function LogoPicker({ onPick, onCustom }: { onPick: (s: ServiceEntry) => void; onCustom: (name: string) => void }) {
  const [q, setQ] = useState("");
  const results = useMemo(() => searchServices(q), [q]);
  const typed = q.trim();

  return (
    <div className="logo-picker">
      <div className="search-field logo-search">
        <Search size={16} aria-hidden />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            if (results[0]) onPick(results[0]);
            else if (typed) onCustom(typed);
          }}
          placeholder="Search Netflix, Spotify, Jio…"
          aria-label="Search services"
          autoFocus
        />
      </div>
      {results.length > 0 ? (
        <ul className="logo-grid" aria-label="Services">
          {results.map((s) => (
            <li key={s.key}>
              <button type="button" onClick={() => onPick(s)}>
                <ServiceLogo name={s.name} logoKey={s.key} domain={s.domain} size={36} />
                <span>{s.name}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted small" role="status">No service called “{typed}” in the list.</p>
      )}
      {typed && (
        <button type="button" className="logo-custom" onClick={() => onCustom(typed)}>
          Use “{typed}” as a custom subscription
        </button>
      )}
    </div>
  );
}
