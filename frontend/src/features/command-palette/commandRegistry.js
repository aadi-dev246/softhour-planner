import { MODULE_REGISTRY } from "../../app/moduleRegistry.js";

const ROUTE_KEYWORDS = {
  dashboard: "home summary overview",
  habits: "habit garden daily streak",
  tasks: "todo checklist due",
  calendar: "schedule week month events",
  budget: "finance expenses savings",
  reading: "books library quotes",
  goals: "milestones vision board",
  wellness: "water mood sleep breathing",
  garden: "tree points achievements decorations",
  settings: "preferences theme security export",
};

export function buildStaticCommands({ isDark = false, reducedMotion = false } = {}) {
  const navCommands = MODULE_REGISTRY.map((mod) => ({
    id: `nav:${mod.key}`,
    group: "Navigation",
    kind: "navigate",
    label: mod.label === "Home" ? "Go to Dashboard" : `Go to ${mod.label}`,
    subtitle: mod.path,
    to: mod.path,
    keywords: `${mod.label} ${mod.key} ${ROUTE_KEYWORDS[mod.key] || ""}`,
    iconKey: mod.key,
  }));

  const quickActions = [
    {
      id: "action:create-task",
      group: "Quick Actions",
      kind: "navigate",
      label: "Create Task",
      subtitle: "Open new task form",
      to: "/tasks?action=create",
      keywords: "new add todo task",
      iconKey: "tasks",
    },
    {
      id: "action:create-habit",
      group: "Quick Actions",
      kind: "navigate",
      label: "Create Habit",
      subtitle: "Plant a new daily habit",
      to: "/habits?action=create",
      keywords: "new add habit ritual",
      iconKey: "habits",
    },
    {
      id: "action:create-event",
      group: "Quick Actions",
      kind: "navigate",
      label: "Create Calendar Event",
      subtitle: "Schedule a new event",
      to: "/calendar?action=create",
      keywords: "new add schedule meeting event",
      iconKey: "calendar",
    },
    {
      id: "action:add-expense",
      group: "Quick Actions",
      kind: "navigate",
      label: "Add Expense",
      subtitle: "Log a budget transaction",
      to: "/budget?action=create",
      keywords: "new expense transaction spend budget",
      iconKey: "budget",
    },
    {
      id: "action:add-book",
      group: "Quick Actions",
      kind: "navigate",
      label: "Add Reading Book",
      subtitle: "Add a book to your library",
      to: "/reading?action=create",
      keywords: "new book reading library",
      iconKey: "reading",
    },
    {
      id: "action:create-goal",
      group: "Quick Actions",
      kind: "navigate",
      label: "Create Goal",
      subtitle: "Start a new personal goal",
      to: "/goals?action=create",
      keywords: "new add goal milestone",
      iconKey: "goals",
    },
    {
      id: "action:open-water",
      group: "Quick Actions",
      kind: "navigate",
      label: "Open Water Tracker",
      subtitle: "Log daily hydration",
      to: "/wellness?tab=water",
      keywords: "hydration water wellness",
      iconKey: "wellness",
    },
    {
      id: "action:open-mood",
      group: "Quick Actions",
      kind: "navigate",
      label: "Open Mood Journal",
      subtitle: "Record today's reflection",
      to: "/wellness?tab=mood",
      keywords: "mood journal reflection wellness",
      iconKey: "wellness",
    },
    {
      id: "action:open-sleep",
      group: "Quick Actions",
      kind: "navigate",
      label: "Open Sleep Tracker",
      subtitle: "Log bedtime and wake-up",
      to: "/wellness?tab=sleep",
      keywords: "sleep rest bedtime wellness",
      iconKey: "wellness",
    },
    {
      id: "action:customize-garden",
      group: "Quick Actions",
      kind: "navigate",
      label: "Customize Growth Garden",
      subtitle: "Arrange slots and seasonal theme",
      to: "/garden?customize=1",
      keywords: "garden decorations slots theme",
      iconKey: "garden",
    },
    {
      id: "action:export-data",
      group: "Quick Actions",
      kind: "navigate",
      label: "Export My Data",
      subtitle: "Download JSON, CSV, or ZIP backup",
      to: "/settings#export",
      keywords: "export backup json csv zip download",
      iconKey: "settings",
    },
  ];

  const preferenceCommands = [
    {
      id: "pref:toggle-theme",
      group: "Preferences",
      kind: "toggle_theme",
      label: isDark ? "Switch Theme to Cozy Meadow (Light)" : "Switch Theme to Twilight Plum (Dark)",
      subtitle: `Current: ${isDark ? "Twilight Plum" : "Cozy Meadow"}`,
      keywords: "theme dark light cozy meadow twilight plum",
      iconKey: "theme",
    },
    {
      id: "pref:toggle-reduced-motion",
      group: "Preferences",
      kind: "toggle_reduced_motion",
      label: reducedMotion ? "Disable Reduced Motion" : "Enable Reduced Motion",
      subtitle: `Current: ${reducedMotion ? "Reduced motion on" : "Standard motion"}`,
      keywords: "motion animation accessibility reduced",
      iconKey: "motion",
    },
  ];

  return [...quickActions, ...navCommands, ...preferenceCommands];
}

