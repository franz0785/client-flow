# ClientFlow — Client & Project Management SaaS Platform

ClientFlow is a full-stack SaaS platform built for **BASIXERA TECH** to manage the entire client lifecycle in one workspace: from New Enquiry and Follow-up through Client Confirmation, Project Creation, Task Assignment, Milestone Tracking, Document Management, Review, and Final Delivery. Every metric, chart, table, and report is driven directly by live PostgreSQL records.

## User Review & Critical Decisions

> [!IMPORTANT]
> **Platform Alignment & Confirmed Choices**
> Below are the preferences you confirmed along with two platform-specific choices so setup runs smoothly in AI Studio.

- **Confirmed — Dual Authentication**: Both Google Sign-In and email/password authentication (including the seeded demo account `demo@clientflow.com` / `Demo@12345`) with role-based access control (`Admin`, `Manager`, `Team Member`).
- **Confirmed — Entry Experience**: Split-screen Login / Sign-Up screen with a visual showcase on the left and quick one-click demo credential fill on the right, plus a Forgot Password interface.
- **Confirmed — Multi-Currency (USD & INR)**: Live currency switcher supporting both **USD ($)** and **INR (₹)** across budgets, revenue charts, tables, KPIs, and CSV/PDF reports, backed by an editable USD→INR conversion rate in Settings.
- **Platform Note — PostgreSQL & ORM**: The backend will run on hosted **Cloud SQL for PostgreSQL** managed via **Drizzle ORM** (rather than Prisma), using normalized relational tables, strict typing, and seeded demo records. Once you approve this plan, I will present the Cloud SQL setup card for one-click confirmation before provisioning the database.
- **Platform Note — Secure File Uploads**: Uploaded documents (`PDF`, `DOCX`, `XLSX`, `PNG`, `JPG`, `ZIP`) will be validated server-side for type and size, stored safely on the server within a confined uploads directory, and indexed with metadata in PostgreSQL.

## 1. Overview & Core Concept

- **What It Does**: Centralizes client acquisition, communication follow-ups, project execution, task/milestone delivery, file sharing, and executive reporting in a responsive SaaS web app.
- **Target Audience**: Digital agencies, software consultancies (like BASIXERA TECH), project managers, and freelance teams running multiple concurrent client engagements.
- **Key Value**: Eliminates scattered spreadsheets and missed follow-ups by connecting every enquiry directly to its follow-up history, client profile, projects, tasks, milestones, documents, and financial reports.

## 2. User Experience & Visual Design

### Key User Flows

1. **Sign-In & Onboarding**: Visitors arrive at a split-screen Login / Register screen featuring BASIXERA TECH branding, a subtle atmospheric showcase panel, Google Sign-In button, email/password form, Forgot Password view, and a one-click **Use Demo Account** button that pre-fills `demo@clientflow.com` / `Demo@12345` for live backend sign-in.
2. **Executive Dashboard**: Authenticated users enter a collapsible glass-effect sidebar workspace with a clean top bar (contextual breadcrumb, global search trigger, USD/INR switcher, theme toggle, notifications popover, profile menu). Date range filters (`Last 7 Days`, `Last 30 Days`, `Last 3 Months`, `This Year`) recalculate all 8 live KPIs and 4 interactive charts in real time.
3. **Lifecycle Conversion Flow**: Users log a **New Enquiry** → schedule and complete **Follow-ups** (with Today / Upcoming / Overdue / History tabs and calendar view) → click **Convert to Client & Project** to atomically create a linked client record and kickoff project.
4. **Delivery Flow**: Inside each **Project Details** workspace, teams track overall progress, inspect client details, manage **Tasks** (`To Do` / `In Progress` / `In Review` / `Completed`), follow a visual **Milestone Timeline**, upload/download **Documents**, and review the chronological **Activity History**.
5. **Reporting & Administration**: Teams generate 7 database-driven reports with live filters, search, **CSV export**, and **PDF export**, and manage profile, password, team members, roles, notification preferences, theme, currency rate, and company info under **Settings**.

### Visual Identity & Theme

