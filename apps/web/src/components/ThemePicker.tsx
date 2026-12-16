import { Check } from "lucide-react";
import { useTheme } from "../themes/ThemeProvider";
import type { Mode } from "../themes/types";

const MODE_LABEL: Record<"auto" | Mode, string> = { auto: "Auto", light: "Light", dark: "Dark" };

/** Appearance settings: pick a theme from live previews, and choose light/dark where the theme has both. */
export function ThemePicker() {
  const { theme, themes, mode, modePref, modes, setTheme, setModePref } = useTheme();
  const both = modes.length > 1;

  return (
    <section className="card stack" aria-labelledby="appearance-h">
      <h2 id="appearance-h">Appearance</h2>
      <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="small muted" style={{ padding: 0, marginBottom: 6 }}>Light or dark</legend>
        <div className="seg" role="radiogroup" aria-label="Light or dark">
          {(["auto", "light", "dark"] as const).map((m) => (
            <label key={m}>
              <input type="radio" name="mode" value={m} checked={modePref === m} disabled={!both} onChange={() => setModePref(m)} />
              {MODE_LABEL[m]}
            </label>
          ))}
        </div>
        <p className="small muted" style={{ margin: 0 }}>
          {both ? "Auto follows your device." : `${theme.label} is ${modes[0] === "dark" ? "dark" : "light"} only.`}
        </p>
      </fieldset>

      <div className="theme-grid" role="radiogroup" aria-label="Theme">
        {themes.map((t) => {
          const previewMode: Mode = t.modes[mode] ? mode : (Object.keys(t.modes)[0] as Mode);
          const selected = t.id === theme.id;
          return (
            <label key={t.id} className="tp">
              <input type="radio" name="theme" value={t.id} checked={selected} onChange={() => setTheme(t.id)} aria-describedby={`tp-${t.id}`} />
              <div className="tp-canvas" data-theme={t.id} data-mode={previewMode} aria-hidden="true">
                <div className="tp-card">
                  <div className="tp-amt">₹68,105<small>net worth</small></div>
                  <div className="tp-bar"><i /></div>
                  <div className="tp-row"><span className="pos">+₹90,000</span><span className="neg">−₹4,618</span><span className="tp-btn">Save</span></div>
                </div>
              </div>
              <span className="tp-name">{t.label}{selected && <Check size={16} strokeWidth={3} aria-label="Selected" />}</span>
              <span className="tp-blurb" id={`tp-${t.id}`}>{t.blurb}</span>
            </label>
          );
        })}
      </div>
    </section>
  );
}
