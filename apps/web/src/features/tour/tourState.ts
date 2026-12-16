// Whether the welcome tour is waiting to be shown on this device.
const KEY = "ledgerly.tour";
export const TOUR_EVENT = "kaasu:tour";

export function tourPending(): boolean {
  try {
    return localStorage.getItem(KEY) === "pending";
  } catch {
    return false;
  }
}

/** Called after creating an account, and by "Show the tour again". */
export function startTour() {
  try {
    localStorage.setItem(KEY, "pending");
  } catch {
    return;
  }
  window.dispatchEvent(new Event(TOUR_EVENT));
}

export function finishTour() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* storage unavailable: it simply shows again next time */
  }
}
