import { Fragment, Suspense, useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import { useReducedMotion } from "../lib/motion";
import { ChartPie, Eye, EyeOff, HandCoins, Landmark, LayoutDashboard, LogOut, PiggyBank, Plus, ReceiptText, Repeat, Search, Settings, Target, TrendingUp, Upload } from "lucide-react";
import { useAuth } from "../lib/auth";
import { CommandPalette } from "../components/CommandPalette";
import { Logo } from "../components/icons";
import { MoreMenu } from "./MoreMenu";
import { PageSkeleton } from "../components/Skeleton";
import { usePrivacy } from "../lib/privacy";
import { ReminderBell } from "../features/reminders/ReminderBell";
import { onShortcut, registerBackButtonHandler } from "../lib/native";
import { PullToRefresh } from "../components/PullToRefresh";
import { Tour } from "../features/tour/Tour";
import { api, cache } from "../lib/api";
import { localToday } from "../lib/format";
import { RevealHost, confirmReveal } from "../features/security/RevealGuard";

const NAV = [
  { to: "/", label: "Dashboard", short: "Home", icon: LayoutDashboard, end: true },
  { to: "/transactions", label: "Transactions", short: "Activity", icon: ReceiptText },
  // "tuck": in the side bar on a computer, under More on a phone, to leave the middle for the + button.
  { to: "/analytics", label: "Analytics", icon: ChartPie, tuck: true },
  { to: "/goals", label: "Goals", icon: Target },
  { to: "/budgets", label: "Budgets", icon: PiggyBank, more: true },
  { to: "/subscriptions", label: "Subscriptions", icon: Repeat, more: true },
  { to: "/loans", label: "Loans", icon: HandCoins, more: true },
  { to: "/investments", label: "Investments", icon: TrendingUp, more: true },
  { to: "/net-worth", label: "Net worth", icon: Landmark, more: true },
  { to: "/import", label: "Import", icon: Upload, more: true },
  { to: "/settings", label: "Settings", icon: Settings, more: true },
];

export function Layout() {
  const { user, logout } = useAuth();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [isTouch, setIsTouch] = useState(() => window.matchMedia("(pointer: coarse), (hover: none)").matches);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const privacy = usePrivacy();
  const mainRef = useRef<HTMLElement>(null);
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;
  const [refreshed, setRefreshed] = useState(0);
  const rail = useRef<HTMLElement>(null);
  const topbar = useRef<HTMLDivElement>(null);
  const reduceRef = useRef(reduce);
  reduceRef.current = reduce;

  // Which way the new page should slide in: towards a tab further right, or back to the left.
  const position = NAV.findIndex((n) => n.to === pathname);
  const lastPosition = useRef(position);
  const direction = useRef("nav-fwd");
  if (position !== lastPosition.current) {
    direction.current = position < lastPosition.current ? "nav-back" : "nav-fwd";
    lastPosition.current = position;
  }

  useEffect(() => {
    api<{ created: number }>(`/recurring/run?today=${localToday()}`, { method: "POST", body: {} })
      .then((r) => {
        if (r.created === 0) return;
        cache.changed();
        setRefreshed((n) => n + 1);
        window.dispatchEvent(new Event("ledgerly:changed"));
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    let last = window.scrollY;
    // Set straight on the elements: redrawing the app on every scroll made scrolling stutter.
    const onScroll = () => {
      const y = window.scrollY;
      topbar.current?.setAttribute("data-scrolled", String(y > 8));
      // The bottom bar steps out of the way while you read down, and returns as soon as you scroll back.
      if (Math.abs(y - last) < 8) return;
      rail.current?.setAttribute("data-away", String(y > last && y > 120 && !reduceRef.current));
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => {
    rail.current?.setAttribute("data-away", "false");
    window.scrollTo(0, 0); // braces matter: newer browsers return a promise, which React would call as a cleanup
  }, [pathname]);

  useEffect(() => {
    const mq = window.matchMedia("(pointer: coarse), (hover: none)");
    const onChange = () => setIsTouch(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    return registerBackButtonHandler(() => {
      const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
      if (idx > 0) {
        navigate(-1);
        return true;
      }
      if (pathnameRef.current.startsWith("/settings/")) {
        navigate("/settings", { replace: true });
        return true;
      }
      if (pathnameRef.current !== "/") {
        navigate("/", { replace: true });
        return true;
      }
      return false;
    });
  }, [navigate]);

  useEffect(
    () =>
      onShortcut((name) => {
        if (name === "add") navigate("/transactions?add=1");
        else setPaletteOpen(true);
      }),
    [navigate],
  );

  const scrollToTop = () => {
    const behavior = reduce ? "auto" : "smooth";
    mainRef.current?.scrollTo({ top: 0, behavior });
    window.scrollTo({ top: 0, behavior });
  };

  return (
    <div className="shell">
      <Tour />
      <aside className="rail" ref={rail}>
        <div className="brand"><Logo size={28} />Kaasu</div>
        <nav aria-label="Main">
          {NAV.map(({ to, label, short, icon: Icon, end, more, tuck }) => (
            <Fragment key={to}>
            <NavLink
              to={to}
              end={end}
              onClick={() => {
                if (pathname === to) scrollToTop();
              }}
              className={({ isActive }) => `nav-item${isActive ? " active" : ""}${more ? " secondary" : ""}${tuck ? " tuck" : ""}`}
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId="ribbon"
                      className="ribbon"
                      transition={reduce ? { duration: 0.01 } : { type: "spring", stiffness: 430, damping: 34 }}
                    />
                  )}
                  <Icon size={18} aria-hidden />
                  <span className="nav-label">
                    <span className={`long${short ? " has-short" : ""}`}>{label}</span>
                    {short && <span className="short">{short}</span>}
                  </span>
                </>
              )}
            </NavLink>
            {/* Phones only: the main action. It floats in its own circle at the right of the bar. */}
            {to === "/transactions" && (
              <Link to="/transactions?add=1" className="nav-add" aria-label="Add transaction">
                <i><Plus size={30} strokeWidth={2.4} aria-hidden /></i>
              </Link>
            )}
            </Fragment>
          ))}
          {/* Phones only: the rest of the pages. */}
          <MoreMenu pages={NAV.filter((n) => n.more || n.tuck)} pathname={pathname} onSignOut={() => void logout()} />
        </nav>
        <div className="rail-foot">
          <span className="muted small" style={{ overflowWrap: "anywhere" }}>{user?.email}</span>
          <button type="button" className="link" onClick={() => void logout()}><LogOut size={15} aria-hidden />Sign out</button>
        </div>
      </aside>
      <main ref={mainRef} className="main">
        <div className="topbar" ref={topbar}>
          <button
            type="button"
            className="search-btn"
            onClick={() => {
              setPaletteOpen(true);
            }}
            aria-label="Search transactions and pages"
          >
            <span><Search size={18} aria-hidden />{isTouch ? "Search Kaasu" : "Search or jump to…"}</span>
            {!isTouch && <kbd>Ctrl K</kbd>}
          </button>
          <ReminderBell key={privacy.hidden ? "h" : "s"} />
          {user && <RevealHost userId={user.id} />}
          <button
            type="button"
            className="icon-btn"
            onClick={() => {
              // Hiding is always allowed. Showing asks for the fingerprint or PIN when an app lock is set.
              if (!privacy.hidden || !user) return privacy.toggle();
              void confirmReveal(user.id).then((ok) => ok && privacy.toggle());
            }}
            aria-pressed={privacy.hidden}
            aria-label={privacy.hidden ? "Show amounts" : "Hide amounts"}
            title={privacy.hidden ? "Show amounts" : "Hide amounts"}
          >
            {privacy.hidden ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
          </button>
        </div>
        <div key={`${pathname}-${privacy.hidden}-${refreshed}`} className={`page ${direction.current}`}>
          <Suspense fallback={<PageSkeleton />}>
            <Outlet />
          </Suspense>
        </div>
        <footer className="disclaimer">Kaasu shows your own data. It is not financial advice.</footer>
      </main>
      <PullToRefresh onRefresh={() => setRefreshed((n) => n + 1)} />
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}
