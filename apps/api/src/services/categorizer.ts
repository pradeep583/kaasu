export interface RuleLike {
  match: string;
  categoryId: string;
  priority: number;
}

export type CategorizeSource = "rule" | "memory" | "none";

/** Rules (highest priority first) -> remembered merchant -> uncategorized. */
export function categorize(
  txn: { merchant: string; description: string },
  rules: RuleLike[],
  memory: Map<string, string>,
): { categoryId: string | null; source: CategorizeSource } {
  const hay = `${txn.merchant} ${txn.description}`.toLowerCase();
  const sorted = [...rules].sort((a, b) => b.priority - a.priority);
  for (const r of sorted) {
    if (r.match.trim() && hay.includes(r.match.trim().toLowerCase())) {
      return { categoryId: r.categoryId, source: "rule" };
    }
  }
  const remembered = memory.get(txn.merchant);
  if (remembered) return { categoryId: remembered, source: "memory" };
  return { categoryId: null, source: "none" };
}

// ---------- Suggestions with confidence ----------
import { matchKeyword } from "./keywords";

export type SuggestSource = "RULE" | "MEMORY" | "KEYWORD";
export interface Suggestion {
  categoryId: string | null;
  source: SuggestSource | null;
  /** Percent, 0-100. */
  confidence: number;
}

/**
 * Your rules and what you taught Kaasu are trusted (the row is categorized). A built-in keyword
 * match is only a guess: the category is filled in but the row still asks you to confirm it.
 * `categoryIdByName` maps this user's category names to ids.
 */
export function suggestCategory(
  txn: { merchant: string; description: string; amountPaise?: number },
  rules: RuleLike[],
  memory: Map<string, string>,
  categoryIdByName: Map<string, string>,
): Suggestion {
  const base = categorize(txn, rules, memory);
  if (base.categoryId) return { categoryId: base.categoryId, source: base.source === "rule" ? "RULE" : "MEMORY", confidence: base.source === "rule" ? 95 : 90 };
  // Same brand, different wording ("SWIGGY ORDER" taught, now "SWIGGY DINNER"): trust what you taught over built-in keywords,
  // as long as everything you taught for that brand agrees.
  const brand = txn.merchant.split(" ")[0] ?? "";
  if (brand.length >= 4) {
    const taught = new Set<string>();
    for (const [m, id] of memory) if (m.split(" ")[0] === brand) taught.add(id);
    if (taught.size === 1) return { categoryId: [...taught][0]!, source: "MEMORY", confidence: 80 };
  }
  const hit = matchKeyword(`${txn.merchant} ${txn.description}`, txn.amountPaise);
  const id = hit ? categoryIdByName.get(hit.category) : undefined;
  if (hit && id) return { categoryId: id, source: "KEYWORD", confidence: Math.round(hit.confidence * 100) };
  return { categoryId: null, source: null, confidence: 0 };
}

/** Whether a row can skip the review inbox. Only trusted sources can. */
export const needsReviewFor = (s: Suggestion) => s.source === null || s.source === "KEYWORD";
