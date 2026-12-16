import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { useMotionOn } from "../../lib/motion";
import { hapticSuccess } from "../../lib/haptics";
import { hasCelebrated, markCelebrated } from "./celebrated";
import { GoalCelebration } from "./GoalCelebration";

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * "Goal reached", shown for every finished goal. The first time, with animations on, it is celebrated;
 * after that (or with animations off, or reduced motion on the device) the line is simply there.
 */
export function GoalReached({ goalId, name, savedPaise, deadline }: { goalId: string; name: string; savedPaise: number; deadline?: string | null }) {
  const motionOn = useMotionOn();
  const [first] = useState(() => !hasCelebrated(goalId));
  const [play, setPlay] = useState(() => first && !still());

  useEffect(() => {
    if (!first) return;
    markCelebrated(goalId);
    hapticSuccess();
  }, [first, goalId]);

  return (
    <p className="goal-reached" role="status">
      <span className="goal-check" aria-hidden><Check size={18} strokeWidth={3} /></span>
      Goal reached
      {play && motionOn && <GoalCelebration name={name} savedPaise={savedPaise} deadline={deadline} onDone={() => setPlay(false)} />}
    </p>
  );
}
