// The browser's own "Please fill out this field" bubble looks like another app. This shows ours instead.
let tip: HTMLElement | null = null;

const clear = () => { tip?.remove(); tip = null; };

function words(el: HTMLInputElement) {
  if (el.validity.valueMissing) return "Please fill this in.";
  if (el.validity.typeMismatch && el.type === "email") return "That doesn't look like an email address.";
  if (el.validity.tooShort) return `Use at least ${el.minLength} characters.`;
  return "Please check this.";
}

export function startFormCheck() {
  document.addEventListener("invalid", (e) => {
    e.preventDefault();
    if (tip) return; // only the first problem
    const el = e.target as HTMLInputElement;
    // A dropdown's hidden helper points back at the button you can see.
    const seen = el.classList.contains("select-required") ? (el.previousElementSibling as HTMLElement) : el;
    seen.scrollIntoView({ block: "center" });
    seen.focus({ preventScroll: true });
    const r = seen.getBoundingClientRect();
    tip = document.createElement("div");
    tip.className = "form-tip";
    tip.setAttribute("role", "alert");
    tip.textContent = words(el);
    tip.style.cssText = `left:${Math.max(12, r.left)}px;top:${r.bottom + 6}px`;
    document.body.append(tip);
    window.setTimeout(clear, 3000);
  }, true);
  document.addEventListener("input", clear, true);
  document.addEventListener("pointerdown", clear, true);
}
