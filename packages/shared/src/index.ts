import { z } from "zod";

// ---------- Money (stored everywhere as integer paise) ----------
export const toPaise = (rupees: number): number => Math.round(rupees * 100);

/** Privacy mode: the web app turns this on to hide every amount on screen. The server never does. */
let hidden = false;
export const setAmountsHidden = (v: boolean) => {
  hidden = v;
};
export const amountsHidden = () => hidden;
export const HIDDEN_AMOUNT = "₹••••";
/** Hide rupee amounts inside ready-made sentences, such as insights written by the server. */
export const maskText = (text: string) => (hidden ? text.replace(/[-−]?₹\s?\d+(,\d+)*(\.\d+)?(k|L|Cr)?/g, HIDDEN_AMOUNT) : text);

export function formatINR(paise: number): string {
  if (hidden) return HIDDEN_AMOUNT;
  const sign = paise < 0 ? "-" : "";
  const rupees = Math.abs(paise) / 100;
  return (
    sign +
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(rupees)
  );
}

// ---------- Shared input rules ----------
/** The largest amount accepted anywhere: ₹100 crore, in paise. */
export const MAX_PAISE = 100_000_000_000;
export const TOO_BIG = "That's above the ₹100 crore limit";
/** Whole paise, either sign. */
const paiseValue = () => z.number().int().min(-MAX_PAISE, TOO_BIG).max(MAX_PAISE, TOO_BIG);
const money = (message: string) => z.number().int().positive(message).max(MAX_PAISE, TOO_BIG);
const moneyOrZero = () => z.number().int().min(0).max(MAX_PAISE, TOO_BIG);

/** True only for dates that exist: "2026-02-31" and "2026-13-01" are rejected. */
export function isRealDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
export const isRealMonth = (s: string): boolean => /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
export const ymd = z.string().refine(isRealDate, "Use a real date like 2026-12-31");
export const ym = z.string().refine(isRealMonth, "Use a month like 2026-12");

// ---------- Auth ----------
export const registerSchema = z.object({
  email: z.string().email().max(200),
  password: z.string().min(8, "Use at least 8 characters").max(200),
  name: z.string().trim().min(1).max(100).optional(),
});
export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});
const newPassword = z.string().min(8, "Use at least 8 characters").max(200);
export const passwordChangeSchema = z.object({ currentPassword: z.string().min(1, "Enter your current password"), newPassword });
export const recoveryCodeSchema = z.object({ password: z.string().min(1, "Enter your password") });
/** Forgotten password: the recovery code the person saved earlier stands in for the old password. */
export const passwordResetSchema = z.object({ email: z.string().email(), code: z.string().min(1, "Enter your recovery code").max(60), newPassword });
/** Ask for a password-reset code by email. (Verifying the signed-in account's email needs no body.) */
export const otpRequestSchema = z.object({ email: z.string().email() });
const otpCode = z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code");
export const otpResetSchema = z.object({ email: z.string().email(), code: otpCode, newPassword });
export const otpVerifySchema = z.object({ code: otpCode });
export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

// ---------- Accounts ----------
export const ACCOUNT_TYPES = ["BANK", "CREDIT_CARD", "CASH", "WALLET", "INVESTMENT"] as const;
export const ACCOUNT_TYPE_LABELS: Record<(typeof ACCOUNT_TYPES)[number], string> = {
  BANK: "Bank", CREDIT_CARD: "Credit card", CASH: "Cash", WALLET: "Wallet", INVESTMENT: "Investment",
};
export const accountSchema = z.object({
  name: z.string().trim().min(1, "Name the account").max(100),
  type: z.enum(ACCOUNT_TYPES),
  currency: z.string().length(3).default("INR"),
  openingBalancePaise: paiseValue().default(0),
});
export type AccountInput = z.infer<typeof accountSchema>;

// ---------- Transactions ----------
export const transactionInputSchema = z.object({
  accountId: z.string().min(1),
  date: ymd,
  description: z.string().trim().min(1).max(300),
  amountPaise: paiseValue(), // negative = money out
  categoryId: z.string().nullable().optional(),
});
export type TransactionInput = z.infer<typeof transactionInputSchema>;

export const transactionPatchSchema = z.object({
  categoryId: z.string().nullable().optional(),
  description: z.string().min(1).max(300).optional(),
  needsReview: z.boolean().optional(),
});

// ---------- CSV import ----------
export const DATE_FORMATS = ["DD/MM/YYYY", "DD-MM-YYYY", "YYYY-MM-DD", "MM/DD/YYYY", "DD-Mon-YYYY"] as const;
export const columnMappingSchema = z
  .object({
    date: z.string().min(1),
    description: z.string().min(1),
    amount: z.string().optional(), // single signed column
    debit: z.string().optional(), // or separate debit/credit columns
    credit: z.string().optional(),
    dateFormat: z.enum(DATE_FORMATS).default("DD/MM/YYYY"),
  })
  .refine((m) => m.amount || m.debit || m.credit, {
    message: "Map an amount column, or debit/credit columns",
  });
