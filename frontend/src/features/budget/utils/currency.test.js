import assert from "node:assert/strict";
import test from "node:test";
import {
  clampProgressPercent,
  compareDecimalStrings,
  formatMoneyDisplay,
  isNegativeDecimal,
  isPositiveDecimal,
  isZeroDecimal,
  parseDecimalToMinorUnits,
} from "./currency.js";

test("parseDecimalToMinorUnits and compareDecimalStrings preserve exact precision", () => {
  assert.equal(parseDecimalToMinorUnits("0.10", "INR"), 10n);
  assert.equal(parseDecimalToMinorUnits("-40.00", "INR"), -4000n);
  assert.equal(parseDecimalToMinorUnits("999999999999.99", "USD"), 99999999999999n);
  assert.equal(compareDecimalStrings("100.00", "99.99", "INR"), 1);
  assert.equal(compareDecimalStrings("-40.00", "0.00", "INR"), -1);
  assert.equal(isNegativeDecimal("-40.00"), true);
  assert.equal(isZeroDecimal("0.00"), true);
  assert.equal(isPositiveDecimal("0.01"), true);
});

test("formatMoneyDisplay formats INR, USD, EUR, GBP cleanly from decimal strings", () => {
  const inr = formatMoneyDisplay("12500.50", "INR");
  assert.ok(inr.includes("₹"));
  assert.ok(inr.includes("12,500.50"));

  const usd = formatMoneyDisplay("-40.00", "USD");
  assert.ok(usd.includes("$"));
  assert.ok(usd.includes("40.00"));
  assert.ok(usd.includes("-"));

  const eur = formatMoneyDisplay("99.95", "EUR");
  assert.ok(eur.includes("€"));

  const gbp = formatMoneyDisplay("250.00", "GBP");
  assert.ok(gbp.includes("£"));
});

test("clampProgressPercent safely handles null, negative, and over-100 strings", () => {
  assert.equal(clampProgressPercent(null), 0);
  assert.equal(clampProgressPercent("-8.0"), 0);
  assert.equal(clampProgressPercent("45.6"), 46);
  assert.equal(clampProgressPercent("150.0"), 100);
});

import {
  minorUnitsToDecimalString,
  subtractDecimalStrings,
  sumDecimalStrings,
  validateDecimalInput,
} from "./currency.js";

test("sumDecimalStrings, subtractDecimalStrings, and validateDecimalInput avoid float drift", () => {
  assert.equal(sumDecimalStrings(["0.10", "0.20"], "INR"), "0.30");
  assert.equal(subtractDecimalStrings("100.00", "39.95", "INR"), "60.05");
  assert.equal(minorUnitsToDecimalString(6005n, "INR"), "60.05");

  assert.deepEqual(validateDecimalInput("125.5", "INR"), {
    valid: true,
    normalized: "125.50",
    error: null,
  });
  assert.equal(validateDecimalInput("10.123", "INR").valid, false);
  assert.equal(validateDecimalInput("0.00", "INR").valid, false);
  assert.equal(validateDecimalInput("-5.00", "INR").valid, false);
});

import { validateNonNegativeDecimalInput } from "./currency.js";

test("validateNonNegativeDecimalInput allows zero budget and rejects negative or over-precision", () => {
  assert.deepEqual(validateNonNegativeDecimalInput("0", "INR"), {
    valid: true,
    normalized: "0.00",
    error: null,
  });
  assert.deepEqual(validateNonNegativeDecimalInput("1500.5", "USD"), {
    valid: true,
    normalized: "1500.50",
    error: null,
  });
  assert.equal(validateNonNegativeDecimalInput("-10.00", "INR").valid, false);
  assert.equal(validateNonNegativeDecimalInput("10.123", "INR").valid, false);
});

import { toChartPlotValue } from "./currency.js";

test("toChartPlotValue safely converts decimal strings for SVG plotting only", () => {
  assert.equal(toChartPlotValue("1250.50"), 1250.5);
  assert.equal(toChartPlotValue("-40.00"), -40);
  assert.equal(toChartPlotValue("invalid"), 0);
});
