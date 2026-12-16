import { defineTheme, derive, type Tokens } from "../types";

// Kaasu: flat and sharp. White cards on a quiet grey, near-black type, gold only where it means something.
const light: Tokens = {
  paper: "#f4f4f5", sheet: "#ffffff", ink: "#141414", "ink-2": "#54545b",
  rule: "#e2e2e6", "rule-soft": "#ededf0",
  bank: "#141414", "bank-2": "#333338", "on-bank": "#ffffff",
  stamp: "#b4231c", credit: "#0f7345", amber: "#7d4f00", "amber-bg": "#fdf0c8",
  c1: "#a87400", c2: "#12805c", c3: "#c6362e", c4: "#2563c9", c5: "#7b4bc4", c6: "#0e7c8f", c7: "#c0387a", c8: "#6f6f77",

  "r-sm": "10px", "r-md": "14px", "r-lg": "24px", "r-btn": "12px",
  shadow: "none",
  "shadow-hover": "0 0 0 1px #c9c9cf",
  "btn-shadow-hover": "none",
  "primary-shadow-hover": "none",
  "btn-hover-transform": "none",
  "btn-press-transform": "scale(0.98)",
  "hero-bg": "#141414",
  "on-hero": "#ffffff",
};

const dark: Tokens = derive(light, {
  paper: "#0e0e10", sheet: "#1a1a1d", ink: "#f4f4f5", "ink-2": "#a9a9b2",
  rule: "#303036", "rule-soft": "#242428",
  bank: "#f5b301", "bank-2": "#ffc933", "on-bank": "#141414",
  stamp: "#ff7a70", credit: "#4fd1a1", amber: "#f5c04a", "amber-bg": "#2b2208",
  c1: "#f5b301", c2: "#4fd1a1", c3: "#ff7a70", c4: "#7ca8ff", c5: "#c39bff", c6: "#5ccbe0", c7: "#ff8fc8", c8: "#a9a9b2",
  "shadow-hover": "0 0 0 1px #45454d",
});

export default defineTheme({
  id: "kaasu",
  label: "Kaasu",
  blurb: "Clean and flat. Black by day, gold by night.",
  order: 0,
  modes: { light, dark },
});
