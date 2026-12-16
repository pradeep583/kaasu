// The small part of Express that the API routes use, so the same route files run inside the phone app.
type Next = (err?: unknown) => void;
export type Handler = (req: any, res: any, next: Next) => unknown;
interface Layer { method: string | null; parts: string[]; handlers: Handler[] }

export const split = (path: string) => path.split("/").filter(Boolean);

export function Router() {
  const layers: Layer[] = [];
  const add = (method: string) => (path: string, ...handlers: Handler[]) => {
    layers.push({ method, parts: split(path), handlers });
  };
  return {
    get: add("GET"),
    post: add("POST"),
    put: add("PUT"),
    patch: add("PATCH"),
    delete: add("DELETE"),
    use: (...handlers: Handler[]) => {
      layers.push({ method: null, parts: [], handlers });
    },
    /** Runs matching layers in order. `done` is called if nothing answered, or with the error. */
    handle(req: any, res: any, parts: string[], done: Next) {
      let index = 0;
      const nextLayer: Next = (err) => {
        if (err) return done(err);
        const layer = layers[index++];
        if (!layer) return done();
        let params: Record<string, string> = {};
        if (layer.method) {
          if (layer.method !== req.method || layer.parts.length !== parts.length) return nextLayer();
          for (let i = 0; i < parts.length; i++) {
            const want = layer.parts[i]!;
            if (want.startsWith(":")) params[want.slice(1)] = decodeURIComponent(parts[i]!);
            else if (want !== parts[i]) return nextLayer();
          }
          req.params = params;
        }
        let h = 0;
        const nextHandler: Next = (e) => {
          if (e) return done(e);
          const handler = layer.handlers[h++];
          if (!handler) return nextLayer();
          try {
            handler(req, res, nextHandler);
          } catch (thrown) {
            done(thrown);
          }
        };
        nextHandler();
      };
      nextLayer();
    },
  };
}

export type RouterInstance = ReturnType<typeof Router>;
export default { Router };