export type ColumnMapping = z.infer<typeof columnMappingSchema>;

export const importPreviewSchema = z.object({
  accountId: z.string().min(1),
  csv: z.string().min(1).max(5_000_000),
  mapping: columnMappingSchema,
});
export const importCommitSchema = importPreviewSchema.extend({
  bankName: z.string().max(100).optional(), // saves the mapping as a template
});
export type ImportPreviewInput = z.infer<typeof importPreviewSchema>;

export interface ImportPreviewRow {
  date: string;
  description: string;
  amountPaise: number;
  duplicate: boolean;
  suggestedCategoryId: string | null;
}
export interface ImportPreview {
  headers: string[];
  rows: ImportPreviewRow[];
  total: number;
  duplicates: number;
  errors: string[];
}

// ---------- Budgets ----------
export const budgetUpsertSchema = z.object({
  categoryId: z.string().min(1),
  month: ym,
  limitPaise: moneyOrZero(),
});

// ---------- API shapes ----------
export interface Category {
  id: string;
  name: string;
  icon: string;
  isIncome: boolean;
  color: string | null;
  hidden: boolean;
  isCustom: boolean;
}
export interface Account {
  id: string;
  name: string;
  type: (typeof ACCOUNT_TYPES)[number];
  currency: string;
  openingBalancePaise: number;
  lastTransactionDate: string | null;
}
export interface Transaction {
  id: string;
  accountId: string;
  date: string;
  description: string;
  merchant: string;
  amountPaise: number;
  categoryId: string | null;
  needsReview: boolean;
  method: PaymentMethod | null;
  tags: string[];
  note: string | null;
  occurredAt: string | null;
  recurringId: string | null;
  /** The loan, goal or subscription this money came from. */
  sourceType?: "LOAN" | "GOAL" | "SUBSCRIPTION" | null;
  sourceId?: string | null;
  /** How the category was chosen: RULE, MEMORY, KEYWORD (a guess to confirm) or MANUAL. */
  categorySource: "RULE" | "MEMORY" | "KEYWORD" | "MANUAL" | null;
  /** Percent confidence for an automatic category. */
  confidence: number | null;
}
export interface SubscriptionCandidate {
  merchant: string;
  cadence: "WEEKLY" | "MONTHLY" | "YEARLY";
  amountPaise: number;
  lastDate: string;
  nextDate: string;
  occurrences: number;
  priceChanged: boolean;
  previousAmountPaise: number | null;
  monthlyCostPaise: number;
  annualCostPaise: number;
}
export interface BudgetRow {
  categoryId: string;
  month: string;
  limitPaise: number;
  spentPaise: number;
}
// ---------- Rules ----------
export const ruleInputSchema = z.object({
  match: z.string().trim().min(2, "Use at least 2 characters").max(80),
  categoryId: z.string().min(1),
  priority: z.number().int().min(0).max(100).optional(),
});
export type RuleInput = z.infer<typeof ruleInputSchema>;
export interface Rule {
  id: string;
  match: string;
  categoryId: string;
  priority: number;
}

// ---------- Investments ----------
export const ASSET_CLASSES = ["EQUITY", "MUTUAL_FUND", "FIXED_INCOME", "GOLD", "CRYPTO", "OTHER"] as const;
export type AssetClass = (typeof ASSET_CLASSES)[number];
export const ASSET_CLASS_LABELS: Record<AssetClass, string> = {
  EQUITY: "Stocks",
  MUTUAL_FUND: "Mutual funds",
  FIXED_INCOME: "FDs & bonds",
  GOLD: "Gold",
  CRYPTO: "Crypto",
  OTHER: "Other",
};
export const holdingInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  assetClass: z.enum(ASSET_CLASSES),
  quantity: z.number().positive().nullable().optional(),
  investedPaise: moneyOrZero(),
  currentValuePaise: moneyOrZero(),
});
export type HoldingInput = z.infer<typeof holdingInputSchema>;
export const holdingPatchSchema = holdingInputSchema.partial();
export interface Holding {
  id: string;
  name: string;
  assetClass: AssetClass;
  quantity: number | null;
  investedPaise: number;
  currentValuePaise: number;
  valueUpdatedAt: string;
}
export interface AllocationSlice {
  assetClass: AssetClass;
  valuePaise: number;
  pct: number;
}
export interface InvestmentSummary {
  investedPaise: number;
  currentValuePaise: number;
  gainPaise: number;
  gainPct: number | null;
  allocation: AllocationSlice[];
}
export interface NetWorthSummary {
  netWorthPaise: number;
  assetsPaise: number;
  liabilitiesPaise: number;
  investmentsPaise: number;
  /** Still to repay on loans. Already included in liabilitiesPaise. */
  loansPaise?: number;
  accounts: { id: string; name: string; type: string; balancePaise: number }[];
  /** Month-end total of account balances only. Holdings have no price history. */
  history: { month: string; balancePaise: number }[];
  accountChangePaise: number | null;
}
export interface User {
  id: string;
  email: string;
  name: string | null;
}

