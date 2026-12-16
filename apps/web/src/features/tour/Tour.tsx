import { useEffect, useState } from "react";
import { FileUp, Plus, ShieldCheck, Wallet } from "lucide-react";
import { BottomSheet } from "../../components/BottomSheet";
import { isNativeApp } from "../../lib/native";
import { TOUR_EVENT, finishTour, tourPending } from "./tourState";
import "./tour.css";

const steps = () => [
  { icon: Plus, title: "Add what you spend", body: "Tap + to note a payment. Pick its category once and Kaasu remembers it for next time." },
  { icon: FileUp, title: "Or bring in a statement", body: "Under Import, choose a CSV or PDF from your bank. Entries you already have are skipped." },
  { icon: Wallet, title: "See what you can spend", body: "Set a monthly budget and Home shows a safe amount for today, with bills already set aside." },
  {
    icon: ShieldCheck,
    title: "Keep it safe",
    body: `In Settings, make a recovery code in case you forget your password.${isNativeApp() ? " You can also lock the app with your fingerprint." : ""}`,
  },
];

/** Four short cards, shown once after you create an account. */
export function Tour() {
  const [open, setOpen] = useState(tourPending);
  const [at, setAt] = useState(0);

  useEffect(() => {
    const show = () => {
      setAt(0);
      setOpen(true);
    };
    window.addEventListener(TOUR_EVENT, show);
    return () => window.removeEventListener(TOUR_EVENT, show);
  }, []);

  const all = steps();
  const step = all[at]!;
  const last = at === all.length - 1;
  const close = () => {
    finishTour();
    setOpen(false);
  };

  return (
    <BottomSheet open={open} onClose={close} title="Welcome to Kaasu">
      <div className="tour" aria-live="polite">
        <span className="tour-icon"><step.icon size={30} aria-hidden /></span>
        <h3>{step.title}</h3>
        <p>{step.body}</p>
        <div className="tour-dots" role="img" aria-label={`Step ${at + 1} of ${all.length}`}>
          {all.map((s, i) => <i key={s.title} className={i === at ? "on" : ""} />)}
        </div>
        <button type="button" className="primary tour-next" onClick={() => (last ? close() : setAt(at + 1))}>{last ? "Start using Kaasu" : "Next"}</button>
        {!last && <button type="button" className="link tour-skip" onClick={close}>Skip</button>}
      </div>
    </BottomSheet>
  );
}
