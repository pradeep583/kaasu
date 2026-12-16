import type { ReactNode } from "react";
import { MotionConfig } from "motion/react";
import { useMotionOn } from "./motion";

/** With the switch off, nothing slides or grows; fades still play. */
export function MotionRoot({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion={useMotionOn() ? "never" : "always"}>{children}</MotionConfig>;
}
