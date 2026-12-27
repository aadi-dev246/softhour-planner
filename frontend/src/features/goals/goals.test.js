import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import {
  buildGoalFormInitialState,
  buildVisionFormInitialState,
  isSafeHttpUrl,
  moveItemInList,
  sanitizeDashboardGoalsSummary,
  validateAndBuildGoalPayload,
  validateAndBuildMilestonePayload,
  validateAndBuildVisionItemPayload,
} from "./goalsHelpers.js";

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
        export { goalsApi } from "./src/features/goals/goalsApi.js";
        export { GoalsOverview } from "./src/features/goals/GoalsOverview.jsx";
        export { GoalCard } from "./src/features/goals/GoalCard.jsx";
        export { GoalFormModal } from "./src/features/goals/GoalFormModal.jsx";
        export { GoalDetailDrawer } from "./src/features/goals/GoalDetailDrawer.jsx";
        export { MilestoneList } from "./src/features/goals/MilestoneList.jsx";
        export { VisionBoard } from "./src/features/goals/VisionBoard.jsx";
        export { VisionBoardCard } from "./src/features/goals/VisionBoardCard.jsx";
        export { VisionBoardFormModal } from "./src/features/goals/VisionBoardFormModal.jsx";
        export { GoalsPreviewCard } from "./src/features/dashboard/components/GoalsPreviewCard.jsx";
        export { TaskFormModal } from "./src/features/tasks/TaskFormModal.jsx";
        export { TaskDetailDrawer } from "./src/features/tasks/TaskDetailDrawer.jsx";
        export { HabitFormModal } from "./src/features/habits/HabitFormModal.jsx";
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

test("goalsApi exposes expected endpoints and query builders", async () => {
  const { goalsApi } = await getBundle();
  assert.equal(typeof goalsApi.getSummary, "function");
  assert.equal(typeof goalsApi.listGoals, "function");
  assert.equal(typeof goalsApi.createGoal, "function");
  assert.equal(typeof goalsApi.getGoal, "function");
  assert.equal(typeof goalsApi.updateGoal, "function");
  assert.equal(typeof goalsApi.deleteGoal, "function");
  assert.equal(typeof goalsApi.completeGoal, "function");
  assert.equal(typeof goalsApi.reopenGoal, "function");
  assert.equal(typeof goalsApi.archiveGoal, "function");
  assert.equal(typeof goalsApi.restoreGoal, "function");
  assert.equal(typeof goalsApi.createMilestone, "function");
  assert.equal(typeof goalsApi.updateMilestone, "function");
  assert.equal(typeof goalsApi.deleteMilestone, "function");
  assert.equal(typeof goalsApi.reorderMilestones, "function");
  assert.equal(typeof goalsApi.listVisionBoard, "function");
  assert.equal(typeof goalsApi.createVisionItem, "function");
  assert.equal(typeof goalsApi.updateVisionItem, "function");
  assert.equal(typeof goalsApi.deleteVisionItem, "function");
  assert.equal(typeof goalsApi.reorderVisionItems, "function");
});

