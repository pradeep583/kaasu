import type { ReactNode } from "react";

/** A card section. It is simply there: content that animates in on scroll feels slow. */
export function RevealSection({ children, className = "sheet" }: { children: ReactNode; className?: string }) {
  return <section className={className}>{children}</section>;
}

/** A page heading. */
export function Words({ text }: { text: string }) {
  return <h1>{text}</h1>;
}
