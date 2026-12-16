import { useState } from "react";
import { hapticSuccess, hapticsOn, setHaptics } from "../lib/haptics";

export function FeedbackSettings() {
  const [on, setOn] = useState(hapticsOn);
  if (!window.matchMedia("(pointer: coarse), (hover: none)").matches) return null;
  return (
    <section className="card stack">
      <h2>Vibration</h2>
      <label className="check-row">
        <input type="checkbox" checked={on} onChange={(e) => { setHaptics(e.target.checked); setOn(e.target.checked); hapticSuccess(); }} />
        <span>A light tap when you save, delete or swipe</span>
      </label>
    </section>
  );
}
