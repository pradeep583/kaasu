import { WifiOff } from "lucide-react";

export function OfflineNote({ savedAt, onRetry }: { savedAt: string; onRetry: () => void }) {
  return (
    <div className="banner warn" role="status">
      <WifiOff size={18} aria-hidden />
      <span>Can't reach the server. Showing what was saved on {new Date(savedAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}.</span>
      <button className="link" onClick={onRetry}>Try again</button>
    </div>
  );
}
