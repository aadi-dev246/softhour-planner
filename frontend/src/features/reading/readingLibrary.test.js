import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import {
  buildBookFormInitialState,
  formatProgressLabel,
  isSafeHttpUrl,
  sanitizeDashboardReadingSummary,
  validateAndBuildBookPayload,
  validateProgressUpdate,
  validateQuoteInput,
} from "./readingHelpers.js";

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
        export { readingApi } from "./src/features/reading/readingApi.js";
        export { BookCard } from "./src/features/reading/components/BookCard.jsx";
        export { BookFormModal } from "./src/features/reading/components/BookFormModal.jsx";
        export { BookDetailDrawer } from "./src/features/reading/components/BookDetailDrawer.jsx";
        export { ReadingHistory } from "./src/features/reading/components/ReadingHistory.jsx";
        export { ReadingPreviewCard } from "./src/features/dashboard/components/ReadingPreviewCard.jsx";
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
  const code = result.outputFiles[0].text;
  const mod = { exports: {} };
  const fn = new Function("exports", "require", "module", code);
  fn(mod.exports, require, mod);
  cachedBundle = mod.exports;
  return cachedBundle;
}

test("readingApi constructs exact URLs, methods, and query parameters", async () => {
  const { readingApi } = await getBundle();
  const calls = [];
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url, method: init?.method, body: init?.body ? JSON.parse(init.body) : null });
    if (init?.method === "DELETE") {
      return new Response(null, { status: 204 });
    }
    return new Response(JSON.stringify({ id: 9, items: [] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  try {
    await readingApi.getSummary();
    await readingApi.listBooks({
      status: "currently_reading",
      q: "Garden",
      sort: "title_asc",
      page: 2,
      pageSize: 12,
    });
    await readingApi.createBook({ title: "The Secret Garden" });
    await readingApi.getBook(9);
    await readingApi.updateBook(9, { status: "completed" });
    await readingApi.updateProgress(9, { current_page: 50, note: "Ch 3" });
    await readingApi.createQuote(9, { quote_text: "Tend a rose" });
    await readingApi.deleteQuote(9, 4);
    await readingApi.deleteBook(9);

    assert.deepEqual(
      calls.map((c) => `${c.method} ${c.url}`),
      [
        "GET /api/v1/reading/summary",
        "GET /api/v1/reading/books?status=currently_reading&q=Garden&sort=title_asc&page=2&page_size=12",
        "POST /api/v1/reading/books",
        "GET /api/v1/reading/books/9",
        "PATCH /api/v1/reading/books/9",
        "PUT /api/v1/reading/books/9/progress",
        "POST /api/v1/reading/books/9/quotes",
        "DELETE /api/v1/reading/books/9/quotes/4",
        "DELETE /api/v1/reading/books/9",
      ]
    );
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test("book validation enforces page bounds, rating bounds, and safe cover URLs", () => {
  assert.equal(isSafeHttpUrl("https://example.com/book.jpg"), true);
  assert.equal(isSafeHttpUrl("javascript:alert(1)"), false);
  assert.equal(isSafeHttpUrl("data:text/html,hi"), false);

  const init = buildBookFormInitialState();
  assert.equal(init.status, "want_to_read");

  // Unknown total pages allowed
  const unknownTotal = validateAndBuildBookPayload({
    ...init,
    title: "Braiding Sweetgrass",
    currentPage: "45",
    totalPages: "",
  });
  assert.equal(unknownTotal.error, "");
  assert.equal(unknownTotal.payload.total_pages, null);
  assert.equal(unknownTotal.payload.current_page, 45);

  // current_page > total_pages rejected
  assert.match(
    validateAndBuildBookPayload({
      ...init,
      title: "Too Far",
      totalPages: "100",
      currentPage: "101",
    }).error,
    /cannot exceed total pages/
  );

  // Unsafe cover URL rejected
  assert.match(
    validateAndBuildBookPayload({
      ...init,
      title: "Bad Cover",
      coverImageUrl: "javascript:alert(1)",
    }).error,
    /http:\/\/ or https:\/\//
  );
});

test("progress, unknown page formatting, and quote validation behave accurately", () => {
  assert.equal(formatProgressLabel(42, null, null), "Page 42");
  assert.equal(formatProgressLabel(50, 200, 25), "50 / 200 pages (25%)");

  assert.equal(validateProgressUpdate("30", 200).value, 30);
  assert.match(validateProgressUpdate("201", 200).error, /cannot exceed 200/);
  assert.match(validateProgressUpdate("-1", null).error, /0 or greater/);

  assert.match(validateQuoteInput({ quoteText: "  ", pageNumber: "" }).error, /required/);
  assert.match(
    validateQuoteInput({ quoteText: "Nice line", pageNumber: "300", totalPages: 250 }).error,
    /cannot exceed 250/
  );
});

test("BookCard, ReadingHistory, and ReadingPreviewCard protect privacy and render all states", async () => {
  const { BookCard, BookFormModal, BookDetailDrawer, ReadingHistory, ReadingPreviewCard, ThemeProvider } =
    await getBundle();

  // BookCard excludes private personal_notes and handles unknown total_pages without progressbar
  const cardHtml = renderToStaticMarkup(
    React.createElement(
      ThemeProvider,
      null,
      React.createElement(BookCard, {
        book: {
          id: 1,
          title: "Quiet Mind",
          author: "A. Author",
          status: "currently_reading",
          current_page: 42,
          total_pages: null,
          progress_pct: null,
          personal_notes: "SECRET_PRIVATE_NOTE",
          quotes: [{ id: 1, quote_text: "SECRET_QUOTE" }],
        },
        onOpen: () => {},
      })
    )
  );
  assert.match(cardHtml, /Quiet Mind/);
  assert.match(cardHtml, /Page 42/);
  assert.doesNotMatch(cardHtml, /SECRET_PRIVATE_NOTE/);
  assert.doesNotMatch(cardHtml, /SECRET_QUOTE/);
  assert.doesNotMatch(cardHtml, /role="progressbar"/);

  // ReadingHistory displays signed positive and negative corrections
  const historyHtml = renderToStaticMarkup(
    React.createElement(
      ThemeProvider,
      null,
      React.createElement(ReadingHistory, {
        logs: [
          { id: 1, log_date: "2026-12-24", previous_page: 0, new_page: 50, pages_read: 50 },
          { id: 2, log_date: "2026-12-25", previous_page: 50, new_page: 40, pages_read: -10 },
        ],
      })
    )
  );
  assert.match(historyHtml, /\+50 pages/);
  assert.match(historyHtml, /-10 pages/);

  // ReadingPreviewCard strips private notes/quotes and renders error retry state cleanly
  const sanitized = sanitizeDashboardReadingSummary({
    currently_reading_count: 1,
    completed_count: 2,
    want_to_read_count: 3,
    pages_read_this_month: 85,
    currently_reading: [
      {
        id: 1,
        title: "Deep Work",
        author: "Cal Newport",
        current_page: 100,
        total_pages: 200,
        progress_pct: 50,
        personal_notes: "SHOULD_NOT_APPEAR",
      },
    ],
  });
  assert.equal("personal_notes" in sanitized.currently_reading[0], false);

  const previewHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(
        ThemeProvider,
        null,
        React.createElement(ReadingPreviewCard, {
          summary: sanitized,
          loading: false,
          error: "",
        })
      )
    )
  );
  assert.match(previewHtml, /Deep Work/);
  assert.match(previewHtml, /2 completed/);
  assert.doesNotMatch(previewHtml, /SHOULD_NOT_APPEAR/);

  const errorPreviewHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(
        ThemeProvider,
        null,
        React.createElement(ReadingPreviewCard, {
          summary: null,
          loading: false,
          error: "Reading service unavailable",
          onRetry: () => {},
        })
      )
    )
  );
  assert.match(errorPreviewHtml, /role="alert"/);
  assert.match(errorPreviewHtml, /Retry/);

  // FormModal and DetailDrawer render cleanly
  const modalHtml = renderToStaticMarkup(
    React.createElement(
      ThemeProvider,
      null,
      React.createElement(BookFormModal, {
        isOpen: true,
        onClose: () => {},
        onSubmit: () => {},
      })
    )
  );
  assert.match(modalHtml, /Add Book/);

  const drawerHtml = renderToStaticMarkup(
    React.createElement(
      ThemeProvider,
      null,
      React.createElement(BookDetailDrawer, {
        isOpen: true,
        book: {
          id: 1,
          title: "Deep Work",
          status: "currently_reading",
          current_page: 100,
          total_pages: 200,
          progress_pct: 50,
          quotes: [],
          progress_logs: [],
        },
        onClose: () => {},
        onEdit: () => {},
        onDelete: () => {},
        onStatusChange: () => {},
        onSaveProgress: () => {},
        onAddQuote: () => {},
        onDeleteQuote: () => {},
      })
    )
  );
  assert.match(drawerHtml, /Change status to Completed explicitly/);
});

