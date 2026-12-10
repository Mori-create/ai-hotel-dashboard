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
