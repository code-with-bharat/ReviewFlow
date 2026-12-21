# ReviewFlow

ReviewFlow is a full-stack MERN application for structured code-change reviews and merge-readiness checks. Instead of relying on ad-hoc approvals, it collects structured context about a change, computes an explainable risk score, generates a contextual review checklist, tracks blocking findings, and blocks a change from reaching `Ready to Merge` until four backend checks pass.

## Why I Built It

In small teams, code reviews often miss basic context: why a change was made, which files or sensitive paths it touches, what tests actually ran, and whether raised issues were resolved. I built ReviewFlow around those specific gaps—risk prioritization, checklists, testing evidence, and a quality gate—rather than trying to rebuild a Git host or generic issue tracker.

## Implemented Features

- **JWT authentication and backend RBAC:** Passwords are hashed with `bcryptjs` (cost factor 10), `passwordHash` is excluded from queries and responses, and protected endpoints require a valid Bearer JWT. Public registration creates `developer` accounts only; `reviewer` accounts must be provisioned separately (or via the local seed script).
- **Project management:** Create and search projects with a unique key, description, tech stack, optional repository URL, and member list. Only the project owner can edit a project, add members, or delete it (deletion is blocked if linked change requests exist).
- **Structured change requests:** Submit title, project, description, reason, category, affected files, approximate size, database impact, authentication/authorization impact, sensitive data flag, security considerations, test types performed, and testing notes. The submission form requests a live risk score and checklist count preview from the backend.
- **Explainable risk scoring (`v1.0`):** Deterministic `0–100` heuristic (`Low`, `Medium`, `High`) showing the exact point contribution of each factor and suggested review focus areas.
- **Dynamic review checklists:** Generated from the change category and declared impacts (`Authentication`, `Authorization`, `Database`, `API`, `UI/Frontend`, `Performance`, `Bug Fix`, `General`). Existing item progress is preserved when a change is edited or resubmitted. Marking an item `Passed`, `Failed`, or `Not Applicable` requires a reviewer note of at least 5 characters.
- **Comments and findings:** Threaded comments and replies, plus formal reviewer findings (`blocking` or `non-blocking`) with optional file/line references and reviewer-only resolution notes. New formal findings cannot be added once a change is in a terminal state (`Rejected` or `Ready to Merge`).
- **Workflow enforcement and quality gate:** Valid transitions and revision-specific approvals are enforced on the server. Resubmitting increments `revision` and clears prior reviewer approval.
- **Role-specific dashboards:** Separate Developer and Reviewer dashboards backed by MongoDB aggregations, risk breakdowns, risk-sorted review queues, and recent activity derived from change history.

## Roles and Permissions

Permissions are enforced in Express validators, controllers, and services rather than only in the UI.

| Action | Developer | Reviewer |
|---|:---:|:---:|
| Public registration (`POST /api/auth/register`) | Yes (`developer` only) | Rejected (`403`) |
| Log in / view profile / log out | Yes | Yes |
| Create projects and manage own projects/members | Yes | Yes (can view all projects) |
| Submit, edit, and resubmit own change requests | Yes | No |
| View risk score, checklist, and quality gate | Own / project-member changes | All changes |
| Add developer self-check notes on checklist | Own changes | No |
| Set checklist status (`Passed`/`Failed`/`N/A`) with note | No (`403`) | Yes (non-terminal states) |
| Post comments and replies | Own / project-member changes | All changes |
| Log or resolve formal findings | No (`403`) | Yes (new findings blocked on terminal states) |
| Transition review states / mark `Ready to Merge` | Only `Changes Requested` → `Resubmitted` on own change | All reviewer transitions |

## Review Workflow

