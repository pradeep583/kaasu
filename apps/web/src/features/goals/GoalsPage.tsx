import { useDeferredValue } from "react";
import { Words } from "../../components/Reveal";
import { useSearchParams } from "react-router-dom";
import { SavingsTab } from "./SavingsTab";
import { ChallengeTab } from "./ChallengeTab";
import { FriendsTab } from "./FriendsTab";

const TABS = [
  { id: "savings", label: "Savings", Panel: SavingsTab },
  { id: "challenge", label: "No-spend", Panel: ChallengeTab },
  { id: "friends", label: "Friends", Panel: FriendsTab },
];

export function GoalsPage() {
  const [params, setParams] = useSearchParams();
  const current = TABS.find((t) => t.id === params.get("tab")) ?? TABS[0]!;
  const shown = useDeferredValue(current); // the pill moves first, then the tab under it
  return (
    <>
      <div className="page-head">
        <div><Words text="Goals" /></div>
      </div>
      <div className="seg goals-tabs" role="radiogroup" aria-label="Section">
        {TABS.map((t) => (
          <label key={t.id}>
            <input type="radio" name="goals-tab" checked={current.id === t.id} onChange={() => setParams(t.id === "savings" ? {} : { tab: t.id }, { replace: true })} />
            {t.label}
          </label>
        ))}
      </div>
      <div key={shown.id} className="tab-panel">
        <shown.Panel />
      </div>
    </>
  );
}
