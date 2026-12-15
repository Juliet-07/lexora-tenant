// Every currency the platform offers, in one place.
//
// Each tenant works in its own currency (a Tanzanian firm pays in TZS, a
// Kenyan one in KES), so no screen should keep its own short list. Pickers
// import from here, and anything missing can still be typed in with
// <CurrencySelect> ("Other currency…"), because the backend accepts any
// 3-letter ISO 4217 code.

export const AFRICAN_CURRENCIES: [string, string][] = [
  ["DZD", "Algerian dinar"],
  ["AOA", "Angolan kwanza"],
  ["XOF", "West African CFA franc (BCEAO)"],
  ["BWP", "Botswana pula"],
  ["BIF", "Burundian franc"],
  ["CVE", "Cape Verdean escudo"],
  ["XAF", "Central African CFA franc (BEAC)"],
  ["KMF", "Comorian franc"],
  ["CDF", "Congolese franc"],
  ["DJF", "Djiboutian franc"],
  ["EGP", "Egyptian pound"],
  ["ERN", "Eritrean nakfa"],
  ["SZL", "Eswatini lilangeni"],
  ["ETB", "Ethiopian birr"],
  ["GMD", "Gambian dalasi"],
  ["GHS", "Ghanaian cedi"],
  ["GNF", "Guinean franc"],
  ["KES", "Kenyan shilling"],
  ["LSL", "Lesotho loti"],
  ["LRD", "Liberian dollar"],
  ["LYD", "Libyan dinar"],
  ["MGA", "Malagasy ariary"],
  ["MWK", "Malawian kwacha"],
  ["MRU", "Mauritanian ouguiya"],
  ["MUR", "Mauritian rupee"],
  ["MAD", "Moroccan dirham"],
  ["MZN", "Mozambican metical"],
  ["NAD", "Namibian dollar"],
  ["NGN", "Nigerian naira"],
  ["RWF", "Rwandan franc"],
  ["STN", "Sao Tome and Principe dobra"],
  ["SCR", "Seychellois rupee"],
  ["SLE", "Sierra Leonean leone"],
  ["SOS", "Somali shilling"],
  ["ZAR", "South African rand"],
  ["SSP", "South Sudanese pound"],
  ["SDG", "Sudanese pound"],
  ["TZS", "Tanzanian shilling"],
  ["TND", "Tunisian dinar"],
  ["UGX", "Ugandan shilling"],
  ["ZMW", "Zambian kwacha"],
  ["ZWG", "Zimbabwe Gold"],
];

export const INTERNATIONAL_CURRENCIES: [string, string][] = [
  ["USD", "US dollar"],
  ["EUR", "Euro"],
  ["GBP", "Pound sterling"],
  ["CHF", "Swiss franc"],
  ["CAD", "Canadian dollar"],
  ["AUD", "Australian dollar"],
  ["JPY", "Japanese yen"],
  ["CNY", "Chinese yuan"],
  ["INR", "Indian rupee"],
  ["AED", "UAE dirham"],
  ["SAR", "Saudi riyal"],
  ["QAR", "Qatari riyal"],
  ["TRY", "Turkish lira"],
  ["SGD", "Singapore dollar"],
];

export const CURRENCY_GROUPS = [
  { label: "African currencies", items: AFRICAN_CURRENCIES },
  { label: "International currencies", items: INTERNATIONAL_CURRENCIES },
];

const NAMES = new Map<string, string>(
  CURRENCY_GROUPS.flatMap((g) => g.items) as [string, string][],
);

/** USD, EUR, GBP first (the usual trading currencies), then the rest. */
export const ALL_CURRENCY_CODES: string[] = [
  "USD",
  "EUR",
  "GBP",
  ...CURRENCY_GROUPS.flatMap((g) => g.items.map(([c]) => c)).filter(
    (c) => !["USD", "EUR", "GBP"].includes(c),
  ),
];

export const CURRENCY_CODE = /^[A-Z]{3}$/;

export const normaliseCurrency = (v: string): string =>
  String(v ?? "")
    .trim()
    .toUpperCase();

/** "Tanzanian shilling" for TZS; the browser's own name for codes not listed. */
export const currencyName = (code: string): string => {
  const c = normaliseCurrency(code);
  const known = NAMES.get(c);
  if (known) return known;
  try {
    return new Intl.DisplayNames(["en"], { type: "currency" }).of(c) ?? "";
  } catch {
    return "";
  }
};

/** "TZS — Tanzanian shilling" */
export const currencyLabel = (code: string): string => {
  const n = currencyName(code);
  return n && n !== code ? `${code} — ${n}` : code;
};