test("BookCard blocks unsafe cover URLs and BookDetailDrawer renders loading and error states", async () => {
  const { BookCard, BookDetailDrawer, ThemeProvider } = await getBundle();

  const unsafeCardHtml = renderToStaticMarkup(
    React.createElement(
      ThemeProvider,
      null,
      React.createElement(BookCard, {
        book: {
          id: 2,
          title: "Safe Fallback",
          status: "want_to_read",
          current_page: 0,
          cover_image_url: "javascript:alert(1)",
        },
        onOpen: () => {},
      })
    )
  );
  assert.doesNotMatch(unsafeCardHtml, /<img/);

  const drawerLoadingHtml = renderToStaticMarkup(
    React.createElement(
      ThemeProvider,
      null,
      React.createElement(BookDetailDrawer, {
        isOpen: true,
        book: null,
        loading: true,
        onClose: () => {},
        onEdit: () => {},
        onDelete: () => {},
        onStatusChange: () => {},
        onSaveProgress: () => {},
        onAddQuote: () => {},
        onDeleteQuote: () => {},
      })
    )
  );
  assert.match(drawerLoadingHtml, /Book Details/);

  const drawerErrorHtml = renderToStaticMarkup(
    React.createElement(
      ThemeProvider,
      null,
      React.createElement(BookDetailDrawer, {
        isOpen: true,
        book: {
          id: 1,
          title: "Deep Work",
          status: "currently_reading",
          current_page: 10,
          quotes: [],
          progress_logs: [],
        },
        error: "Unable to load book details.",
        onClose: () => {},
        onEdit: () => {},
        onDelete: () => {},
        onStatusChange: () => {},
        onSaveProgress: () => {},
        onAddQuote: () => {},
        onDeleteQuote: () => {},
      })
    )
  );
  assert.match(drawerErrorHtml, /role="alert"/);
  assert.match(drawerErrorHtml, /Unable to load book details\./);
});
