import { defineTheme, type Tokens } from "../types";

// AMOLED: true black so OLED pixels switch off, white text, hairline borders instead of shadows.
const dark: Tokens = {
  paper: "#000000", sheet: "#0a0a0a", ink: "#ffffff", "ink-2": "#b8b8b8",
  rule: "#2e2e2e", "rule-soft": "#1a1a1a",
  bank: "#5aa2ff", "bank-2": "#8bbfff", "on-bank": "#000000",
  stamp: "#ff6b6b", credit: "#3ddc97", amber: "#ffc247", "amber-bg": "#2a1e00",
  c1: "#5aa2ff", c2: "#3ddc97", c3: "#ff6b6b", c4: "#ffc247", c5: "#c79bff", c6: "#4fd8ee", c7: "#ff8fc8", c8: "#b8b8b8",
  "r-sm": "10px", "r-md": "14px", "r-lg": "24px", "r-btn": "12px",
  shadow: "none",
  "shadow-hover": "0 0 0 1px #5aa2ff",
  "btn-shadow-hover": "none",
  "primary-shadow-hover": "none",
  "hero-bg": "#000000",
  "on-hero": "#ffffff",
  "focus-ring": "0 0 0 3px rgba(90, 162, 255, 0.45)",
};

export default defineTheme({
  id: "amoled",
  label: "Black",
  blurb: "Pure black with high contrast. Saves battery on OLED.",
  order: 3,
  modes: { dark },
});
