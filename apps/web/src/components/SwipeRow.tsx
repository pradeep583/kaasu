import { useRef, type ReactNode } from "react";
import { motion, useMotionValue, useTransform } from "motion/react";
import { Pencil, Trash2 } from "lucide-react";
import { hapticSelection } from "../lib/haptics";

const COMMIT = 96;

/**
 * A list row you can drag sideways: left to delete, right to edit. Both actions are also reachable by
 * tapping the row, so the gesture is a shortcut and never the only way. Vertical scrolling stays native.
 */
export function SwipeRow({ children, className, onDelete, onEdit }: { children: ReactNode; className: string; onDelete: () => void; onEdit: () => void }) {
  const x = useMotionValue(0);
  const editOpacity = useTransform(x, [0, COMMIT], [0, 1]);
  const deleteOpacity = useTransform(x, [-COMMIT, 0], [1, 0]);
  const dragged = useRef(false);
  const past = useRef(false);
  const touch = useRef(window.matchMedia("(pointer: coarse), (hover: none)").matches).current;

  if (!touch) return <li className={className}>{children}</li>;

  return (
    <li className="swipe">
      <motion.span className="swipe-under edit" style={{ opacity: editOpacity }} aria-hidden><Pencil size={20} /> Edit</motion.span>
      <motion.span className="swipe-under delete" style={{ opacity: deleteOpacity }} aria-hidden>Delete <Trash2 size={20} /></motion.span>
      <motion.div
        className={`${className} swipe-face`}
        style={{ x }}
        drag="x"
        dragDirectionLock
        dragSnapToOrigin
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.7}
        onDragStart={() => { dragged.current = true; }}
        onDrag={(_, info) => {
          const now = Math.abs(info.offset.x) > COMMIT;
          if (now !== past.current) { past.current = now; hapticSelection(); }
        }}
        onDragEnd={(_, info) => {
          past.current = false;
          if (info.offset.x < -COMMIT) onDelete();
          else if (info.offset.x > COMMIT) onEdit();
          window.setTimeout(() => { dragged.current = false; }, 50);
        }}
        onClickCapture={(e) => { if (dragged.current) { e.preventDefault(); e.stopPropagation(); } }}
      >
        {children}
      </motion.div>
    </li>
  );
}
