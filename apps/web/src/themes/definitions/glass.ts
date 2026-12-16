import { defineTheme, derive, type Tokens } from "../types";

// Glass: a calm neutral page with solid cards. Only what floats above the page (the bar, pop-ups and
// messages) is see-through; see glass.css. No coloured backdrop, no gradients.
const light: Tokens = {
  paper: "#eef0f4", sheet: "#ffffff", ink: "#15171c", "ink-2": "#515663",
  rule: "#dde0e7", "rule-soft": "#eaecf1",
  bank: "#2b55c9", "bank-2": "#4670de", "on-bank": "#ffffff",
  stamp: "#b4231c", credit: "#0f7345", amber: "#7d4f00", "amber-bg": "#fdf0c8",
  c1: "#2b55c9", c2: "#12805c", c3: "#c6362e", c4: "#a8640c", c5: "#7b4bc4", c6: "#0e7c8f", c7: "#c0387a", c8: "#6f6f77",

  "r-sm": "12px", "r-md": "16px", "r-lg": "24px", "r-btn": "999px",
  shadow: "0 1px 2px rgba(20, 24, 40, 0.05)",
  "shadow-hover": "0 6px 20px -10px rgba(20, 24, 40, 0.2)",
  "btn-shadow-hover": "none",
  "primary-shadow-hover": "none",
  "btn-hover-transform": "none",
  "btn-press-transform": "scale(0.98)",
};

const dark: Tokens = derive(light, {
  paper: "#101217", sheet: "#1b1e25", ink: "#f1f2f5", "ink-2": "#a8adba",
  rule: "#30343e", "rule-soft": "#252933",
  bank: "#9db4ff", "bank-2": "#b7c8ff", "on-bank": "#10162b",
  stamp: "#ff7a70", credit: "#4fd1a1", amber: "#f5c04a", "amber-bg": "#2b2208",
  c1: "#9db4ff", c2: "#4fd1a1", c3: "#ff7a70", c4: "#f2b24a", c5: "#c39bff", c6: "#5ccbe0", c7: "#ff8fc8", c8: "#a9a9b2",
  shadow: "none",
  "shadow-hover": "0 0 0 1px #454a57",
});

export default defineTheme({
  id: "glass",
  label: "Glass",
  blurb: "Calm blue, with a see-through bar.",
  order: 1,
  modes: { light, dark },
});
