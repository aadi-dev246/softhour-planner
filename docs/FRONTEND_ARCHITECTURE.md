# Softhour Planner — Frontend Architecture

**Stack:** React 18+, Vite, JavaScript (JSX), Tailwind CSS, React Router, Framer Motion, Recharts, Lucide React.

---

## 1. Architectural Principles

1. **Feature-Based Modularity:** Code is organized by domain module (`features/habits`, `features/tasks`, `features/garden`, etc.) rather than giant flat `components/` or `pages/` folders. Each feature owns its API hooks, types, and feature-specific components.
2. **Strict Separation of Concerns:**
   - **UI Components (`components/ui/`):** Pure, reusable primitives (`Button`, `Card`, `Modal`, `Badge`, `Toast`) with zero business logic.
   - **Services / API Layer (`lib/apiClient.js` + `features/*/*Api.js`):** Centralized HTTP client handling JWT attachment, 401 refresh/logout, and normalized error parsing.
   - **State Management:** Server state separated from client UI state.
3. **Route-Level Code Splitting:** Phase 2/3 modules and heavy views (like Recharts-heavy Budget/Wellness or Growth Garden) are lazy-loaded via `React.lazy` + `Suspense`.
4. **Zero-Flash Theme Hydration:** A tiny inline script or synchronous initializer reads `softhour_theme` from `localStorage` before React mounts and sets `data-theme="dark" | "light"` on `<html>`, then syncs with the user's backend profile once authenticated.

---

## 2. Directory Structure

```text
frontend/
├── public/
├── src/
│   ├── app/
│   │   ├── App.tsx                 # Root providers (Theme, Auth, Router, Toast)
│   │   ├── router.tsx              # Route definitions & ProtectedRoute guards
│   │   └── moduleRegistry.ts       # Feature flags / phase status for all 10 modules
│   ├── assets/
│   │   └── illustrations/          # Custom Cozy Nature SVGs (tree stages, empty states)
│   ├── components/
│   │   ├── layout/
│   │   │   ├── AppShell.tsx        # Sidebar + Mobile Bottom Nav + Top Bar
│   │   │   ├── Sidebar.tsx
│   │   │   └── MobileNav.tsx
│   │   └── ui/                     # Design system primitives (Button, Card, Input, Modal, Drawer, Toast)
│   ├── context/
│   │   ├── AuthContext.tsx         # JWT session, login/register/logout, current user
│   │   ├── ThemeContext.tsx        # Light/Dark theme + reduced motion state
│   │   └── ToastContext.tsx        # Calm notifications & "+GP" reward toasts
│   ├── features/
│   │   ├── auth/                   # LoginPage, RegisterPage
│   │   ├── dashboard/              # HomeDashboardPage, GreetingBanner, DashboardWidgets
│   │   ├── habits/                 # HabitsPage, HabitCard, HabitFormModal, habitsApi.ts
│   │   ├── tasks/                  # TasksPage, TaskRow, TaskDetailDrawer, tasksApi.ts
│   │   ├── calendar/               # CalendarPage, MonthGrid, AgendaView, EventModal, calendarApi.ts
│   │   ├── garden/                 # GrowthGardenPage, InteractiveTree, LeafParticles, GardenShop, gardenApi.ts
│   │   ├── settings/               # SettingsPage, ThemeSelector, PreferencesForm
│   │   ├── budget/                 # Phase 2 stub/module (Recharts)
│   │   ├── wellness/               # Phase 2 stub/module
│   │   ├── reading/                # Phase 3 stub/module
│   │   ├── goals/                  # Phase 3 stub/module
│   │   └── command-palette/        # CommandPaletteModal, commandRegistry.js, searchApi.js (Ctrl/Cmd + K)
│   ├── lib/
│   │   ├── apiClient.ts            # Fetch/Axios wrapper with auth header & error normalization
│   │   ├── dateUtils.ts            # Timezone-safe date formatting & week calculations
│   │   └── motion.ts               # Shared Framer Motion variants + reduced-motion helpers
│   ├── styles/
│   │   ├── tokens.css              # Light & Dark CSS custom properties
│   │   └── index.css               # Tailwind directives & base typography
│   └── main.tsx
├── .env.example
├── index.html
├── package.json
├── tailwind.config.ts
└── vite.config.ts
```

---

## 3. State Management Strategy

| State Type | Solution | Examples |
| :--- | :--- | :--- |
| **Auth & Session** | `AuthContext` | `user`, `accessToken`, `isAuthenticated`, `login()`, `logout()` |
| **Theme & UI Prefs** | `ThemeContext` | `theme` (`light` / `dark`), `reducedMotion`, `toggleTheme()` |
| **Server Data** | Feature hooks (or `@tanstack/react-query` if approved, otherwise clean custom `useAsyncResource` hooks with optimistic updates) | Tasks, Habits, Events, Garden State |
| **Local UI State** | `useState` / `useReducer` | Modal open/close, active filter tabs, selected calendar date |

*Note on dependencies:* Keeping dependencies minimal is a project rule. We can either use lightweight custom hooks + `AuthContext` for Phase 1 or `@tanstack/react-query` for caching/invalidation. Custom typed hooks + central event/refresh callbacks (e.g., refreshing Garden GP whenever a task/habit completes) keep the bundle lean and dependency count low.

---

## 4. Routing & Navigation Guards

- **Public Routes:** `/login`, `/register` (redirect to `/` if already authenticated).
- **Protected Routes (`<ProtectedRoute />`):**
  - `/` → `HomeDashboardPage`
  - `/habits` → `HabitsPage`
  - `/tasks` → `TasksPage`
  - `/calendar` → `CalendarPage`
  - `/garden` → `GrowthGardenPage`
  - `/settings` → `SettingsPage`
  - `/budget`, `/wellness`, `/reading`, `/goals` → Rendered via `moduleRegistry.ts` (either active feature in Phase 2/3 or clean *"Coming Soon in Phase X"* architectural preview page with zero broken API calls).

---

## 5. Growth Garden Animation Architecture

- Built with **inline responsive SVG + Framer Motion**:
  - Tree layers (`trunk`, `canopy`, `blossoms`, `decorations`) are modular SVG `<motion.g>` groups driven by `treeStage` (`1..5`).
  - **Shake Interaction:** Clicking the tree or "Shake Tree" triggers a spring keyframe animation (`rotate: [0, -2.5, 2.5, -1.5, 1, 0]`) and spawns `8–12` temporary leaf/petal particles with randomized horizontal drift and fade-out.
  - **Accessibility:** When `reducedMotion` is enabled, tree shake displays a gentle highlight pulse and the encouraging message without particle/rotation motion.