export interface DefaultCategory { name: string; icon: string; isIncome?: boolean }
/** The original 16 keep their names so existing data is untouched; the rest cover the everyday spending in the product brief. */
export const DEFAULT_CATEGORIES: DefaultCategory[] = [
  { name: "Salary", icon: "briefcase", isIncome: true },
  { name: "Freelance Income", icon: "laptop", isIncome: true },
  { name: "Pocket Money", icon: "wallet", isIncome: true },
  { name: "Refunds", icon: "undo-2", isIncome: true },
  { name: "Other Income", icon: "hand-coins", isIncome: true },
  { name: "Groceries", icon: "shopping-basket" },
  { name: "Food & Dining", icon: "utensils-crossed" },
  { name: "Food Delivery", icon: "bike" },
  { name: "Chai & Snacks", icon: "coffee" },
  { name: "Transport", icon: "bus" },
  { name: "Fuel", icon: "fuel" },
  { name: "Rent & Housing", icon: "house" },
  { name: "Utilities & Bills", icon: "zap" },
  { name: "Internet & Recharge", icon: "wifi" },
  { name: "Subscriptions", icon: "repeat" },
  { name: "Shopping", icon: "shopping-bag" },
  { name: "Clothing", icon: "shirt" },
  { name: "Gadgets", icon: "smartphone" },
  { name: "Entertainment", icon: "clapperboard" },
  { name: "Gaming", icon: "gamepad-2" },
  { name: "Gym & Fitness", icon: "dumbbell" },
  { name: "Health", icon: "heart-pulse" },
  { name: "Education", icon: "graduation-cap" },
  { name: "Travel", icon: "plane" },
  { name: "Trips with Friends", icon: "tent" },
  { name: "Party & Nightlife", icon: "party-popper" },
  { name: "Personal Care", icon: "sparkles" },
  { name: "Laundry", icon: "washing-machine" },
  { name: "Gifts", icon: "gift" },
  { name: "Family Support", icon: "hand-heart" },
  { name: "Investments", icon: "trending-up" },
  { name: "Savings", icon: "piggy-bank" },
  { name: "EMI & Loans", icon: "landmark" },
  { name: "Insurance", icon: "shield-check" },
  { name: "Transfers", icon: "arrow-left-right" },
  { name: "Other", icon: "circle-ellipsis" },
];

// ============================================================================
// Phase 1 data layer: payment methods, user-managed subscriptions, goals, IOUs,
// recurring transactions, custom categories. Money is always integer paise.
// ============================================================================

export const PAYMENT_METHODS = ["UPI", "CARD", "CASH", "BANK"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = { UPI: "UPI", CARD: "Card", CASH: "Cash", BANK: "Bank transfer" };

export const CADENCES = ["DAILY", "WEEKLY", "MONTHLY", "QUARTERLY", "HALF_YEARLY", "YEARLY"] as const;
export type CadenceValue = (typeof CADENCES)[number];
export const CADENCE_LABELS: Record<CadenceValue, string> = { DAILY: "Daily", WEEKLY: "Weekly", MONTHLY: "Monthly", QUARTERLY: "3 months", HALF_YEARLY: "6 months", YEARLY: "Yearly" };
/** Occurrences per year, used to turn any cadence into a monthly or yearly cost. */
export const CADENCE_PER_YEAR: Record<CadenceValue, number> = { DAILY: 365, WEEKLY: 52, MONTHLY: 12, QUARTERLY: 4, HALF_YEARLY: 2, YEARLY: 1 };

// ---------- Transactions (richer entry) ----------
export const TRANSACTION_TYPES = ["DEBIT", "CREDIT"] as const;
export const transactionEntrySchema = z.object({
  accountId: z.string().min(1),
  type: z.enum(TRANSACTION_TYPES),
  /** Always positive here; `type` decides the sign stored. */
  amountPaise: money("Enter an amount above zero"),
  description: z.string().trim().min(1, "Add a description").max(300),
  date: ymd,
  time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  method: z.enum(PAYMENT_METHODS).optional(),
  categoryId: z.string().nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(30)).max(10).default([]),
  note: z.string().max(500).optional(),
  /** Make this a repeating transaction: the entry is the first occurrence. */
  repeat: z.object({ cadence: z.enum(CADENCES), endDate: ymd.optional() }).optional(),
});
export type TransactionEntry = z.infer<typeof transactionEntrySchema>;

/** Signed amount the database stores for an entry. */
export function signedAmount(type: (typeof TRANSACTION_TYPES)[number], amountPaise: number): number {
  return type === "DEBIT" ? -Math.abs(amountPaise) : Math.abs(amountPaise);
}

// ---------- Categories (custom, hideable) ----------
export const categoryInputSchema = z.object({
  name: z.string().trim().min(1).max(60),
  icon: z.string().min(1).max(40),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  isIncome: z.boolean().default(false),
});
// In the "patch" schemas, fields that have a default are redeclared without it: a partial update must
// only change what was sent, never reset the rest to defaults.
export const categoryPatchSchema = categoryInputSchema.partial().extend({ isIncome: z.boolean().optional(), hidden: z.boolean().optional() });

