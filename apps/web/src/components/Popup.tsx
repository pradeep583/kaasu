import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { pushBackHandler } from "../lib/native";
import "./popup.css";

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), [tabindex="0"]';

/**
 * The app's own small window: lists, calendars and questions. Bottom of the screen on phones, centred on
 * wide ones. It sits above sheets, and Escape or Android Back closes only this, not what is behind it.
 */
export function Popup({ title, onClose, children, className = "" }: { title: string; onClose: () => void; children: ReactNode; className?: string }) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const first = panel.current?.querySelector<HTMLElement>("[data-autofocus]") ?? panel.current;
    first?.focus({ preventScroll: true });
    first?.scrollIntoView?.({ block: "nearest" });
    const removeBack = pushBackHandler(() => close.current());
    // On the window, so it hears keys before the sheet underneath does.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        close.current();
      } else if (e.key === "Tab" && panel.current) {
        e.stopPropagation();
        const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
        const at = items.indexOf(document.activeElement as HTMLElement);
        e.preventDefault();
        items[(at + (e.shiftKey ? -1 : 1) + items.length) % items.length]?.focus();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      removeBack();
      window.removeEventListener("keydown", onKey, true);
      opener?.focus?.({ preventScroll: true });
    };
  }, []);

  return createPortal(
    // Clicks stay in here: React would otherwise pass them to whatever opened the popup.
    <div className="pop-layer" onClick={(e) => e.stopPropagation()}>
      <div className="pop-scrim" onClick={onClose} />
      <div ref={panel} className={`pop-panel ${className}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
        <header className="pop-head">
          <h2>{title}</h2>
          <button type="button" className="pop-x" onClick={onClose} aria-label="Close"><X size={20} aria-hidden /></button>
        </header>
        {children}
      </div>
    </div>,
    document.body,
  );
}
