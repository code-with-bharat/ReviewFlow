# ReviewFlow

> **Don't just review code. Verify that changes are safe to merge.**

ReviewFlow is a full-stack **MERN** change-aware code review and quality gate platform that helps engineering teams assess code-change risks transparently, follow context-specific review checklists, record testing evidence, collaborate through structured findings, and verify whether a change is genuinely ready to merge.

---

## 1. Problem Statement & Why ReviewFlow Is Useful

Traditional code reviews frequently rely on ad-hoc approvals and inconsistent reviewer habits. Teams often lack structured visibility into:
- **What** changed and **why** it was needed.
- **Which** files, data models, or authentication boundaries are affected.
- **Whether** the change introduces heightened operational or security risk.
- **Which** tests were actually executed and what outcomes were observed.
- **Whether** all blocking findings and required review checks were completed before merge.

ReviewFlow brings those checks into one structured workflow with backend-enforced role authorization and a merge quality gate. It is intentionally **not** a GitHub clone or generic task manager — its core focus is **change-risk assessment + structured review + evidence-based approval + merge-readiness verification**.

---

## 2. Key Features

- **JWT Authentication & Role-Based Access Control (RBAC)** — Secure registration, login, bcrypt password hashing, protected routes, and server-enforced Developer vs. Reviewer permissions.
- **Project Management** — Create projects with unique keys, descriptions, tech stacks, repository links, and project members with strict ownership checks.
- **Structured Change Request Submission** — Capture change intent, reason, category, affected files, size, database/auth impact, sensitive data flags, security considerations, tests performed, and testing evidence.
- **Explainable Risk Assessment Engine** — Deterministic, rule-based `0–100` heuristic scoring (`Low`, `Medium`, `High`) with itemized point breakdowns, live backend preview during submission, and recommended review focus.
- **Dynamic Context-Specific Checklists** — Automatically generates checklist items based on change category and declared impacts (Authentication, Authorization, Database, API, UI/Frontend, Performance, Bug Fix, General), preserving prior verification state across resubmissions. Requires reviewer verification notes (`>= 5` chars) to prevent blind sign-offs.
- **Review Discussion & Blocking Findings** — Threaded comments and formal reviewer findings (`blocking` or `non-blocking`) with file/line references and reviewer-only resolution notes.
- **Workflow State Machine & Quality Gate** — Enforces valid status transitions (`Submitted` → `Under Review` → `Changes Requested` → `Resubmitted` → `Approved` → `Rejected` / `Ready to Merge`) and strictly blocks `Ready to Merge` on the backend until all 4 quality gate checks pass.
- **Role-Specific Dashboards** — Separate Developer and Reviewer dashboards backed by real MongoDB aggregations, risk distributions, priority queues, and audit activity feeds.

---

## 3. User Roles

| Capability | Developer | Reviewer |
|---|:---:|:---:|
| Register / Log in / Log out | Yes | Yes |
| Create & manage own projects | Yes | Yes (view all for review) |
| Submit, edit, & resubmit own change requests | Yes | — |
| View live risk assessment & dynamic checklist | Yes | Yes |
| Add developer self-check notes on checklist | Yes | — |
| Mark checklist items `Passed` / `Failed` / `N/A` (with note) | — | Yes |
| Post comments & reply in review threads | Yes | Yes |
| Log formal `blocking` / `non-blocking` findings | — | Yes |
| Resolve findings (with resolution note) | — | Yes |
| Transition review decisions & verify Quality Gate | — | Yes |

All role and ownership permissions are enforced on the **Express backend**, not merely hidden in React UI.

---

## 4. Application Workflow

```mermaid
stateDiagram-v2
    [*] --> Submitted : Developer submits
    Submitted --> Under_Review : Reviewer starts review
    Under_Review --> Changes_Requested : Reviewer requests changes
    Under_Review --> Approved : Reviewer approves
    Under_Review --> Rejected : Reviewer rejects (terminal)
    Changes_Requested --> Resubmitted : Developer updates & resubmits (rev + 1)
    Resubmitted --> Under_Review : Reviewer picks up
    Resubmitted --> Changes_Requested : Reviewer requests changes
    Resubmitted --> Approved : Reviewer approves
    Resubmitted --> Rejected : Reviewer rejects (terminal)
    Approved --> Changes_Requested : Reviewer re-opens
    Approved --> Ready_to_Merge : Reviewer verifies Quality Gate (terminal)
```