// ---------- Subscriptions (user-managed) ----------
export const SUBSCRIPTION_STATUSES = ["ACTIVE", "PAUSED", "CANCELLED"] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];
export const subscriptionInputSchema = z.object({
  name: z.string().trim().min(1, "Name the subscription").max(80),
  amountPaise: money("Enter an amount above zero"),
  cadence: z.enum(CADENCES),
  nextDate: ymd,
  method: z.enum(PAYMENT_METHODS).optional(),
  categoryId: z.string().nullable().optional(),
  /** Days before the due date to remind. 0 = on the day, omit for no reminder. */
  reminderDays: z.number().int().min(0).max(30).optional(),
  status: z.enum(SUBSCRIPTION_STATUSES).default("ACTIVE"),
  notes: z.string().max(500).optional(),
  /** Catalog key for the bundled logo, e.g. "netflix". */
  logoKey: z.string().max(40).optional(),
  /** Domain for the logo-API fallback, e.g. "netflix.com". */
  domain: z.string().max(100).optional(),
  /** Account the charges are recorded in. Null: don't record them. */
  accountId: z.string().nullable().optional(),
});
export const subscriptionPatchSchema = subscriptionInputSchema.partial().extend({ status: z.enum(SUBSCRIPTION_STATUSES).optional() });
export type SubscriptionInput = z.infer<typeof subscriptionInputSchema>;

// ---------- Recurring transactions ----------
export const recurringInputSchema = z.object({
  accountId: z.string().min(1),
  description: z.string().trim().min(1).max(300),
  type: z.enum(TRANSACTION_TYPES),
  amountPaise: money("Enter an amount above zero"),
  cadence: z.enum(CADENCES),
  nextDate: ymd,
  endDate: ymd.optional(),
  method: z.enum(PAYMENT_METHODS).optional(),
  categoryId: z.string().nullable().optional(),
});
export type RecurringInput = z.infer<typeof recurringInputSchema>;

// ---------- Savings goals ----------
export const goalInputSchema = z.object({
  name: z.string().trim().min(1, "Name the goal").max(80),
  icon: z.string().min(1).max(40).default("target"),
  targetPaise: money("Enter a target above zero"),
  savedPaise: moneyOrZero().default(0),
  deadline: ymd.optional(),
});
export const goalPatchSchema = goalInputSchema.partial().extend({ icon: z.string().min(1).max(40).optional(), savedPaise: moneyOrZero().optional() });
export type GoalInput = z.infer<typeof goalInputSchema>;

// ---------- IOUs (lending and borrowing) ----------
export const IOU_DIRECTIONS = ["OWED_TO_ME", "I_OWE"] as const;
export const iouInputSchema = z.object({
  counterparty: z.string().trim().min(1, "Who is this with?").max(80),
  direction: z.enum(IOU_DIRECTIONS),
  amountPaise: money("Enter an amount"),
  settledPaise: moneyOrZero().default(0),
  note: z.string().max(300).optional(),
  dueDate: ymd.optional(),
});
export const iouPatchSchema = iouInputSchema.partial().extend({ settledPaise: moneyOrZero().optional() });
export type IouInput = z.infer<typeof iouInputSchema>;

// ---------- API shapes ----------
export interface ManagedSubscription extends Omit<SubscriptionInput, "nextDate"> {
  id: string;
  nextDate: string;
  source: "DETECTED" | "MANUAL";
  previousAmountPaise: number | null;
}
export interface Goal extends Omit<GoalInput, "deadline"> {
  id: string;
  deadline: string | null;
  achievedAt: string | null;
}
export interface Iou extends Omit<IouInput, "dueDate"> {
  id: string;
  dueDate: string | null;
  settledAt: string | null;
}

// ============================================================================
// Phase 2: subscription catalog and cost maths
// ============================================================================

export const SERVICE_GROUPS = ["video", "music", "telecom", "food", "ai", "cloud", "productivity", "learning", "gaming", "fitness"] as const;
export type ServiceGroup = (typeof SERVICE_GROUPS)[number];
export const SERVICE_GROUP_LABELS: Record<ServiceGroup, string> = {
  video: "video streaming", music: "music streaming", telecom: "mobile and broadband", food: "food delivery memberships", ai: "AI assistants",
  cloud: "cloud storage", productivity: "productivity apps", learning: "learning apps", gaming: "gaming passes", fitness: "fitness memberships",
};

export interface ServiceEntry {
  key: string;
  name: string;
  /** Used for the logo-API fallback when no bundled logo exists. */
  domain: string;
  group: ServiceGroup;
  /** Extra words that should find this service in search and in statement merchant text. */
  aliases?: string[];
}

