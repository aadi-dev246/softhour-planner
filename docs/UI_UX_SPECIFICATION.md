# Softhour Planner — UI/UX Specification

**Design Direction:** Cozy Nature (Warm, tactile, organic, calm)  
**Supported Viewports:** Mobile (`360px–767px`), Tablet (`768px–1023px`), Desktop (`1024px–1440px+`)

---

## 1. Global Layout & Navigation Architecture

### 1.1 Application Shell (Authenticated)
- **Desktop (`>= 1024px`):**
  - **Left Sidebar (`240px` fixed, collapsible to `72px` icon rail):**
    - Top: Softhour Planner botanical logo + tagline subtly on hover/header.
    - Primary Navigation (Phase 1 active):
      1. **Home** (`/`)
      2. **Habit Garden** (`/habits`)
      3. **Tasks** (`/tasks`)
      4. **Calendar** (`/calendar`)
      5. **Growth Garden** (`/garden`)
    - Secondary Navigation (Phase 2/3 modules, clearly badged `"Soon"` or enabled per phase flag):
      6. **Budget** (`/budget`)
      7. **Wellness** (`/wellness`)
      8. **Reading** (`/reading`)
      9. **Goals & Vision** (`/goals`)
    - Bottom Footer: Theme toggle pill (Sun / Moon), **Settings** (`/settings`), and User Profile chip with Sign Out action.
  - **Main Content Area:** Max width `1280px` centered with generous padding (`24px–32px`), soft background canvas, and a compact **Top Utility Bar** (page title, date/greeting on Home, quick-add trigger, and current Growth Points pill).
- **Mobile (`< 768px`):**
  - Collapsible top header with brand mark, current Growth Points pill, and theme/settings trigger.
  - **Bottom Navigation Bar** (5 primary items: *Home, Habits, Tasks, Calendar, Garden*) + *"More"* drawer for secondary modules and Settings.

### 1.2 Unauthenticated Shell
- Centered, split or card-based botanical layout with soft organic background shapes, theme toggle in the corner, and clean form focus.

---

## 2. Screen-by-Screen Specification

### Screen 1: Authentication — Login & Register (`/login`, `/register`)
- **Purpose:** Frictionless, welcoming entry into Softhour Planner.
- **Layout:**
  - Two-column on desktop: Left side features a Cozy Nature illustration + tagline (*"Your life, one calm dashboard."*) + 3 calm value bullets; Right side holds the rounded auth card.
  - Single-column centered card on mobile/tablet.
- **Components:**
  - Email input, Password input (with show/hide toggle), Display Name (Register only).
  - Primary CTA button (*"Enter Your Garden"* / *"Create Account"*).
  - Inline validation errors (e.g., invalid email, password strength hint) and accessible alert banner for server errors.
  - Link to switch between Login and Register.

---

### Screen 2: Home Dashboard (`/`)
- **Purpose:** Calm daily overview without sensory overload.
- **Layout (Desktop 12-column responsive grid):**
  - **Hero Greeting Banner (Full width):**
    - Time-aware greeting (*"Good evening, Aadi"*), formatted today's date, and a gentle daily summary (*"2 habits left to tend · 3 tasks for today"*).
    - Quick Action buttons: `+ Add Task`, `+ Log Habit`.
  - **Left/Main Column (8 cols):**
    - **Today's Tasks Card:** Lists up to 5 due-today or high-priority tasks. Inline checkbox to complete (triggers subtle confetti/leaf burst + `+GP` toast). Inline quick-add bar at top/bottom of card. Link: *"View all tasks →"*.
    - **Habit Garden Snapshot Card:** Horizontal/grid pills for today's active habits. One-tap check-in button changes pill from dormant bud to bloomed sage state. Link: *"Open Habit Garden →"*.
  - **Right Column (4 cols):**
    - **Growth Garden Mini-Card:** Live miniature SVG of the user's current tree stage, current GP progress bar to next stage, and *"Visit Garden"* button.
    - **Today's Schedule Card:** Chronological list of today's calendar events + due times. Empty state shows a peaceful illustration (*"Clear skies today — enjoy the calm."*).
  - **Bottom Row (Phase 2+ Modular Slots):**
    - Subtle, compact preview cards for *Wellness* and *Budget* when enabled, or clean hidden state in Phase 1 so the dashboard never feels broken or full of dead buttons.

---

### Screen 3: Habit Garden (`/habits`)
- **Purpose:** Manage daily/weekly habits with non-punitive botanical metaphors.
- **Layout:**
  - **Header:** Title *"Habit Garden"*, date selector (Today / Past 7 days), and `+ New Habit` primary button.
  - **Summary Strip:** 3 soft stat cards: *Tended Today*, *7-Day Gentle Rhythm (%)*, *Total Lifetime Tends*.
  - **Habit Cards Grid (2–3 columns desktop, 1 column mobile):**
    - Each card displays: Botanical icon, Habit title, frequency badge (e.g., *Daily*, *Mon/Wed/Fri*), 7-day mini dot history (filled sage circles for completed days, soft neutral rings for missed days—no red X marks), and a tactile **"Tend Habit"** toggle button.
    - Overflow menu (`...`) for *Edit* and *Archive/Delete*.
  - **Create/Edit Habit Modal/Drawer:**
    - Fields: Title, Intention/Notes, Frequency selector (`Daily`, `Weekdays`, `Weekends`, `Custom days` with day-of-week pills), Icon & Color picker.
