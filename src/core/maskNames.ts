export type NameAddressKind = "name" | "address";

export type NameAddressDetection = {
  id: string;
  kind: NameAddressKind;
  text: string;
  start: number;
  end: number;
};

export type ManualMaskRange = {
  id?: string;
  start: number;
  end: number;
};

export type AppliedMaskSegment = {
  origStart: number;
  origEnd: number;
  maskedStart: number;
  maskedEnd: number;
  kind: "text" | "name" | "address" | "private";
  id?: string;
};

export type ApplyNameAddressResult = {
  masked: string;
  segments: AppliedMaskSegment[];
};

const NAME_STOPLIST = new Set<string>([
  // Pronouns, determiners, prepositions, conjunctions, auxiliaries
  "i",
  "me",
  "my",
  "mine",
  "we",
  "us",
  "our",
  "ours",
  "you",
  "your",
  "yours",
  "he",
  "him",
  "his",
  "she",
  "her",
  "hers",
  "it",
  "its",
  "they",
  "them",
  "their",
  "this",
  "that",
  "these",
  "those",
  "a",
  "an",
  "the",
  "and",
  "or",
  "but",
  "for",
  "from",
  "with",
  "without",
  "to",
  "in",
  "on",
  "at",
  "of",
  "by",
  "as",
  "is",
  "am",
  "are",
  "was",
  "were",
  "be",
  "been",
  "being",
  "have",
  "has",
  "had",
  "do",
  "does",
  "did",
  "can",
  "could",
  "will",
  "would",
  "shall",
  "should",
  "may",
  "might",
  "must",
  // Greetings, salutations, politeness, common sentence starters
  "hi",
  "hello",
  "hey",
  "dear",
  "sir",
  "madam",
  "mam",
  "ma'am",
  "team",
  "all",
  "everyone",
  "everybody",
  "someone",
  "friend",
  "friends",
  "folks",
  "guys",
  "bhai",
  "bro",
  "boss",
  "ji",
  "please",
  "pls",
  "plz",
  "thanks",
  "thank",
  "regards",
  "warm",
  "best",
  "kind",
  "sincerely",
  "cheers",
  "yours",
  "truly",
  "faithfully",
  "advance",
  "sorry",
  "how",
  "what",
  "where",
  "when",
  "which",
  "why",
  "who",
  "whom",
  "whose",
  "urgent",
  "asap",
  "ok",
  "okay",
  "yes",
  "no",
  "not",
  "maybe",
  "sure",
  "actually",
  "basically",
  "currently",
  "just",
  "quick",
  "quickly",
  "hope",
  "hoping",
  "calling",
  "writing",
  "reaching",
  "messaging",
  "enquiring",
  "inquiring",
  "regarding",
  "following",
  "attached",
  "sending",
  "sharing",
  "asking",
  "checking",
  "wondering",
  "thinking",
  "doing",
  "going",
  "needing",
  "wanting",
  "opening",
  "launching",
  "moving",
  "kindly",
  "got",
  "sounds",
  "noted",
  "received",
  "understood",
  "agreed",
  "awesome",
  "perfect",
  "cool",
  "nice",
  "super",
  "open",
  "flexible",
  "unsure",
  "confused",
  "stuck",
  "curious",
  "grateful",
  "glad",
  "pleased",
  "delighted",
  "worried",
  "concerned",
  "afraid",
  "unable",
  "willing",
  "keen",
  "well",
  "late",
  "early",
  "solo",
  "looking",
  "need",
  "needed",
  "want",
  "wanted",
  "planning",
  "trying",
  "building",
  "making",
  "working",
  "starting",
  "running",
  "having",
  "getting",
  "interested",
  "available",
  "based",
  "here",
  "there",
  "new",
  "old",
  "good",
  "great",
  "happy",
  "excited",
  "ready",
  "able",
  "back",
  "again",
  "let",
  "let's",
  "send",
  "share",
  "tell",
  "give",
  "help",
  "check",
  "see",
  "find",
  "build",
  "make",
  "create",
  "morning",
  "afternoon",
  "evening",
  "night",
  "free",
  "fine",
  "custom",
  "modern",
  "clean",
  "simple",
  "basic",
  "premium",
  "luxury",
  "small",
  "local",
  "online",
  "digital",
  "urban",
  "budget",
  "deadline",
  "price",
  "quality",
  "design",
  "option",
  "options",
  "way",
  "time",
  "rate",
  "offer",
  "top",
  "first",
  "second",
  "third",
  "main",
  "primary",
  "full",
  "complete",
  "standard",
  "all",
  "any",
  "some",
  "more",
  "most",
  "other",
  "another",
  "each",
  "every",
  "many",
  "much",
  "few",
  "several",
  "both",
  // Roles, business types, generic nouns
  "owner",
  "founder",
  "cofounder",
  "co-founder",
  "director",
  "manager",
  "developer",
  "designer",
  "freelancer",
  "client",
  "customer",
  "student",
  "doctor",
  "architect",
  "teacher",
  "baker",
  "shopkeeper",
  "contractor",
  "management",
  "person",
  "bakery",
  "boutique",
  "studio",
  "agency",
  "company",
  "business",
  "store",
  "shop",
  "clinic",
  "salon",
  "gym",
  "fitness",
  "classes",
  "institute",
  "academy",
  "school",
  "college",
  "restaurant",
  "cafe",
  "hotel",
  "website",
  "site",
  "app",
  "page",
  "pages",
  "project",
  "office",
  "admin",
  "support",
  "sales",
  "marketing",
  "form",
  "details",
  "number",
  "info",
  "information",
  "ecommerce",
  "e-commerce",
  "portfolio",
  "landing",
  "mobile",
  "responsive",
  "static",
  "dynamic",
  "coaching",
  "tuition",
  "dental",
  "medical",
  "legal",
  "fashion",
  "clothing",
  "jewellery",
  "jewelry",
  "menu",
  "blog",
  "gallery",
  "booking",
  "bookings",
  "payment",
  "payments",
  "hosting",
  "domain",
  "domains",
  "revision",
  "revisions",
  "maintenance",
  "section",
  "sections",
  "button",
  "buttons",
  "modal",
  "modals",
  "banner",
  "banners",
  "home",
  "about",
  "service",
  "services",
  "catalog",
  "catalogue",
  "cart",
  "checkout",
  "testimonial",
  "testimonials",
  "pricing",
  "feature",
  "features",
  "product",
  "products",
  "order",
  "orders",
  "ordering",
  "delivery",
  "shipping",
  "refund",
  "refunds",
  "terms",
  "privacy",
  "policy",
  "faq",
  "faqs",
  "search",
  "filter",
  "filters",
  "login",
  "signup",
  "register",
  "profile",
  "dashboard",
  "footer",
  "header",
  "hero",
  "slider",
  "carousel",
  "video",
  "videos",
  "photo",
  "photos",
  "image",
  "images",
  "content",
  "text",
  "block",
  "blocks",
  "card",
  "cards",
  "list",
  "grid",
  "layout",
  "theme",
  "style",
  "color",
  "colors",
  "font",
  "fonts",
  "logo",
  "icon",
  "icons",
  "link",
  "links",
  "map",
  "chat",
  "call",
  "portal",
  "platform",
  "system",
  "systems",
  "software",
  "tool",
  "tools",
  "panel",
  "cms",
  "seo",
  "analytics",
  "integration",
  "integrations",
  "gateway",
  "gateways",
  "real",
  "estate",
  "food",
  "foods",
  "threads",
  "wear",
  "apparel",
  "events",
  "travel",
  "tours",
  "hospital",
  "pharmacy",
  "tech",
  "solutions",
  "technologies",
  "labs",
  "enterprises",
  "industries",
  "group",
  "hub",
  "mart",
  "traders",
  "motors",
  "builders",
  "properties",
  "consultancy",
  "consulting",
  "ventures",
  "works",
  "designs",
  "media",
  // Brands & platforms
  "google",
  "maps",
  "instagram",
  "whatsapp",
  "facebook",
  "meta",
  "youtube",
  "linkedin",
  "twitter",
  "razorpay",
  "stripe",
  "paytm",
  "phonepe",
  "gpay",
  "upi",
  "wordpress",
  "shopify",
  "wix",
  "figma",
  "canva",
  "vercel",
  "github",
  "android",
  "ios",
  "iphone",
  "windows",
  "mac",
  // Weekdays & months
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
  "mon",
  "tue",
  "tues",
  "wed",
  "thu",
  "thur",
  "thurs",
  "fri",
  "sat",
  "sun",
  "january",
  "february",
  "march",
  "april",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
  "jan",
  "feb",
  "mar",
  "apr",
  "jun",
  "jul",
  "aug",
  "sep",
  "sept",
  "oct",
  "nov",
  "dec",
  // Contractions
  "i'm",
  "i've",
  "i'll",
  "i'd",
  "we're",
  "we've",
  "we'll",
  "we'd",
  "you're",
  "you've",
  "you'll",
  "you'd",
  "they're",
  "they've",
  "it's",
  "that's",
  "there's",
  "here's",
  "what's",
  "don't",
  "can't",
  "won't",
  // Mask placeholder words
  "email",
  "phone",
  "link",
  "gstin",
  "pan",
  "ifsc",
  "account",
  "aadhaar",
  "pin",
  "name",
  "address",
  "private",
]);