export const SERVICE_CATALOG: ServiceEntry[] = [
  { key: "netflix", name: "Netflix", domain: "netflix.com", group: "video" },
  { key: "primevideo", name: "Amazon Prime", domain: "primevideo.com", group: "video", aliases: ["prime video", "amazon prime", "prime"] },
  { key: "hotstar", name: "JioHotstar", domain: "hotstar.com", group: "video", aliases: ["disney hotstar", "disney+ hotstar", "hotstar"] },
  { key: "youtube", name: "YouTube Premium", domain: "youtube.com", group: "video", aliases: ["youtube", "google youtube"] },
  { key: "sonyliv", name: "SonyLIV", domain: "sonyliv.com", group: "video", aliases: ["sony liv"] },
  { key: "zee5", name: "ZEE5", domain: "zee5.com", group: "video" },
  { key: "appletv", name: "Apple TV+", domain: "tv.apple.com", group: "video", aliases: ["apple tv"] },
  { key: "spotify", name: "Spotify", domain: "spotify.com", group: "music", aliases: ["spotify india"] },
  { key: "applemusic", name: "Apple Music", domain: "music.apple.com", group: "music" },
  { key: "youtubemusic", name: "YouTube Music", domain: "music.youtube.com", group: "music" },
  { key: "jiosaavn", name: "JioSaavn", domain: "jiosaavn.com", group: "music", aliases: ["saavn"] },
  { key: "jio", name: "Jio", domain: "jio.com", group: "telecom", aliases: ["jio recharge", "reliance jio"] },
  { key: "airtel", name: "Airtel", domain: "airtel.in", group: "telecom", aliases: ["bharti airtel", "airtel xstream"] },
  { key: "vi", name: "Vi (Vodafone Idea)", domain: "myvi.in", group: "telecom", aliases: ["vodafone", "vodafone idea"] },
  { key: "zomato", name: "Zomato Gold", domain: "zomato.com", group: "food", aliases: ["zomato"] },
  { key: "swiggy", name: "Swiggy One", domain: "swiggy.com", group: "food", aliases: ["swiggy"] },
  { key: "chatgpt", name: "ChatGPT", domain: "chatgpt.com", group: "ai", aliases: ["openai"] },
  { key: "claude", name: "Claude", domain: "claude.ai", group: "ai", aliases: ["anthropic"] },
  { key: "icloud", name: "iCloud+", domain: "icloud.com", group: "cloud", aliases: ["apple icloud"] },
  { key: "googleone", name: "Google One", domain: "one.google.com", group: "cloud", aliases: ["google storage"] },
  { key: "dropbox", name: "Dropbox", domain: "dropbox.com", group: "cloud" },
  { key: "notion", name: "Notion", domain: "notion.so", group: "productivity" },
  { key: "microsoft365", name: "Microsoft 365", domain: "microsoft.com", group: "productivity", aliases: ["office 365", "microsoft"] },
  { key: "adobe", name: "Adobe Creative Cloud", domain: "adobe.com", group: "productivity", aliases: ["adobe"] },
  { key: "canva", name: "Canva", domain: "canva.com", group: "productivity" },
  { key: "linkedin", name: "LinkedIn Premium", domain: "linkedin.com", group: "productivity", aliases: ["linkedin"] },
  { key: "duolingo", name: "Duolingo", domain: "duolingo.com", group: "learning" },
  { key: "xbox", name: "Xbox Game Pass", domain: "xbox.com", group: "gaming", aliases: ["game pass"] },
  { key: "playstation", name: "PlayStation Plus", domain: "playstation.com", group: "gaming", aliases: ["ps plus"] },
  { key: "cultfit", name: "Cult.fit", domain: "cult.fit", group: "fitness", aliases: ["cult fit", "cultfit"] },
];

/** Find a catalog service from free text such as a statement merchant ("UPI/NETFLIX COM"). */
export function matchService(text: string): ServiceEntry | undefined {
  const t = text.toLowerCase();
  return SERVICE_CATALOG.find((s) => [s.name, s.key, ...(s.aliases ?? [])].some((w) => t.includes(w.toLowerCase())));
}

/** Cost of one subscription expressed per month and per year, in whole paise. */
export function subscriptionCosts(amountPaise: number, cadence: CadenceValue): { monthlyPaise: number; annualPaise: number } {
  const annualPaise = amountPaise * CADENCE_PER_YEAR[cadence];
  return { annualPaise, monthlyPaise: Math.round(annualPaise / 12) };
}

/** A subscription as the overview shows it: either one you track, or one detected in your statements. */
export interface SubscriptionItem {
  accountId?: string | null;
  /** null for a detected subscription you have not tracked yet. */
  id: string | null;
  name: string;
  amountPaise: number;
  cadence: CadenceValue;
  nextDate: string;
  status: SubscriptionStatus;
  source: "MANUAL" | "DETECTED";
  method: PaymentMethod | null;
  categoryId: string | null;
  reminderDays: number | null;
  notes: string | null;
  logoKey: string | null;
  domain: string | null;
  monthlyCostPaise: number;
  annualCostPaise: number;
  /** Whole days from today to nextDate. Negative = overdue. */
  daysUntil: number;
  priceChanged: boolean;
  previousAmountPaise: number | null;
}

