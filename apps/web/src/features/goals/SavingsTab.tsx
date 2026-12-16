import { EmptyState } from "../../components/EmptyState";
import { useState } from "react";
import { Pencil, Plus, ShieldCheck } from "lucide-react";
import { formatINR, type GoalKind, type GoalOverview, type GoalView } from "@fin/shared";
import { useApi } from "../../lib/api";
import { localToday } from "../../lib/format";
import { BottomSheet } from "../../components/BottomSheet";
import { Skeleton } from "../../components/Skeleton";
import { useToast } from "../../components/Toast";
import { CATEGORY_ICONS } from "../../components/icons";
import { ProgressRing } from "./ProgressRing";
import { GoalReached } from "./GoalReached";
import { ContributeForm, GoalForm } from "./GoalForm";
import { goalAdvice } from "./labels";

type Open = { type: "form"; kind: GoalKind; goal?: GoalView } | { type: "money"; goal: GoalView } | null;

function GoalCard({ goal, onOpen }: { goal: GoalView; onOpen: (o: Open) => void }) {
  const Icon = CATEGORY_ICONS[goal.icon] ?? CATEGORY_ICONS["piggy-bank"]!;
  return (
    <article className="sheet goal-card">
      <div className="goal-top">
        <ProgressRing pct={goal.pct} label={`${goal.name}: ${goal.pct}% saved`} />
        <div>
          <h2><Icon size={17} aria-hidden style={{ verticalAlign: "-3px", marginRight: 6 }} />{goal.name}</h2>
          <div className="goal-money"><strong>{formatINR(goal.savedPaise)}</strong> <span className="muted">of {formatINR(goal.targetPaise)}</span></div>
        </div>
      </div>
      {goal.pct >= 100
        ? <GoalReached goalId={goal.id} name={goal.name} savedPaise={goal.savedPaise} deadline={goal.deadline} />
        : <p className={goal.status === "behind" || goal.status === "overdue" ? "" : "muted"}>{goalAdvice(goal)}</p>}
      <div className="goal-actions">
        <button className="primary" onClick={() => onOpen({ type: "money", goal })}><Plus size={15} aria-hidden />Add money</button>
        <button onClick={() => onOpen({ type: "form", kind: goal.kind, goal })} aria-label={`Edit ${goal.name}`}><Pencil size={15} aria-hidden />Edit</button>
      </div>
    </article>
  );
}

export function SavingsTab() {
  const data = useApi<GoalOverview>(`/goals?today=${localToday()}`);
  const [open, setOpen] = useState<Open>(null);
  const toast = useToast();

  if (!data.data) {
    return data.error ? <p className="field-error" role="alert">{data.error} <button className="link" onClick={() => void data.reload()}>Try again</button></p> : <Skeleton h={180} />;
  }
  const { goals, emergency } = data.data;
  const fund = goals.find((g) => g.kind === "EMERGENCY");
  const savings = goals.filter((g) => g.kind === "SAVINGS");
  const done = () => {
    setOpen(null);
    void data.reload();
  };

  return (
    <>
      <section className="sheet emergency" aria-label="Emergency fund">
        {fund ? (
          <>
            <div className="goal-top">
              <ProgressRing pct={fund.pct} size={92} label={`Emergency fund: ${fund.pct}% saved`} />
              <div>
                <h2>{fund.name}</h2>
                <div className="goal-money"><strong>{formatINR(fund.savedPaise)}</strong> <span className="muted">of {formatINR(fund.targetPaise)}</span></div>
                <p className="muted small">
                  {emergency.monthsCovered === null
                    ? "Add a full month of spending to see how long this would last."
                    : `Covers ${emergency.monthsCovered} months of essentials at about ${formatINR(emergency.essentialMonthlyPaise)} a month. You're aiming for ${fund.coverMonths ?? 6}.`}
                </p>
              </div>
            </div>
            {fund.pct >= 100 && <GoalReached goalId={fund.id} name={fund.name} savedPaise={fund.savedPaise} />}
            <div className="goal-actions">
              <button className="primary" onClick={() => setOpen({ type: "money", goal: fund })}><Plus size={15} aria-hidden />Add money</button>
              <button onClick={() => setOpen({ type: "form", kind: "EMERGENCY", goal: fund })} aria-label="Edit emergency fund"><Pencil size={15} aria-hidden />Edit</button>
            </div>
          </>
        ) : (
          <>
            <div>
              <h2>Emergency fund</h2>
              <p className="muted">
                Money set aside for a lost job or a hospital bill.
                {emergency.essentialMonthlyPaise ? ` Six months of your essentials is about ${formatINR(emergency.essentialMonthlyPaise * 6)}.` : ""}
              </p>
            </div>
            <button onClick={() => setOpen({ type: "form", kind: "EMERGENCY" })}><ShieldCheck size={16} aria-hidden />Start a fund</button>
          </>
        )}
      </section>

      <div className="sheet-head">
        <h2>Savings goals</h2>
        {savings.length > 0 && <button className="primary" onClick={() => setOpen({ type: "form", kind: "SAVINGS" })}><Plus size={16} aria-hidden />New goal</button>}
      </div>
      {savings.length ? (
        <div className="goal-grid">{savings.map((g) => <GoalCard key={g.id} goal={g} onOpen={setOpen} />)}</div>
      ) : (
        <EmptyState
          title="No goals yet"
          body="Add something you're saving for and see how much to put aside each month."
          action={<button className="primary" onClick={() => setOpen({ type: "form", kind: "SAVINGS" })}><Plus size={16} aria-hidden />New goal</button>}
        />
      )}

      <BottomSheet
        open={open !== null}
        onClose={() => setOpen(null)}
        title={open?.type === "money" ? open.goal.name : open?.goal ? "Edit goal" : open?.kind === "EMERGENCY" ? "Start an emergency fund" : "New savings goal"}
      >
        {open?.type === "form" && <GoalForm kind={open.kind} goal={open.goal} emergency={emergency} onDone={done} onClose={() => setOpen(null)} />}
        {open?.type === "money" && (
          <ContributeForm
            goal={open.goal}
            onDone={(reached, amount) => {
              toast({ message: reached ? `You reached “${open.goal.name}”` : `${formatINR(Math.abs(amount))} ${amount > 0 ? "added to" : "taken from"} ${open.goal.name}` });
              done();
            }}
          />
        )}
      </BottomSheet>
    </>
  );
}