```mermaid
stateDiagram-v2
    [*] --> Submitted : Developer submits (rev #1)
    Submitted --> Under_Review : Reviewer starts review
    Under_Review --> Changes_Requested : Reviewer requests changes
    Under_Review --> Approved : Reviewer approves current rev
    Under_Review --> Rejected : Reviewer rejects (terminal)
    Changes_Requested --> Resubmitted : Developer resubmits (rev + 1, clears prior decision)
    Resubmitted --> Under_Review : Reviewer picks up
    Resubmitted --> Changes_Requested : Reviewer requests changes
    Resubmitted --> Approved : Reviewer approves new rev
    Resubmitted --> Rejected : Reviewer rejects (terminal)
    Approved --> Changes_Requested : Reviewer re-opens
    Approved --> Ready_to_Merge : Reviewer passes all 4 quality gate checks (terminal)
```

## Risk Score Calculation (`v1.0`)

The risk score is a **metadata-based heuristic** intended to help reviewers prioritize attention. It does not perform static code analysis, inspect source diffs, detect vulnerabilities, or measure probability of exploitation.

```text
score = clamp(sum(triggered factor points), 0, 100)
```

Levels: **0–29** Low · **30–59** Medium · **60–100** High

Weights from `server/src/services/riskAssessmentService.js`:

| Factor | Points |
|---|---|
| Authentication / authorization impact | `Authentication`: `+22` · `Authorization`: `+20` · `Both`: `+28` (inferred from category if `authImpact` is `None`) |
| Database impact | `Read Only`: `+4` · `Schema Change`: `+16` · `Data Migration`: `+22` (inferred as `Schema Change` if category is `Database` and `databaseImpact` is `None`) |
| Sensitive data / PII flag | `+12` when checked |
| Category baseline | `Performance`: `+8` · `API`: `+6` · `Bug Fix`: `+4` · `General`: `+2` · others: `+0` |
| Change size | `Small`: `+2` · `Medium`: `+7` · `Large`: `+13` · `Extra Large`: `+18` |
| Affected file count (`max(count, 1)`) | `1–2`: `+2` · `3–5`: `+6` · `6–10`: `+10` · `11+`: `+14` |
| No test categories declared | `+15` |
| Testing notes `< 15` chars | `+10` |
| Missing matching test type | `+8` if auth change lacks `unit`/`integration`/`api`/`security` test; `else if` schema/migration lacks `database`/`integration` test |
| Missing security considerations | `+6` if auth, schema/migration, or sensitive-data change has `< 10` chars in `securityConsiderations` |

## Quality Gate Conditions

Transitioning from `Approved` to `Ready to Merge` is checked in `server/src/services/qualityGateService.js` and returns HTTP `422` if any condition fails:

1. **Required checklist verified:** At least one required item exists, none are `Pending` or `Failed`, and every `Passed` or `Not Applicable` required item has a `reviewerNote` of at least 5 characters.
2. **No unresolved blocking findings:** Zero `Comment` documents with `type: "finding"`, `severity: "blocking"`, and `resolved: false`.
3. **Testing evidence recorded:** At least 1 test category is selected and trimmed `testingNotes` length is `>= 15` characters. High-risk changes also require either `>= 2` test categories or an `Integration Tests`, `Database Tests`, or `Security Tests` entry.
4. **Authorized reviewer approval:** Status is `Approved` (or `Ready to Merge`) with `latestDecision.decision === "Approved"` for the current `revision`. During transitions, the caller must also have role `reviewer`.

## Tech Stack

Versions match `server/package.json` and `client/package.json`:

- **Frontend:** React `18.3.1`, Vite `6.0.7`, JavaScript (ESM), React Router DOM `7.1.1`, Axios `1.7.9`, Lucide React `0.469.0`, custom CSS (`theme.css`, `app.css`)
- **Backend:** Node.js `>= 18` (tested on `v24.21.0`), Express `4.21.2`, Mongoose `8.9.5`, `jsonwebtoken` `9.0.2`, `bcryptjs` `2.4.3`, `helmet` `8.0.0`, `cors` `2.8.5`, `express-rate-limit` `7.5.0`, `dotenv` `16.4.7`
- **Database:** MongoDB (Atlas URI, local `mongod`, or `mongodb-memory-server` `10.1.4` running MongoDB `7.0.24` for dev/tests)
- **Testing:** `node --test`, `supertest` `7.0.0`

## Project Structure

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for system and ER diagrams.

