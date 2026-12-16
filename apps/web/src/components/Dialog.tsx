import { useEffect, useState } from "react";
import { Popup } from "./Popup";

interface Ask {
  title: string;
  body?: string;
  yes?: string;
  danger?: boolean;
  /** One tick box, off to begin with. */
  option?: { label: string; onChange: (on: boolean) => void };
}

let show: ((a: Ask & { done: (ok: boolean) => void }) => void) | null = null;

/** The app's own "are you sure?" box, in place of the browser's. */
export const askConfirm = (ask: Ask) =>
  new Promise<boolean>((done) => (show ? show({ ...ask, done }) : done(false)));

/** Put once at the top of the app. */
export function DialogHost() {
  const [ask, setAsk] = useState<(Ask & { done: (ok: boolean) => void }) | null>(null);
  useEffect(() => {
    show = setAsk;
    return () => { show = null; };
  }, []);
  if (!ask) return null;
  const answer = (ok: boolean) => { setAsk(null); ask.done(ok); };
  return (
    <Popup title={ask.title} onClose={() => answer(false)}>
      {ask.body && <p className="pop-text">{ask.body}</p>}
      {ask.option && <label className="check"><input type="checkbox" onChange={(e) => ask.option!.onChange(e.target.checked)} /> {ask.option.label}</label>}
      <div className="pop-actions">
        <button type="button" data-autofocus onClick={() => answer(false)}>Cancel</button>
        <button type="button" className={ask.danger ? "danger" : "primary"} onClick={() => answer(true)}>{ask.yes ?? "OK"}</button>
      </div>
    </Popup>
  );
}
