import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { setAmountsHidden } from "@fin/shared";

const KEY = "ledgerly.privacy";
const read = () => {
  try {
    return localStorage.getItem(KEY) === "on";
  } catch {
    return false;
  }
};

const Ctx = createContext<{ hidden: boolean; toggle: () => void }>({ hidden: false, toggle: () => {} });
export const usePrivacy = () => useContext(Ctx);

/** Hide every amount on screen, for when someone is looking over your shoulder. Remembered on this device. */
export function PrivacyProvider({ children }: { children: ReactNode }) {
  const [hidden, setHidden] = useState(read);
  // Set during render so children format with the right value on this same pass.
  setAmountsHidden(hidden);

  useEffect(() => {
    document.documentElement.dataset.privacy = hidden ? "on" : "off";
    try {
      localStorage.setItem(KEY, hidden ? "on" : "off");
    } catch {
      /* not remembered, still works */
    }
  }, [hidden]);

  const toggle = useCallback(() => setHidden((h) => !h), []);
  return <Ctx.Provider value={{ hidden, toggle }}>{children}</Ctx.Provider>;
}