export interface CancelSuggestion {
  kind: "overlap" | "price-hike" | "not-seen";
  title: string;
  detail: string;
  /** Names of the subscriptions the suggestion is about. */
  names: string[];
  /** What you would save per year by acting on it. */
  savesAnnualPaise: number;
}

export interface SubscriptionOverview {
  today: string;
  items: SubscriptionItem[];
  totals: { activeCount: number; pausedCount: number; monthlyPaise: number; annualPaise: number };
  suggestions: CancelSuggestion[];
}

// ============================================================================
// Phase 3: transactions
// ============================================================================

/** Edit any part of a transaction. `type` and `amountPaise` are positive amounts plus a direction; send both to flip the sign. */
export const transactionEditSchema = z.object({
  accountId: z.string().min(1).optional(),
  type: z.enum(TRANSACTION_TYPES).optional(),
  amountPaise: money("Enter an amount above zero").optional(),
  description: z.string().trim().min(1).max(300).optional(),
  date: ymd.optional(),
  time: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  method: z.enum(PAYMENT_METHODS).nullable().optional(),
  categoryId: z.string().nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(30)).max(10).optional(),
  note: z.string().max(500).nullable().optional(),
  needsReview: z.boolean().optional(),
});
export type TransactionEdit = z.infer<typeof transactionEditSchema>;

export const TRANSACTION_SORTS = ["date_desc", "date_asc", "spend_desc", "income_desc"] as const;
export const TRANSACTION_SORT_LABELS: Record<(typeof TRANSACTION_SORTS)[number], string> = {
  date_desc: "Newest first", date_asc: "Oldest first", spend_desc: "Biggest spend", income_desc: "Biggest income",
};

export interface TransactionPage {
  items: Transaction[];
  /** Offset for the next page, or null when there is no more. */
  nextCursor: number | null;
  total: number;
  /** Totals over everything the filters match, not just the loaded pages. */
  totals: { inPaise: number; outPaise: number };
}

export interface CategorySuggestion {
  categoryId: string | null;
  source: "RULE" | "MEMORY" | "KEYWORD" | null;
  /** Percent, 0-100. */
  confidence: number;
}

/** Body for putting back a deleted transaction (the undo in the toast). */
export const transactionRestoreSchema = z.object({
  id: z.string().min(1),
  accountId: z.string().min(1),
  date: ymd,
  description: z.string().min(1).max(300),
  merchant: z.string().min(1).max(300),
  amountPaise: paiseValue(),
  categoryId: z.string().nullable(),
  needsReview: z.boolean(),
  dedupeHash: z.string().min(1),
  method: z.enum(PAYMENT_METHODS).nullable(),
  tags: z.array(z.string()).max(10),
  note: z.string().nullable(),
  occurredAt: z.string().nullable(),
  recurringId: z.string().nullable(),
  sourceType: z.enum(["LOAN", "GOAL", "SUBSCRIPTION"]).nullable().optional(),
  sourceId: z.string().nullable().optional(),
  categorySource: z.enum(["RULE", "MEMORY", "KEYWORD", "MANUAL"]).nullable(),
  confidence: z.number().int().nullable(),
});

export interface RecurringTransaction {
  id: string;
  accountId: string;
  description: string;
  amountPaise: number;
  cadence: CadenceValue;
  nextDate: string;
  endDate: string | null;
  method: PaymentMethod | null;
  categoryId: string | null;
  active: boolean;
}

// ============================================================================
// Phase 4: analytics and insights. Everything is computed from aggregates of your own data.
// Money moved between your own accounts (category "Transfers") is neither income nor spending.
// ============================================================================

export interface CategorySlice {
  /** null = no category yet. */
  categoryId: string | null;
  name: string;
  amountPaise: number;
  /** Share of this month's spending, 0-100. */
  pct: number;
}
export interface MonthPoint { month: string; incomePaise: number; expensePaise: number }
export interface MerchantTotal { name: string; amountPaise: number; count: number }
export interface BiggestExpense { id: string; description: string; date: string; amountPaise: number; categoryId: string | null }

export interface AnalyticsSummary {
  month: string;
  /** Bank and cash balance across accounts, including opening balances. */
  balancePaise: number;
  incomePaise: number;
  expensePaise: number;
  savedPaise: number;
  /** Percent of income spent / kept. null when there is no income this month. savedPct is negative when you spent more than you earned. */
  spentPct: number | null;
  savedPct: number | null;
  byCategory: CategorySlice[];
  /** Six months ending with `month`, oldest first. */
  trend: MonthPoint[];
  topMerchants: MerchantTotal[];
  dailyAveragePaise: number;
  daysCounted: number;
  biggest: BiggestExpense | null;
  previousExpensePaise: number | null;
  /** Category ids ordered by all-time spending, so a category keeps the same chart color month to month. */
  colorOrder: string[];
}

