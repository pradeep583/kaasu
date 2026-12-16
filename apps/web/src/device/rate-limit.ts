// No rate limiting inside the phone app: the only caller is the person holding the phone.
export default function rateLimit() {
  return (_req: unknown, _res: unknown, next: () => void) => next();
}