- **Aesthetic Direction**: High-precision enterprise SaaS aesthetic inspired by Linear, ClickUp, and Stripe Dashboard — calm, spacious, single-elevation surfaces with crisp hairline borders and subtle depth cues rather than noisy visual clutter.
- **Color Palette & Dual-Theme Tokens**:
  - *Dark Mode (Default)*: Deep navy canvas (`#0B1020`), elevated structural surface (`#111A2E`), crisp white primary text and muted slate secondary text, electric violet (`#8B5CF6`) primary actions, cyan (`#22D3EE`) secondary chart/accent highlights.
  - *Light Mode*: Clean cool-slate neutral canvas (`#F8FAFC`), white structural surfaces (`#FFFFFF`), high-contrast slate typography, matching violet (`#7C3AED`) and teal-cyan (`#0891B2`) accents.
  - *Semantic States (always paired with explicit text labels)*: Green (Completed / Active), Amber (Warning / Approaching Deadline / Follow-up Required), Red (Overdue / Critical / Rejected).
  - Powered by a properly configured light/dark theme toggle (`@custom-variant dark`) so every header, sidebar, card, modal, input, and table flips contrast cleanly with zero split-brain surfaces.
- **Typography & Hierarchy**:
  - Display & navigation: `Plus Jakarta Sans` (clean geometric professionalism, tight balanced headings).
  - Dense UI & prose: `DM Sans` (effortless readability at 13–15px).
  - Metrics, budgets, dates & tables: `JetBrains Mono` / `tabular-nums` so columns align vertically.
- **Layout & Density Discipline**:
  - Collapsible 248px desktop sidebar that turns into a smooth responsive drawer on tablet/mobile.
  - Single-row top bar with concise controls, no wrapped labels, and balanced padding.
  - Unboxed inline metadata (`·` separators) instead of heavy pill clutter; compact high-density tables (36–44px rows) with sorting, filtering, and mobile card adaptation.
  - Subtle 3D-inspired layered gradient orbs and soft glass reflections strictly on the split-screen login showcase and hero summary surface so the workspace stays sharp and readable.

### Interactive Feedback & Motion

- Smooth route transitions and subtle mount animations via Framer Motion (compositor-only `transform` and `opacity`, routine hover/press feedback ≤ 200ms).
- Geometry-matched skeleton loaders while database queries resolve.
- Custom empty-state illustrations with direct primary actions (e.g., "Create First Enquiry").
- Toast notifications for every mutation, confirmation dialogs for destructive actions, and inline validation errors on every form.

## 3. Key Product Decisions & Trade-Offs

- **Dual Auth with Server-Verified Sessions**:
  - *Chosen Approach*: Support Google Sign-In via Firebase Auth (`verifyIdToken`) alongside standard email/password authentication hashed with `bcrypt` and signed server-side JWTs. Both paths resolve into the same PostgreSQL `users` table with unified role checks (`Admin`, `Manager`, `Team Member`).
  - *Why*: Fulfills both the requested demo login credentials and AI Studio's Google Sign-In flow cleanly. Tokens stay in client memory (never exposed secrets or hardcoded frontend auth checks); all private APIs verify the caller on the server.
- **Relational PostgreSQL with Drizzle ORM**:
  - *Chosen Approach*: Normalize all 10 entities into PostgreSQL tables with foreign keys, indexes, unique constraints, and automatic timestamps using Drizzle ORM on Cloud SQL.
  - *Why*: Guarantees real relational integrity across Enquiries → Clients → Projects → Tasks/Milestones/Documents while matching the platform's managed Cloud SQL runtime.
- **Dual-Currency Storage & Display (USD / INR)**:
  - *Chosen Approach*: Store monetary values in a canonical numeric base (USD) with an optional original currency tag, plus a configurable exchange rate stored in company settings (defaulting to `1 USD = 84 INR`). Switching between USD and INR in the top bar updates every KPI, chart axis, tooltip, budget field, CSV download, and PDF export instantaneously.
  - *Why*: Ensures accurate aggregation across mixed client budgets while letting users inspect everything cleanly in either USD or INR.
- **Client-Side PDF & CSV Report Generation**:
  - *Chosen Approach*: Fetch real filtered datasets from `/api/reports/*` and export formatted CSV files directly or generate clean multi-table PDF reports using a lightweight browser PDF generator (`jspdf` + `jspdf-autotable`) that respects the active currency and filters.
  - *Why*: Fast, reliable downloads in any browser environment with zero server Chromium overhead.

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

### System Architecture Diagram