---

## 5. Risk Assessment Methodology (`v1.0`)

> **Disclaimer:** ReviewFlow's risk score is a **rule-based heuristic** calculated from developer-submitted metadata. It does **not** perform static code analysis, detect all vulnerabilities, or prove code is secure.

The deterministic scoring service (`server/src/services/riskAssessmentService.js`) evaluates:
- **Auth / Authz impact:** `+22` (Authentication), `+20` (Authorization), `+28` (Both)
- **Database impact:** `+4` (Read Only), `+16` (Schema Change), `+22` (Data Migration)
- **Sensitive data / PII flag:** `+12`
- **Category baseline:** `+6` (API), `+8` (Performance), `+4` (Bug Fix), `+2` (General)
- **Change size:** `+2` (Small), `+7` (Medium), `+13` (Large), `+18` (Extra Large)
- **Affected file count:** `+2` (1–2), `+6` (3–5), `+10` (6–10), `+14` (11+)
- **Testing & security gaps:** `+15` (no test types selected), `+10` (testing notes `< 15` chars), `+8` (auth/DB change missing matching test category), `+6` (high-sensitivity change missing security considerations)

Clamped to `0–100`: **Low** (`0–29`), **Medium** (`30–59`), **High** (`60–100`).

---

## 6. Quality Gate Rules

A change request **cannot** transition to `Ready to Merge` (rejected with HTTP `422`) unless all 4 backend checks pass:

1. **Required Checklist Verified:** Every required checklist item is `Passed` or `Not Applicable` with a documented `reviewerNote` (`>= 5` chars). Zero required items may be `Pending` or `Failed`.
2. **No Unresolved Blocking Findings:** Zero `Comment` records with `type: "finding"`, `severity: "blocking"`, and `resolved: false`.
3. **Testing Evidence Recorded:** At least 1 test category declared and `testingNotes` length `>= 15` chars. **High-risk** changes additionally require at least 2 test categories or an explicit `Integration Tests`, `Database Tests`, or `Security Tests` entry.
4. **Authorized Reviewer Approval:** Explicit reviewer approval recorded for the current `revision`, and caller holds role `reviewer`.

---

## 7. Technology Stack

- **Frontend:** React 18, Vite 6, JavaScript (ESM), React Router 7, Axios, Lucide React, custom CSS design system (`theme.css` / `app.css`)
- **Backend:** Node.js (v18+; verified on v24.21.0), Express 4, REST APIs, JWT (`jsonwebtoken`), `bcryptjs`, `helmet`, `cors`, `express-rate-limit`
- **Database:** MongoDB / Mongoose 8 (supports MongoDB Atlas, local `mongod`, and dev/test `mongodb-memory-server`)
- **Testing:** Node built-in `node --test`, `supertest`, `mongodb-memory-server`

---

## 8. System Architecture & Folder Structure

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for Mermaid architecture and ER diagrams.

```text
ReviewFlow/
├── .env.example
├── .gitignore
├── package.json
├── README.md
├── docs/
│   ├── ARCHITECTURE.md
│   ├── TESTING.md
│   ├── CODE0_DEVELOPMENT_LOG.md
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
│   │   ├── routes/          # Express routers (/api/*)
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
        ├── components/      # BrandMark, Badges, RiskPanel, QualityGatePanel, ChecklistPanel, CommentsPanel, etc.
        ├── context/         # AuthContext.jsx
        ├── layouts/         # AppLayout.jsx
        ├── pages/           # Login, Register, Dashboard, Projects, ProjectDetail, ChangeRequests, SubmitChange, ChangeDetail
        ├── services/        # api.js
        ├── styles/          # theme.css, app.css
        ├── utils/           # constants.js, formatters.js
        ├── App.jsx
        └── main.jsx
```

