import { useState } from "react";
import { Link } from "react-router-dom";
import { Ellipsis, LogOut, type LucideIcon } from "lucide-react";
import { BottomSheet } from "../components/BottomSheet";

/**
 * The "More" tab and its sheet of pages (phones only). It keeps its own open state, so opening it
 * doesn't redraw the rest of the app.
 */
export function MoreMenu({ pages, pathname, onSignOut }: { pages: { to: string; label: string; icon: LucideIcon }[]; pathname: string; onSignOut: () => void }) {
  const [open, setOpen] = useState(false);
  const at = (to: string) => pathname === to || pathname.startsWith(`${to}/`);
  const here = pages.some((p) => at(p.to));
  return (
    <>
      <button type="button" className={`nav-item nav-more${here ? " active" : ""}`} aria-label="More pages" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Ellipsis size={18} aria-hidden />
        <span className="nav-label">More</span>
      </button>
      <BottomSheet open={open} onClose={() => setOpen(false)} title="More">
        <nav aria-label="More pages" className="more-grid">
          {pages.map(({ to, label, icon: Icon }) => (
            <Link key={to} to={to} onClick={() => setOpen(false)} aria-current={at(to) ? "page" : undefined}>
              <i><Icon size={22} aria-hidden /></i>
              {label}
            </Link>
          ))}
        </nav>
        <button type="button" className="more-out" onClick={onSignOut}><LogOut size={18} aria-hidden />Sign out</button>
      </BottomSheet>
    </>
  );
}
