const inFlightMigrations = new Map();

export function collectUserLegacyWaterItems(userId, storage = globalThis.localStorage) {
  if (!userId || !storage) return [];
  const prefix = `softhour_water_${userId}_`;
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  const items = [];

  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    if (!key || !key.startsWith(prefix)) continue;
    const datePart = key.slice(prefix.length);
    if (!dateRe.test(datePart)) continue;

    const raw = storage.getItem(key);
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      items.push({ key, date: datePart, amount_ml: 0 });
      continue;
    }

    const clamped = Math.max(50, Math.min(10000, Math.round(parsed)));
    items.push({ key, date: datePart, amount_ml: clamped });
  }

  return items;
}

export async function migrateLegacyWaterForUser(
  userId,
  api,
  storage = globalThis.localStorage
) {
  if (!userId || !api || !storage) {
    return { attempted: false, entriesCreated: 0, migratedDates: [], alreadyMigratedDates: [] };
  }

  if (inFlightMigrations.has(userId)) {
    return inFlightMigrations.get(userId);
  }

  const run = (async () => {
    const allItems = collectUserLegacyWaterItems(userId, storage);
    const zeroItems = allItems.filter((item) => item.amount_ml <= 0);
    const positiveItems = allItems.filter((item) => item.amount_ml > 0);

    for (const z of zeroItems) {
      try {
        storage.removeItem(z.key);
      } catch {
        // Ignore storage errors
      }
    }

    if (positiveItems.length === 0) {
      return {
        attempted: false,
        entriesCreated: 0,
        migratedDates: [],
        alreadyMigratedDates: [],
      };
    }

    const payload = {
      items: positiveItems.slice(0, 90).map(({ date, amount_ml }) => ({
        date,
        amount_ml,
      })),
    };

    const response = await api.migrateWater(payload);
    const confirmedDates = new Set([
      ...(response.migrated_dates || []),
      ...(response.already_migrated_dates || []),
    ]);

    for (const item of positiveItems) {
      if (confirmedDates.has(item.date)) {
        try {
          storage.removeItem(item.key);
        } catch {
          // Ignore storage errors
        }
      }
    }

    return {
      attempted: true,
      entriesCreated: response.entries_created || 0,
      migratedDates: response.migrated_dates || [],
      alreadyMigratedDates: response.already_migrated_dates || [],
    };
  })();

  inFlightMigrations.set(userId, run);
  try {
    return await run;
  } finally {
    inFlightMigrations.delete(userId);
  }
}
