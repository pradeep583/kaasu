// The sums behind the amount keypad: "120+45×2" means ₹210.

const OPERATOR = /[+\-*/−×÷]$/;
const plain = (s: string) => s.replace(/[₹,\s]/g, "").replace(/−/g, "-").replace(/[×x]/g, "*").replace(/÷/g, "/");

/** What an amount field adds up to, in paise. Null if it isn't a sum, or doesn't come to more than zero. */
export function calculate(input: string): number | null {
  const s = plain(input).replace(/[+\-*/.]$/, ""); // a sum you're still typing: "120+" counts as 120
  if (!/^\d+(\.\d{1,2})?([+\-*/]\d+(\.\d{1,2})?)*$/.test(s)) return null;
  const parts = s.split(/([+\-*/])/);
  // Multiply and divide first, collecting the terms that are then added together.
  const terms = [Number(parts[0])];
  for (let i = 1; i < parts.length; i += 2) {
    const op = parts[i];
    const n = Number(parts[i + 1]);
    if (op === "*") terms[terms.length - 1]! *= n;
    else if (op === "/") terms[terms.length - 1]! /= n;
    else terms.push(op === "-" ? -n : n);
  }
  const paise = Math.round(terms.reduce((a, b) => a + b, 0) * 100);
  return paise > 0 && Number.isSafeInteger(paise) ? paise : null;
}

/** True once there is something to work out, so the keypad can show the total. */
export const isSum = (input: string) => /\d[+\-*/]/.test(plain(input));

/** The field's text after pressing a key. Keys that would make nonsense do nothing. */
export function pressKey(value: string, key: string): string {
  if (key === "⌫") return value.slice(0, -1);
  if (key === "C") return "";
  if (key === "=") {
    const paise = calculate(value);
    if (paise === null) return value; // nothing sensible to show yet
    return paise % 100 ? (paise / 100).toFixed(2) : String(paise / 100);
  }
  if (key === "00") return value && !OPERATOR.test(value) ? pressKey(pressKey(value, "0"), "0") : value;
  if ("+−×÷".includes(key)) {
    if (!value) return value;
    return value.replace(OPERATOR, "").replace(/\.$/, "") + key;
  }
  const current = value.split(/[+\-*/−×÷]/).pop()!.replace(/,/g, "");
  if (key === ".") return current.includes(".") ? value : value + (current ? "." : "0.");
  if (/\.\d\d$/.test(current)) return value; // paise stop at two digits
  if (current === "0") return value.slice(0, -1) + key;
  return current.replace(".", "").length >= 10 ? value : value + key;
}
