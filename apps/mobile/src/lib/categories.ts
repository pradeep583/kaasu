import type { Feather } from "@expo/vector-icons";

type FeatherName = keyof typeof Feather.glyphMap;

/** Icon and color slot per default category, matched by name like the web app does. */
const BY_NAME: Record<string, { icon: FeatherName; hue: number }> = {
  Salary: { icon: "briefcase", hue: 1 },
  "Other Income": { icon: "plus-circle", hue: 1 },
  Groceries: { icon: "shopping-cart", hue: 1 },
  "Food & Dining": { icon: "coffee", hue: 3 },
  Transport: { icon: "truck", hue: 5 },
  "Rent & Housing": { icon: "home", hue: 0 },
  "Utilities & Bills": { icon: "zap", hue: 3 },
  Subscriptions: { icon: "repeat", hue: 4 },
  Shopping: { icon: "shopping-bag", hue: 6 },
  Health: { icon: "heart", hue: 2 },
  Entertainment: { icon: "film", hue: 4 },
  Travel: { icon: "map-pin", hue: 5 },
  Education: { icon: "book-open", hue: 0 },
  Investments: { icon: "trending-up", hue: 1 },
  Transfers: { icon: "repeat", hue: 7 },
  Other: { icon: "more-horizontal", hue: 7 },
};

export function categoryLook(name?: string | null): { icon: FeatherName; hue: number } {
  if (!name) return { icon: "plus", hue: 7 };
  const found = BY_NAME[name];
  if (found) return found;
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 8;
  return { icon: "tag", hue: h };
}
