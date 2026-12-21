# ReviewFlow Testing Documentation

This document records the automated tests and build checks actually run against ReviewFlow.

---

## 1. Automated Backend Test Suite (`server/tests/`)

Run all automated tests on Linux:

```bash
cd ~/Desktop/ReviewFlow
npm test
```

Uses Node.js built-in `node --test`, `supertest`, and an isolated `mongodb-memory-server` instance (MongoDB `7.0.24`). No external MongoDB installation is required.

### Latest Verified Run Results

```text
✔ Auth: restrict public registration to developer, provision reviewer, reject duplicates & bad logins
✔ Projects: ownership checks and invalid ID rejection
✔ Change Requests: validation, risk scoring, checklist generation, RBAC
✔ Review workflow & Quality Gate: reject invalid gates, then pass valid end-to-end flow
✔ CORS: allows dev localhost/127.0.0.1 on 5173 & 5174, rejects untrusted origin with 403
✔ riskAssessmentService: deterministic scoring differentiates low vs high risk changes
✔ checklistService: generates contextual items and preserves existing status on merge
✔ workflowService: enforces state machine transitions and role checks
✔ qualityGateService: blocks merge when any of the 4 criteria fail and passes when all succeed

tests: 9 | pass: 9 | fail: 0 | skipped: 0 | duration_ms: 1132.97
```

### Coverage Summary

1. **Authentication & Account Security**
   - Developer registration defaults to `developer` and omits `passwordHash`.
   - Duplicate email registration rejected (`409`).
   - Public reviewer self-registration rejected (`403`).
   - Unknown role rejected (`400`).
   - Invalid password login rejected (`401`).
   - Unauthenticated requests to protected routes rejected (`401`).
   - Provisioned reviewer logs in cleanly and receives `role: 'reviewer'`.
2. **Project Management & Ownership**
   - Project creation and retrieval.
   - Invalid MongoDB `ObjectId` rejected (`400`).
   - Unrelated developer blocked from viewing another developer's project (`403`).
   - Reviewer allowed to view project for review (`200`).
3. **Change Requests, Risk Engine & Checklists**
   - Missing required fields rejected (`400`).
   - Assigning a developer user as `assignedReviewer` rejected (`400`).
   - Deterministic rule-based scoring differentiates low-risk UI changes vs. high-risk auth/DB/untested changes.
   - Contextual checklist items generated with unique keys and preserved across updates/resubmissions.
   - Unrelated developer blocked from viewing change request (`403`).
   - Developer blocked from marking checklist items `Passed` (`403`) or triggering reviewer transitions (`403`).
4. **End-to-End Review Workflow & Quality Gate**
   - Reviewer moves `Submitted` → `Under Review`, logs a `blocking` finding, and requests changes.
   - Developer blocked from creating formal findings (`403`) or resolving findings (`403`).
   - Developer updates submission with testing evidence and resubmits (`revision` increments to `2`, clearing stale `latestDecision` so approval check fails until re-approved).
   - Reviewer approves revision `2`.
   - Premature `Ready to Merge` rejected (`422`) when checklist items are pending or blocking findings remain unresolved.
   - Marking a checklist item `Passed` without a reviewer verification note rejected (`400`).
   - Stale approval from an older revision rejected in unit test (`qualityGateService`).
   - Read-only Developer viewing an already-approved change sees accurate `4/4` gate state while transition enforcement still requires `reviewer`.
   - Valid `Ready to Merge` succeeds (`200`), and subsequent new formal findings on terminal `Ready to Merge` status are rejected (`409`).
   - Dashboard aggregations match MongoDB records.
5. **CORS Policy**
   - Allows `http://localhost:5173`, `http://127.0.0.1:5173`, `http://localhost:5174`, and `http://127.0.0.1:5174` in development.
   - Rejects untrusted origin (`http://evil.example.com`) with HTTP `403`.

---

## 2. Frontend Production Build Verification

```bash
cd ~/Desktop/ReviewFlow
npm run build:client
```

Latest verified result: `vite build` succeeded cleanly in `1.11s` (`1673` modules transformed; zero errors or broken imports).

---

## 3. Manual / Postman API Smoke Reference

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/health` | API liveness check |
| `POST` | `/api/auth/register` | Register a developer account (`reviewer` returns `403`) |
| `POST` | `/api/auth/login` | Log in and receive Bearer JWT |
| `GET` | `/api/auth/me` | Fetch authenticated user profile |
| `GET` | `/api/auth/reviewers` | List reviewers for assignment |
| `GET` | `/api/dashboard` | Role-scoped MongoDB dashboard metrics |
| `GET` / `POST` | `/api/projects` | List or create projects |
| `GET` / `PATCH` / `DELETE` | `/api/projects/:id` | Project detail, update, delete |
| `POST` | `/api/projects/:id/members` | Add member by email (owner only) |
| `GET` | `/api/changes/meta` | Enum metadata for form options |
| `POST` | `/api/changes/preview-risk` | Live risk score + checklist preview |
| `GET` / `POST` | `/api/changes` | Filterable list or submit change request |
| `GET` / `PATCH` | `/api/changes/:id` | Detail view (with gate) or author update |
| `PATCH` | `/api/changes/:id/checklist/:itemKey` | Save dev note or reviewer verification |
| `POST` | `/api/changes/:id/comments` | Post comment, reply, or reviewer finding |
| `POST` | `/api/changes/:id/comments/:commentId/resolve` | Resolve finding (reviewer only) |
| `POST` | `/api/changes/:id/transition` | Enforce workflow transition & quality gate |
| `GET` | `/api/changes/:id/quality-gate` | Inspect live 4-rule quality gate evaluation |
