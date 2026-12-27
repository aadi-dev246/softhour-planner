import { Suspense, lazy } from "react";
import { BrowserRouter, Navigate, Outlet, Route, Routes } from "react-router-dom";
import { AppShell } from "../components/layout/AppShell";
import { LoginPage } from "../features/auth/LoginPage";
import { RegisterPage } from "../features/auth/RegisterPage";
import { ModulePlaceholderPage } from "../features/common/ModulePlaceholderPage";
import { HomeDashboardPage } from "../features/dashboard/HomeDashboardPage";
import { ProtectedRoute, PublicOnlyRoute } from "./ProtectedRoute";

const HabitsPage = lazy(() =>
  import("../features/habits/HabitsPage").then((m) => ({ default: m.HabitsPage }))
);
const TasksPage = lazy(() =>
  import("../features/tasks/TasksPage").then((m) => ({ default: m.TasksPage }))
);
const CalendarPage = lazy(() =>
  import("../features/calendar/CalendarPage").then((m) => ({ default: m.CalendarPage }))
);
const GrowthGardenPage = lazy(() =>
  import("../features/garden/GrowthGardenPage").then((m) => ({ default: m.GrowthGardenPage }))
);
const WellnessPage = lazy(() =>
  import("../features/wellness/pages/WellnessPage").then((m) => ({ default: m.WellnessPage }))
);
const BudgetPage = lazy(() =>
  import("../features/budget/pages/BudgetPage").then((m) => ({ default: m.BudgetPage }))
);
const ReadingLibraryPage = lazy(() =>
  import("../features/reading/pages/ReadingLibraryPage").then((m) => ({
    default: m.ReadingLibraryPage,
  }))
);
const GoalsVisionPage = lazy(() =>
  import("../features/goals/GoalsVisionPage").then((m) => ({
    default: m.GoalsVisionPage,
  }))
);
const SettingsPage = lazy(() =>
  import("../features/settings/SettingsPage").then((m) => ({ default: m.SettingsPage }))
);

function ProtectedShell() {
  return (
    <ProtectedRoute>
      <AppShell>
        <Suspense
          fallback={<div className="p-6 text-sm text-ink-muted">Loading view...</div>}
        >
          <Outlet />
        </Suspense>
      </AppShell>
    </ProtectedRoute>
  );
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/login"
          element={
            <PublicOnlyRoute>
              <LoginPage />
            </PublicOnlyRoute>
          }
        />
        <Route
          path="/register"
          element={
            <PublicOnlyRoute>
              <RegisterPage />
            </PublicOnlyRoute>
          }
        />

        <Route element={<ProtectedShell />}>
          <Route path="/" element={<HomeDashboardPage />} />
          <Route path="/habits" element={<HabitsPage />} />
          <Route path="/tasks" element={<TasksPage />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/garden" element={<GrowthGardenPage />} />
          <Route path="/budget" element={<BudgetPage />} />
          <Route path="/wellness" element={<WellnessPage />} />
          <Route path="/reading" element={<ReadingLibraryPage />} />
          <Route path="/goals" element={<GoalsVisionPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