export type InsightKind = "budget" | "unusual" | "duplicate" | "price-hike" | "upcoming" | "tip";
export type InsightSeverity = "critical" | "warning" | "info" | "good";
export interface Insight {
  id: string;
  kind: InsightKind;
  severity: InsightSeverity;
  title: string;
  detail: string;
  /** Where in the app to act on it. */
  link?: string;
}
export interface PeriodSummary { from: string; to: string; expensePaise: number; previousExpensePaise: number; text: string }
export interface InsightReport { today: string; insights: Insight[]; week: PeriodSummary; month: PeriodSummary }

// ============================================================================
// Phase 5: goals, emergency fund, no-spend challenges, splits and IOUs
// ============================================================================

export const GOAL_KINDS = ["SAVINGS", "EMERGENCY"] as const;
export type GoalKind = (typeof GOAL_KINDS)[number];

export const goalCreateSchema = goalInputSchema.extend({
  targetPaise: money("Enter a target above zero"),
  savedPaise: moneyOrZero().default(0),
  kind: z.enum(GOAL_KINDS).default("SAVINGS"),
  /** Emergency fund only: how many months of essential spending it should cover. */
  coverMonths: z.number().int().min(1).max(36).optional(),
});
export const goalUpdateSchema = z.object({
  name: z.string().trim().min(1, "Name the goal").max(80).optional(),
  icon: z.string().min(1).max(40).optional(),
  targetPaise: money("Enter a target above zero").optional(),
  deadline: ymd.nullable().optional(),
  coverMonths: z.number().int().min(1).max(36).optional(),
});
/** Positive adds money to a goal, negative takes it out. */
export const contributionSchema = z.object({ amountPaise: paiseValue().refine((n) => n !== 0, "Enter an amount"), date: ymd.optional(), accountId: z.string().nullable().optional() });

export interface GoalView {
  id: string;
  kind: GoalKind;
  name: string;
  icon: string;
  targetPaise: number;
  savedPaise: number;
  deadline: string | null;
  coverMonths: number | null;
  /** 0-100 */
  pct: number;
  remainingPaise: number;
  /** What to put aside each month to arrive on time (or within a year if there is no deadline). 0 once reached. */
  suggestedMonthlyPaise: number;
  /** Your actual average over the last 90 days of contributions, or null if there are none. */
  pacePaise: number | null;
  /** When you'd get there at that pace. */
  projectedDate: string | null;
  status: "reached" | "on-track" | "behind" | "overdue" | "open";
}
export interface EmergencyInfo {
  /** Typical monthly spend on essentials, from your last three full months. 0 if there is no history. */
  essentialMonthlyPaise: number;
  /** Months of essentials the fund covers right now, one decimal. null without history or a fund. */
  monthsCovered: number | null;
}
export interface GoalOverview { goals: GoalView[]; emergency: EmergencyInfo }

export const challengeInputSchema = z.object({ days: z.number().int().min(3).max(90), startDate: ymd.optional() });
export type DayState = "clean" | "spent" | "future";
export interface ChallengeView { id: string; startDate: string; endDate: string; days: { date: string; state: DayState }[]; cleanDays: number; spentDays: number; finished: boolean }
export interface StreakView {
  /** No-spend days in a row ending today. */
  current: number;
  best: number;
  /** No-spend days among the last 30. */
  last30: number;
  /** Date of your most recent transaction; days after it only count as "no spend" because nothing is recorded. */
  lastEntry: string | null;
}
export interface ChallengeOverview { streak: StreakView; challenge: ChallengeView | null }

export const settleSchema = z.object({ amountPaise: z.number().int().positive().optional() });
export const splitInputSchema = z
  .object({
    description: z.string().trim().min(1, "What was it for?").max(120),
    totalPaise: money("Enter the total"),
    /** Everyone else who shared it (not you). */
    friends: z.array(z.string().trim().min(1).max(80)).min(1, "Add at least one friend").max(20),
    /** "me", or the name of the friend who paid. */
    paidBy: z.string().min(1),
    /** Exact share per friend, same order as `friends`; your share is the rest. Leave out to split equally. */
    shares: z.array(z.number().int().min(0)).optional(),
  })
  .refine((s) => new Set(s.friends.map((f) => f.toLowerCase())).size === s.friends.length, { message: "Each friend can only be listed once", path: ["friends"] })
  .refine((s) => s.paidBy === "me" || s.friends.includes(s.paidBy), { message: "Whoever paid must be on the list", path: ["paidBy"] })
  .refine((s) => !s.shares || s.shares.length === s.friends.length, { message: "Give a share for each friend", path: ["shares"] })
  .refine((s) => !s.shares || s.shares.reduce((a, b) => a + b, 0) <= s.totalPaise, { message: "The shares add up to more than the total", path: ["shares"] });
export type SplitInput = z.infer<typeof splitInputSchema>;

