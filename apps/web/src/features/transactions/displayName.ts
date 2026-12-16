/** Shops people pay often, written the way they write themselves. Payment apps are left out on purpose: the shop matters. */
const BRANDS = ["Zomato", "Swiggy", "Uber", "Ola", "Rapido", "Amazon", "Flipkart", "Myntra", "Netflix", "Spotify", "Hotstar", "YouTube", "BigBasket", "Blinkit", "Zepto", "DMart", "IRCTC", "Jio", "Airtel", "BookMyShow"];
const NOISE = new Set("UPI POS NEFT IMPS RTGS ACH ECS NACH TXN REF PAYMENT PAYMENTS PAID TRANSFER TO FROM BY PVT LTD LIMITED COM WWW INR CR DR CREDIT DEBIT CARD PURCHASE ONLINE ORDER".split(" "));
const KEEP_CAPITALS = new Set(["ATM", "EMI", "SIP", "PF", "LIC", "HDFC", "SBI", "ICICI", "TNEB", "BESCOM", "GST"]);

/**
 * A bank's wording made readable: "UPI/ZOMATO ORDER 88123" reads as "Zomato".
 * Anything with a small letter in it was typed by a person, and is left exactly as typed.
 */
export function displayName(description: string): string {
  if (/[a-z]/.test(description)) return description;
  const brand = BRANDS.find((b) => new RegExp(`(^|[^A-Z])${b.toUpperCase()}([^A-Z]|$)`).test(description));
  if (brand) return brand;
  const words = description
    .split(/[\s/\\*_|:-]+/)
    .filter((w) => w && !/\d/.test(w) && !w.includes("@") && !NOISE.has(w) && !/^OK(HDFC|ICICI|SBI|AXIS)/.test(w))
    .slice(0, 3)
    .map((w) => (KEEP_CAPITALS.has(w) ? w : w.charAt(0) + w.slice(1).toLowerCase()));
  return words.join(" ") || description;
}
