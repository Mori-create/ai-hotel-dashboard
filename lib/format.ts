const formatters = new Map<string, Intl.NumberFormat>();

/**
 * "$1,234" style money for display. Amounts are Decimals in the DB; pass Number(x).
 * By default cents are shown only when there are any ("$245.50", "$200").
 */
export function formatMoney(amount: number, currency: string, decimals: 0 | 2 | "auto" = "auto") {
  const digits = decimals === "auto" ? (Number.isInteger(amount) ? 0 : 2) : decimals;
  const key = `${currency}:${digits}`;
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
    formatters.set(key, f);
  }
  return f.format(amount);
}

const shortDate = new Intl.DateTimeFormat("en-US", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const longDate = new Intl.DateTimeFormat("en-US", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** A stay date (UTC midnight), e.g. "Fri, Dec 18" or with the year "Fri, Dec 18, 2026". */
export function formatStayDate(date: Date, withYear = false) {
  return (withYear ? longDate : shortDate).format(date);
}

/** "3 nights", "1 night"; works for any unit: plural(2, "room") → "2 rooms". */
export function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/** "2 adults", "1 adult, 2 children". */
export function formatGuests(adults: number, children: number) {
  const kids = children === 0 ? "" : `, ${children} ${children === 1 ? "child" : "children"}`;
  return `${plural(adults, "adult")}${kids}`;
}