test("goal validation enforces title, progress 0-100, date order, and HTTP/HTTPS URLs", () => {
  assert.equal(isSafeHttpUrl("https://example.com/a.jpg"), true);
  assert.equal(isSafeHttpUrl("http://example.com/a.jpg"), true);
  assert.equal(isSafeHttpUrl("javascript:alert(1)"), false);
  assert.equal(isSafeHttpUrl("data:text/html,hi"), false);
  assert.equal(isSafeHttpUrl("file:///etc/passwd"), false);

  const bad = validateAndBuildGoalPayload({
    title: "   ",
    manual_progress_pct: 101,
    start_date: "2026-06-10",
    target_date: "2026-06-01",
    cover_image_url: "javascript:alert(1)",
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.title);
  assert.ok(bad.errors.manual_progress_pct);
  assert.ok(bad.errors.target_date);
  assert.ok(bad.errors.cover_image_url);

  const badNeg = validateAndBuildGoalPayload({
    title: "Valid",
    manual_progress_pct: -1,
  });
  assert.equal(badNeg.valid, false);
  assert.ok(badNeg.errors.manual_progress_pct);

  // Switching progress_mode preserves stored manual_progress_pct
  const initial = buildGoalFormInitialState({
    title: "Half Marathon",
    progress_mode: "milestones",
    manual_progress_pct: 45,
  });
  const ok = validateAndBuildGoalPayload(initial);
  assert.equal(ok.valid, true);
  assert.equal(ok.payload.progress_mode, "milestones");
  assert.equal(ok.payload.manual_progress_pct, 45);
});

test("milestone and vision board validation & reorder helpers", () => {
  assert.equal(validateAndBuildMilestonePayload({ title: "  " }).valid, false);
  const msOk = validateAndBuildMilestonePayload({ title: " First 5k ", due_date: "2026-05-01" });
  assert.equal(msOk.valid, true);
  assert.equal(msOk.payload.title, "First 5k");

  const vbBad = validateAndBuildVisionItemPayload({
    title: "",
    image_url: "data:image/png;base64,abc",
  });
  assert.equal(vbBad.valid, false);
  assert.ok(vbBad.errors.title);
  assert.ok(vbBad.errors.image_url);

  const vbInitial = buildVisionFormInitialState({
    id: 10,
    title: "Calm Desk",
    affirmation: "Steady focus",
    image_url: "https://example.com/desk.jpg",
    theme_group: "Home",
    goal_id: 5,
  });
  assert.equal(vbInitial.goal_id, "5");
  const vbOk = validateAndBuildVisionItemPayload({ ...vbInitial, goal_id: "" });
  assert.equal(vbOk.valid, true);
  assert.equal(vbOk.payload.goal_id, null);

  const reordered = moveItemInList([{ id: 1 }, { id: 2 }, { id: 3 }], 0, 2);
  assert.deepEqual(
    reordered.map((x) => x.id),
    [2, 3, 1]
  );
});

test("dashboard goals summary sanitization strips private descriptions and affirmations", () => {
  const safe = sanitizeDashboardGoalsSummary({
    total_goals: 4,
    active_goals: 2,
    completed_goals: 1,
    archived_goals: 1,
    vision_board_items: 3,
    average_active_progress_pct: 62,
    next_target_goal: {
      id: 7,
      title: "Learn Piano",
      progress_pct: 40,
      target_date: "2026-09-01",
      horizon: "yearly",
      description: "PRIVATE_GOAL_DESCRIPTION",
      affirmation: "PRIVATE_AFFIRMATION",
    },
  });
  assert.equal(safe.active_goals, 2);
  assert.equal(safe.average_active_progress_pct, 62);
  assert.equal(safe.next_target_goal.title, "Learn Piano");
  assert.equal("description" in safe.next_target_goal, false);
  assert.equal("affirmation" in safe.next_target_goal, false);
});

test("Goals, Vision Board, Dashboard preview, and Task/Habit Goal selectors render cleanly", async () => {
  const {
    GoalsOverview,
    GoalCard,
    GoalDetailDrawer,
    VisionBoard,
    GoalsPreviewCard,
    TaskFormModal,
    TaskDetailDrawer,
    HabitFormModal,
    ThemeProvider,
  } = await getBundle();

  const renderWithTheme = (el) =>
    renderToStaticMarkup(React.createElement(ThemeProvider, null, el));

  const sampleGoal = {
    id: 1,
    title: "Run Half Marathon",
    description: "Build endurance gently",
    horizon: "yearly",
    category: "Health",
    priority: "high",
    progress_mode: "milestones",
    manual_progress_pct: 20,
    progress_pct: 50,
    status: "active",
    start_date: "2026-01-01",
    target_date: "2026-10-01",
    cover_image_url: "https://example.com/run.jpg",
    is_archived: false,
    milestones_total: 2,
    milestones_completed: 1,
    linked_tasks_count: 1,
    linked_habits_count: 1,
    milestones: [
      { id: 11, title: "5k run", is_completed: true, due_date: "2026-03-01", sort_order: 0 },
      { id: 12, title: "10k run", is_completed: false, due_date: "2026-06-01", sort_order: 1 },
    ],
    linked_tasks: [{ id: 21, title: "Buy running shoes", status: "todo", priority: "medium" }],
    linked_habits: [{ id: 31, title: "Morning stretch", frequency_type: "daily", color: "sage" }],
  };

  const overviewHtml = renderWithTheme(
    React.createElement(GoalsOverview, {
      summary: {
        total_goals: 3,
        active_goals: 2,
        completed_goals: 1,
        archived_goals: 0,
        vision_board_items: 2,
        average_active_progress_pct: 55,
        next_target_goal: {
          id: 1,
          title: "Run Half Marathon",
          progress_pct: 50,
          target_date: "2026-10-01",
          horizon: "yearly",
        },
      },
    })
  );
  assert.match(overviewHtml, /Active Goals/);
  assert.match(overviewHtml, /55% average progress/);

  const cardHtml = renderWithTheme(
    React.createElement(GoalCard, {
      goal: sampleGoal,
      onOpenDetail: () => {},
      onEdit: () => {},
      onRequestComplete: () => {},
      onRequestReopen: () => {},
      onArchiveToggle: () => {},
      onRequestDelete: () => {},
    })
  );
  assert.match(cardHtml, /Run Half Marathon/);
  assert.match(cardHtml, /50%/);
  assert.match(cardHtml, /Milestones \(1\/2\)/);

  const drawerHtml = renderWithTheme(
    React.createElement(GoalDetailDrawer, {
      goal: sampleGoal,
      isOpen: true,
      onClose: () => {},
      onEdit: () => {},
      onRequestComplete: () => {},
      onRequestReopen: () => {},
      onArchiveToggle: () => {},
      onRequestDelete: () => {},
      onCreateMilestone: () => {},
      onUpdateMilestone: () => {},
      onReorderMilestones: () => {},
      onRequestDeleteMilestone: () => {},
    })
  );
  assert.match(drawerHtml, /5k run/);
  assert.match(drawerHtml, /Buy running shoes/);
  assert.match(drawerHtml, /Morning stretch/);

  const emptyVbHtml = renderWithTheme(
    React.createElement(VisionBoard, {
      items: [],
      goals: [sampleGoal],
      onGoalFilterChange: () => {},
      onThemeFilterChange: () => {},
      onSortChange: () => {},
      onOpenCreate: () => {},
      onEdit: () => {},
      onRequestDelete: () => {},
      onReorder: () => {},
    })
  );
  assert.match(emptyVbHtml, /Your Vision Board is open space/);
  assert.match(emptyVbHtml, /Add First Card/);

  const previewHtml = renderWithTheme(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(GoalsPreviewCard, {
        summary: {
          total_goals: 2,
          active_goals: 1,
          completed_goals: 1,
          archived_goals: 0,
          vision_board_items: 2,
          average_active_progress_pct: 50,
          next_target_goal: {
            id: 1,
            title: "Run Half Marathon",
            progress_pct: 50,
            target_date: "2026-10-01",
            horizon: "yearly",
            description: "SECRET_DESC",
          },
        },
      })
    )
  );
  assert.match(previewHtml, /Goals &amp; Vision/);
  assert.match(previewHtml, /Run Half Marathon/);
  assert.equal(previewHtml.includes("SECRET_DESC"), false);

  const errorPreviewHtml = renderWithTheme(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(GoalsPreviewCard, {
        error: "Unable to load goals summary.",
        onRetry: () => {},
      })
    )
  );
  assert.match(errorPreviewHtml, /Unable to load goals summary/);
  assert.match(errorPreviewHtml, /Retry/);

  const taskFormHtml = renderWithTheme(
    React.createElement(TaskFormModal, {
      isOpen: true,
      onClose: () => {},
      onSubmit: () => {},
      goals: [sampleGoal],
    })
  );
  assert.match(taskFormHtml, /Linked Goal \(Optional\)/);
  assert.match(taskFormHtml, /Run Half Marathon/);

  const taskDrawerHtml = renderWithTheme(
    React.createElement(TaskDetailDrawer, {
      task: { id: 21, title: "Buy shoes", status: "todo", priority: "medium", goal_id: 1 },
      isOpen: true,
      onClose: () => {},
      onSave: () => {},
      onRequestDelete: () => {},
      goals: [sampleGoal],
    })
  );
  assert.match(taskDrawerHtml, /Linked Goal \(Optional\)/);

  const habitFormHtml = renderWithTheme(
    React.createElement(HabitFormModal, {
      isOpen: true,
      onClose: () => {},
      onSubmit: () => {},
      goals: [sampleGoal],
    })
  );
  assert.match(habitFormHtml, /Linked Goal \(Optional\)/);
  assert.match(habitFormHtml, /Run Half Marathon/);
});