- **UX States:**
  - Empty state: Friendly potted sprout illustration + *"Plant your first daily habit."*

---

### Screen 4: Tasks (`/tasks`)
- **Purpose:** Structured yet serene task management.
- **Layout:**
  - **Header:** Title *"Tasks"*, search input, and `+ New Task` button.
  - **Filter Bar:** Tabs (*Today*, *Upcoming*, *All*, *Completed*) + Priority filter dropdown (`All`, `High`, `Medium`, `Low`) + Category pill filter.
  - **Task List Container:**
    - Grouped cleanly (e.g., *Overdue*—styled gently in warm amber, never harsh red; *Today*; *Later*).
    - Each Task Row: Custom rounded checkbox, Task title, optional due date badge, priority dot/pill, category tag, and quick edit/delete actions on hover/focus.
    - Clicking a task opens a **Slide-over Detail Drawer** to edit title, notes, due date/time, priority, and category.
- **UX States:**
  - Empty state per tab (e.g., *"All caught up for today. Take a breath."*).

---

### Screen 5: Calendar (`/calendar`)
- **Purpose:** Visual time awareness combining events and task deadlines.
- **Layout:**
  - **Header:** Month/Year title, `< Today >` navigation, View switcher (`Month` | `Week` | `Agenda`), and `+ New Event` button.
  - **Month View:** Clean 7-column grid with rounded day cells, soft highlight on Today, compact event chips (color-coded), and subtle task-due indicators. Clicking a day selects it and opens/updates the **Day Detail Panel** on the right (or bottom sheet on mobile).
  - **Week / Agenda View:** Chronological list or time-grid of events for easy mobile and desktop reading.
  - **Create/Edit Event Modal:** Title, Date, Start/End time (or All-day toggle), Color tag, Description.

---

### Screen 6: Growth Garden (`/garden`) — Signature Experience
- **Purpose:** Interactive, rewarding sanctuary reflecting the user's real consistency.
- **Layout:**
  - **Top HUD:** Current Tree Stage name (e.g., *"Blooming Sapling"*), Total Growth Points, Progress bar to next stage, and *"How to Earn Points"* info popover.
  - **Centerpiece Interactive Canvas:**
    - Lush, illustrated Cozy Nature scene (ground hill, sky/twilight gradient matching Light/Dark theme, central animated SVG Tree, and placed decorations/flowers).
    - **Direct Tree Interaction:** Clicking/tapping the tree or pressing the **"Shake Tree"** button triggers a Framer Motion spring wobble, spawns falling leaves/petals/fireflies, and displays a gentle encouraging nature quote or milestone note.
  - **Bottom / Side Tabs:**
    1. **Decorations & Seeds:** Grid of unlockable botanical items (Wildflowers, Mossy Stone, Lantern, Songbird, Butterfly). Locked items show required GP or achievement; unlocked items can be toggled onto the garden scene.
    2. **Achievements:** Cards showing earned and in-progress badges with progress bars.
    3. **Growth Log:** Transparent, read-only ledger of recent GP earned (*"+15 GP · Tended 'Morning Walk'"*).

---

### Screen 7: User Settings (`/settings`)
- **Purpose:** Account, theme, and preference management.
- **Layout:** Clean vertical tabbed or sectioned card layout:
  - **Profile:** Display Name, Email (read-only or verified), Avatar icon selection.
  - **Appearance:** Large visual Theme Cards for **Light (Cozy Meadow)** and **Dark (Twilight Plum)** + Reduced Motion toggle.
  - **Preferences:** Start of week (`Monday` / `Sunday`), Time format (`12h` / `24h`), Timezone, Daily water goal (ml/glasses).
  - **Security:** Change password form (with show/hide toggles and policy validation) + Active Sessions list with current-session indicator and revocation confirmation.

---

### Screens 8–11: Phase 2 & 3 Modules (Architectural Placeholders)
- **Budget Planner (`/budget`):** Monthly summary cards, Recharts donut chart (by category) & bar chart (monthly trend), transaction table/list, and category budget sliders.
- **Wellness Corner (`/wellness`):** Interactive water glass/droplet counter, private mood journal & calendar, dedicated Sleep tab (overnight bedtime/wake-up logger, server-computed duration, and 7-day Recharts sleep duration chart), separate guided Breathing player, and 7/30-day Recharts wellness trends.
- **Calendar (`/calendar`):** Month and dedicated 7-day Week View switcher, Day Agenda, drag-and-drop rescheduling, recurring events, and optional dismissible Habit/Wellness scheduling suggestions.
- **Home Dashboard & Tasks:** Inline task quick-add on Today's Top Tasks and optional human-friendly `estimated_minutes` duration display/editing in Tasks.
- **Reading Library (`/reading`):** Filterable bookshelf grid (*Reading*, *Want to Read*, *Completed*), page progress bar, and quote/note drawer.
- **Goals & Vision Board (`/goals`):** Goal cards with milestone progress + Masonry-style Vision Board grid with affirmations and imagery.

---

## 3. Interaction & Motion Guidelines
- **Micro-interactions:** Checkbox completions use a gentle spring scale (`0.95 → 1.05 → 1.0`) and soft sage fill.
- **Page Transitions:** Subtle opacity + `6px` vertical slide (`180ms ease-out`).
- **Reduced Motion:** Respect `prefers-reduced-motion` and user settings toggle by disabling leaf particles, tree wobble, and slide distances.
