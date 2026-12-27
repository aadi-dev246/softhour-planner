import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";

const require = createRequire(import.meta.url);
const esbuild = require(path.resolve("node_modules/esbuild"));
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { MemoryRouter } = require("react-router-dom");

let cachedBundle = null;

async function getBundle() {
  if (cachedBundle) return cachedBundle;
  const result = await esbuild.build({
    stdin: {
      contents: `
        export { WellnessSummaryCard } from "./src/features/dashboard/components/WellnessSummaryCard.jsx";
        export { BudgetOverviewWidget } from "./src/features/dashboard/components/BudgetOverviewWidget.jsx";
        export { AuthProvider } from "./src/context/AuthContext.jsx";
        export { ThemeProvider } from "./src/context/ThemeContext.jsx";
        export { ToastProvider } from "./src/context/ToastContext.jsx";
      `,
      resolveDir: path.resolve("."),
      loader: "js",
    },
    bundle: true,
    write: false,
    format: "cjs",
    platform: "node",
    jsx: "automatic",
    define: { "import.meta.env": "{}" },
    external: ["react", "react-dom", "react-router-dom", "lucide-react", "framer-motion"],
  });
  const code = result.outputFiles[0].text;
  const mod = { exports: {} };
  const fn = new Function("exports", "require", "module", code);
  fn(mod.exports, require, mod);
  cachedBundle = mod.exports;
  return cachedBundle;
}

test("WellnessSummaryCard renders water, check-in status, mindfulness, and excludes mood content", async () => {
  const { WellnessSummaryCard, ThemeProvider } = await getBundle();

  const html = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(
        ThemeProvider,
        null,
        React.createElement(WellnessSummaryCard, {
          summary: {
            water_today_ml: 750,
            daily_water_goal_ml: 2500,
            wellness_today: {
              has_mood_checkin: true,
              mindfulness_minutes_today: 5,
              breathing_sessions_today: 2,
              mood_level: "very_low",
              journal_note: "Secret diary text",
            },
          },
          busyWater: false,
          waterStepMl: 250,
          onAddWater: () => {},
        })
      )
    )
  );

  assert.ok(html.includes("Wellness Today"));
  assert.ok(html.includes("750 ml"));
  assert.ok(html.includes("Goal: 2500 ml"));
  assert.ok(html.includes('aria-valuenow="30"'));
  assert.ok(html.includes("Checked in"));
  assert.ok(html.includes("5 min"));
  assert.ok(html.includes("2 sessions"));
  assert.ok(html.includes('href="/wellness"'));
  assert.equal(html.includes("very_low"), false);
  assert.equal(html.includes("Secret diary text"), false);
});

test("BudgetOverviewWidget renders private navigation card when show_budget_on_dashboard is false", async () => {
  const { BudgetOverviewWidget, AuthProvider, ThemeProvider, ToastProvider } =
    await getBundle();

  const html = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(
        ThemeProvider,
        null,
        React.createElement(
          AuthProvider,
          null,
          React.createElement(
            ToastProvider,
            null,
            React.createElement(BudgetOverviewWidget, { dateKey: "2026-12-24" })
          )
        )
      )
    )
  );

  assert.ok(html.includes("Budget Planner"));
  assert.ok(html.includes("Private"));
  assert.ok(html.includes('href="/budget"'));
  assert.ok(html.includes('href="/settings"'));
  assert.equal(html.includes("Budget Snapshot"), false);
  assert.equal(html.includes("Hide budget overview"), false);
});