```text
┌──────────────────────────────────────────────────────────────────────┐
│                         CLIENT (React + Vite)                        │
│  ┌─────────────┐  ┌──────────────┐  ┌──────────────────────────────┐ │
│  │ Auth Screen │  │ App Shell    │  │ Shared Contexts              │ │
│  │ Google +    │  │ Sidebar +    │  │ · Auth (JWT / Firebase)      │ │
│  │ Email/Pass  │  │ Top Bar +    │  │ · Theme (Dark / Light)       │ │
│  │ Demo Fill   │  │ Global Cmd   │  │ · Currency (USD / INR)       │ │
│  └──────┬──────┘  └──────┬───────┘  │ · Toasts & Notifications     │ │
│         │                │          └──────────────┬───────────────┘ │
│         │         ┌──────▼─────────────────────────▼───────────────┐ │
│         │         │ Feature Modules (Lazy / Modular Pages)         │ │
│         │         │ Dashboard · Clients · Enquiries · Follow-ups   │ │
│         │         │ Projects · Tasks & Milestones · Documents      │ │
│         │         │ Reports (CSV/PDF) · Settings & Team Roles      │ │
│         │         └────────────────────────┬───────────────────────┘ │
└─────────┼──────────────────────────────────┼─────────────────────────┘
          │ HTTPS / Bearer Token             │ REST API (/api/*)
          ▼                                  ▼
┌──────────────────────────────────────────────────────────────────────┐
│                  BACKEND (Express.js + TypeScript)                   │
│  ┌────────────────────────────────────────────────────────────────┐  │
│  │ Middleware: Auth Verifier (Firebase ID Token OR Server JWT)    │  │
│  │             RBAC Guard (Admin / Manager / Team Member)         │  │
│  │             Zod Input Validation · Multer Upload Guard         │  │
│  └───────────────────────────────┬────────────────────────────────┘  │
│                                  ▼                                   │
│  ┌────────────────────────────────────────────────────────────────┐  │
│  │ Modular Route Controllers & Services                           │  │
│  │ /auth · /dashboard · /clients · /enquiries · /followups        │  │
│  │ /projects · /tasks · /milestones · /documents · /reports       │  │
│  │ /search · /notifications · /settings · /users                  │  │
│  └───────────────┬────────────────────────────────┬───────────────┘  │
└──────────────────┼────────────────────────────────┼──────────────────┘
                   │ Drizzle ORM (pg.Pool)          │ Confined Disk Storage
                   ▼                                ▼
┌──────────────────────────────────┐  ┌────────────────────────────────┐
│   Cloud SQL for PostgreSQL       │  │   Validated Uploads Store      │
│   10 Normalized Relational       │  │   PDF · DOCX · XLSX · PNG      │
│   Tables + Seeded Demo Data      │  │   JPG · ZIP (metadata in DB)   │
└──────────────────────────────────┘  └────────────────────────────────┘
```

### Data Model & Relationships

