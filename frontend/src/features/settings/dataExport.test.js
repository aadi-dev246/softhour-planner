import assert from "node:assert/strict";
import test from "node:test";
import { exportApi } from "./exportApi.js";
import {
  EXPORT_CSV_MODULES,
  extractFilenameFromContentDisposition,
  isValidExportCsvModule,
  triggerBlobDownload,
} from "./exportHelpers.js";

test("EXPORT_CSV_MODULES matches all 24 backend CSV_MODULE_SPECS", () => {
  assert.equal(EXPORT_CSV_MODULES.length, 24);
  assert.equal(isValidExportCsvModule("tasks"), true);
  assert.equal(isValidExportCsvModule("budget_transactions"), true);
  assert.equal(isValidExportCsvModule("sleep_logs"), true);
  assert.equal(isValidExportCsvModule("garden_point_events"), true);
  assert.equal(isValidExportCsvModule(""), false);
  assert.equal(isValidExportCsvModule("invalid_module"), false);
});

test("extractFilenameFromContentDisposition parses quoted, unquoted, UTF-8, and fallbacks", () => {
  assert.equal(
    extractFilenameFromContentDisposition(
      'attachment; filename="softhour-export-2026-12-27.json"',
      "fallback.json"
    ),
    "softhour-export-2026-12-27.json"
  );
  assert.equal(
    extractFilenameFromContentDisposition(
      "attachment; filename=softhour-export-tasks-2026-12-27.csv",
      "fallback.csv"
    ),
    "softhour-export-tasks-2026-12-27.csv"
  );
  assert.equal(
    extractFilenameFromContentDisposition(
      "attachment; filename*=UTF-8''softhour%20export.zip",
      "fallback.zip"
    ),
    "softhour export.zip"
  );
  assert.equal(
    extractFilenameFromContentDisposition('attachment; filename="../../evil.csv"', "fallback.csv"),
    "evil.csv"
  );
  assert.equal(extractFilenameFromContentDisposition("", "fallback.json"), "fallback.json");
  assert.equal(extractFilenameFromContentDisposition("malformed", "fallback.json"), "fallback.json");
});

test("triggerBlobDownload creates object URL, clicks anchor, and revokes URL", () => {
  const originalUrl = globalThis.URL;
  const originalDoc = globalThis.document;
  const clicked = [];
  const removed = [];
  const revoked = [];

  globalThis.URL = {
    createObjectURL: () => "blob:mock-123",
    revokeObjectURL: (u) => revoked.push(u),
  };
  globalThis.document = {
    createElement: (tag) => {
      assert.equal(tag, "a");
      return {
        style: {},
        click: () => clicked.push(true),
        remove: () => removed.push(true),
      };
    },
    body: {
      appendChild: () => {},
    },
  };

  try {
    const out = triggerBlobDownload({
      blob: new Blob(["hello"], { type: "text/plain" }),
      filename: "test.txt",
    });
    assert.equal(out, "test.txt");
    assert.equal(clicked.length, 1);
    assert.equal(removed.length, 1);
    assert.deepEqual(revoked, ["blob:mock-123"]);
  } finally {
    globalThis.URL = originalUrl;
    globalThis.document = originalDoc;
  }
});

test("exportApi handles JSON, CSV, ZIP downloads and rejects errors without downloading", async () => {
  const originalFetch = globalThis.fetch;
  const originalUrl = globalThis.URL;
  const originalDoc = globalThis.document;

  const requests = [];
  const downloads = [];
  const revoked = [];

  globalThis.URL = {
    createObjectURL: () => "blob:mock-dl",
    revokeObjectURL: (u) => revoked.push(u),
  };
  globalThis.document = {
    createElement: () => {
      const el = {
        style: {},
        href: "",
        download: "",
        click: () => downloads.push({ href: el.href, download: el.download }),
        remove: () => {},
      };
      return el;
    },
    body: { appendChild: () => {} },
  };

  try {
    // 1. JSON export
    globalThis.fetch = async (url) => {
      requests.push(url);
      return new Response('{"export_version":"1.0"}', {
        status: 200,
        headers: {
          "content-type": "application/json; charset=utf-8",
          "content-disposition": 'attachment; filename="softhour-export-2026-12-27.json"',
        },
      });
    };
    const jsonRes = await exportApi.downloadJson();
    assert.equal(requests.at(-1), "/api/v1/export/json");
    assert.equal(jsonRes.filename, "softhour-export-2026-12-27.json");
    assert.equal(downloads.at(-1).download, "softhour-export-2026-12-27.json");

    // 2. CSV export (never parsed as JSON)
    globalThis.fetch = async (url) => {
      requests.push(url);
      return new Response("id,title\r\n1,Task A\r\n", {
        status: 200,
        headers: {
          "content-type": "text/csv; charset=utf-8",
          "content-disposition": 'attachment; filename="softhour-export-tasks-2026-12-27.csv"',
        },
      });
    };
    const csvRes = await exportApi.downloadCsv("tasks");
    assert.equal(requests.at(-1), "/api/v1/export/csv?module=tasks");
    assert.equal(csvRes.filename, "softhour-export-tasks-2026-12-27.csv");

    // 3. ZIP export with fallback filename when header missing
    globalThis.fetch = async (url) => {
      requests.push(url);
      return new Response(new Uint8Array([80, 75, 3, 4]), {
        status: 200,
        headers: { "content-type": "application/zip" },
      });
    };
    const zipRes = await exportApi.downloadZipBundle();
    assert.equal(requests.at(-1), "/api/v1/export/bundle?format=zip");
    assert.equal(zipRes.filename, "softhour-export.zip");

    // 4. Invalid CSV module rejected before fetch
    const beforeCount = requests.length;
    await assert.rejects(() => exportApi.downloadCsv("not_a_module"), /valid module/i);
    assert.equal(requests.length, beforeCount);

    // 5. Server 500 error does not trigger download
    const dlCountBefore = downloads.length;
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ error: { code: "EXPORT_FAILED", message: "Export failed" } }), {
        status: 500,
        headers: { "content-type": "application/json" },
      });
    await assert.rejects(() => exportApi.downloadJson(), /Export failed/);
    assert.equal(downloads.length, dlCountBefore);
    assert.equal(revoked.length, 3);
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.URL = originalUrl;
    globalThis.document = originalDoc;
  }
});
