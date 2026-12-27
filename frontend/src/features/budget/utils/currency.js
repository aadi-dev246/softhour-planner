export const CURRENCY_CONFIG = {
  INR: { code: "INR", symbol: "₹", locale: "en-IN", decimals: 2 },
  USD: { code: "USD", symbol: "$", locale: "en-US", decimals: 2 },
  EUR: { code: "EUR", symbol: "€", locale: "en-IE", decimals: 2 },
  GBP: { code: "GBP", symbol: "£", locale: "en-GB", decimals: 2 },
};

const DECIMAL_STRING_RE = /^-?\d+(?:\.\d+)?$/;

export function getCurrencyConfig(currency = "INR") {
  return CURRENCY_CONFIG[currency] || CURRENCY_CONFIG.INR;
}

/**
 * Parse a decimal string into exact BigInt minor units without using JS floats.
 */
export function parseDecimalToMinorUnits(value, currency = "INR") {
  const { decimals } = getCurrencyConfig(currency);
  const str = String(value ?? "0").trim();
  if (!DECIMAL_STRING_RE.test(str)) {
    throw new Error(`Invalid decimal string: ${value}`);
  }
  const negative = str.startsWith("-");
  const unsigned = negative ? str.slice(1) : str;
  const [wholePart, fracPart = ""] = unsigned.split(".");
  const paddedFrac = fracPart.padEnd(decimals, "0").slice(0, decimals);
  const scale = 10n ** BigInt(decimals);
  const minor = BigInt(wholePart || "0") * scale + BigInt(paddedFrac || "0");
  return negative ? -minor : minor;
}

export function isNegativeDecimal(value) {
  return parseDecimalToMinorUnits(value) < 0n;
}

export function isZeroDecimal(value) {
  return parseDecimalToMinorUnits(value) === 0n;
}

export function isPositiveDecimal(value) {
  return parseDecimalToMinorUnits(value) > 0n;
}

export function compareDecimalStrings(a, b, currency = "INR") {
  const ma = parseDecimalToMinorUnits(a, currency);
  const mb = parseDecimalToMinorUnits(b, currency);
  if (ma < mb) return -1;
  if (ma > mb) return 1;
  return 0;
}

export function minorUnitsToDecimalString(minorUnits, currency = "INR") {
  const { decimals } = getCurrencyConfig(currency);
  const negative = minorUnits < 0n;
  const abs = negative ? -minorUnits : minorUnits;
  const scale = 10n ** BigInt(decimals);
  const whole = abs / scale;
  const frac = (abs % scale).toString().padStart(decimals, "0");
  return `${negative ? "-" : ""}${whole.toString()}.${frac}`;
}

export function sumDecimalStrings(values, currency = "INR") {
  let total = 0n;
  for (const val of values) {
    total += parseDecimalToMinorUnits(val ?? "0", currency);
  }
  return minorUnitsToDecimalString(total, currency);
}

export function subtractDecimalStrings(a, b, currency = "INR") {
  const ma = parseDecimalToMinorUnits(a ?? "0", currency);
  const mb = parseDecimalToMinorUnits(b ?? "0", currency);
  return minorUnitsToDecimalString(ma - mb, currency);
}

export function validateDecimalInput(rawValue, currency = "INR") {
  const { decimals } = getCurrencyConfig(currency);
  const trimmed = String(rawValue ?? "").trim();
  if (!trimmed) {
    return { valid: false, normalized: null, error: "Amount is required." };
  }
  if (!/^\d+(?:\.\d+)?$/.test(trimmed)) {
    return {
      valid: false,
      normalized: null,
      error: "Enter a valid positive amount (digits and optional decimal point).",
    };
  }
  const [whole, frac = ""] = trimmed.split(".");
  if (frac.length > decimals) {
    return {
      valid: false,
      normalized: null,
      error: `${currency} supports at most ${decimals} decimal places.`,
    };
  }
  const minor = parseDecimalToMinorUnits(trimmed, currency);
  if (minor <= 0n) {
    return { valid: false, normalized: null, error: "Amount must be greater than zero." };
  }
  if (whole.length > 12) {
    return { valid: false, normalized: null, error: "Amount exceeds maximum allowed value." };
  }
  return {
    valid: true,
    normalized: minorUnitsToDecimalString(minor, currency),
    error: null,
  };
}

/**
 * Format an authoritative backend decimal string for display using Intl.NumberFormat.
 * Passes the decimal string directly to Intl.NumberFormat (no JS float math).
 */
export function formatMoneyDisplay(decimalStr, currency = "INR") {
  const { code, locale, decimals } = getCurrencyConfig(currency);
  const str = String(decimalStr ?? "0").trim();
  if (!DECIMAL_STRING_RE.test(str)) {
    return `${getCurrencyConfig(currency).symbol}0`;
  }
  const formatter = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: code,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return formatter.format(str);
}

/**
 * Convert a backend percentage string (e.g. "75.5") into a 0..100 integer for ProgressBar.
 */
export function clampProgressPercent(percentStr) {
  if (percentStr === null || percentStr === undefined || percentStr === "") {
    return 0;
  }
  const str = String(percentStr).trim();
  if (!DECIMAL_STRING_RE.test(str)) {
    return 0;
  }
  if (str.startsWith("-")) {
    return 0;
  }
  const [wholePart, fracPart = "0"] = str.split(".");
  const whole = Number.parseInt(wholePart, 10);
  const firstDigit = Number.parseInt(fracPart[0] || "0", 10);
  const rounded = whole + (firstDigit >= 5 ? 1 : 0);
  return Math.min(100, Math.max(0, rounded));
}

export function validateNonNegativeDecimalInput(rawValue, currency = "INR") {
  const { decimals } = getCurrencyConfig(currency);
  const trimmed = String(rawValue ?? "").trim();
  if (!trimmed) {
    return { valid: false, normalized: null, error: "Amount is required." };
  }
  if (!/^\d+(?:\.\d+)?$/.test(trimmed)) {
    return {
      valid: false,
      normalized: null,
      error: "Enter a valid non-negative amount (digits and optional decimal point).",
    };
  }
  const [whole, frac = ""] = trimmed.split(".");
  if (frac.length > decimals) {
    return {
      valid: false,
      normalized: null,
      error: `${currency} supports at most ${decimals} decimal places.`,
    };
  }
  const minor = parseDecimalToMinorUnits(trimmed, currency);
  if (minor < 0n) {
    return { valid: false, normalized: null, error: "Amount cannot be negative." };
  }
  if (whole.length > 12) {
    return { valid: false, normalized: null, error: "Amount exceeds maximum allowed value." };
  }
  return {
    valid: true,
    normalized: minorUnitsToDecimalString(minor, currency),
    error: null,
  };
}

/**
 * Convert a backend decimal string to a Number strictly for Recharts SVG axis/bar plotting.
 * Never use for authoritative totals; tooltips and labels must format the original string.
 */
export function toChartPlotValue(decimalStr) {
  const str = String(decimalStr ?? "0").trim();
  if (!DECIMAL_STRING_RE.test(str)) return 0;
  const num = Number(str);
  return Number.isFinite(num) ? num : 0;
}
