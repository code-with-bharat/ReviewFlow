# ReviewFlow Testing Documentation

This document records the automated and manual tests actually executed against ReviewFlow.

---

## 1. Automated Test Suite (`server/tests/`)

Run all automated tests on Linux:

```bash
cd ~/Desktop/ReviewFlow
npm test
```

Or run from inside `server/`:

```bash
cd ~/Desktop/ReviewFlow/server
npm test
```

Uses Node.js built-in `node --test`, `supertest`, and an isolated `mongodb-memory-server` instance (MongoDB `7.0.24`). No external MongoDB installation is required to run tests.

### Latest Verified Run Results

```text
✔ Auth: register developer, second developer, and reviewer; reject duplicates & bad logins
✔ Projects: ownership checks and invalid ID rejection
✔ Change Requests: validation, risk scoring, checklist generation, RBAC
✔ Review workflow & Quality Gate: reject invalid gates, then pass valid end-to-end flow
✔ riskAssessmentService: deterministic scoring differentiates low vs high risk changes
✔ checklistService: generates contextual items and preserves existing status on merge
✔ workflowService: enforces state machine transitions and role checks
✔ qualityGateService: blocks merge when any of the 4 criteria fail and passes when all succeed

tests: 8 | pass: 8 | fail: 0 | skipped: 0
```

### What the Automated Tests Cover

1. **Authentication & Account Security**
   - Developer, second developer, and reviewer registration.
   - Duplicate email rejection (`409`).
   - Invalid password rejection (`401`).
   - Unauthenticated access to protected endpoints rejected (`401`).
   - `passwordHash` omitted from API responses.
2. **Project Management & Authorization**
   - Project creation and retrieval.
   - Invalid MongoDB `ObjectId` rejected (`400`).
   - Unrelated developer blocked from viewing another developer's private project (`403`).
   - Authorized reviewer allowed to view project for code review (`200`).
3. **Change Requests & Risk Engine**
   - Missing required fields rejected (`400`).
   - Deterministic rule-based scoring differentiates low-risk UI changes vs. high-risk auth/DB/untested changes.
   - Contextual checklist items generated dynamically with unique keys and preserved across updates/resubmissions.
   - Unrelated developer blocked from viewing change request (`403`).
   - Developer blocked from marking checklist items `Passed` (`403`).
   - Developer blocked from reviewer-only workflow transitions (`403`).
4. **End-to-End Review Workflow & Quality Gate**
   - Reviewer moves `Submitted` → `Under Review`.
   - Developer blocked from creating formal findings (`403`).
   - Reviewer logs a `blocking` finding and moves status to `Changes Requested`.
   - Developer updates submission with real testing evidence and resubmits (`revision` increments to `2`).
   - Reviewer approves revision `2`.
   - Premature `Ready to Merge` attempt rejected (`422`) when checklist items are pending and a blocking finding remains unresolved.
   - Marking a checklist item `Passed` without a reviewer note rejected (`400`).
   - Reviewer completes all required checklist items with verification notes.
   - `Ready to Merge` still rejected (`422`) while blocking finding remains unresolved.
   - Developer blocked from resolving findings (`403`).
   - Reviewer resolves blocking finding with resolution note.
   - Valid `Ready to Merge` transition succeeds (`200`).
   - Dashboard API aggregates match real MongoDB records.

---

## 2. Frontend Production Build Verification

```bash
cd ~/Desktop/ReviewFlow/client
npm run build
```

Verified result: `vite build` succeeded cleanly in `1.03s` (1673 modules transformed; `dist/index.html`, CSS bundle, and JS bundle emitted with zero errors).

---

## 3. Manual / Postman API Smoke Testing

After starting the backend (`npm run dev:memory` or `npm run dev` with `MONGODB_URI`):

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/health` | API liveness check |
| `POST` | `/api/auth/register` | Register a developer or reviewer |
| `POST` | `/api/auth/login` | Log in and obtain Bearer JWT |
| `GET` | `/api/auth/me` | Fetch authenticated user profile |
| `GET` | `/api/dashboard` | Role-scoped MongoDB dashboard metrics |
| `GET` / `POST` | `/api/projects` | List or create projects |
| `GET` / `PATCH` / `DELETE` | `/api/projects/:id` | Project detail, update, delete |
| `POST` | `/api/projects/:id/members` | Add member by email (owner only) |
| `POST` | `/api/changes/preview-risk` | Live risk score + checklist preview |
| `GET` / `POST` | `/api/changes` | Filterable list or submit change request |
| `GET` / `PATCH` | `/api/changes/:id` | Detail view (with gate) or author update |
| `PATCH` | `/api/changes/:id/checklist/:itemKey` | Save dev note or reviewer verification |
| `POST` | `/api/changes/:id/comments` | Post comment, reply, or reviewer finding |
| `POST` | `/api/changes/:id/comments/:commentId/resolve` | Resolve finding (reviewer only) |
| `POST` | `/api/changes/:id/transition` | Enforce workflow transition & quality gate |
| `GET` | `/api/changes/:id/quality-gate` | Inspect live 4-rule quality gate evaluation |