```text
ReviewFlow/
├── .env.example
├── .gitignore
├── package.json
├── README.md
├── docs/
│   ├── ARCHITECTURE.md
│   ├── TESTING.md
│   ├── SUBMISSION_NOTES.md
│   └── screenshots/
├── server/
│   ├── .env.example
│   ├── package.json
│   ├── src/
│   │   ├── config/          # env.js, db.js
│   │   ├── models/          # User, Project, ChangeRequest, Review, Comment, Counter
│   │   ├── services/        # riskAssessment, checklist, workflow, qualityGate, dashboard
│   │   ├── middleware/      # auth.js, errorHandler.js
│   │   ├── validators/      # auth, project, changeRequest, review
│   │   ├── controllers/     # REST handlers
│   │   ├── routes/          # Express routers under /api
│   │   ├── utils/           # ApiError, asyncHandler, sanitize, seed
│   │   ├── app.js
│   │   └── server.js
│   └── tests/               # unit.services.test.js, api.workflow.test.js
└── client/
    ├── .env.example
    ├── index.html
    ├── package.json
    ├── vite.config.js
    └── src/
        ├── components/      # BrandMark, Badges, RiskPanel, QualityGatePanel, ChecklistPanel, CommentsPanel, ActivityTimeline, Modal, ErrorBanner, ProtectedRoute, States
        ├── context/         # AuthContext.jsx
        ├── layouts/         # AppLayout.jsx
        ├── pages/           # Login, Register, Dashboard, Projects, ProjectDetail, ChangeRequests, SubmitChange, ChangeDetail
        ├── services/        # api.js
        ├── styles/          # theme.css, app.css
        ├── utils/           # constants.js, formatters.js
        ├── App.jsx
        └── main.jsx
```

## API Endpoints

All routes are mounted under `/api`:

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| `GET` | `/api/health` | Public | Liveness check |
| `POST` | `/api/auth/register` | Public | Create a `developer` account (`reviewer` returns `403`) |
| `POST` | `/api/auth/login` | Public | Log in and return a Bearer JWT |
| `GET` | `/api/auth/me` | Auth | Current user profile |
| `GET` | `/api/auth/reviewers` | Auth | List reviewers for assignment |
| `GET` | `/api/dashboard` | Auth | Role-scoped MongoDB stats, queue, and activity |
| `GET` / `POST` | `/api/projects` | Auth | List visible projects or create one |
| `GET` / `PATCH` / `DELETE` | `/api/projects/:id` | Owner / Reviewer (`GET`) | View, update, or delete (when empty) a project |
| `POST` | `/api/projects/:id/members` | Owner | Add an existing user to a project by email |
| `GET` | `/api/changes/meta` | Auth | Enum lists for categories, sizes, impacts, statuses, test types |
| `POST` | `/api/changes/preview-risk` | Auth | Risk score and checklist count preview |
| `GET` / `POST` | `/api/changes` | Auth | Filterable list or submit a change request |
| `GET` / `PATCH` | `/api/changes/:id` | Authorized / Author (`PATCH`) | Full change details + quality gate, or update non-terminal submission |
| `PATCH` | `/api/changes/:id/checklist/:itemKey` | Role-scoped | Developer self-check note or reviewer status + note |
| `POST` | `/api/changes/:id/comments` | Authorized | Add comment, reply, or reviewer finding |
| `POST` | `/api/changes/:id/comments/:commentId/resolve` | Reviewer | Resolve a finding with resolution note |
| `POST` | `/api/changes/:id/transition` | Role-scoped | Workflow transition and quality gate enforcement |
| `GET` | `/api/changes/:id/quality-gate` | Authorized | Current 4-check quality gate evaluation |

## Installation & Linux Setup

Prerequisites: Node.js `>= 18` and npm `>= 9`.

```bash
cd ~/Desktop/ReviewFlow
npm run install:all
cp server/.env.example server/.env
cp client/.env.example client/.env
```

### Environment Configuration