const BUSINESS_OR_PROJECT_NOUNS = new Set<string>([
  "bakery",
  "boutique",
  "studio",
  "agency",
  "company",
  "business",
  "store",
  "shop",
  "clinic",
  "salon",
  "gym",
  "fitness",
  "classes",
  "institute",
  "academy",
  "school",
  "college",
  "restaurant",
  "cafe",
  "hotel",
  "website",
  "site",
  "app",
  "portal",
  "platform",
  "system",
  "systems",
  "software",
  "solutions",
  "services",
  "technologies",
  "tech",
  "labs",
  "enterprises",
  "industries",
  "group",
  "hub",
  "mart",
  "traders",
  "motors",
  "builders",
  "properties",
  "consultancy",
  "consulting",
  "ventures",
  "works",
  "designs",
  "media",
  "estate",
  "threads",
  "foods",
  "section",
  "sections",
  "button",
  "buttons",
  "page",
  "pages",
  "form",
  "gateway",
  "gateways",
  "terms",
  "menu",
  "blog",
  "gallery",
  "cart",
  "checkout",
  "catalog",
  "catalogue",
  "hospital",
  "pharmacy",
  "center",
  "centre",
  "house",
  "club",
  "foundation",
  "trust",
  "society",
]);

const LOWERCASE_NAME_CONNECTORS = new Set<string>([
  "and",
  "or",
  "but",
  "so",
  "from",
  "in",
  "on",
  "at",
  "for",
  "with",
  "to",
  "of",
  "who",
  "that",
  "which",
  "here",
  "there",
  "now",
  "calling",
  "messaging",
  "writing",
]);

const STREET_PREFIX_STOPLIST = new Set<string>([
  "the",
  "a",
  "an",
  "my",
  "our",
  "your",
  "their",
  "his",
  "her",
  "its",
  "this",
  "that",
  "these",
  "those",
  "on",
  "in",
  "at",
  "to",
  "from",
  "for",
  "of",
  "by",
  "with",
  "and",
  "or",
  "but",
  "no",
  "not",
  "near",
  "opposite",
  "behind",
  "beside",
  "visit",
  "google",
  "instagram",
  "whatsapp",
  "please",
  "thanks",
  "hi",
  "hello",
  "hey",
  "regards",
]);

const KNOWN_CITIES_AND_LOCALITY_WORDS = new Set<string>([
  "bengaluru",
  "bangalore",
  "mumbai",
  "delhi",
  "pune",
  "hyderabad",
  "chennai",
  "kolkata",
  "jaipur",
  "noida",
  "gurgaon",
  "gurugram",
  "ahmedabad",
  "surat",
  "indore",
  "lucknow",
  "chandigarh",
  "kochi",
  "nagpur",
  "bhopal",
  "patna",
  "vadodara",
  "thane",
  "faridabad",
  "ghaziabad",
  "coimbatore",
  "mysuru",
  "mysore",
  "west",
  "east",
  "north",
  "south",
  "central",
  "park",
  "garden",
  "gardens",
  "heights",
  "plaza",
  "enclave",
  "vihar",
  "layout",
  "extension",
  "extn",
  "phase",
  "chowk",
  "cross",
  "main",
  "india",
  "york",
  "koramangala",
  "whitefield",
  "jayanagar",
  "hsr",
  "btm",
  "marathahalli",
  "malleshwaram",
  "banjara",
  "gachibowli",
  "bandra",
  "andheri",
  "powai",
  "juhu",
  "dadar",
  "saket",
  "rohini",
  "dwarka",
  "velachery",
  "adyar",
]);