---

## 9. Important API Endpoints

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/health` | Public | Server liveness check |
| `POST` | `/api/auth/register` | Public | Register developer or reviewer |
| `POST` | `/api/auth/login` | Public | Log in and receive JWT |
| `GET` | `/api/auth/me` | Auth | Current authenticated user |
| `GET` | `/api/dashboard` | Auth | Role-scoped MongoDB stats & activity |
| `GET` / `POST` | `/api/projects` | Auth | List visible projects or create project |
| `GET` / `PATCH` / `DELETE` | `/api/projects/:id` | Owner/Reviewer | Project details, edit, delete |
| `POST` | `/api/projects/:id/members` | Owner | Add project member by email |
| `POST` | `/api/changes/preview-risk` | Auth | Deterministic live risk + checklist preview |
| `GET` / `POST` | `/api/changes` | Auth | Filterable change requests or submit new |
| `GET` / `PATCH` | `/api/changes/:id` | Authorized | Full detail + quality gate or author edit |
| `PATCH` | `/api/changes/:id/checklist/:itemKey` | Role-scoped | Dev self-check note or Reviewer sign-off |
| `POST` | `/api/changes/:id/comments` | Authorized | Add comment, reply, or reviewer finding |
| `POST` | `/api/changes/:id/comments/:commentId/resolve` | Reviewer | Resolve finding with note |
| `POST` | `/api/changes/:id/transition` | Role-scoped | Enforced state transition & quality gate |
| `GET` | `/api/changes/:id/quality-gate` | Authorized | Live 4-rule quality gate status |

---

## 10. Installation & Running on Linux

### Prerequisites
- Node.js `>= 18` and npm `>= 9`
- MongoDB Atlas connection string (`mongodb+srv://...`) **or** local MongoDB (`mongodb://127.0.0.1:27017/reviewflow`). If neither is installed locally, use `npm run dev:memory` for local development/testing.

### 1. Install Dependencies

```bash
cd ~/Desktop/ReviewFlow
npm run install:all
```

### 2. Configure Environment Variables

Copy the example env files (do **not** commit `.env`):

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

In `server/.env`:
- **Development CORS:** In non-production mode, the backend automatically allows both `localhost` and `127.0.0.1` on Vite ports `5173` and `5174` (plus any additional origins listed in `CLIENT_URL`).
- **Production CORS:** In production (`NODE_ENV=production`), **only** the exact comma-separated origins configured in `CLIENT_URL` are permitted; all other origins are rejected with HTTP `403`.
- **Database options:**
  - Use `npm run dev:memory` for immediate local development/testing (starts real MongoDB `7.0` in memory and **automatically seeds** clearly labeled demo accounts/projects/changes — you do **not** need to run `npm run seed`).
  - For persistent storage, set `MONGODB_URI` in `server/.env` to a MongoDB Atlas URI (`mongodb+srv://...`) or start a local `mongod` service.

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/reviewflow
USE_IN_MEMORY_DB=false
AUTO_SEED=false
JWT_SECRET=<your-strong-random-secret>
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174
```

### 3. Run Backend (Terminal 1)

**Option A — Immediate local dev/testing (recommended if MongoDB is not installed locally):**

```bash
cd ~/Desktop/ReviewFlow/server
npm run dev:memory
```

This automatically starts an in-memory MongoDB `7.0` server and seeds demo data on boot (no separate `npm run seed` needed). Data resets when the server stops.

**Option B — Persistent MongoDB Atlas or local `mongod`:**

```bash
cd ~/Desktop/ReviewFlow/server
npm run seed   # Optional: run once to load clearly labeled demo data
npm run dev
```

### 4. Run Frontend (Terminal 2)

```bash
cd ~/Desktop/ReviewFlow/client
npm run dev
```

Open `http://127.0.0.1:5173` (or `http://localhost:5173`).

### 5. Stopping & Restarting Cleanly on Linux (Troubleshooting)

