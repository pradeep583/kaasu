import { useState } from "react";
import "./coins.css";

const LINES = [
  "Every rupee you track is one you control.",
  "Small spends add up. So do small savings.",
  "Save first, then spend what's left.",
  "A budget is just a plan for your money.",
  "Know where it went. Decide where it goes.",
  "Little by little, the jar fills up.",
];

/** Coins dropping into a stack. With `once` they land and stay. */
export function CoinStack({ once = false }: { once?: boolean }) {
  return (
    <div className={once ? "coins once" : "coins"} aria-hidden>
      <i className="coin" />
      <i className="coin" />
      <i className="coin" />
      <i className="coin" />
      <b className="coin-face">₹</b>
    </div>
  );
}

/** For anything you have to wait for: the stack, and a line to read meanwhile. */
export function CoinLoader({ label }: { label: string }) {
  const [line] = useState(() => LINES[Math.floor(Math.random() * LINES.length)]);
  return (
    <div className="coin-loader" role="status">
      <CoinStack />
      <p className="coin-quote">{line}</p>
      <p className="coin-label">{label}</p>
    </div>
  );
}

/** A coin in the middle of the screen: something was saved. With motion off it only fades. It never blocks a tap. */
export function dropCoin(amountPaise?: number) {
  // A chai is a small coin; a rent payment is a big one.
  const size = amountPaise === undefined ? "mid" : Math.abs(amountPaise) < 50_000 ? "small" : Math.abs(amountPaise) >= 1_000_000 ? "big" : "mid";
  const el = document.createElement("div");
  el.className = "coin-saved";
  el.dataset.size = size;
  el.setAttribute("aria-hidden", "true");
  el.innerHTML = '<b class="coin-face">₹</b>';
  document.body.appendChild(el);
  window.setTimeout(() => el.remove(), size === "big" ? 1500 : 1100);
}
