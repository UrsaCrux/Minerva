# Unified Task Management View (List & Diagram Toggle)

Create a list-based task view and management format as a secondary option in the `/tareas` route, accessible via an elegant cockpit toggle. This list view will enable immediate bulk task visibility, advanced filtering, sorting, and grouping, while preserving cohesive integration with the existing `TaskDetailsDialog` and the "Galactic Oversight" design system.

---

## 1. Feature Description

### Scale and Performance Context
- **Target Scale:** The site will scale slowly and linearly with a small, constant user base. High scalability over thousands of tasks is not a constraint; local client-side operations (filtering, sorting, grouping) will remain extremely fast and are preferred to ensure zero-lag operations.

### Core Requirements
- **Unified Controls Header:** A premium space-cockpit dashboard header at the top of the `/tareas` view featuring:
  - An orbital toggle switch to switch between **Diagrama** (Flowchart) and **Lista** (List View).
  - Search bar (telemetry scanner) to query task titles and descriptions.
  - Interactive Filter controls, Sort dropdowns, and Group-by selectors.
- **List View Layout:** A table or layered card-stack conforming to the "No-Line" rule (tonal shifts instead of 1px borders) displaying:
  - Task Title and Status (with colored status telemetry chips).
  - Priority (with visual color bars on the edge).
  - Commission/Team (using neon chip borders).
  - Avatars representing the main assignee and participants.
  - Quick action to open `TaskDetailsDialog` for progress tracking and task completion.
- **Completed Tasks Behavior:**
  - Hidden by default, matching the flowchart's initial state.
  - Controls: Controlled via the global "Mostrar completadas" toggle switch.
- **Personalized Telemetry:** Clear indicators showing whether the task is assigned to the current user (either as the main assignee `assigned_to` OR as a participant via `tasks_profiles`). Displays a glowing soft-purple background and custom labels.

---

## 2. Architecture Decisions & Technical Details

### State Management & Caching
1. **Lifting State Up:** Refactor data loading out of `<TaskFlowchart />` and lift it into the parent page component at `src/app/(user)/tareas/page.js`.
2. **Dynamic Caching Strategy:**
   - **Initial Load:** The page loads Teams, Profiles, and **Active Tasks only** (tasks where `status !== 'completado'`).
   - **Lazy-Load Completed Tasks:** When the user turns ON the "Mostrar completadas" toggle, the app performs a one-time lazy fetch to retrieve all completed tasks.
   - **Caching:** The completed tasks are merged into the local React state. Toggling "Mostrar completadas" OFF and ON again will read from this local state without triggering additional database queries.
3. **Synchronization:** Modifications in `TaskDetailsDialog` (e.g. marking a task as completed) will update the shared state immediately, updating both views concurrently.

### Hierarchy & Flat List Grouping (Option C)
- **Hierarchy Division of Labor:** Hierarchical dependency trees will be handled exclusively by the flowchart. The list view will render a clean, flat list of tasks.
- **Group-by Hito / Objetivo Principal:** A custom client-side grouping feature. When enabled, it identifies each task's root goal by tracing upwards through the self-referential `desbloquea` key until `desbloquea` is `null`. Tasks are grouped under collapsible header cards named after their respective root goal.

