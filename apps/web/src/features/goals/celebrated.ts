/** Which goals have already had their celebration on this device, so it plays once and never again. */
const KEY = "ledgerly.celebrated";

function read(): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export const hasCelebrated = (goalId: string) => read().includes(goalId);

export function markCelebrated(goalId: string) {
  if (hasCelebrated(goalId)) return;
  try {
    localStorage.setItem(KEY, JSON.stringify([...read(), goalId]));
  } catch {
    /* storage unavailable: it may play again next time */
  }
}
