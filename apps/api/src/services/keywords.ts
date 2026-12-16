/**
 * Built-in merchant knowledge for Indian spending. This is the last resort after your own rules and
 * what Kaasu has learned from your corrections, so a hit is only ever a *suggestion* to confirm.
 *
 * `weak` words are common English that can mislead ("gas", "bar", "rent"), so they score lower.
 * `side` limits a word to money in or money out (a "salary" debit is not income).
 */
export interface KeywordRule {
  category: string;
  words: string[];
  weak?: string[];
  side?: "credit" | "debit";
}

export const KEYWORD_RULES: KeywordRule[] = [
  { category: "Food Delivery", words: ["swiggy", "zomato", "eatsure", "box8", "faasos", "dominos", "pizza hut", "kfc", "mcdonalds", "burger king", "behrouz"], side: "debit" },
  { category: "Groceries", words: ["bigbasket", "blinkit", "zepto", "dmart", "instamart", "grofers", "jiomart", "reliance fresh", "more retail", "nature basket", "spencers"], weak: ["grocery", "supermarket", "kirana"], side: "debit" },
  { category: "Chai & Snacks", words: ["chaayos", "tea post", "chai point", "starbucks", "cafe coffee day", "third wave", "blue tokai"], weak: ["chai", "tea", "snacks", "bakery", "juice"], side: "debit" },
  { category: "Transport", words: ["uber", "rapido", "redbus", "namma yatri", "blu smart", "metro rail", "dmrc", "bmtc", "fastag"], weak: ["ola", "cab", "auto", "metro", "bus"], side: "debit" },
  { category: "Fuel", words: ["hpcl", "bpcl", "iocl", "indian oil", "bharat petroleum", "hindustan petroleum", "shell", "reliance petrol", "nayara"], weak: ["petrol", "diesel", "fuel", "cng"], side: "debit" },
  { category: "Utilities & Bills", words: ["bescom", "tneb", "msedcl", "tata power", "adani electricity", "mahanagar gas", "indraprastha gas", "indane", "bharat gas", "hp gas", "water board"], weak: ["electricity", "water bill", "gas bill", "bill payment"], side: "debit" },
  { category: "Internet & Recharge", words: ["airtel", "jio", "vodafone", "bsnl", "act fibernet", "hathway", "tata play", "dish tv", "excitel"], weak: ["recharge", "broadband", "wifi", "postpaid", "prepaid"], side: "debit" },
  { category: "Subscriptions", words: ["netflix", "spotify", "hotstar", "prime video", "youtube premium", "icloud", "chatgpt", "openai", "notion", "sonyliv", "zee5", "apple music", "google one", "microsoft 365", "canva", "linkedin premium", "duolingo", "audible"], side: "debit" },
  { category: "Clothing", words: ["myntra", "ajio", "zara", "uniqlo", "h&m", "lifestyle", "max fashion", "pantaloons", "westside", "trends"], side: "debit" },
  { category: "Gadgets", words: ["croma", "vijay sales", "apple store", "oneplus", "samsung", "reliance digital", "imagine store", "boat lifestyle"], side: "debit" },
  { category: "Shopping", words: ["amazon", "flipkart", "meesho", "snapdeal", "tata cliq", "ikea", "decathlon"], side: "debit" },
  { category: "Entertainment", words: ["bookmyshow", "pvr", "inox", "cinepolis", "paytm insider"], weak: ["movie", "cinema"], side: "debit" },
  { category: "Gaming", words: ["steam", "epic games", "playstation", "xbox", "nintendo", "riot games", "garena"], side: "debit" },
  { category: "Gym & Fitness", words: ["cult fit", "cultfit", "cult.fit", "anytime fitness", "gold's gym", "healthify", "curefit"], weak: ["gym", "fitness", "yoga"], side: "debit" },
  { category: "Health", words: ["apollo", "pharmeasy", "1mg", "netmeds", "medplus", "practo", "tata 1mg", "fortis", "manipal", "lenskart"], weak: ["hospital", "clinic", "pharmacy", "medical", "doctor", "diagnostic"], side: "debit" },
  { category: "Education", words: ["udemy", "coursera", "byjus", "unacademy", "upgrad", "vedantu", "physics wallah", "skillshare"], weak: ["tuition", "school fee", "college fee", "course"], side: "debit" },
  { category: "Travel", words: ["irctc", "makemytrip", "goibibo", "cleartrip", "indigo", "air india", "vistara", "akasa", "ixigo", "oyo", "airbnb", "booking.com", "agoda"], weak: ["flight", "hotel", "railway"], side: "debit" },
  { category: "Party & Nightlife", words: ["brewery", "taproom", "social offline", "hard rock cafe"], weak: ["pub", "bar", "club", "lounge", "nightclub"], side: "debit" },
  { category: "Personal Care", words: ["nykaa", "urban company", "lakme salon", "jawed habib", "naturals salon", "bodycraft"], weak: ["salon", "barber", "spa", "grooming", "haircut"], side: "debit" },
  { category: "Laundry", words: ["laundry", "dry clean", "dhobi", "urbanclap laundry"], side: "debit" },
  { category: "Gifts", words: ["archies", "igp", "ferns n petals", "fnp", "giva"], weak: ["gift", "florist"], side: "debit" },
  { category: "Insurance", words: ["lic of india", "policybazaar", "hdfc life", "icici prudential", "star health", "acko", "digit insurance", "max life", "sbi life"], weak: ["insurance", "premium"], side: "debit" },
  { category: "EMI & Loans", words: ["bajaj finserv", "bajaj finance", "home credit", "kreditbee", "moneyview", "lazypay"], weak: ["emi", "loan", "repayment"], side: "debit" },
  { category: "Investments", words: ["zerodha", "groww", "upstox", "kuvera", "coin by zerodha", "smallcase", "nps trust", "angel one"], weak: ["mutual fund", "sip", "demat"], side: "debit" },
  { category: "Rent & Housing", words: ["nobroker", "nestaway", "magicbricks", "housing.com"], weak: ["rent", "landlord", "maintenance", "society"], side: "debit" },
  { category: "Salary", words: ["salary", "payroll", "sal credit"], side: "credit" },
  { category: "Refunds", words: ["refund", "reversal", "cashback", "chargeback"], side: "credit" },
  { category: "Freelance Income", words: ["freelance", "consulting fee", "invoice"], side: "credit" },
];

const norm = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9&.+' ]+/g, " ").replace(/\s+/g, " ").trim()} `;

export interface KeywordHit {
  category: string;
  word: string;
  /** 0-1. Brand names score higher than common words. */
  confidence: number;
}

/** Best keyword match for a description, or null. Longer words beat shorter ones, brands beat common words. */
export function matchKeyword(text: string, amountPaise?: number): KeywordHit | null {
  const hay = norm(text);
  const credit = amountPaise !== undefined ? amountPaise > 0 : undefined;
  let best: KeywordHit | null = null;
  const consider = (category: string, word: string, strong: boolean) => {
    const w = norm(word);
    if (!hay.includes(w)) return;
    const score = (strong ? 0.78 : 0.6) + Math.min(word.length, 12) / 400; // tie-break on length
    if (!best || score > best.confidence) best = { category, word, confidence: Math.min(score, 0.85) };
  };
  for (const rule of KEYWORD_RULES) {
    if (credit !== undefined && rule.side === "credit" && !credit) continue;
    if (credit !== undefined && rule.side === "debit" && credit && rule.category !== "Refunds") continue;
    for (const w of rule.words) consider(rule.category, w, true);
    for (const w of rule.weak ?? []) consider(rule.category, w, false);
  }
  return best;
}
