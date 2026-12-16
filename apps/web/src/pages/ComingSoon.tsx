import type { LucideIcon } from "lucide-react";
import { Check } from "lucide-react";

/** Honest placeholder for a section that isn't built yet: says what it will do, in plain terms. */
export function ComingSoon({ title, icon: Icon, lead, points }: { title: string; icon: LucideIcon; lead: string; points: string[] }) {
  return (
    <>
      <div className="page-head"><h1>{title}</h1></div>
      <section className="sheet soon">
        <span className="soon-tile" aria-hidden><Icon size={26} /></span>
        <div>
          <h2>Coming next</h2>
          <p className="muted">{lead}</p>
          <ul className="soon-list">
            {points.map((p) => <li key={p}><Check size={15} aria-hidden />{p}</li>)}
          </ul>
        </div>
      </section>
    </>
  );
}
