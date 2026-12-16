import { Check, RotateCcw } from "lucide-react";
import { useTheme } from "../themes/ThemeProvider";
import { resolveTokens } from "../themes/css";

const SWATCHES = [
  ["Blue", "#1f43c4"], ["Violet", "#6d28d9"], ["Pink", "#be185d"], ["Red", "#c0332a"],
  ["Orange", "#c2410c"], ["Green", "#15803d"], ["Teal", "#0f766e"], ["Slate", "#334155"],
] as const;

function ColorRow({ label, value, onChange }: { label: string; value: string | undefined; onChange: (v: string | undefined) => void }) {
  return (
    <fieldset className="swatch-field">
      <legend>{label}</legend>
      <div className="swatch-row">
        <button type="button" className="swatch-btn swatch-default" aria-pressed={!value} onClick={() => onChange(undefined)}>Theme</button>
        {SWATCHES.map(([name, hex]) => (
          <button key={hex} type="button" className="swatch-btn" style={{ background: hex }} aria-label={name} title={name} aria-pressed={value === hex} onClick={() => onChange(hex)}>
            {value === hex && <Check size={16} aria-hidden />}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** Change colors, blur and corners on top of the chosen theme. Saved per theme, on this device. */
export function ThemeCustomizer() {
  const { theme, mode, custom, setCustom } = useTheme();
  const tokens = resolveTokens(theme.modes[mode]!);
  const hasGlow = tokens.backdrop !== "none";
  const hasBlur = tokens.blur !== "none";
  const px = (css: string | undefined) => Number(/(\d+(\.\d+)?)px/.exec(css ?? "")?.[1] ?? 0);
  const blur = custom.blur ?? px(theme.modes[mode]!.blur);
  const radius = custom.radius ?? px(tokens["r-md"]);
  const changed = Object.values(custom).some((v) => v !== undefined);

  return (
    <section className="card stack" aria-labelledby="custom-h">
      <h2 id="custom-h">Make {theme.label} yours</h2>
      <p className="muted">Changes show straight away. If a color would be hard to read, it's shaded until it isn't.</p>
      <ColorRow label="Accent color" value={custom.accent} onChange={(accent) => setCustom({ ...custom, accent })} />
      {hasGlow && <ColorRow label="Background glow" value={custom.glow} onChange={(glow) => setCustom({ ...custom, glow })} />}
      {hasBlur && (
        <label className="slider">Glass blur <span className="muted small">{blur ? `${blur}px` : "off (fastest)"}</span>
          <input type="range" min={0} max={40} step={2} value={blur} onChange={(e) => setCustom({ ...custom, blur: Number(e.target.value) })} />
        </label>
      )}
      <label className="slider">Corner roundness <span className="muted small">{radius}px</span>
        <input type="range" min={0} max={32} step={2} value={radius} onChange={(e) => setCustom({ ...custom, radius: Number(e.target.value) })} />
      </label>
      <div className="row">
        <button type="button" onClick={() => setCustom({})} disabled={!changed}><RotateCcw size={15} aria-hidden />Reset to {theme.label}</button>
      </div>
    </section>
  );
}