export function filterStaticCommands(commands, query) {
  const trimmed = String(query || "").trim().toLowerCase();
  if (!trimmed) return commands;
  return commands.filter((cmd) => {
    const haystack = `${cmd.label} ${cmd.subtitle || ""} ${cmd.keywords || ""}`.toLowerCase();
    return haystack.includes(trimmed);
  });
}

export function buildSearchResultGroups(searchPayload) {
  const results = searchPayload?.results;
  if (!results) return [];

  const groups = [
    {
      key: "tasks",
      title: "Tasks",
      items: (results.tasks || []).map((t) => ({
        id: `search:task:${t.id}`,
        group: "Tasks",
        kind: "navigate",
        label: t.title,
        subtitle: `${t.status}${t.due_date ? ` · Due ${t.due_date}` : ""}`,
        to: `/tasks`,
        iconKey: "tasks",
      })),
    },
    {
      key: "habits",
      title: "Habits",
      items: (results.habits || []).map((h) => ({
        id: `search:habit:${h.id}`,
        group: "Habits",
        kind: "navigate",
        label: h.title,
        subtitle: `Frequency: ${h.frequency_type}`,
        to: `/habits`,
        iconKey: "habits",
      })),
    },
    {
      key: "calendar_events",
      title: "Calendar Events",
      items: (results.calendar_events || []).map((ev) => ({
        id: `search:event:${ev.id}`,
        group: "Calendar Events",
        kind: "navigate",
        label: ev.title,
        subtitle: ev.start_at ? ev.start_at.slice(0, 10) : "Scheduled event",
        to: `/calendar`,
        iconKey: "calendar",
      })),
    },
    {
      key: "reading_books",
      title: "Reading Books",
      items: (results.reading_books || []).map((b) => ({
        id: `search:book:${b.id}`,
        group: "Reading Books",
        kind: "navigate",
        label: b.title,
        subtitle: `${b.author ? `${b.author} · ` : ""}${b.status}`,
        to: `/reading`,
        iconKey: "reading",
      })),
    },
    {
      key: "goals",
      title: "Goals",
      items: (results.goals || []).map((g) => ({
        id: `search:goal:${g.id}`,
        group: "Goals",
        kind: "navigate",
        label: g.title,
        subtitle: `Status: ${g.status}`,
        to: `/goals`,
        iconKey: "goals",
      })),
    },
    {
      key: "vision_board_items",
      title: "Vision Board",
      items: (results.vision_board_items || []).map((v) => ({
        id: `search:vision:${v.id}`,
        group: "Vision Board",
        kind: "navigate",
        label: v.title,
        subtitle: v.theme_group || "Vision Board",
        to: `/goals?tab=vision`,
        iconKey: "goals",
      })),
    },
  ];

  return groups.filter((g) => g.items.length > 0);
}

export function shouldOpenCommandPalette(event, { isAuthenticated = false } = {}) {
  if (!isAuthenticated || !event) return false;
  if (event.defaultPrevented) return false;
  if (event.altKey || event.shiftKey) return false;
  if (!(event.metaKey || event.ctrlKey)) return false;
  if (String(event.key || "").toLowerCase() !== "k") return false;

  const target = event.target;
  if (target && typeof target.tagName === "string") {
    const tag = target.tagName.toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") {
      return false;
    }
    if (target.isContentEditable) {
      return false;
    }
  }

  if (typeof document !== "undefined") {
    const existingModal = document.querySelector('[role="dialog"][aria-modal="true"]');
    if (existingModal) {
      return false;
    }
  }

  return true;
}

export function getNextActiveIndex(currentIndex, key, totalCount) {
  if (totalCount <= 0) return -1;
  if (key === "ArrowDown") {
    return currentIndex < 0 ? 0 : (currentIndex + 1) % totalCount;
  }
  if (key === "ArrowUp") {
    return currentIndex <= 0 ? totalCount - 1 : currentIndex - 1;
  }
  if (key === "Home") {
    return 0;
  }
  if (key === "End") {
    return totalCount - 1;
  }
  return currentIndex;
}
