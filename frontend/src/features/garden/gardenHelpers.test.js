import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import {
  GARDEN_SEASON_THEMES,
  PERMITTED_SLOTS,
  computeStageProgress,
  describePlacementOutcome,
  filterGardenItems,
  shouldNotifyReward,
} from "./gardenHelpers.js";

const require = createRequire(import.meta.url);
const esbuild = require(path.resolve("node_modules/esbuild"));
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

let cachedBundle = null;

async function getBundle() {
  if (cachedBundle) return cachedBundle;
  const result = await esbuild.build({
    stdin: {
      contents: `
        export { gardenApi } from "./src/features/garden/gardenApi.js";
        export { GardenShop } from "./src/features/garden/GardenShop.jsx";
        export { SeasonalGardenScene } from "./src/features/garden/SeasonalGardenScene.jsx";
        export { LeafParticles } from "./src/features/garden/LeafParticles.jsx";
        export { GardenTreeSvg, SLOT_COORDS } from "./src/assets/illustrations/GardenTreeSvg.jsx";
        export { GardenItemIcon, KNOWN_ASSET_KEYS } from "./src/assets/illustrations/GardenItemArtwork.jsx";
        export { ThemeProvider } from "./src/context/ThemeContext.jsx";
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
  const mod = { exports: {} };
  const fn = new Function("require", "module", "exports", result.outputFiles[0].text);
  fn(require, mod, mod.exports);
  cachedBundle = mod.exports;
  return cachedBundle;
}

test("computeStageProgress calculates stage progress accurately across thresholds", () => {
  assert.equal(computeStageProgress(0, 100), 0);
  assert.equal(computeStageProgress(50, 100), 50);
  assert.equal(computeStageProgress(200, 300), 50);
  assert.equal(computeStageProgress(1650, null), 100);
});

test("shouldNotifyReward suppresses duplicate/zero-point notifications", () => {
  assert.equal(shouldNotifyReward(null), false);
  assert.equal(shouldNotifyReward(undefined), false);
  assert.equal(shouldNotifyReward({ points_awarded: 0, total_points: 20 }), false);
  assert.equal(shouldNotifyReward({ points_awarded: 20, total_points: 720 }), true);
});

test("all 11 slots, 5 seasonal themes, placement outcomes, and filters behave accurately", () => {
  assert.equal(PERMITTED_SLOTS.length, 11);
  assert.deepEqual(
    PERMITTED_SLOTS.map((s) => s.value),
    [
      "left-1",
      "left-2",
      "center",
      "right-1",
      "right-2",
      "canopy-1",
      "canopy-2",
      "sky-1",
      "sky-2",
      "foreground-1",
      "foreground-2",
    ]
  );
  assert.deepEqual(
    GARDEN_SEASON_THEMES.map((s) => s.value),
    ["meadow", "spring", "summer", "autumn", "winter"]
  );

  const items = [
    { id: 1, name: "Acorn", category: "seed", season: "all", is_unlocked: true, is_placed: true, slot_position: "left-1" },
    { id: 2, name: "Lantern", category: "decoration", season: "all", is_unlocked: true, is_placed: true, slot_position: "sky-1" },
    { id: 3, name: "Blossom", category: "flower", season: "spring", is_unlocked: true, is_placed: false, slot_position: null },
    { id: 4, name: "Frost", category: "decoration", season: "winter", is_unlocked: false, is_placed: false, slot_position: null },
  ];

  assert.equal(describePlacementOutcome(items[2], "sky-2", items).action, "place");
  assert.equal(describePlacementOutcome(items[2], "sky-1", items).action, "replace");
  assert.equal(describePlacementOutcome(items[0], "sky-1", items).action, "swap");
  assert.equal(describePlacementOutcome(items[0], "left-1", items).action, "current");

  assert.equal(filterGardenItems(items, { ownership: "unlocked" }).length, 3);
  assert.equal(filterGardenItems(items, { ownership: "locked" }).length, 1);
  assert.equal(filterGardenItems(items, { category: "decoration" }).length, 2);
  assert.equal(filterGardenItems(items, { season: "spring" }).length, 1);
});

test("all 13 catalog asset keys render distinct SVG artwork and 11-slot scene renders in all 5 seasons", async () => {
  const {
    gardenApi,
    GardenShop,
    SeasonalGardenScene,
    GardenTreeSvg,
    SLOT_COORDS,
    GardenItemIcon,
    KNOWN_ASSET_KEYS,
    ThemeProvider,
  } = await getBundle();

  assert.equal(typeof gardenApi.updatePreferences, "function");
  assert.equal(typeof gardenApi.updateItemPlacement, "function");
  assert.equal(KNOWN_ASSET_KEYS.length, 13);
  assert.equal(Object.keys(SLOT_COORDS).length, 11);

  const renderedSvgs = KNOWN_ASSET_KEYS.map((key) =>
    renderToStaticMarkup(React.createElement(GardenItemIcon, { assetKey: key }))
  );
  assert.equal(new Set(renderedSvgs).size, 13);
  for (const key of KNOWN_ASSET_KEYS) {
    const html = renderToStaticMarkup(React.createElement(GardenItemIcon, { assetKey: key }));
    assert.match(html, new RegExp(`data-asset-key="${key}"`));
  }

  const sampleItems = KNOWN_ASSET_KEYS.map((assetKey, idx) => ({
    id: idx + 1,
    slug: `item-${idx + 1}`,
    name: `Item ${idx + 1}`,
    category: assetKey.startsWith("flower_") ? "flower" : assetKey.startsWith("seed_") ? "seed" : "decoration",
    season: idx === 8 ? "spring" : idx === 9 ? "summer" : idx === 10 ? "autumn" : idx >= 11 ? "winter" : "all",
    unlock_points: idx * 50,
    description: `Description ${idx + 1}`,
    asset_key: assetKey,
    is_unlocked: idx < 5,
    is_placed: idx === 0,
    slot_position: idx === 0 ? "sky-1" : null,
  }));

  for (const season of ["meadow", "spring", "summer", "autumn", "winter"]) {
    const sceneHtml = renderToStaticMarkup(
      React.createElement(
        ThemeProvider,
        null,
        React.createElement(SeasonalGardenScene, {
          garden: {
            total_points: 250,
            tree_stage: 2,
            stage_name: "Sprout",
            season_theme: season,
            next_stage_points: 300,
            unlocked_items: sampleItems.filter((i) => i.is_unlocked),
            catalog_items: sampleItems,
          },
          affirmation: "Quiet roots.",
          shaken: false,
          shakingBusy: false,
          customizeMode: true,
          selectedItem: sampleItems[0],
          selectedSlot: "foreground-1",
          onToggleCustomizeMode: () => {},
          onSelectSlot: () => {},
          onConfirmPlacement: () => {},
          onClearSelectedItem: () => {},
          onShakeTree: () => {},
        })
      )
    );
    assert.match(sceneHtml, new RegExp(`${season} scene`));
    assert.match(sceneHtml, /Upper Left Sky/);
    assert.match(sceneHtml, /Right Foreground/);
  }

  const shopHtml = renderToStaticMarkup(
    React.createElement(
      ThemeProvider,
      null,
      React.createElement(GardenShop, {
        items: sampleItems,
        busyItemId: null,
        selectedItemId: 1,
        onTogglePlacement: () => {},
        onSelectForScene: () => {},
      })
    )
  );
  assert.match(shopHtml, /Showing 13 of 13 catalog items/);
  assert.match(shopHtml, /Spring/);
  assert.match(shopHtml, /Winter/);

  const miniTreeHtml = renderToStaticMarkup(
    React.createElement(
      ThemeProvider,
      null,
      React.createElement(GardenTreeSvg, {
        stage: 4,
        size: "sm",
        placedItems: sampleItems.filter((i) => i.is_placed),
      })
    )
  );
  assert.match(miniTreeHtml, /data-asset-key="seed_acorn"/);
});

test("Stage 4 reduced-motion, customizeMode pointer isolation, and busy duplicate-submit guards", async () => {
  const {
    GardenShop,
    GardenTreeSvg,
    LeafParticles,
    ThemeProvider,
  } = await getBundle();

  // Reduced-motion LeafParticles renders null even when active=true
  const prevWindow = globalThis.window;
  globalThis.window = {
    localStorage: { getItem: (k) => (k === "softhour_reduced_motion" ? "true" : null) },
    matchMedia: () => ({ matches: true }),
  };
  let particlesHtml = "";
  try {
    particlesHtml = renderToStaticMarkup(
      React.createElement(
        ThemeProvider,
        null,
        React.createElement(LeafParticles, { active: true })
      )
    );
  } finally {
    if (prevWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = prevWindow;
    }
  }
  assert.equal(particlesHtml, "");

  // customizeMode sets pointer-events-none on placed items and renders all 11 slot buttons
  const customTreeHtml = renderToStaticMarkup(
    React.createElement(
      ThemeProvider,
      null,
      React.createElement(GardenTreeSvg, {
        stage: 3,
        customizeMode: true,
        selectedSlot: "sky-2",
        placedItems: [{ id: 1, asset_key: "deco_lantern", is_placed: true, slot_position: "sky-1" }],
      })
    )
  );
  assert.match(customTreeHtml, /pointer-events-none/);
  assert.match(customTreeHtml, /Select slot Upper Right Sky/);

  // busyItemId disables placement controls to prevent duplicate submissions
  const busyShopHtml = renderToStaticMarkup(
    React.createElement(
      ThemeProvider,
      null,
      React.createElement(GardenShop, {
        items: [
          {
            id: 1,
            slug: "starter-acorn",
            name: "Starter Acorn",
            category: "seed",
            season: "all",
            unlock_points: 0,
            asset_key: "seed_acorn",
            is_unlocked: true,
            is_placed: false,
            slot_position: null,
          },
        ],
        busyItemId: 1,
        onTogglePlacement: () => {},
      })
    )
  );
  assert.match(busyShopHtml, /Saving\.\.\./);
  assert.match(busyShopHtml, /disabled=""/);
});