### Design Tokens Integration
Conforming to `DESIGN.md` rules:
- **Base Container:** Will sit on `surface_container_low` (#111124).
- **Rows:** Alternating rows will utilize `surface_container` (#17172d) and `surface` (#0d0d1c) backgrounds. **Strictly no solid border dividers.**
- **User Assigned Highlight:** Row will feature an ambient purple-cyan left border and a 0.05 opacity glowing backdrop shadow:
  - `box-shadow: inset 4px 0 0 var(--primary), 0 0 12px rgba(159, 163, 255, 0.08);`
- **Ghost Completed State:** Mark completed rows at 38% opacity and desaturated, unless specifically hovered.

---

## 3. Resolved Design Parameters

> [!NOTE]
> Below are the architectural design decisions aligned with user requirements.

- **Hierarchy Representation:** Option C selected. Flat list view with optional "Group by: Objetivo Principal" to aggregate subtasks under their root goal. Hierarchy navigation is deferred to the Flowchart.
- **Data Loading:** Active tasks are loaded in bulk on mount. Completed tasks are loaded lazily upon activating "Mostrar completadas" and cached locally.
- **Visibility:** Completed tasks are hidden by default.
- **"Mis Tareas" Definition:** Filtering by "Asignadas a mí" returns tasks where the user is either the main assignee (`assigned_to`) OR is listed as a participant in `tasks_profiles`.

---

## 4. Proposed Changes

```mermaid
graph TD
    Page["src/app/(user)/tareas/page.js<br>(Lifts State, Handles Toggle & Lazy Load Cache)"]
    Page --> Flow["src/app/components/TaskFlowchart.js<br>(Diagram View)"]
    Page --> List["src/app/components/TaskList.js<br>(List View - NEW)"]
    Page --> DB["src/app/utils/supa.js<br>(getActiveTasksWithProfiles, getCompletedTasksWithProfiles)"]
    List --> Dialog["src/app/components/TaskDetailsDialog.js<br>(Shared Details Dialog)"]
    Flow --> Dialog
```

### Component Structure

#### [MODIFY] [supa.js](file:///c:/code/Minerva/minerva-front/src/app/utils/supa.js)
- Add `getActiveTasksWithProfiles()` to fetch all active tasks in bulk with joined assignee and participant info.
- Add `getCompletedTasksWithProfiles()` to fetch all completed tasks in bulk with joined assignee and participant info.

#### [MODIFY] [page.js](file:///c:/code/Minerva/minerva-front/src/app/%28user%29/tareas/page.js)
- Convert `/tareas` page to a client component (`"use client"`).
- Lift state: Fetch teams, profiles, and active tasks on mount.
- Add `completedTasksLoaded` (boolean) to track completed cache state.
- Add toggle state `viewMode` ("diagrama" | "lista").
- Add toggle state `showCompleted` (boolean). When turned ON:
  - If `completedTasksLoaded` is false, trigger lazy fetch `getCompletedTasksWithProfiles()`, merge into `tasks` state, and set `completedTasksLoaded` to true.
- Render the Unified Cockpit Header with view switcher and "Mostrar completadas" toggle.
- Share state props down to `<TaskFlowchart />` and `<TaskList />`.

#### [NEW] [TaskList.js](file:///c:/code/Minerva/minerva-front/src/app/components/TaskList.js)
- Renders the list based on incoming tasks.
- **Flat + Grouping Engine:**
  - Standard headers: Task, Status, Priority, Commission, Team Members, Due Date.
  - Dropdown filter for "Agrupar por" with options: "Sin agrupar", "Comisión", "Prioridad", "Objetivo Principal" (resolved via a recursive client-side root goal search).
  - Highlights row with soft-purple border if current user is assignee or participant.
  - Interactive rows that open `<TaskDetailsDialog />` on click.

#### [MODIFY] [tareas.css](file:///c:/code/Minerva/minerva-front/src/app/tareas.css)
- Implement sliding toggle styling with Galactic gradients (`primary` -> `secondary`).
- Add specific styling for list-based structures, highlighting personal assignments with aurora-glow transitions.
- Ensure strict compliance with mobile viewports (<= 768px).

---

## 5. Full Implementation Plan (3 Phases)

### Phase 1: MVP (Minimum Viable Product)
- **Lifting State & lazy-load:** Convert page.js to fetch active tasks on mount. Implement dynamic caching for completed tasks when the showCompleted state is toggled.
- **Basic View Switcher:** Add a sleek text-based or icon-based toggle switch at the top.
- **Flat List View:** Render all tasks in a single scrollable grid card using tonal layering (`surface_container` rows).
- **Personal Highlighter:** Add a glowing left-border indicator on tasks matching the logged-in user ID as assignee or participant.
- **Details Integration:** Clicking a task in the list launches the existing `<TaskDetailsDialog />`, updating the parent state on save.

### Phase 2: Working Feature
- **Cockpit Header Controls:** Refine the top header with premium input controls:
  - **Search Telemetry:** Real-time client-side filter based on query strings.
  - **Filter Controls:** Dropdowns to filter by Commission, Priority, and Status.
  - **"Mis Tareas" Switch:** A dedicated quick-filter button to show only user-assigned or participant tasks.
- **Sorting Mechanism:** Allow sorting by Priority (High to Low) and Due Date/Creation Date.
- **Parent Grouping Engine:** Implement "Agrupar por" dropdown. If "Objetivo Principal" is chosen:
  - Trace each task back to its parent `desbloquea` root on the client-side.
  - Render sub-categories dynamically in collapsible cards.
- **Responsive Stack:** Mobile view automatically collapses list columns into stackable technical cards.
- **Documentation:** Document the dual-view toggle functionality in `README.md`.

### Phase 3: Fully Implemented & Polished
- **Interactive Inline Actions:** Allow leaders (permiso 3) to click inline dropdowns to change Status or Priority without opening the full details dialog.
- **State Persistence:** Store the active view preference, filters, and sorting parameters in `localStorage` so the layout persists across page reloads.
- **Animation Polish:** Incorporate premium CSS animations (e.g. glowing pulse borders on new assignments, smooth row sliding transitions on sort/group changes).

---

## 6. Verification & Testing Plan

### Automated Verification
- **State Synchronization Test:** Verify that marking a task complete in List view hides it immediately, and turning "Mostrar completadas" ON lazily fetches and adds completed tasks to the state correctly.
- **Boundary Conditions:** Verify list responsiveness when no tasks exist, or when database queries fail.

### Manual Verification
- Render the page on Google Chrome DevTools under various simulated screens:
  - Desktop (1440px): Validate expansive spacing and asymmetrical layouts.
  - Mobile (375px / 768px): Validate automated responsive stacking and navigation comfort.
- Verify color palettes under low-contrast conditions to ensure outline indicators are "felt, not seen" according to the 15% opacity ghost-border rule.
