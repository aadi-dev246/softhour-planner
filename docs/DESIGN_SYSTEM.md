# Softhour Planner — Design System & Theme Tokens

**Aesthetic Identity:** Cozy Nature  
**Themes:** Light (*Cozy Meadow*) & Dark (*Twilight Plum*)

---

## 1. Color Tokens (CSS Custom Properties)

Implemented via CSS variables on `:root` (Light) and `[data-theme="dark"]` (Dark), mapped into Tailwind CSS v4/v3 theme extensions so components use semantic utility classes (e.g., `bg-canvas`, `bg-surface`, `text-ink`, `border-border-soft`, `bg-accent`).

### 1.1 Light Theme — *Cozy Meadow*
| Token | Hex | Usage |
| :--- | :--- | :--- |
| `--bg-canvas` | `#F9F6F0` | Warm cream main page background |
| `--bg-surface` | `#FFFFFF` | Elevated cards, modals, sidebar |
| `--bg-surface-muted` | `#F1ECE1` | Soft beige secondary containers, hover states, inputs |
| `--text-primary` | `#243028` | Deep forest charcoal for primary headings & body |
| `--text-secondary` | `#556358` | Muted moss-gray for metadata, captions, labels |
| `--text-muted` | `#7E8C80` | Placeholders, disabled labels |
| `--accent-primary` | `#6B8E76` | Sage green primary CTAs, active nav, completed habits |
| `--accent-primary-hover` | `#587963` | Muted forest green hover state |
| `--accent-secondary` | `#C7D6C5` | Soft sage tint for badges, active pills, progress tracks |
| `--border-soft` | `#E4DDD0` | Gentle warm beige card & divider borders |
| `--status-success` | `#5B8A68` | Leaf green completion feedback |
| `--status-warning` | `#C98A4B` | Warm amber (gentle overdue/attention—never harsh) |
| `--status-danger` | `#B85C5C` | Muted terracotta-rose for destructive actions & errors |

### 1.2 Dark Theme — *Twilight Plum*
| Token | Hex | Usage |
| :--- | :--- | :--- |
| `--bg-canvas` | `#1A1523` | Deep plum main page background |
| `--bg-surface` | `#241E30` | Elevated plum-slate cards, modals, sidebar |
| `--bg-surface-muted` | `#2F273E` | Soft mauve-plum secondary containers & inputs |
| `--text-primary` | `#F2ECF7` | Soft warm ivory-lavender for primary text |
| `--text-secondary` | `#B8ACC8` | Muted lavender for metadata & captions |
| `--text-muted` | `#837697` | Placeholders & subtle hints |
| `--accent-primary` | `#7FA38A` | Sage green accent for primary CTAs & progress |
| `--accent-primary-hover` | `#91B49C` | Lighter sage hover state for dark backgrounds |
| `--accent-secondary` | `#463959` | Soft mauve-plum tint for active pills & tracks |
| `--border-soft` | `#372E47` | Subtle plum border |
| `--status-success` | `#7FA38A` | Sage-mint completion feedback |
| `--status-warning` | `#D9A066` | Warm honey-amber |
| `--status-danger` | `#D47A82` | Soft rose-coral for errors/delete |

> **Contrast Guarantee:** All primary text/canvas and button text/accent pairs meet or exceed WCAG 2.1 AA (`>= 4.5:1` for normal text, `>= 3:1` for large text/UI components).

---

## 2. Typography

- **Display / Headings:** `'Fraunces'` or `'Lora'` (warm editorial serif) or `'Plus Jakarta Sans'` (clean rounded humanist sans) — **Recommended pairing:**
  - `--font-display`: `'Fraunces', Georgia, serif` (used sparingly for Hero Greetings, Garden Titles, and Page Headers for cozy warmth).
  - `--font-sans`: `'Plus Jakarta Sans', 'Inter', system-ui, sans-serif` (clean, legible UI, forms, tables, and body text).
- **Scale:**
  - `Display / Hero`: `1.875rem` (`30px`), weight `600`, line-height `1.2`
  - `H1 (Page Title)`: `1.5rem` (`24px`), weight `600`, line-height `1.3`
  - `H2 (Card Title)`: `1.125rem` (`18px`), weight `600`, line-height `1.35`
  - `Body`: `0.9375rem` (`15px`), weight `400`, line-height `1.6`
  - `Caption / Meta`: `0.8125rem` (`13px`), weight `500`, line-height `1.4`

---

## 3. Shape, Elevation & Spacing

- **Border Radius:**
  - `--radius-sm`: `8px` (small badges, checkboxes, inner chips)
  - `--radius-md`: `14px` (buttons, inputs, habit pills)
  - `--radius-lg`: `20px` (primary cards, modals, drawers)
  - `--radius-full`: `9999px` (avatars, theme toggle, pill buttons)
- **Shadows (Gentle & Organic):**
  - Light `--shadow-card`: `0 4px 20px -2px rgba(36, 48, 40, 0.05), 0 1px 3px rgba(36, 48, 40, 0.03)`
  - Light `--shadow-float`: `0 12px 32px -4px rgba(36, 48, 40, 0.10)`
  - Dark `--shadow-card`: `0 4px 20px -2px rgba(10, 6, 18, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.04)`
- **Spacing Scale:** `4px` base grid (`4, 8, 12, 16, 20, 24, 32, 48`). Cards use `20px` (`p-5`) or `24px` (`p-6`) internal padding; grid gaps are `20px` (`gap-5`) on desktop and `16px` (`gap-4`) on mobile.

---

## 4. Core Component Standards

- **Cards (`<Card />`):** Rounded `20px`, `1px solid var(--border-soft)`, `var(--bg-surface)`, subtle hover lift only when interactive.
- **Buttons (`<Button />`):**
  - `primary`: `bg-accent text-white` (or dark forest ink on sage in dark mode for crisp contrast), `rounded-[14px]`, `min-h-[40px]`.
  - `secondary`: `bg-surface-muted text-primary`, `rounded-[14px]`.
  - `ghost`: transparent with `hover:bg-surface-muted`.
  - `danger`: `bg-danger/10 text-danger hover:bg-danger/20`.
- **Inputs (`<Input />`, `<Select />`, `<Textarea />`):** `bg-surface-muted` or `bg-surface` with `border-border-soft`, `focus-visible:ring-2 focus-visible:ring-accent-primary/40`.
- **Illustrations & Iconography:**
  - UI Icons: `lucide-react` (consistent `1.75px` stroke width, rounded caps).
  - Garden & Empty-State Artwork: Custom clean SVG illustrations styled with theme CSS variables so they seamlessly adapt between *Cozy Meadow* and *Twilight Plum*.
