import type { LucideIcon } from "lucide-react";
import {
  ArrowLeftRight, Baby, Bike, Book, Briefcase, Bus, Cake, Camera, Car, CircleEllipsis, Clapperboard, Coffee, Dog, Dumbbell, Fuel, Gamepad2,
  Gift, GraduationCap, HandCoins, HandHeart, Heart, HeartPulse, House, Landmark, Laptop, Music, PartyPopper, Pizza, PiggyBank, Plane, Plus,
  Repeat, ShieldCheck, Shirt, ShoppingBag, ShoppingBasket, Smartphone, Sparkles, Star, Tag, Tent, TrendingUp, Undo2, UtensilsCrossed, Wallet,
  WashingMachine, Wifi, Wrench, Zap,
} from "lucide-react";

/** Icons a category can use, by the kebab-case name stored on it. The picker in Settings offers exactly these. */
export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  briefcase: Briefcase, laptop: Laptop, wallet: Wallet, "undo-2": Undo2, "hand-coins": HandCoins, "shopping-basket": ShoppingBasket,
  "utensils-crossed": UtensilsCrossed, bike: Bike, coffee: Coffee, bus: Bus, fuel: Fuel, house: House, zap: Zap, wifi: Wifi, repeat: Repeat,
  "shopping-bag": ShoppingBag, shirt: Shirt, smartphone: Smartphone, clapperboard: Clapperboard, "gamepad-2": Gamepad2, dumbbell: Dumbbell,
  "heart-pulse": HeartPulse, "graduation-cap": GraduationCap, plane: Plane, tent: Tent, "party-popper": PartyPopper, sparkles: Sparkles,
  "washing-machine": WashingMachine, gift: Gift, "hand-heart": HandHeart, "trending-up": TrendingUp, "piggy-bank": PiggyBank, landmark: Landmark,
  "shield-check": ShieldCheck, "arrow-left-right": ArrowLeftRight, "circle-ellipsis": CircleEllipsis,
  tag: Tag, star: Star, heart: Heart, car: Car, music: Music, book: Book, pizza: Pizza, baby: Baby, dog: Dog, wrench: Wrench, camera: Camera, cake: Cake,
};

/** Palette slot (--c1..--c8) for each built-in category. Matching by name keeps older accounts, which stored an emoji as the icon, looking right. */
const HUE: Record<string, number> = {
  Salary: 2, "Freelance Income": 2, "Pocket Money": 2, Refunds: 2, "Other Income": 2, Groceries: 2, "Food & Dining": 4, "Food Delivery": 3, "Chai & Snacks": 4,
  Transport: 6, Fuel: 6, "Rent & Housing": 1, "Utilities & Bills": 4, "Internet & Recharge": 6, Subscriptions: 5, Shopping: 7, Clothing: 7, Gadgets: 1,
  Entertainment: 5, Gaming: 5, "Gym & Fitness": 2, Health: 3, Education: 1, Travel: 6, "Trips with Friends": 6, "Party & Nightlife": 7, "Personal Care": 7,
  Laundry: 6, Gifts: 7, "Family Support": 3, Investments: 2, Savings: 2, "EMI & Loans": 1, Insurance: 6, Transfers: 8, Other: 8,
};
/** Legacy lookup for accounts whose stored icon is not a known name. */
const LEGACY_ICON: Record<string, string> = {
  Salary: "briefcase", "Other Income": "hand-coins", Groceries: "shopping-basket", "Food & Dining": "utensils-crossed", Transport: "bus", "Rent & Housing": "house",
  "Utilities & Bills": "zap", Subscriptions: "repeat", Shopping: "shopping-bag", Health: "heart-pulse", Entertainment: "clapperboard", Travel: "plane",
  Education: "graduation-cap", Investments: "trending-up", Transfers: "arrow-left-right", Other: "circle-ellipsis",
};

/** Stable fallback hue for categories the user created without choosing a color. */
function hueFor(name: string): number {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 8;
  return h + 1;
}

export interface CategoryLike { name: string; icon?: string | null; color?: string | null }

export function CategoryIcon({ name, icon, color, size = 28 }: { name?: string | null; icon?: string | null; color?: string | null; size?: number }) {
  if (!name) {
    return (
      <span className="cat-tile none" style={{ width: size, height: size }} aria-hidden>
        <Plus size={Math.round(size * 0.6)} />
      </span>
    );
  }
  const Icon = (icon && CATEGORY_ICONS[icon]) || CATEGORY_ICONS[LEGACY_ICON[name] ?? ""] || CircleEllipsis;
  const tile = color ?? `var(--c${HUE[name] ?? hueFor(name)})`;
  return (
    <span className="cat-tile" style={{ width: size, height: size, ["--tile" as string]: tile }} aria-hidden>
      <Icon size={Math.round(size * 0.56)} strokeWidth={2} />
    </span>
  );
}

/** Kaasu mark: a gold coin with a square hole that doubles as the letter "a". */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label="Kaasu" className="logo-mark">
      <rect width="100" height="100" rx="22" fill="#141414" />
      <g transform="translate(49.3 50) scale(0.74)">
        <path fill="#F5B301" fillRule="evenodd" d="M21-34A40 40 0 1 0 21 34ZM-12-12v24h24v-24Z" />
        <path fill="none" stroke="#A87400" strokeWidth="3" d="M21-19A28 28 0 1 0 21 19" />
        <rect x="27" y="-40" width="15" height="80" fill="#F5B301" />
      </g>
    </svg>
  );
}
