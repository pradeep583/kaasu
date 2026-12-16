import { useEffect, useRef, useState, type InputHTMLAttributes } from "react";
import { createPortal } from "react-dom";
import { calculate, isSum } from "../lib/calc";
import { pushBackHandler } from "../lib/native";
import { Keypad } from "./Keypad";
import "./money.css";

type Change = { target: { value: string } };
type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "defaultValue" | "onChange" | "onBlur"> & {
  value?: string;
  defaultValue?: string;
  onChange?: (e: Change) => void;
  onBlur?: (e: Change) => void;
};

/**
 * Every money box in the app. On a phone it brings up the app's own calculator, docked at the bottom,
 * instead of the keyboard. A sum left in the box becomes its total when you move on.
 */
export function MoneyInput({ value, defaultValue, onChange, onBlur, ...rest }: Props) {
  const [touch] = useState(() => window.matchMedia("(pointer: coarse), (hover: none)").matches);
  const [own, setOwn] = useState(defaultValue ?? "");
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const text = value ?? own;
  const set = (v: string) => { setOwn(v); onChange?.({ target: { value: v } }); };
  const totalOf = (v: string) => {
    const paise = isSum(v) ? calculate(v) : null;
    return paise === null ? v : String(paise / 100);
  };
  // For the listener below, which is added once each time the keys come up.
  const settle = useRef(() => {});
  settle.current = () => { const total = totalOf(text); if (total !== text) set(total); };

  useEffect(() => {
    if (!open) return;
    // The page makes room, then the box scrolls up clear of the keys.
    document.body.dataset.keypad = "on";
    const t = window.setTimeout(() => input.current?.scrollIntoView({ block: "center", behavior: "smooth" }), 60);
    const removeBack = pushBackHandler(() => input.current?.blur());
    // Tapping the form's save button must not put the keys away first: the page would shift and the tap
    // would land on nothing. The box keeps the cursor and any sum is totalled before the form is read.
    const keepForSave = (e: MouseEvent) => {
      const button = (e.target as Element).closest?.("button");
      if (!button || button.type !== "submit" || button.form !== input.current?.form) return;
      e.preventDefault();
      settle.current();
    };
    document.addEventListener("mousedown", keepForSave, true);
    return () => {
      document.removeEventListener("mousedown", keepForSave, true);
      window.clearTimeout(t);
      removeBack();
      delete document.body.dataset.keypad;
    };
  }, [open]);

  return (
    <>
      <input
        {...rest} ref={input} value={text} inputMode={touch ? "none" : "decimal"} autoComplete="off"
        onChange={(e) => set(e.target.value)}
        onFocus={() => touch && setOpen(true)}
        onClick={() => touch && setOpen(true)}
        onBlur={() => {
          setOpen(false);
          const total = totalOf(text);
          if (total !== text) set(total);
          onBlur?.({ target: { value: total } });
        }}
      />
      {open && createPortal(
        // Pressing keys must not take the cursor out of the box.
        <div className="keypad-dock" onPointerDown={(e) => e.preventDefault()} onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}>
          <Keypad value={text} onChange={set}>
            <button type="button" className="done" onClick={() => input.current?.blur()}>Done</button>
          </Keypad>
        </div>,
        document.body,
      )}
    </>
  );
}
