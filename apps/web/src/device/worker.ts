// The API and database run here, off the screen's thread: Android requires it for the database engine,
// and it keeps scrolling and animations smooth while data is being read.
import { getSession, handle, setSession } from "./server";

export type ToWorker = { type: "session"; session: string | undefined } | { type: "request"; id: number; url: string; method: string; body?: string };
export type FromWorker = { id: number; status: number; body: string; session: string | undefined };

const scope = self as unknown as { onmessage: (e: MessageEvent<ToWorker>) => void; postMessage: (m: FromWorker) => void };

scope.onmessage = async ({ data }) => {
  if (data.type === "session") return setSession(data.session);
  try {
    const res = await handle(data.url, { method: data.method, body: data.body });
    scope.postMessage({ id: data.id, status: res.status, body: await res.text(), session: getSession() });
  } catch (e) {
    console.error(e);
    scope.postMessage({ id: data.id, status: 500, body: JSON.stringify({ error: "Kaasu couldn't open its database. Close the app and open it again." }), session: getSession() });
  }
};
