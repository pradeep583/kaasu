import { useState } from "react";
import { HandCoins, Pencil, Plus } from "lucide-react";
import { formatINR, type LoanOverview, type LoanView } from "@fin/shared";
import { useApi } from "../../lib/api";
import { formatDate, localToday } from "../../lib/format";
import { BottomSheet } from "../../components/BottomSheet";
import { EmptyState } from "../../components/EmptyState";
import { PageSkeleton } from "../../components/Skeleton";
import { Words } from "../../components/Reveal";
import { useToast } from "../../components/Toast";
import { LoanForm } from "./LoanForm";
import "./loans.css";

const payments = (n: number) => `${n} ${n === 1 ? "payment" : "payments"}`;
const monthYear = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });

function LoanCard({ loan, onEdit }: { loan: LoanView; onEdit: () => void }) {
  const total = loan.paidCount + loan.remainingCount;
  const pct = total ? Math.round((loan.paidCount / total) * 100) : 100;
  return (
    <article className="sheet loan-card">
      <div className="between">
        <h2>{loan.name}</h2>
        <button className="icon-btn" onClick={onEdit} aria-label={`Edit ${loan.name}`}><Pencil size={18} aria-hidden /></button>
      </div>
      {loan.nextDate ? (
        <>
          <p className="loan-left"><strong>{formatINR(loan.outstandingPaise)}</strong> <span className="muted">left of {formatINR(loan.principalPaise)}</span></p>
          <div className="loan-bar" role="img" aria-label={`${loan.paidCount} of ${payments(total)} made`}><i style={{ width: `${pct}%` }} /></div>
          <dl className="loan-facts">
            <div><dt>Next payment</dt><dd>{formatINR(loan.nextPaymentPaise)} on {formatDate(loan.nextDate)}</dd></div>
            <div><dt>Still to go</dt><dd>{payments(loan.remainingCount)}, until {monthYear(loan.endDate)}</dd></div>
            <div><dt>Interest still to pay</dt><dd>{formatINR(loan.interestLeftPaise)}</dd></div>
          </dl>
        </>
      ) : (
        <p><b className="pos">Paid off.</b> <span className="muted">{formatINR(loan.principalPaise)} plus {formatINR(loan.totalInterestPaise)} interest.</span></p>
      )}
    </article>
  );
}

export function LoansPage() {
  const data = useApi<LoanOverview>(`/loans?today=${localToday()}`);
  const [open, setOpen] = useState<{ loan?: LoanView } | null>(null);
  const toast = useToast();
  const done = (message: string) => {
    setOpen(null);
    toast({ message });
    void data.reload();
  };

  if (!data.data) {
    return data.error ? <p className="error" role="alert">{data.error} <button className="link" onClick={() => void data.reload()}>Try again</button></p> : <PageSkeleton />;
  }
  const { items, totals } = data.data;

  return (
    <>
      <div className="page-head">
        <div><Words text="Loans" /></div>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={<HandCoins size={28} aria-hidden />}
          title="No loans added"
          body="Add a home loan, vehicle loan or EMI to see what's left to pay and when it ends."
          action={<button className="primary" onClick={() => setOpen({})}><Plus size={16} aria-hidden />Add loan</button>}
        />
      ) : (
        <>
          <section className="sheet loan-total" aria-label="All loans">
            <div><span className="muted">Left to repay</span><strong>{formatINR(totals.outstandingPaise)}</strong></div>
            <div><span className="muted">Every month</span><strong>{formatINR(totals.monthlyPaise)}</strong></div>
          </section>
          {items.map((l) => <LoanCard key={l.id} loan={l} onEdit={() => setOpen({ loan: l })} />)}
          <button className="primary loan-add" onClick={() => setOpen({})}><Plus size={16} aria-hidden />Add loan</button>
          <p className="muted small">Assumes each payment is made on its date. If you've prepaid, edit the loan with your bank's latest figures.</p>
        </>
      )}

      <BottomSheet open={open !== null} onClose={() => setOpen(null)} title={open?.loan ? "Edit loan" : "Add loan"}>
        {open && <LoanForm key={open.loan?.id ?? "new"} loan={open.loan} onDone={done} onClose={() => setOpen(null)} />}
      </BottomSheet>
    </>
  );
}