Key variables in `server/.env.example` (never commit `.env`):

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/reviewflow
USE_IN_MEMORY_DB=false
AUTO_SEED=false
JWT_SECRET=replace-with-a-strong-random-64-char-secret
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174
```

- In development (`NODE_ENV !== 'production'`), CORS allows `localhost` and `127.0.0.1` on ports `5173` and `5174` plus any origin in `CLIENT_URL`. Disallowed origins receive HTTP `403`.
- In production (`NODE_ENV=production`), only exact origins in `CLIENT_URL` are allowed, `JWT_SECRET` is required, `USE_IN_MEMORY_DB` is disabled, and stack traces are omitted from API responses.

## Running the Application

**Backend (Terminal 1 — `http://127.0.0.1:5000/api`):**

For local testing without MongoDB installed (starts MongoDB `7.0` in memory and seeds demo data automatically; data resets when the server stops):

```bash
cd ~/Desktop/ReviewFlow/server
npm run dev:memory
```

With MongoDB Atlas or a running local `mongod` configured in `server/.env`:

```bash
cd ~/Desktop/ReviewFlow/server
npm run seed   # optional, loads demo records once
npm run dev
```

**Frontend (Terminal 2 — `http://127.0.0.1:5173`):**

```bash
cd ~/Desktop/ReviewFlow/client
npm run dev
```

If port `5000` is already in use, the server aborts before starting MongoDB and prints instructions to inspect the listener with `ss -tlnp | grep :5000`. If `MONGODB_URI` is unreachable (`ECONNREFUSED`), it exits with guidance pointing to `npm run dev:memory` or Atlas.

## Demo Credentials (Local / Seed Data Only)

Created only by `npm run dev:memory` or `npm run seed`. Seeded projects and changes (`RF-101`–`RF-106`) are tagged `DEMO`.

| Role | Email | Password |
|---|---|---|
| Developer | `dev@reviewflow.demo` | `DemoDev123!` |
| Reviewer | `reviewer@reviewflow.demo` | `DemoRev123!` |

## Automated Tests

```bash
cd ~/Desktop/ReviewFlow
npm test
npm run build:client
```

Latest run: **9/9 backend tests passed** (`node --test` + `supertest` + MongoDB `7.0.24`), and `vite build` succeeded with `1673` modules transformed and no errors. See [docs/TESTING.md](docs/TESTING.md) for details.

## Screenshots

### Login Page
![Login Page](docs/screenshots/login.png)

### Developer Dashboard
![Developer Dashboard](docs/screenshots/developer-dashboard.png)

### Reviewer Dashboard
![Reviewer Dashboard](docs/screenshots/reviewer-dashboard.png)

### Projects
![Projects Page](docs/screenshots/projects.png)

### Submit Change Request & Live Risk Preview
![Submit Change Request with Live Risk Preview](docs/screenshots/submit-change-risk-preview.png)

### Change Requests Queue
![Change Requests Queue](docs/screenshots/change-requests-list.png)

### Change Detail — Risk Assessment & Blocked Quality Gate (`RF-101`)
![Risk Assessment and Blocked Quality Gate](docs/screenshots/review-risk-and-gate-blocked.png)

### Change Detail — Quality Gate Passed / Ready to Merge (`RF-103`)
![Quality Gate Ready to Merge](docs/screenshots/quality-gate-ready-to-merge.png)

## Known Limitations & Future Improvements

- Risk scoring is a metadata-based heuristic; it does not inspect code diffs, ASTs, or detect vulnerabilities.
- There is no GitHub/GitLab webhook integration or diff viewer.
- `npm run dev:memory` does not persist data across server restarts.
- JWTs are stored in `localStorage` rather than `HttpOnly` cookies with refresh-token rotation.
- Reviewer accounts are provisioned via database/seed rather than an in-app admin panel.
- `Rejected` and `Ready to Merge` are terminal states.
- Potential future work: PR webhook ingestion, `HttpOnly` cookie sessions, reviewer management UI, and configurable per-project checklist templates.

## Submission Notes

See [docs/SUBMISSION_NOTES.md](docs/SUBMISSION_NOTES.md) for an honest note regarding the Code0 (`frigga.code0-2.3.5`) VS Code extension `write EPIPE` error encountered during this assignment.
