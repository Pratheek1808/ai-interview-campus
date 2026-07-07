# Campus AI Interviewer

AI mock interviews for students + batch-wide placement-readiness analytics for the
Training & Placement Cell. Built with Next.js (App Router), SQLite (Node's built-in
`node:sqlite` — no external DB needed), and the Anthropic API.

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Add an API key to `.env.local` — either provider works:

   ```
   # Grok (xAI) — takes priority when set; model defaults to
   # grok-4-fast-non-reasoning (override with GROK_MODEL)
   XAI_API_KEY=xai-...

   # or Anthropic (claude-sonnet-4-6)
   ANTHROPIC_API_KEY=sk-ant-...
   ```

   Both are called through the Anthropic SDK (xAI exposes an
   Anthropic-compatible endpoint). With Anthropic, resume PDFs are sent
   directly to the model; with Grok, the PDF text is extracted locally
   (`unpdf`) and sent as text. Everything except the AI features works
   without a key.

3. Run:

   ```bash
   npm run dev      # development
   npm run build && npm start   # production
   ```

   Data persists in `data/app.db` (created automatically). Requires Node 22.5+
   (built-in SQLite); developed on Node 24.

## How it works

**Placement cell (Admin)** — sign up at `/signup` to create the institution:

- **Batches** — create batches (e.g. "2026 B.Tech CSE"), bulk-add students via CSV
  (`name, email, roll number`, with preview + validation), or add singly. Share the
  institution invite code / `/join?code=…` link; pre-invited emails land in the right
  batch automatically. Roster shows Invited / Joined / Active status.
- **Drives** — create company-targeted mock drives from India-specific templates
  (TCS NQT, Infosys, Wipro, Accenture, Cognizant, Capgemini, Product/Startup DSA
  pattern, or Custom). Configure role, rounds, difficulty, question count, open/close
  window, max attempts, and best-vs-latest score policy. Assign to one or more
  batches; publish when ready. Send in-app reminders to pending students.
- **Analytics** (the core value) — batch readiness (% ready / borderline / needs-work,
  average score, completion rate), aggregated cohort weak areas, searchable/sortable
  per-student drill-down with score trends and full reports, per-drive company
  readiness, and improvement tracking across attempts. Export batch summary CSV,
  all-reports CSV, per-student printable PDF reports, and a full JSON data export.
- **Settings** — white-labeling (name, logo URL, accent color), leaderboard toggle,
  invite-code rotation, co-admin/faculty accounts.

**Students** — join at `/join` with the invite code:

- **My Drives** — assigned drives with deadline, status, attempts left, and reminders.
- Upload a resume (PDF) once — it's parsed by Claude into structured data and reused
  across all future drives.
- **Interview** — a spoken, conversational interview. The AI interviewer reads each
  question aloud (browser speech synthesis) and listens to the student's spoken answer
  (browser speech recognition, Chrome/Edge; typing always works as fallback). After
  every answer the interviewer decides whether to **cross-question** — vague, shallow,
  or interesting answers get a pointed follow-up before moving on (budgeted so the
  interview still covers all planned categories; never two follow-ups in a row).
  Questions never repeat (full question history is passed on every call), and are
  driven by the drive's company/role/difficulty and the student's actual resume.
  Progress is saved — students can leave and resume. Deadlines and attempt limits are
  enforced server-side.
- **Report** — overall score (fixed rubric, comparable across all students), readiness
  badge, per-question rating/feedback/model answers, strengths, weaknesses, next steps.
- **Practice** — free practice mode, configurable, unlimited, excluded from analytics
  and leaderboards.
- **Leaderboard** — optional per-batch ranking by average counted drive score.

## Notes

- Scoring uses a fixed rubric embedded in the evaluation prompt so scores are
  comparable across the cohort — analytics depend on this; don't vary it per drive.
- The evaluation call uses `max_tokens: 4000` (the build spec said 1000, but
  per-question feedback + model answers don't fit in 1000 output tokens).
- Reminders are in-app only. Email nudges would need an SMTP/provider integration.
- PDF export uses the browser's print dialog (print styles included).