const INDIAN_LOCALITY_SUFFIX_REGEX =
  /(?:nagar|pur|pura|puram|abad|garh|bad|ganj|bagh|pally|palli|pet|vihar|wadi|baug|kunj)$/i;

const TITLE_REGEX = /^(?:Mr\.?|Mrs\.?|Ms\.?|Miss|Dr\.?|Shri|Smt\.?)$/;
const CAP_NAME_WORD_REGEX = /^[\p{Lu}\p{Lo}]\p{M}*[\p{L}\p{M}'’-]{1,24}$/u;
const INITIAL_WORD_REGEX = /^(?:[\p{Lu}]\p{M}*\.|(?:(?![AI]$)[\p{Lu}])\p{M}*)$/u;
const LOWER_NAME_WORD_REGEX = /^[\p{Ll}\p{Lo}]\p{M}*[\p{Ll}\p{Lo}\p{M}'’-]{1,20}$/u;

const HS = "[ \\t\\u00A0]";
const HONORIFIC_PREFIX_PATTERN = `(?:(?:Mr\\.?|Mrs\\.?|Ms\\.?|Miss|Dr\\.?|Shri|Smt\\.?)` + `${HS}+)?`;
const CAP_WORD_PATTERN =
  "(?:[\\p{Lu}\\p{Lo}]\\p{M}*[\\p{L}\\p{M}'’-]{1,24}|[\\p{Lu}]\\p{M}*\\.?(?![\\p{L}\\p{M}]))";
const LOWER_WORD_PATTERN =
  "[\\p{Ll}\\p{Lo}]\\p{M}*[\\p{Ll}\\p{Lo}\\p{M}'’-]{1,20}";
const CAP_PHRASE_PATTERN = `(${HONORIFIC_PREFIX_PATTERN}${CAP_WORD_PATTERN}(?:${HS}+${CAP_WORD_PATTERN}){0,2})`;
const CAP_OR_LOWER_PHRASE_PATTERN = `(${HONORIFIC_PREFIX_PATTERN}(?:${CAP_WORD_PATTERN}(?:${HS}+${CAP_WORD_PATTERN}){0,2}|${LOWER_WORD_PATTERN}(?:${HS}+${LOWER_WORD_PATTERN})?))`;

type NameCueRule = {
  regex: RegExp;
  allowLowercase: boolean;
};

// Name cue regexes: each captures the candidate name phrase in group 1.
const NAME_CUE_REGEXES: readonly NameCueRule[] = [
  // "Hi, I'm Priya", "hi, i'm priya", "I am Rahul Mehta"
  {
    regex: new RegExp(
      `(?<![\\p{L}\\p{N}])(?:[Ii]['’]m|[Ii]${HS}+am)${HS}+${CAP_OR_LOWER_PHRASE_PATTERN}`,
      "gu",
    ),
    allowLowercase: true,
  },
  // "This is Sam", "This is Priya Sharma"
  {
    regex: new RegExp(
      `(?<![\\p{L}\\p{N}])[Tt]his${HS}+is${HS}+${CAP_PHRASE_PATTERN}`,
      "gu",
    ),
    allowLowercase: false,
  },
  // "my name is Priya", "My name's Rahul Mehta", "My name is देव"
  {
    regex: new RegExp(
      `(?<![\\p{L}\\p{N}])[Mm]y${HS}+name(?:${HS}+is|['’]s)${HS}+${CAP_OR_LOWER_PHRASE_PATTERN}`,
      "gu",
    ),
    allowLowercase: true,
  },
  // "Myself Rahul Sharma", "hi, myself priya"
  {
    regex: new RegExp(
      `(?<![\\p{L}\\p{N}])[Mm]yself(?:${HS}+is)?${HS}+${CAP_OR_LOWER_PHRASE_PATTERN}`,
      "gu",
    ),
    allowLowercase: true,
  },
  // "Dear Priya", "Dear Rahul Mehta"
  {
    regex: new RegExp(
      `(?<![\\p{L}\\p{N}])[Dd]ear${HS}+${CAP_PHRASE_PATTERN}`,
      "gu",
    ),
    allowLowercase: false,
  },
  // "Hi, Priya", "Hi! Priya,", "Hi Priya,", "Hello! Rahul Mehta" (requires no ?/. or newline between greeting and name)
  {
    regex: new RegExp(
      `(?:^|[\\r\\n]|[.!?]${HS}+)(?:[Hh]i|[Hh]ello|[Hh]ey)(?:[,!]${HS}*|${HS}+)${CAP_PHRASE_PATTERN}`,
      "gu",
    ),
    allowLowercase: false,
  },
  // Punctuated sign-offs / label cues at sentence/line start (case-insensitive cue) or mid-sentence (capitalized cue)
  {
    regex: new RegExp(
      `(?:(?:^|[\\r\\n]|[.!?]${HS}+)(?:(?:[Ww]arm|[Bb]est|[Kk]ind)${HS}+[Rr]egards|[Tt]hanks${HS}+and${HS}+[Rr]egards|[Rr]egards|[Tt]hanks|[Tt]hank${HS}+you|[Ss]incerely|[Cc]heers|[Bb]est|[Ff]rom|[Nn]ame|[Cc]lient)|(?<![\\p{L}\\p{N}])(?:(?:Warm|Best|Kind)${HS}+regards|Thanks${HS}+and${HS}+regards|Regards|Thanks|Thank${HS}+you|Sincerely|Cheers|Best|From|Name|Client))${HS}*[,:\\-–—]\\s*${CAP_OR_LOWER_PHRASE_PATTERN}`,
      "gu",
    ),
    allowLowercase: true,
  },
  // Unpunctuated sign-offs on the same line: "Regards Rahul Mehta", "Sincerely Arjun"
  {
    regex: new RegExp(
      `(?:(?:^|[\\r\\n]|[.!?]${HS}+)(?:(?:[Ww]arm|[Bb]est|[Kk]ind)${HS}+[Rr]egards|[Tt]hanks${HS}+and${HS}+[Rr]egards|[Rr]egards|[Tt]hanks|[Tt]hank${HS}+you|[Ss]incerely|[Cc]heers)|(?<![\\p{L}\\p{N}])(?:(?:Warm|Best|Kind)${HS}+regards|Thanks${HS}+and${HS}+regards|Regards|Thanks|Thank${HS}+you|Sincerely|Cheers))${HS}+${CAP_PHRASE_PATTERN}`,
      "gu",
    ),
    allowLowercase: false,
  },
  // "Contact Rahul Sharma"
  {
    regex: new RegExp(
      `(?<![\\p{L}\\p{N}])[Cc]ontact(?:${HS}*[:,]?${HS}+|${HS}+)${CAP_PHRASE_PATTERN}`,
      "gu",
    ),
    allowLowercase: false,
  },
];

const STREET_KEYWORD_PATTERN =
  "(?:Road|Rd\\.?|Street|St\\.?|Nagar|Colony|Marg|Lane|Ln\\.?|Apartments?|Apt\\.?|Society|Avenue|Ave\\.?|Cross|Main|Layout|Enclave|Vihar|Tower|Floor|Plaza|Chowk|Boulevard|Blvd\\.?)";
const STREET_KEYWORD_LOWER_PATTERN =
  "(?:road|rd\\.?|street|st\\.?|nagar|colony|marg|lane|ln\\.?|apartments?|apt\\.?|society|avenue|ave\\.?|cross|main|layout|enclave|vihar|tower|floor|plaza|chowk|boulevard|blvd\\.?)";
const HOUSE_NUM_PATTERN =
  "(?:#?\\d{1,4}[A-Za-z]?(?:[/-]\\d{1,4}[A-Za-z]?)?|[A-Z]-\\d{1,4}[A-Za-z]?)";
const UNIT_PREFIX_PATTERN =
  "(?:Flat|House|H\\.?\\s*No\\.?|Plot|Shop|Door|Room\\s+No\\.?|Suite|Villa|Bungalow)(?:\\s+No\\.?)?";
const STREET_WORD_PATTERN =
  "(?:[A-Z][a-zA-Z0-9.'-]*|\\d+(?:st|nd|rd|th))";

const UNIT_WITH_STREET_REGEX = new RegExp(
  `(?<![a-zA-Z0-9₹$€£])(?:${UNIT_PREFIX_PATTERN}[ \\t]*${HOUSE_NUM_PATTERN}|${HOUSE_NUM_PATTERN}|\\d+(?:st|nd|rd|th))(?:[ \\t]*,[ \\t]*|[ \\t]+)(?:(?:${STREET_WORD_PATTERN}|[a-z]{1,12})[ \\t]+){0,3}(?:${STREET_KEYWORD_PATTERN}|${STREET_KEYWORD_LOWER_PATTERN})(?![a-zA-Z0-9])`,
  "g",
);

const NAMED_STREET_REGEX = new RegExp(
  `(?<![a-zA-Z0-9])${STREET_WORD_PATTERN}(?:[ \\t]+${STREET_WORD_PATTERN}){0,2}[ \\t]+${STREET_KEYWORD_PATTERN}(?![a-zA-Z0-9])`,
  "g",
);

const SECTOR_REGEX =
  /(?<![a-zA-Z0-9])(?:(?:[Ff]lat|[Hh]ouse|[Hh]\.?\s*[Nn]o\.?|[Pp]lot|[Ss]hop|[Dd]oor|[Bb]lock)\s*(?:[Nn]o\.?\s*)?(?:#?\d{1,4}[A-Za-z]?|[A-Z]-?\d{1,4}[A-Za-z]?)(?:\s*,\s*|\s+))?[Ss]ector(?:\s*[-–]\s*|\s+)(?:\d{1,3}[A-Za-z]?|V|[IVX]{2,5})(?![a-zA-Z0-9])/g;

const BLOCK_REGEX =
  /(?<![a-zA-Z0-9])(?:(?:Flat|House|H\.?\s*No\.?|Plot|Shop|Door)\s*(?:No\.?\s*)?(?:#?\d{1,4}[A-Za-z]?|[A-Z]-?\d{1,4}[A-Za-z]?)(?:\s*,\s*|\s+))?(?:Block(?:\s*[-–]\s*|\s+)(?:[A-Z]\d{0,3}(?:-\d{1,3})?|\d{1,3}[A-Z]?)|[A-Z]\s*-\s*Block|[A-Z]\s+Block)(?![a-zA-Z0-9])/g;

const UI_BLOCK_PREFIX_REGEX =
  /(?:content|hero|faq|text|feature|code|image|video|card|section|ad|sidebar|footer|header|banner|testimonial|cta|menu|pricing|form|info|quote|gallery|grid|button|widget|nav|navigation)\s*$/i;

const UNIT_OR_ADDR_PREFIX_REGEX =
  /(?:flat|house|h\.?\s*no\.?|plot|shop|door|address|at|in|near)\b/i;

const NON_ADDRESS_TRAILING_STREET_CONTEXT_REGEX =
  /^[ \t]+(?:food|foods|style|wear|fashion|market|markets|art|music|dance|photography|light|lights|lighting|view|views|map|maps|racing|smart|vendors?|draft|drafts|page|pages|menu|item|items|option|options|design|designs|feature|features|check|plan|plans|step|steps|version|revision|revisions|section|sections)\b/i;

const GENERIC_SOCIETY_PREFIX_REGEX =
  /^(?:housing|welfare|cooperative|co-operative|cultural|student|students|medical|memorial|charity|charitable|literary|secret)\b/i;

const NON_ADDRESS_PROJECT_PREFIX_REGEX =
  /(?:website|web\s*site|site|app|portal|platform|project|brand|logo|design(?:ing)?|build(?:ing)?|create|creating|make|making)\s+(?:for|of)\s*$/i;

const LOWERCASE_FLEX_STREET_KEYWORDS = new Set([
  "cross",
  "main",
  "layout",
  "floor",
  "tower",
  "plaza",
  "chowk",
]);

const UNIT_LOCALITY_REGEX = new RegExp(
  `(?<![a-zA-Z0-9₹$€£])${UNIT_PREFIX_PATTERN}\\s*${HOUSE_NUM_PATTERN}\\s*,\\s*([A-Z][a-zA-Z0-9.'-]*(?:\\s+[A-Z][a-zA-Z0-9.'-]*){0,3})(?![a-zA-Z0-9])`,
  "g",
);

const STANDALONE_PIN_REGEX =
  /(?<![a-zA-Z0-9₹$€£#./])([1-9]\d{2}(?:[ \t](?!000)\d{3}|\d{3}))(?![a-zA-Z0-9/-]|\.\d)/g;

const PIN_LEADING_DISQUALIFIER_REGEX =
  /(?:₹|\$|€|£|\brs\.?|\binr|\bbudget|\bcost|\bprice|\bfees?|\bamount|\badvance|\btotal|\bdeposit|\bquote|\bestimate|\bunder|\bbelow|\babove|\bover|\bupto|\bup\s+to|\bmax|\bmin|\baround|\babout|\bapprox\.?|\border|\binvoice|\bticket|\bref|\bcode|\bid|\bsku|\bserial|\bbatch|\baccount|\ba\/c|\bacct\.?|\bpin(?:code)?)\s*(?:is|of|around|about|approx\.?|(?:can|will|could|may|might|should|would)\s+be|:|=|#|-|~|≈)?\s*(?:~|≈)?\s*$/i;

const PIN_RANGE_DISQUALIFIER_REGEX =
  /(?:₹|\$|€|£|\brs\.?|\binr|\bbudget|\bcost|\bprice|\bfees?|\bamount|\badvance|\btotal|\bdeposit|\bquote|\bestimate|\border)\s*(?:is|of|around|about|(?:can|will|could|may|should)\s+be|:|=|#)?\s*[~≈]?\s*\d[\d,.\s]*(?:to|and|or|-|–|\/)\s*[~≈]?\s*$/i;

const PIN_TRAILING_DISQUALIFIER_REGEX =
  /^(?:\+|[ \t]*(?:rupees|rs\.?|inr|pages?|products?|users?|visitors?|items?|members?|students?|followers?|views?|orders?|people|hits|clicks|leads|downloads|subscribers|customers|clients|monthly|yearly|daily|weekly|kb|mb|gb|px|ms|days?|hours?|minutes?|seconds?|%)\b)/i;

const NON_ADDRESS_NUMBER_TRIGGER_REGEX =
  /(?:₹|\$|€|£|\brs\.?|\binr|\bbudget|\bcost|\bprice|\bfees?|\bamount|\badvance|\btotal|\bdeposit|\border|\bpages?|\bproducts?)\s*(?:is|of|:|=|#|-)?\s*$/i;

const PLACEHOLDER_REGEX = /\[[a-z]+\]/g;

function normalizeApostrophe(word: string): string {
  return word.replace(/[\u2018\u2019]/g, "'");
}

function cleanWordLower(word: string): string {
  return normalizeApostrophe(word)
    .toLowerCase()
    .replace(/^['-]+|[.,!?;:'-]+$/g, "");
}

function isStoplistWord(word: string): boolean {
  const clean = cleanWordLower(word);
  return clean.length === 0 || NAME_STOPLIST.has(clean);
}

function trimCandidateName(
  raw: string,
  allowLowercase: boolean,
): { startOffset: number; endOffset: number; firstWord: string } | null {
  const tokenMatches = Array.from(raw.matchAll(/\S+/g));
  const kept: { token: string; start: number; end: number }[] = [];

  for (let i = 0; i < tokenMatches.length; i += 1) {
    const m = tokenMatches[i];
    const token = m[0];
    const tokenStart = m.index ?? 0;
    const tokenEnd = tokenStart + token.length;

    if (TITLE_REGEX.test(token)) {
      if (kept.length === 0 && i + 1 < tokenMatches.length) {
        kept.push({ token, start: tokenStart, end: tokenEnd });
        continue;
      }
      break;
    }

    if (INITIAL_WORD_REGEX.test(token)) {
      const next = tokenMatches[i + 1]?.[0];
      if (
        next &&
        (CAP_NAME_WORD_REGEX.test(next) || INITIAL_WORD_REGEX.test(next)) &&
        !isStoplistWord(next)
      ) {
        kept.push({ token, start: tokenStart, end: tokenEnd });
        continue;
      }
      break;
    }

    if (CAP_NAME_WORD_REGEX.test(token)) {
      const lower = cleanWordLower(token);
      if (
        kept.length > 0 &&
        !TITLE_REGEX.test(kept[0]?.token ?? "") &&
        BUSINESS_OR_PROJECT_NOUNS.has(lower)
      ) {
        // Phrases like "Sunrise Bakery" or "Apex Studio" are company/project names, not person names.
        return null;
      }
      if (isStoplistWord(token)) {
        break;
      }
      kept.push({ token, start: tokenStart, end: tokenEnd });
      continue;
    }

    if (allowLowercase && LOWER_NAME_WORD_REGEX.test(token)) {
      const lower = cleanWordLower(token);
      if (
        kept.length > 0 &&
        !TITLE_REGEX.test(kept[0]?.token ?? "") &&
        BUSINESS_OR_PROJECT_NOUNS.has(lower)
      ) {
        return null;
      }
      if (isStoplistWord(lower) || LOWERCASE_NAME_CONNECTORS.has(lower)) {
        break;
      }
      kept.push({ token, start: tokenStart, end: tokenEnd });
      continue;
    }

    break;
  }

  // Never return a lone title or lone initial without a full name word.
  const hasRealNameWord = kept.some(
    (k) => !TITLE_REGEX.test(k.token) && !INITIAL_WORD_REGEX.test(k.token),
  );
  if (!hasRealNameWord || kept.length === 0) {
    return null;
  }

  return {
    startOffset: kept[0].start,
    endOffset: kept[kept.length - 1].end,
    firstWord: kept[0].token,
  };
}

function collectPlaceholderSpans(text: string): { start: number; end: number }[] {
  const spans: { start: number; end: number }[] = [];
  PLACEHOLDER_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = PLACEHOLDER_REGEX.exec(text)) !== null) {
    spans.push({ start: match.index, end: match.index + match[0].length });
  }
  return spans;
}

function overlapsAny(
  start: number,
  end: number,
  spans: readonly { start: number; end: number }[],
): boolean {
  return spans.some((s) => start < s.end && end > s.start);
}

function isPinGuarded(text: string, start: number, end: number): boolean {
  const rawBefore = text.slice(Math.max(0, start - 36), start);
  const parts = rawBefore.split(/[,;!?\r\n\]]/);
  const clauseBefore = parts[parts.length - 1] ?? "";
  if (
    PIN_LEADING_DISQUALIFIER_REGEX.test(clauseBefore) ||
    PIN_RANGE_DISQUALIFIER_REGEX.test(clauseBefore)
  ) {
    return true;
  }
  if (/\d\s*[-–]\s*$/.test(clauseBefore)) {
    return true;
  }
  if (start > 0 && /[-–]/.test(text[start - 1])) {
    const beforeDash = text.slice(Math.max(0, start - 36), start - 1);
    if (
      !/[a-zA-Z]{2,}$/.test(beforeDash) ||
      /\b(?:plan|package|model|item|offer|version)$/i.test(beforeDash)
    ) {
      return true;
    }
  }
  const after = text.slice(end, Math.min(text.length, end + 24));
  return PIN_TRAILING_DISQUALIFIER_REGEX.test(after);
}

function trimStreetLeadingStopwords(
  text: string,
  rawStart: number,
  rawEnd: number,
): { start: number; end: number } | null {
  const slice = text.slice(rawStart, rawEnd);
  const words = slice.split(/\s+/);
  let startOffset = 0;

  while (words.length > 1) {
    const first = words[0];
    const clean = first.toLowerCase().replace(/[.,]+$/, "");
    if (STREET_PREFIX_STOPLIST.has(clean)) {
      const idx = slice.indexOf(first, startOffset);
      const afterFirst = idx + first.length;
      const wsMatch = /^\s+/.exec(slice.slice(afterFirst));
      startOffset = afterFirst + (wsMatch ? wsMatch[0].length : 0);
      words.shift();
      continue;
    }
    break;
  }

  const finalStart = rawStart + startOffset;
  if (finalStart >= rawEnd) {
    return null;
  }

  const finalSlice = text.slice(finalStart, rawEnd);
  // Reject bare "Main Road" / "Ring Road" only if lowercase "road" without cap/number prefix.
  const beforeMatch = text.slice(Math.max(0, finalStart - 25), finalStart);
  if (/^\d/.test(finalSlice) && NON_ADDRESS_NUMBER_TRIGGER_REGEX.test(beforeMatch)) {
    return null;
  }

  // Ensure "St" / "Street" / "Road" etc. still has at least one non-stoplist descriptor or number before it.
  if (words.length < 2) {
    return null;
  }

  return { start: finalStart, end: rawEnd };
}

const ADDRESS_CITY_MODIFIERS = new Set<string>(["new", "old", "greater", "navi"]);

function isKnownLocalityChunk(chunk: string): boolean {
  const words = chunk
    .trim()
    .split(/\s+/)
    .map((w) => w.toLowerCase().replace(/[.,]+$/, ""))
    .filter(Boolean);
  if (words.length === 0) {
    return false;
  }
  if (words.some((w) => isStoplistWord(w) && !ADDRESS_CITY_MODIFIERS.has(w))) {
    return false;
  }
  return words.some(
    (w) =>
      KNOWN_CITIES_AND_LOCALITY_WORDS.has(w) ||
      INDIAN_LOCALITY_SUFFIX_REGEX.test(w),
  );
}

function extendAddressRight(
  text: string,
  initialEnd: number,
  placeholderSpans: readonly { start: number; end: number }[],
): number {
  let end = initialEnd;

  while (end < text.length) {
    const rest = text.slice(end);

    // 1. Trailing 6-digit Indian PIN code: ", 560001" / " - 560001" / " 560001" / " 560 001"
    const pinMatch =
      /^(\s*[-,]\s*|\s+)([1-9]\d{2}(?:[ \t](?!000)\d{3}|\d{3}))(?![a-zA-Z0-9/-]|\.\d)/.exec(
        rest,
      );
    if (pinMatch) {
      const pinStart = end + pinMatch[1].length;
      const pinEnd = end + pinMatch[0].length;
      if (
        !overlapsAny(pinStart, pinEnd, placeholderSpans) &&
        !isPinGuarded(text, pinStart, pinEnd)
      ) {
        end = pinEnd;
        continue;
      }
    }

    // 2. Comma + 1-3 locality/city words (capitalized, or lowercase when known locality/city)
    const locMatch =
      /^(,\s*)([a-zA-Z][a-zA-Z'-]*(?:\s+[a-zA-Z][a-zA-Z'-]*){0,2})/.exec(rest);
    if (locMatch) {
      const candidateChunk = locMatch[2];
      const chunkTokens = candidateChunk.trim().split(/\s+/);
      const isAllCapTokens = chunkTokens.every((t) => /^[A-Z]/.test(t));
      const chunkWords = chunkTokens.map((w) =>
        w.toLowerCase().replace(/[.,]+$/, ""),
      );
      const hasStoplistWord = chunkWords.some(
        (w) => NAME_STOPLIST.has(w) && !ADDRESS_CITY_MODIFIERS.has(w),
      );
      const candidateEnd = end + locMatch[0].length;

      if (
        !hasStoplistWord &&
        !overlapsAny(end, candidateEnd, placeholderSpans)
      ) {
        const afterLoc = text.slice(candidateEnd);
        const followedByPin =
          /^(?:\s*[-,]\s*|\s+)[1-9]\d{2}(?:[ \t](?!000)\d{3}|\d{3})(?![a-zA-Z0-9/-]|\.\d)/.test(
            afterLoc,
          );
        const followedByAnotherCommaLoc =
          /^,\s*[a-zA-Z][a-zA-Z.'-]*/.test(afterLoc);
        if (
          isKnownLocalityChunk(candidateChunk) ||
          (isAllCapTokens && (followedByPin || followedByAnotherCommaLoc))
        ) {
          end = candidateEnd;
          continue;
        }
      }
    }

    break;
  }

  return end;
}

function detectNames(
  text: string,
  placeholderSpans: readonly { start: number; end: number }[],
): NameAddressDetection[] {
  const candidates: { start: number; end: number; text: string }[] = [];

  for (const cue of NAME_CUE_REGEXES) {
    const { regex, allowLowercase } = cue;
    regex.lastIndex = 0;

    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      const rawGroup = match[1];
      if (!rawGroup) {
        continue;
      }
      const groupOffsetInMatch = match[0].lastIndexOf(rawGroup);
      if (groupOffsetInMatch === -1) {
        continue;
      }
      const groupStart = match.index + groupOffsetInMatch;

      const trimmed = trimCandidateName(rawGroup, allowLowercase);
      if (!trimmed) {
        continue;
      }

      const start = groupStart + trimmed.startOffset;
      const end = groupStart + trimmed.endOffset;
      if (overlapsAny(start, end, placeholderSpans)) {
        continue;
      }

      if (!TITLE_REGEX.test(trimmed.firstWord)) {
        const trailingWordMatch = /^[ \t\u00A0]+([\p{L}\p{M}'’-]+)/u.exec(
          text.slice(end),
        );
        if (
          trailingWordMatch &&
          BUSINESS_OR_PROJECT_NOUNS.has(cleanWordLower(trailingWordMatch[1]))
        ) {
          continue;
        }
      }

      candidates.push({ start, end, text: text.slice(start, end) });
    }
  }

  candidates.sort(
    (a, b) => a.start - b.start || b.end - b.start - (a.end - a.start),
  );

  const chosen: NameAddressDetection[] = [];
  for (const cand of candidates) {
    if (
      chosen.some((item) => cand.start < item.end && cand.end > item.start)
    ) {
      continue;
    }
    chosen.push({
      id: `name-${cand.start}-${cand.end}`,
      kind: "name",
      text: cand.text,
      start: cand.start,
      end: cand.end,
    });
  }

  return chosen;
}

function detectAddresses(
  text: string,
  placeholderSpans: readonly { start: number; end: number }[],
): NameAddressDetection[] {
  const rawSpans: { start: number; end: number }[] = [];

  const collect = (
    regex: RegExp,
    trimStopwords: boolean,
    kind: "unit_street" | "named_street" | "sector" | "block",
  ) => {
    regex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      let start = match.index;
      let end = match.index + match[0].length;
      if (overlapsAny(start, end, placeholderSpans)) {
        continue;
      }
      if (trimStopwords) {
        const trimmed = trimStreetLeadingStopwords(text, start, end);
        if (!trimmed) {
          continue;
        }
        start = trimmed.start;
        end = trimmed.end;
      }

      const slice = text.slice(start, end);
      const before = text.slice(Math.max(0, start - 32), start);
      const after = text.slice(end, Math.min(text.length, end + 32));

      if (kind === "unit_street") {
        if (NON_ADDRESS_TRAILING_STREET_CONTEXT_REGEX.test(after)) {
          continue;
        }
        const lastWord = slice.split(/\s+/).pop() ?? "";
        if (
          LOWERCASE_FLEX_STREET_KEYWORDS.has(lastWord) &&
          !/^,\s*[a-zA-Z]/.test(after) &&
          !UNIT_OR_ADDR_PREFIX_REGEX.test(before)
        ) {
          continue;
        }
      }

      if (kind === "named_street") {
        if (NON_ADDRESS_TRAILING_STREET_CONTEXT_REGEX.test(after)) {
          continue;
        }
        if (GENERIC_SOCIETY_PREFIX_REGEX.test(slice)) {
          continue;
        }
        const sliceWords = slice.split(/\s+/);
        const lastWordLower = (sliceWords[sliceWords.length - 1] ?? "")
          .toLowerCase()
          .replace(/\.+$/, "");
        const firstWordLower = (sliceWords[0] ?? "").toLowerCase();
        if (
          LOWERCASE_FLEX_STREET_KEYWORDS.has(lastWordLower) &&
          (UI_BLOCK_PREFIX_REGEX.test(`${firstWordLower} `) ||
            firstWordLower === "ground" ||
            firstWordLower === "top" ||
            firstWordLower === "first" ||
            firstWordLower === "second") &&
          !/^,\s*[a-zA-Z]/.test(after) &&
          !UNIT_OR_ADDR_PREFIX_REGEX.test(before)
        ) {
          continue;
        }
        if (
          NON_ADDRESS_PROJECT_PREFIX_REGEX.test(before) &&
          !/^,\s*[a-zA-Z]/.test(after)
        ) {
          continue;
        }
      }

      if (kind === "block") {
        if (UI_BLOCK_PREFIX_REGEX.test(before)) {
          continue;
        }
        if (/^[A-Z]\s+Block$/.test(slice)) {
          const hasLocalityAfter =
            /^,\s*(?:[A-Z]|sector\b|[1-9]\d{2}[ \t]?\d{3})/i.test(after);
          if (!UNIT_OR_ADDR_PREFIX_REGEX.test(before) && !hasLocalityAfter) {
            continue;
          }
        }
      }

      rawSpans.push({ start, end });
    }
  };

  collect(UNIT_WITH_STREET_REGEX, true, "unit_street");
  collect(NAMED_STREET_REGEX, true, "named_street");
  collect(SECTOR_REGEX, false, "sector");
  collect(BLOCK_REGEX, false, "block");

  UNIT_LOCALITY_REGEX.lastIndex = 0;
  let unitMatch: RegExpExecArray | null;
  while ((unitMatch = UNIT_LOCALITY_REGEX.exec(text)) !== null) {
    const start = unitMatch.index;
    const end = unitMatch.index + unitMatch[0].length;
    if (overlapsAny(start, end, placeholderSpans)) {
      continue;
    }
    const locWords = (unitMatch[1] ?? "").trim().split(/\s+/);
    if (locWords.length === 0 || isStoplistWord(locWords[0])) {
      continue;
    }
    rawSpans.push({ start, end });
  }

  // Merge overlapping or comma/space-adjacent street/sector/block spans (e.g. "Block B, Sector 62").
  rawSpans.sort(
    (a, b) => a.start - b.start || b.end - b.start - (a.end - a.start),
  );
  const merged: { start: number; end: number }[] = [];
  for (const span of rawSpans) {
    const prev = merged[merged.length - 1];
    if (prev && span.start <= prev.end) {
      prev.end = Math.max(prev.end, span.end);
      continue;
    }
    if (prev) {
      const gap = text.slice(prev.end, span.start);
      if (/^(?:\s*,\s*|\s+)$/.test(gap)) {
        prev.end = span.end;
        continue;
      }
    }
    merged.push({ ...span });
  }

  // Extend each merged address rightward with trailing locality/city/PIN.
  const extended: { start: number; end: number }[] = [];
  for (const span of merged) {
    const finalEnd = extendAddressRight(
      text,
      span.end,
      placeholderSpans,
    );
    const prev = extended[extended.length - 1];
    if (prev && span.start <= prev.end) {
      prev.end = Math.max(prev.end, finalEnd);
    } else {
      extended.push({ start: span.start, end: finalEnd });
    }
  }

  // Add standalone 6-digit Indian PIN codes not already covered by an address or placeholder.
  STANDALONE_PIN_REGEX.lastIndex = 0;
  let pinMatch: RegExpExecArray | null;
  while ((pinMatch = STANDALONE_PIN_REGEX.exec(text)) !== null) {
    const start = pinMatch.index;
    const end = start + pinMatch[0].length;
    if (
      overlapsAny(start, end, placeholderSpans) ||
      overlapsAny(start, end, extended) ||
      isPinGuarded(text, start, end)
    ) {
      continue;
    }
    extended.push({ start, end });
  }

  extended.sort((a, b) => a.start - b.start);

  return extended.map((span) => ({
    id: `address-${span.start}-${span.end}`,
    kind: "address",
    text: text.slice(span.start, span.end),
    start: span.start,
    end: span.end,
  }));
}

/**
 * Detects likely personal names and street addresses (plus unmasked 6-digit Indian PIN codes)
 * in text using explainable, deterministic rules. Intended to compose on top of `maskPersonalInfo()`.
 */
export function detectNamesAndAddresses(text: string): NameAddressDetection[] {
  if (!text) {
    return [];
  }

  const placeholderSpans = collectPlaceholderSpans(text);
  const names = detectNames(text, placeholderSpans);
  const addresses = detectAddresses(text, placeholderSpans);

  // Merge non-overlapping detections; prefer address if a name and address span collide.
  const combined: NameAddressDetection[] = [...addresses];
  for (const nameDet of names) {
    const collides = combined.some(
      (addr) => nameDet.start < addr.end && nameDet.end > addr.start,
    );
    if (!collides) {
      combined.push(nameDet);
    }
  }

  combined.sort((a, b) => a.start - b.start);
  return combined;
}

type ReplacementInterval = {
  start: number;
  end: number;
  kind: "name" | "address" | "private";
  placeholder: "[name]" | "[address]" | "[private]";
  id?: string;
};

/**
 * Applies enabled `detections` (`[name]` / `[address]`) and user-added `manualRanges` (`[private]`),
 * returning both the masked string and character-offset mapping segments.
 * Overlapping manual ranges merge together and take precedence over automatic detections.
 */
export function applyNameAndAddressMasksDetailed(
  text: string,
  detections: readonly NameAddressDetection[],
  enabledIds: ReadonlySet<string> | readonly string[],
  manualRanges: readonly ManualMaskRange[] = [],
): ApplyNameAddressResult {
  const enabledSet =
    enabledIds instanceof Set ? enabledIds : new Set(enabledIds);

  // 1. Normalize and merge overlapping manual ranges into [private] intervals.
  const validManuals = manualRanges
    .map((r) => ({
      id: r.id,
      start: Math.max(0, Math.min(text.length, r.start)),
      end: Math.max(0, Math.min(text.length, r.end)),
    }))
    .filter((r) => r.start < r.end)
    .sort((a, b) => a.start - b.start || b.end - a.end);

  const mergedManuals: ReplacementInterval[] = [];
  for (const r of validManuals) {
    const prev = mergedManuals[mergedManuals.length - 1];
    if (prev && r.start <= prev.end) {
      prev.end = Math.max(prev.end, r.end);
    } else {
      mergedManuals.push({
        start: r.start,
        end: r.end,
        kind: "private",
        placeholder: "[private]",
        ...(r.id !== undefined ? { id: r.id } : {}),
      });
    }
  }

  // 2. Add enabled detections that do not overlap manual ranges or earlier detections.
  const validDetections: ReplacementInterval[] = [];
  const sortedDetections = detections
    .filter((d) => enabledSet.has(d.id))
    .map((d) => ({
      ...d,
      start: Math.max(0, Math.min(text.length, d.start)),
      end: Math.max(0, Math.min(text.length, d.end)),
    }))
    .filter((d) => d.start < d.end)
    .sort((a, b) => a.start - b.start || b.end - a.end);

  for (const d of sortedDetections) {
    if (overlapsAny(d.start, d.end, mergedManuals)) {
      continue;
    }
    if (overlapsAny(d.start, d.end, validDetections)) {
      continue;
    }
    validDetections.push({
      start: d.start,
      end: d.end,
      kind: d.kind,
      placeholder: d.kind === "name" ? "[name]" : "[address]",
      id: d.id,
    });
  }

  const allIntervals = [...mergedManuals, ...validDetections].sort(
    (a, b) => a.start - b.start,
  );

  // 3. Build masked string and offset segments left-to-right.
  const parts: string[] = [];
  const segments: AppliedMaskSegment[] = [];
  let origCursor = 0;
  let maskedCursor = 0;

  for (const interval of allIntervals) {
    if (origCursor < interval.start) {
      const plain = text.slice(origCursor, interval.start);
      parts.push(plain);
      segments.push({
        origStart: origCursor,
        origEnd: interval.start,
        maskedStart: maskedCursor,
        maskedEnd: maskedCursor + plain.length,
        kind: "text",
      });
      maskedCursor += plain.length;
    }

    parts.push(interval.placeholder);
    segments.push({
      origStart: interval.start,
      origEnd: interval.end,
      maskedStart: maskedCursor,
      maskedEnd: maskedCursor + interval.placeholder.length,
      kind: interval.kind,
      ...(interval.id !== undefined ? { id: interval.id } : {}),
    });
    origCursor = interval.end;
    maskedCursor += interval.placeholder.length;
  }

  if (origCursor < text.length) {
    const tail = text.slice(origCursor);
    parts.push(tail);
    segments.push({
      origStart: origCursor,
      origEnd: text.length,
      maskedStart: maskedCursor,
      maskedEnd: maskedCursor + tail.length,
      kind: "text",
    });
  }

  return {
    masked: parts.join(""),
    segments,
  };
}

/**
 * Applies enabled `detections` (`[name]` / `[address]`) and `manualRanges` (`[private]`) to `text`.
 */
export function applyNameAndAddressMasks(
  text: string,
  detections: readonly NameAddressDetection[],
  enabledIds: ReadonlySet<string> | readonly string[],
  manualRanges: readonly ManualMaskRange[] = [],
): string {
  return applyNameAndAddressMasksDetailed(
    text,
    detections,
    enabledIds,
    manualRanges,
  ).masked;
}

/**
 * Maps a half-open selection range `[maskedStart, maskedEnd)` in the masked preview string
 * back to its corresponding `[start, end)` range in the pre-name-mask base text.
 */
export function mapMaskedRangeToOriginal(
  segments: readonly AppliedMaskSegment[],
  maskedStart: number,
  maskedEnd: number,
): { start: number; end: number } | null {
  if (maskedStart >= maskedEnd || segments.length === 0) {
    return null;
  }

  const mapPoint = (offset: number, isEnd: boolean): number | null => {
    for (const seg of segments) {
      if (offset >= seg.maskedStart && offset <= seg.maskedEnd) {
        if (seg.kind === "text") {
          return seg.origStart + (offset - seg.maskedStart);
        }
        if (offset === seg.maskedStart) {
          return seg.origStart;
        }
        if (offset === seg.maskedEnd) {
          return seg.origEnd;
        }
        return isEnd ? seg.origEnd : seg.origStart;
      }
    }
    return null;
  };

  const origStart = mapPoint(maskedStart, false);
  const origEnd = mapPoint(maskedEnd, true);
  if (origStart === null || origEnd === null || origStart >= origEnd) {
    return null;
  }

  return { start: origStart, end: origEnd };
}
