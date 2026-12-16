// Entry point of the phone app: send API requests to the in-app server, then start the normal web app.
import { setTransport } from "../lib/api";
import type { FromWorker, ToWorker } from "./worker";

const SESSION = "ledgerly.device.session";
const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
const send = (message: ToWorker) => worker.postMessage(message);

const waiting = new Map<number, (r: Response) => void>();
let lastId = 0;

worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
  if (data.session) localStorage.setItem(SESSION, data.session);
  else localStorage.removeItem(SESSION);
  waiting.get(data.id)?.(new Response(data.status === 204 ? null : data.body, { status: data.status, headers: { "Content-Type": "application/json" } }));
  waiting.delete(data.id);
};

send({ type: "session", session: localStorage.getItem(SESSION) ?? undefined });

setTransport(
  (url, init = {}) =>
    new Promise<Response>((resolve) => {
      const id = ++lastId;
      waiting.set(id, resolve);
      send({ type: "request", id, url: String(url), method: init.method ?? "GET", body: init.body as string | undefined });
    }),
);

void import("../main");
