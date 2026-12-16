import type { ReactNode } from "react";

export function EmptyState({ icon, title, body, action }: { icon?: ReactNode; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="card empty-state">
      {icon}
      <h3>{title}</h3>
      <p>{body}</p>
      {action}
    </div>
  );
}
