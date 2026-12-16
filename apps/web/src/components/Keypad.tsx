import { Delete } from "lucide-react";
import { pressKey } from "../lib/calc";
import "./keypad.css";

// Four rows of five: digits where a phone calculator has them, sums down the right.
const KEYS = ["7", "8", "9", "÷", "⌫", "4", "5", "6", "×", "C", "1", "2", "3", "−", "=", "00", "0", ".", "+"];
const NAMES: Record<string, string> = { C: "Clear", "÷": "Divide", "×": "Multiply", "−": "Subtract", "+": "Add", "=": "Equals", ".": "Decimal point", "⌫": "Delete" };
const KIND: Record<string, string> = { C: "clear", "÷": "op", "×": "op", "−": "op", "+": "op", "⌫": "op", "=": "equals" };

/** Calculator keys that type into a money value. */
export function Keypad({ value, onChange, className = "", children }: { value: string; onChange: (v: string) => void; className?: string; children?: React.ReactNode }) {
  return (
    <div className={`keypad ${className}`} role="group" aria-label="Calculator">
      {KEYS.map((k) => (
        <button
          key={k} type="button" className={KIND[k]} aria-label={NAMES[k] ?? k}
          // Keeps the cursor in the amount box while you press keys.
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => onChange(pressKey(value, k))}
        >
          {k === "⌫" ? <Delete size={24} aria-hidden /> : k}
        </button>
      ))}
      {children}
    </div>
  );
}
