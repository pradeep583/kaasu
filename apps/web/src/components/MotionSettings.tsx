import { setFx, useFxOn } from "../lib/fx";
import { setMotion, useMotionOn } from "../lib/motion";

export function MotionSettings() {
  const on = useMotionOn();
  const fx = useFxOn();
  return (
    <section className="card stack">
      <h2>Motion</h2>
      <label className="check-row motion-row">
        <input type="checkbox" role="switch" checked={on} onChange={(e) => setMotion(e.target.checked)} />
        <span>Full animations: <b>{on ? "On" : "Off"}</b>{!on && <small className="muted"> (gentle fades only)</small>}</span>
      </label>
      <label className="check-row motion-row">
        <input type="checkbox" role="switch" checked={fx} onChange={(e) => setFx(e.target.checked)} />
        <span>Glass effects: <b>{fx ? "On" : "Off"}</b><small className="muted"> {fx && !on ? "(still, while animations are off)" : "(light sweeps, liquid tabs, touch glow)"}</small></span>
      </label>
    </section>
  );
}