- **Normal stop:** Press `Ctrl+C` in each terminal running the backend and frontend. The backend shuts down Express and disconnects/stops MongoDB gracefully.
- **`EADDRINUSE: 127.0.0.1:5000` (port conflict):** The backend checks port `5000` before starting MongoDB and aborts cleanly if another instance is already listening. Inspect which process owns the port before stopping anything:
  ```bash
  ss -tlnp | grep -E ':(5000|5173|5174)'
  ps -fp <PID>
  ```
  Do **not** blindly kill unrelated processes. Stop only an existing ReviewFlow `node src/server.js` / `vite` process (e.g. `kill <PID>`), then restart a single backend and frontend instance.
- **`ECONNREFUSED 127.0.0.1:27017`:** No local MongoDB service is running. Run `npm run dev:memory` in `server/` instead, or configure a MongoDB Atlas `MONGODB_URI` in `server/.env`.
- **CORS `403` error in browser:** Make sure `NODE_ENV` is `development` (allows `localhost`/`127.0.0.1` on `5173` and `5174`), or add your exact frontend origin to `CLIENT_URL` in `server/.env` and restart the backend.

---

## 11. Demo Credentials (Seeded Local/Dev Data Only)

These accounts are created only when running `npm run seed` or `npm run dev:memory`:

| Role | Email | Password |
|---|---|---|
| Developer | `dev@reviewflow.demo` | `DemoDev123!` |
| Reviewer | `reviewer@reviewflow.demo` | `DemoRev123!` |

All seeded projects and change requests (`RF-101` through `RF-106`) are visibly tagged `DEMO`.

---

## 12. Testing

Run unit + full end-to-end API workflow tests (8/8 passing against MongoDB 7.0.24):

```bash
cd ~/Desktop/ReviewFlow
npm test
```

See [docs/TESTING.md](docs/TESTING.md) for the complete test matrix and results.

---

## 13. Screenshots (Captured from Running Application)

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
![Change Requests List](docs/screenshots/change-requests-list.png)

### Change Detail — Risk Assessment & Blocked Quality Gate (`RF-101`)
![Risk Assessment and Blocked Quality Gate](docs/screenshots/review-risk-and-gate-blocked.png)

### Change Detail — Quality Gate Passed / Ready to Merge (`RF-103`)
![Quality Gate Ready to Merge](docs/screenshots/quality-gate-ready-to-merge.png)

---

## 14. AI Development Tooling (Code0) — Truthful Verification

See [docs/CODE0_DEVELOPMENT_LOG.md](docs/CODE0_DEVELOPMENT_LOG.md) for full details.

During environment inspection, the VS Code extension installed at `~/.vscode/extensions/code0.code0-custom-0.1.0` (`code0.code0-custom` v0.1.0) was verified to be **a VS Code color theme** (`"categories": ["Themes"]`, `"description": "Custom Theme for personal preference"`), not an AI coding assistant. Accordingly, no Code0 AI prompts, outputs, or transcripts were fabricated or claimed. A structured log template is included in `docs/CODE0_DEVELOPMENT_LOG.md` for documenting genuine sessions once an AI-enabled Code0 extension is installed.

---

## 15. Known Limitations & Future Improvements

### Known Limitations
- Risk scoring is a metadata-based heuristic — it does not parse diffs, ASTs, or source code.
- File diffs and Git provider webhooks (GitHub/GitLab PR sync) are not integrated.
- Ephemeral `dev:memory` mode resets data when the server stops; configure `MONGODB_URI` (Atlas or local `mongod`) for persistence.
- Authentication uses Bearer JWT stored in `localStorage`; HttpOnly cookie sessions + refresh token rotation would harden production deployments.
- `Rejected` and `Ready to Merge` are terminal states by design.

### Future Improvements
- Git diff ingestion and automated affected-file population from GitHub/GitLab PRs.
- Email/webhook notifications when changes are submitted, requested, or ready to merge.
- Custom per-project checklist templates and tunable risk scoring weights.
- HttpOnly cookie sessions with refresh token rotation.
