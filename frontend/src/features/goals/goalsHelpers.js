export const GOAL_HORIZONS = [
  { value: "short_term", label: "Short Term" },
  { value: "quarterly", label: "Quarterly" },
  { value: "yearly", label: "Yearly" },
  { value: "life", label: "Life" },
];

export const HORIZON_LABEL_MAP = Object.fromEntries(
  GOAL_HORIZONS.map((h) => [h.value, h.label])
);

export const GOAL_PRIORITIES = [
  { value: "low", label: "Low", badge: "neutral" },
  { value: "medium", label: "Medium", badge: "sage" },
  { value: "high", label: "High", badge: "warning" },
];

export const PRIORITY_MAP = Object.fromEntries(
  GOAL_PRIORITIES.map((p) => [p.value, p])
);

export const GOAL_STATUS_MAP = {
  active: { label: "Active", badge: "sage" },
  completed: { label: "Completed", badge: "success" },
};

export const GOAL_SORTS = [
  { value: "updated_desc", label: "Recently Updated" },
  { value: "created_desc", label: "Newest First" },
  { value: "target_date_asc", label: "Target Date" },
  { value: "priority_desc", label: "Highest Priority" },
  { value: "progress_desc", label: "Highest Progress" },
  { value: "title_asc", label: "Title (A–Z)" },
];

export const VISION_BOARD_SORTS = [
  { value: "position_asc", label: "Custom Order" },
  { value: "created_desc", label: "Newest First" },
  { value: "title_asc", label: "Title (A–Z)" },
];

export function isSafeHttpUrl(value) {
  if (value === null || value === undefined) return true;
  const trimmed = String(value).trim();
  if (!trimmed) return true;
  if (trimmed.length > 500 || /\s/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function buildGoalFormInitialState(goal = null) {
  if (!goal) {
    return {
      title: "",
      description: "",
      category: "",
      horizon: "quarterly",
      priority: "medium",
      progress_mode: "milestones",
      manual_progress_pct: 0,
      start_date: "",
      target_date: "",
      cover_image_url: "",
    };
  }
  return {
    title: goal.title || "",
    description: goal.description || "",
    category: goal.category || "",
    horizon: goal.horizon || "quarterly",
    priority: goal.priority || "medium",
    progress_mode: goal.progress_mode || "milestones",
    manual_progress_pct:
      goal.manual_progress_pct !== undefined && goal.manual_progress_pct !== null
        ? Number(goal.manual_progress_pct)
        : 0,
    start_date: goal.start_date || "",
    target_date: goal.target_date || "",
    cover_image_url: goal.cover_image_url || "",
  };
}

export function validateAndBuildGoalPayload(form) {
  const errors = {};
  const title = (form.title || "").trim();
  if (!title) {
    errors.title = "Goal title is required.";
  } else if (title.length > 200) {
    errors.title = "Goal title cannot exceed 200 characters.";
  }

  const category = (form.category || "").trim();
  if (category.length > 60) {
    errors.category = "Category cannot exceed 60 characters.";
  }

  const rawPct = form.manual_progress_pct;
  const pctNum = Number(rawPct === "" || rawPct === null || rawPct === undefined ? 0 : rawPct);
  if (!Number.isInteger(pctNum) || pctNum < 0 || pctNum > 100) {
    errors.manual_progress_pct = "Manual progress must be a whole number from 0 to 100.";
  }

  const startDate = form.start_date || null;
  const targetDate = form.target_date || null;
  if (startDate && targetDate && targetDate < startDate) {
    errors.target_date = "Target date cannot be earlier than start date.";
  }

  const coverUrl = (form.cover_image_url || "").trim();
  if (coverUrl && !isSafeHttpUrl(coverUrl)) {
    errors.cover_image_url = "Cover image URL must be a valid http or https URL.";
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors, payload: null };
  }

  return {
    valid: true,
    errors: {},
    payload: {
      title,
      description: (form.description || "").trim() || null,
      category: category || null,
      horizon: form.horizon || "quarterly",
      priority: form.priority || "medium",
      progress_mode: form.progress_mode || "milestones",
      manual_progress_pct: pctNum,
      start_date: startDate,
      target_date: targetDate,
      cover_image_url: coverUrl || null,
    },
  };
}

export function validateAndBuildMilestonePayload(form) {
  const title = (form.title || "").trim();
  if (!title) {
    return { valid: false, error: "Milestone title is required.", payload: null };
  }
  if (title.length > 200) {
    return { valid: false, error: "Milestone title cannot exceed 200 characters.", payload: null };
  }
  return {
    valid: true,
    error: "",
    payload: {
      title,
      due_date: form.due_date || null,
    },
  };
}

export function buildVisionFormInitialState(item = null) {
  if (!item) {
    return {
      title: "",
      affirmation: "",
      image_url: "",
      theme_group: "",
      goal_id: "",
    };
  }
  return {
    title: item.title || "",
    affirmation: item.affirmation || "",
    image_url: item.image_url || "",
    theme_group: item.theme_group || "",
    goal_id: item.goal_id ? String(item.goal_id) : "",
  };
}

export function validateAndBuildVisionItemPayload(form) {
  const errors = {};
  const title = (form.title || "").trim();
  if (!title) {
    errors.title = "Card title is required.";
  } else if (title.length > 160) {
    errors.title = "Card title cannot exceed 160 characters.";
  }

  const affirmation = (form.affirmation || "").trim();
  if (affirmation.length > 500) {
    errors.affirmation = "Affirmation cannot exceed 500 characters.";
  }

  const themeGroup = (form.theme_group || "").trim();
  if (themeGroup.length > 60) {
    errors.theme_group = "Theme group cannot exceed 60 characters.";
  }

  const imageUrl = (form.image_url || "").trim();
  if (imageUrl && !isSafeHttpUrl(imageUrl)) {
    errors.image_url = "Image URL must be a valid http or https URL.";
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors, payload: null };
  }

  const parsedGoalId = form.goal_id ? Number(form.goal_id) : null;

  return {
    valid: true,
    errors: {},
    payload: {
      title,
      affirmation: affirmation || null,
      image_url: imageUrl || null,
      theme_group: themeGroup || null,
      goal_id: Number.isInteger(parsedGoalId) && parsedGoalId > 0 ? parsedGoalId : null,
    },
  };
}

export function moveItemInList(items, fromIndex, toIndex) {
  if (
    !Array.isArray(items) ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return items;
  }
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function sanitizeDashboardGoalsSummary(summary) {
  if (!summary || typeof summary !== "object") return null;
  const nextGoal = summary.next_target_goal
    ? {
        id: summary.next_target_goal.id,
        title: summary.next_target_goal.title,
        progress_pct: Number(summary.next_target_goal.progress_pct ?? 0),
        target_date: summary.next_target_goal.target_date || null,
        horizon: summary.next_target_goal.horizon || "quarterly",
      }
    : null;

  return {
    total_goals: Number(summary.total_goals ?? 0),
    active_goals: Number(summary.active_goals ?? 0),
    completed_goals: Number(summary.completed_goals ?? 0),
    archived_goals: Number(summary.archived_goals ?? 0),
    vision_board_items: Number(summary.vision_board_items ?? 0),
    average_active_progress_pct: Number(summary.average_active_progress_pct ?? 0),
    next_target_goal: nextGoal,
  };
}
