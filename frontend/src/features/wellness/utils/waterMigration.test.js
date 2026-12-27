import assert from "node:assert/strict";
import test from "node:test";
import {
  collectUserLegacyWaterItems,
  migrateLegacyWaterForUser,
} from "./waterMigration.js";

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    key: (idx) => Array.from(map.keys())[idx] ?? null,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test("collectUserLegacyWaterItems isolates by authenticated userId", () => {
  const storage = createMemoryStorage({
    "softhour_water_10_2026-12-23": "750",
    "softhour_water_10_2026-12-24": "1250",
    "softhour_water_99_2026-12-24": "500",
    softhour_theme: "dark",
  });

  const items = collectUserLegacyWaterItems(10, storage);
  assert.equal(items.length, 2);
  assert.deepEqual(
    items.map((i) => ({ date: i.date, amount_ml: i.amount_ml })).sort((a, b) => a.date.localeCompare(b.date)),
    [
      { date: "2026-12-23", amount_ml: 750 },
      { date: "2026-12-24", amount_ml: 1250 },
    ]
  );
});

test("migrateLegacyWaterForUser preserves keys on network failure and cleans up only after confirmation", async () => {
  const storage = createMemoryStorage({
    "softhour_water_5_2026-12-23": "500",
    "softhour_water_5_2026-12-24": "1000",
    "softhour_water_6_2026-12-24": "300",
  });

  const failingApi = {
    migrateWater: async () => {
      throw new Error("Network offline");
    },
  };

  await assert.rejects(() => migrateLegacyWaterForUser(5, failingApi, storage), /Network offline/);
  // Legacy keys must still exist for safe retry
  assert.equal(storage.getItem("softhour_water_5_2026-12-23"), "500");
  assert.equal(storage.getItem("softhour_water_5_2026-12-24"), "1000");

  // Retry succeeds -> removes confirmed user 5 keys, leaves user 6 key untouched
  let calls = 0;
  const okApi = {
    migrateWater: async (payload) => {
      calls += 1;
      assert.equal(payload.items.length, 2);
      return {
        migrated_dates: ["2026-12-23"],
        already_migrated_dates: ["2026-12-24"],
        entries_created: 1,
      };
    },
  };

  const res = await migrateLegacyWaterForUser(5, okApi, storage);
  assert.equal(calls, 1);
  assert.equal(res.entriesCreated, 1);
  assert.equal(storage.getItem("softhour_water_5_2026-12-23"), null);
  assert.equal(storage.getItem("softhour_water_5_2026-12-24"), null);
  assert.equal(storage.getItem("softhour_water_6_2026-12-24"), "300");
});
