const NOISE = new Set([
  "UPI", "POS", "NEFT", "IMPS", "RTGS", "ACH", "ECS", "NACH", "PAYMENT", "PAYMENTS", "PAID", "TO", "FROM",
  "BY", "TRANSFER", "TXN", "REF", "DEBIT", "CREDIT", "CARD", "PURCHASE", "ONLINE", "INR", "PVT", "LTD",
  "LIMITED", "COM", "IN", "WWW", "HTTPS", "HTTP", "MERCHANT", "BANK", "AT", "THE",
]);

/**
 * Reduce a raw bank description to a stable merchant key, e.g.
 * "UPI/402917733/NETFLIX COM/okhdfc" -> "NETFLIX", "POS 4512 SWIGGY BANGALORE" -> "SWIGGY BANGALORE".
 */
export function normalizeMerchant(description: string): string {
  const tokens = description
    .toUpperCase()
    .replace(/[^A-Z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1)
    .filter((t) => !/^\d+$/.test(t)) // pure numbers (refs, amounts)
    .filter((t) => !/^[A-Z]*\d{4,}[A-Z0-9]*$/.test(t)) // ref-like tokens
    .filter((t) => !NOISE.has(t));
  const key = tokens.slice(0, 2).join(" ");
  return key || description.toUpperCase().trim().slice(0, 30);
}
