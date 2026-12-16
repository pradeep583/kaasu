import { Children, isValidElement, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { OptionSheet } from "./OptionSheet";
import { flattenOptions } from "./select-options";

interface Props {
  value: string | number;
  /** Same shape as a native select's event, so call sites read the same. */
  onChange: (e: { target: { value: string } }) => void;
  /** Plain <option> elements. */
  children: ReactNode;
  disabled?: boolean;
  required?: boolean;
  title?: string;
  style?: CSSProperties;
  "aria-label"?: string;
  /** A small picture beside each choice. */
  icon?: (value: string) => ReactNode;
}

/** A dropdown in the app's own style: the choices open in a sheet, within thumb reach. */
export function Select({ value, onChange, children, disabled, required, title, style, icon, "aria-label": ariaLabel }: Props) {
  const options = flattenOptions(Children.toArray(children), isValidElement);
  const selected = options.find((o) => o.value === String(value));
  const [heading, setHeading] = useState<string | null>(null);
  const button = useRef<HTMLButtonElement>(null);

  // Named by the label around it, so the sheet says what you are choosing.
  const show = () => setHeading(ariaLabel ?? title ?? button.current?.closest("label")?.firstChild?.textContent?.trim() ?? "Choose one");

  return (
    <>
      <button
        ref={button} type="button" className="select-btn" disabled={disabled} title={title} style={style}
        aria-haspopup="listbox" aria-expanded={heading !== null}
        aria-label={ariaLabel ? `${ariaLabel}: ${selected?.text ?? ""}` : undefined}
        onClick={show}
      >
        {selected && icon?.(selected.value)}
        <span className="select-value">{selected?.text ?? ""}</span>
        <ChevronDown size={18} aria-hidden className="select-arrow" />
      </button>
      {/* Lets the browser's own "please fill in this field" check work inside forms. */}
      {required && <input className="select-required" tabIndex={-1} aria-hidden required value={String(value)} onChange={() => {}} onFocus={() => button.current?.focus()} />}
      {heading !== null && (
        <OptionSheet
          title={heading}
          options={options.map((o) => ({ value: o.value, label: o.text, disabled: o.disabled, icon: icon?.(o.value) }))}
          value={String(value)}
          onClose={() => setHeading(null)}
          onPick={(v) => {
            setHeading(null);
            if (v !== String(value)) onChange({ target: { value: v } });
          }}
        />
      )}
    </>
  );
}