- **Users**: Identity (email, optional Firebase `uid`, `bcrypt` password hash for email login), full name, avatar, role (`ADMIN`, `MANAGER`, `TEAM_MEMBER`), notification preferences, theme preference, active flag.
- **Clients**: Company name, contact person, email, phone, website, industry, location, address, required services, description, status (`ACTIVE`, `INACTIVE`, `ARCHIVED`), creator reference.
- **Enquiries**: Title, client name, contact person, email, phone, requested service, source (`WEBSITE`, `LINKEDIN`, `REFERRAL`, `EMAIL`, `SOCIAL_MEDIA`, `DIRECT_CONTACT`, `OTHER`), budget range/numeric estimate, description, enquiry date, expected start date, status (`NEW`, `CONTACTED`, `FOLLOW_UP_REQUIRED`, `PROPOSAL_SENT`, `CONVERTED`, `REJECTED`), optional converted client & project links.
- **FollowUps**: Linked enquiry and/or client, type (`PHONE_CALL`, `EMAIL`, `ONLINE_MEETING`, `IN_PERSON_MEETING`, `WHATSAPP`, `OTHER`), discussion notes, communication summary, next action, scheduled date, responsible user, completed flag & completion date.
- **Projects**: Title, linked client, description, scope, service category (`WEBSITE_DEVELOPMENT`, `UI_UX_DESIGN`, `SOFTWARE_DEVELOPMENT`, `AI_SOLUTIONS`, `MOBILE_APPLICATION`, `OTHER`), start date, deadline, priority (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`), estimated budget (USD canonical), status (`PLANNING`, `IN_PROGRESS`, `UNDER_REVIEW`, `COMPLETED`, `ON_HOLD`), progress percentage, plus **ProjectMembers** join table for assigned team members.
- **Tasks**: Linked project, title, description, assigned user, priority, start date, due date, status (`TO_DO`, `IN_PROGRESS`, `IN_REVIEW`, `COMPLETED`), completion date.
- **Milestones**: Linked project, name, description, due date, status (`PENDING`, `IN_PROGRESS`, `COMPLETED`, `DELAYED`), completion percentage.
- **Documents**: Linked project and/or client, original filename, stored safe key, MIME type, file size bytes, uploader reference, upload date.
- **Notifications**: Recipient user, category (deadline, overdue, enquiry, follow-up, task, milestone), title, message, target route, read flag, timestamp.
- **ActivityLogs**: Actor user, entity type & ID, action label, concise summary, timestamp — feeds Dashboard Recent Activities, Client Timeline, and Project History.
- **CompanySettings**: Company name (`BASIXERA TECH`), support email, website, default currency (`USD`/`INR`), editable USD→INR conversion rate, default timezone.

### Interactive Component & State Mapping

- **Dashboard**: Date filter buttons trigger `/api/dashboard/stats` and `/api/dashboard/charts`, updating 8 live KPI cards and Recharts visualizations (Area/Composed revenue chart, Donut project status breakdown, Bar monthly enquiry chart, Line client growth chart) plus live lists for Recent Activities, Upcoming Deadlines, Recent Enquiries, and Project Progress.
- **Enquiry Conversion Modal**: Clicking **Convert** on an enquiry opens a pre-filled confirmation form letting the user create both the Client record and optional kickoff Project in a single server transaction, updating enquiry status to `CONVERTED`, generating an Activity Log entry, and firing a notification.
- **Follow-up Scheduler & Calendar**: Toggle seamlessly between **Today**, **Upcoming**, **Overdue** (visually highlighted), **History**, and **Calendar Month View**. Marking a follow-up complete updates the database, logs activity, and refreshes overdue counters in the sidebar badge and notifications.
- **Project Details Workspace**: Tabbed layout (`Overview`, `Tasks`, `Milestones`, `Documents`, `Activity`) where completing tasks automatically recalculates project progress on the server (or lets managers override).
- **Document Upload Dropzone**: Validates extension and size client- and server-side, streams multipart uploads via Multer into a randomized server filename, verifies path confinement on download/delete, and updates metadata lists immediately.
- **Global Search Command Modal (`Ctrl/Cmd + K`)**: Debounced queries to `/api/search` return grouped live hits across Clients, Enquiries, Projects, and Tasks with direct navigation to each detail page.
- **Reports Export Engine**: Filter controls query live PostgreSQL aggregations for all 7 report types and pipe the exact displayed dataset into downloadable CSV and formatted PDF exports respecting the active USD/INR currency selection.

### Security Safeguards

- **Server-Side Authentication & Role Enforcement**: Every protected `/api/*` route cryptographically verifies either the Firebase Google ID token or the server-signed JWT (`process.env.JWT_SECRET` with a secure in-memory random fallback in dev) and enforces role permissions (`Admin` for team/role/company management, authorized access on mutations).
- **Parameterized Queries & Input Validation**: All database reads and writes go through Drizzle ORM's parameterized query builder and Zod request schemas. Passwords are hashed with `bcrypt` and secrets never reach client bundles.
- **Safe File Handling**: Multer restricts uploads to the 6 allowed extensions and a 15 MB size limit, writes files using generated UUID keys (never user-supplied filenames), and verifies resolved paths remain strictly inside the uploads directory before serving or deleting.

### Realistic Seed Data Plan

Running the idempotent seed script populates valid interconnected records so the dashboard and reports shine immediately on first sign-in:
- **4 Team Users**: Demo Admin (`demo@clientflow.com` / `Demo@12345`), plus 1 Manager and 2 Team Members.
- **10 Clients** across technology, fintech, healthcare, retail, and logistics.
- **12 Enquiries** spanning every source and lifecycle status (including recent & converted enquiries).
- **15 Projects** distributed across all service categories, priorities, and statuses (including active, completed, under review, and overdue projects).
- **25 Tasks** distributed across projects and team members with realistic due dates.
- **10 Follow-ups** spanning overdue, today, upcoming, and completed items.
- **8 Milestones** across active projects for visual timelines.
- **Notifications, Activity Logs & Company Settings** (`BASIXERA TECH`, default USD/INR rate `84`).