export interface IouView {
  id: string;
  counterparty: string;
  direction: (typeof IOU_DIRECTIONS)[number];
  amountPaise: number;
  settledPaise: number;
  note: string | null;
  dueDate: string | null;
  settledAt: string | null;
  createdAt: string;
  fromSplit: boolean;
}
/** netPaise above zero: they owe you. Below zero: you owe them. */
export interface PersonBalance { name: string; netPaise: number; openCount: number }
export interface IouOverview { people: PersonBalance[]; items: IouView[]; owedToMePaise: number; iOwePaise: number }

export const overallBudgetSchema = z.object({ limitPaise: money("Enter a limit above zero").nullable() });
export const iouCreateSchema = iouInputSchema.refine((i) => i.settledPaise <= i.amountPaise, { message: "Paid back can't be more than the amount", path: ["settledPaise"] });
export interface OverallBudget { limitPaise: number | null }

// ============================================================================
// Loans and EMIs
// ============================================================================

/** The usual bank formula for a fixed monthly payment, in paise. */
export function monthlyEmi(principalPaise: number, annualRatePct: number, months: number): number {
  const r = annualRatePct / 1200;
  if (!r) return Math.ceil(principalPaise / months);
  const growth = (1 + r) ** months;
  return Math.round((principalPaise * r * growth) / (growth - 1));
}

export const loanInputSchema = z
  .object({
    name: z.string().trim().min(1, "Name the loan").max(80),
    principalPaise: money("Enter the loan amount"),
    annualRatePct: z.number("Enter the interest rate").min(0, "Enter the interest rate").max(60, "Check the interest rate"),
    months: z.number("Enter the number of months").int("Use whole months").min(1, "Enter the number of months").max(480, "That's more than 40 years"),
    firstPaymentDate: ymd,
    /** Your bank's exact monthly payment. Left out, it is worked out from the numbers above. */
    emiPaise: money("Enter the monthly payment").optional(),
    /** Account the loan and its payments are recorded in. Null: don't record them. */
    accountId: z.string().nullable().optional(),
    /** Record the amount borrowed as money received. */
    received: z.boolean().optional(),
  })
  .refine((l) => !l.emiPaise || l.emiPaise > Math.round((l.principalPaise * l.annualRatePct) / 1200), {
    message: "That monthly payment doesn't even cover the interest",
    path: ["emiPaise"],
  });
export type LoanInput = z.infer<typeof loanInputSchema>;

export interface LoanTerms { principalPaise: number; annualRatePct: number; months: number; firstPaymentDate: string; emiPaise: number }

export interface LoanStatus {
  /** Still to be repaid, not counting future interest. */
  outstandingPaise: number;
  paidCount: number;
  remainingCount: number;
  /** null once the loan is finished. */
  nextDate: string | null;
  nextPaymentPaise: number;
  endDate: string;
  totalInterestPaise: number;
  interestLeftPaise: number;
}

/** The same day of the month, `n` months later (31 January + 1 month is the end of February). */
function monthsAfter(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const last = new Date(Date.UTC(y!, m! + n, 0)).getUTCDate();
  return new Date(Date.UTC(y!, m! - 1 + n, Math.min(d!, last))).toISOString().slice(0, 10);
}

/** Every instalment of a loan: when it is due and how much it is. */
export function loanSchedule(loan: LoanTerms): { date: string; paymentPaise: number; interestPaise: number; balancePaise: number }[] {
  const r = loan.annualRatePct / 1200;
  const out: { date: string; paymentPaise: number; interestPaise: number; balancePaise: number }[] = [];
  let balance = loan.principalPaise;
  for (let i = 0; i < loan.months && balance > 0; i++) {
    const interest = Math.round(balance * r);
    // The last payment clears whatever is left over from rounding.
    const payment = i === loan.months - 1 ? balance + interest : Math.min(loan.emiPaise, balance + interest);
    balance += interest - payment;
    out.push({ date: monthsAfter(loan.firstPaymentDate, i), paymentPaise: payment, interestPaise: interest, balancePaise: balance });
  }
  return out;
}

/** Where a loan stands today. `paid` is the number of instalments recorded; left out, each is taken as paid on its date. */
export function loanStatus(loan: LoanTerms, today: string, paid?: number): LoanStatus {
  const all = loanSchedule(loan);
  const done = Math.min(paid ?? all.filter((p) => p.date < today).length, all.length);
  const left = all.slice(done);
  return {
    outstandingPaise: done ? all[done - 1]!.balancePaise : loan.principalPaise,
    paidCount: done,
    remainingCount: left.length,
    nextDate: left[0]?.date ?? null,
    nextPaymentPaise: left[0]?.paymentPaise ?? 0,
    endDate: all.at(-1)?.date ?? loan.firstPaymentDate,
    totalInterestPaise: all.reduce((s, p) => s + p.interestPaise, 0),
    interestLeftPaise: left.reduce((s, p) => s + p.interestPaise, 0),
  };
}
export interface LoanView extends LoanTerms, LoanStatus { id: string; name: string; accountId?: string | null }
export interface LoanOverview {
  items: LoanView[];
  totals: { outstandingPaise: number; monthlyPaise: number };
}
