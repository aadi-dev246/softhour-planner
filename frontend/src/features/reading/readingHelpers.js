export const BOOK_STATUS_OPTIONS = [
  { value: "want_to_read", label: "Want to Read" },
  { value: "currently_reading", label: "Currently Reading" },
  { value: "paused", label: "Paused" },
  { value: "completed", label: "Completed" },
];

export const BOOK_STATUS_META = {
  want_to_read: { label: "Want to Read", badge: "neutral" },
  currently_reading: { label: "Currently Reading", badge: "sage" },
  paused: { label: "Paused", badge: "warning" },
  completed: { label: "Completed", badge: "success" },
};

export const BOOK_SORT_OPTIONS = [
  { value: "updated_desc", label: "Recently updated" },
  { value: "created_desc", label: "Recently added" },
  { value: "title_asc", label: "Title (A–Z)" },
];

export function isSafeHttpUrl(value) {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      Boolean(parsed.hostname)
    );
  } catch {
    return false;
  }
}

export function formatProgressLabel(currentPage = 0, totalPages = null, progressPct = null) {
  const safeCurrent = Number.isFinite(Number(currentPage)) ? Number(currentPage) : 0;
  if (totalPages != null && Number(totalPages) > 0) {
    const pct =
      progressPct != null
        ? progressPct
        : Math.round(Math.min(100, (safeCurrent / Number(totalPages)) * 100) * 10) / 10;
    return `${safeCurrent} / ${totalPages} pages (${pct}%)`;
  }
  return `Page ${safeCurrent}`;
}

export function buildBookFormInitialState(book = null) {
  if (book) {
    return {
      title: book.title || "",
      author: book.author || "",
      status: book.status || "want_to_read",
      totalPages: book.total_pages != null ? String(book.total_pages) : "",
      currentPage: book.current_page != null ? String(book.current_page) : "0",
      rating: book.rating != null ? String(book.rating) : "",
      coverImageUrl: book.cover_image_url || "",
      personalNotes: book.personal_notes || "",
      startedAt: book.started_at || "",
      completedAt: book.completed_at || "",
    };
  }
  return {
    title: "",
    author: "",
    status: "want_to_read",
    totalPages: "",
    currentPage: "0",
    rating: "",
    coverImageUrl: "",
    personalNotes: "",
    startedAt: "",
    completedAt: "",
  };
}

export function validateAndBuildBookPayload(formState) {
  const title = (formState.title || "").trim();
  if (!title) {
    return { error: "Book title is required.", payload: null };
  }

  const totalRaw = String(formState.totalPages ?? "").trim();
  let totalPages = null;
  if (totalRaw) {
    const num = Number(totalRaw);
    if (!Number.isInteger(num) || num < 1 || num > 50000) {
      return { error: "Total pages must be a whole number between 1 and 50,000.", payload: null };
    }
    totalPages = num;
  }

  const currentRaw = String(formState.currentPage ?? "0").trim();
  const currentPage = currentRaw === "" ? 0 : Number(currentRaw);
  if (!Number.isInteger(currentPage) || currentPage < 0 || currentPage > 50000) {
    return { error: "Current page must be a whole number of 0 or greater.", payload: null };
  }
  if (totalPages !== null && currentPage > totalPages) {
    return { error: "Current page cannot exceed total pages.", payload: null };
  }

  const ratingRaw = String(formState.rating ?? "").trim();
  let rating = null;
  if (ratingRaw) {
    const num = Number(ratingRaw);
    if (!Number.isInteger(num) || num < 1 || num > 5) {
      return { error: "Rating must be a whole number from 1 to 5.", payload: null };
    }
    rating = num;
  }

  const coverRaw = (formState.coverImageUrl || "").trim();
  let coverImageUrl = null;
  if (coverRaw) {
    if (!isSafeHttpUrl(coverRaw)) {
      return {
        error: "Cover image URL must start with http:// or https://.",
        payload: null,
      };
    }
    coverImageUrl = coverRaw;
  }

  return {
    error: "",
    payload: {
      title,
      author: (formState.author || "").trim() || null,
      status: formState.status || "want_to_read",
      total_pages: totalPages,
      current_page: currentPage,
      rating,
      cover_image_url: coverImageUrl,
      personal_notes: (formState.personalNotes || "").trim() || null,
      started_at: (formState.startedAt || "").trim() || null,
      completed_at: (formState.completedAt || "").trim() || null,
    },
  };
}

export function validateProgressUpdate(currentPageRaw, totalPages = null) {
  const raw = String(currentPageRaw ?? "").trim();
  const num = Number(raw);
  if (raw === "" || !Number.isInteger(num) || num < 0 || num > 50000) {
    return { error: "Current page must be a whole number of 0 or greater.", value: null };
  }
  if (totalPages != null && num > Number(totalPages)) {
    return { error: `Current page cannot exceed ${totalPages} total pages.`, value: null };
  }
  return { error: "", value: num };
}

export function validateQuoteInput({ quoteText, pageNumber, totalPages = null }) {
  const trimmed = (quoteText || "").trim();
  if (!trimmed) {
    return { error: "Quote text is required.", payload: null };
  }

  const pageRaw = String(pageNumber ?? "").trim();
  let parsedPage = null;
  if (pageRaw) {
    const num = Number(pageRaw);
    if (!Number.isInteger(num) || num < 1 || num > 50000) {
      return { error: "Page number must be a whole number of 1 or greater.", payload: null };
    }
    if (totalPages != null && num > Number(totalPages)) {
      return { error: `Page number cannot exceed ${totalPages} total pages.`, payload: null };
    }
    parsedPage = num;
  }

  return {
    error: "",
    payload: {
      quote_text: trimmed,
      page_number: parsedPage,
    },
  };
}

export function sanitizeDashboardReadingSummary(summary) {
  if (!summary || typeof summary !== "object") return null;
  const active = Array.isArray(summary.currently_reading)
    ? summary.currently_reading.slice(0, 2).map((b) => ({
        id: b.id,
        title: b.title,
        author: b.author || null,
        current_page: b.current_page ?? 0,
        total_pages: b.total_pages ?? null,
        progress_pct: b.progress_pct ?? null,
      }))
    : [];
  return {
    currently_reading_count: summary.currently_reading_count ?? 0,
    completed_count: summary.completed_count ?? 0,
    want_to_read_count: summary.want_to_read_count ?? 0,
    paused_count: summary.paused_count ?? 0,
    pages_read_this_month: summary.pages_read_this_month ?? 0,
    currently_reading: active,
  };
}
