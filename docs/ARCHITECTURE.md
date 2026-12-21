# ReviewFlow Architecture

> Don't just review code. Verify that changes are safe to merge.

## 1. High-Level System Architecture

```mermaid
flowchart LR
    Browser["React + Vite Client\n(http://127.0.0.1:5173)"]
    API["Express REST API\n(http://127.0.0.1:5000/api)"]
    MW["Middleware Layer\nHelmet · CORS · Rate Limit · JWT Auth · RBAC · Error Handler"]
    SVC["Domain Services\nRisk Engine · Checklist Generator · Workflow · Quality Gate · Dashboard"]
    DB[("MongoDB / Mongoose\nAtlas · Local mongod · dev:memory")]

    Browser -->|"Axios + Bearer JWT"| API
    API --> MW --> SVC --> DB
```

## 2. Backend Layering (`server/src/`)

| Layer | Responsibility | Key Files |
|---|---|---|
| `config/` | Environment parsing, dev/prod CORS allowlist, and MongoDB connection (Atlas, local, or opt-in dev in-memory). | `env.js`, `db.js` |
| `models/` | Mongoose schemas, validation rules, indexes, and `toJSON` projections. | `User.js`, `Project.js`, `ChangeRequest.js`, `Review.js`, `Comment.js`, `Counter.js` |
| `validators/` | Input sanitization, field allowlists, role restrictions, and `ObjectId` checks. | `authValidator.js`, `projectValidator.js`, `changeRequestValidator.js`, `reviewValidator.js` |
| `services/` | Deterministic domain logic isolated from HTTP controllers. | `riskAssessmentService.js`, `checklistService.js`, `workflowService.js`, `qualityGateService.js`, `dashboardService.js` |
| `middleware/` | JWT verification, role authorization, centralized error responses. | `auth.js`, `errorHandler.js` |
| `controllers/` | Request orchestration, ownership checks, consistent `{ success, data }` JSON envelopes. | `authController.js`, `projectController.js`, `changeRequestController.js`, `reviewController.js`, `commentController.js`, `dashboardController.js` |
| `routes/` | Express routers mounted under `/api/*` with rate limiting on `/api/auth`. | `index.js`, `authRoutes.js`, `projectRoutes.js`, `changeRequestRoutes.js`, `dashboardRoutes.js` |

## 3. Data Models & Relationships

```mermaid
erDiagram
    User ||--o{ Project : "creates"
    Project }o--o{ User : "has members"
    Project ||--o{ ChangeRequest : "contains"
    User ||--o{ ChangeRequest : "authors"
    User ||--o{ ChangeRequest : "assignedReviewer"
    ChangeRequest ||--o{ Review : "records decisions"
    ChangeRequest ||--o{ Comment : "threads comments & findings"
    Comment ||--o{ Comment : "replies via parentComment"
```

- **Counter** generates sequential `RF-101`, `RF-102` identifiers atomically via `findByIdAndUpdate(..., { $inc: { seq: 1 } }, { upsert: true })`.
- **ChangeRequest** embeds its `riskAssessment` snapshot, dynamic `checklist` items, revision-bound `latestDecision`, and append-only `history` audit trail.
- **Comment** stores both general threaded comments and formal reviewer `finding` records (`severity: 'blocking' | 'non-blocking'`) with resolution metadata.
- **Review** stores a formal snapshot of every reviewer transition along with the evaluated quality gate checks.

## 4. Explainable Risk Assessment Methodology (`v1.0`)

`server/src/services/riskAssessmentService.js` implements a **deterministic reviewer-prioritization heuristic** scored `0–100` from developer-submitted metadata. It does **not** perform static code analysis, inspect source code or diffs, detect vulnerabilities, or measure probability of exploitation.

| Factor | Points |
|---|---|
| Authentication / Authorization impact (`Authentication` / `Authorization` / `Both`) | `+22` / `+20` / `+28` (inferred from category if `authImpact` is `None`) |
| Database operation impact (`Read Only` / `Schema Change` / `Data Migration`) | `+4` / `+16` / `+22` (inferred as `Schema Change` if category is `Database` and `databaseImpact` is `None`) |
| Sensitive data / PII affected flag | `+12` |
| Category baseline (`Performance` / `API` / `Bug Fix` / `General` / others) | `+8` / `+6` / `+4` / `+2` / `+0` |
| Approximate change size (`Small` / `Medium` / `Large` / `Extra Large`) | `+2` / `+7` / `+13` / `+18` |
| Affected file count (`1–2` / `3–5` / `6–10` / `11+`, floor 1) | `+2` / `+6` / `+10` / `+14` |
| Missing test categories declared | `+15` |
| Insufficient testing notes (`< 15` characters) | `+10` |
| Missing impact-specific test coverage (auth or schema/migration) | `+8` |
| High-sensitivity change missing security considerations (`< 10` characters) | `+6` |

Thresholds: **`0–29` Low** · **`30–59` Medium** · **`60–100` High**

## 5. Review Workflow State Machine

```mermaid
stateDiagram-v2
    [*] --> Submitted : Developer submits (rev #1)
    Submitted --> Under_Review : Reviewer starts review
    Under_Review --> Changes_Requested : Reviewer requests changes
    Under_Review --> Approved : Reviewer approves current rev
    Under_Review --> Rejected : Reviewer rejects (terminal)
    Changes_Requested --> Resubmitted : Developer updates & resubmits (rev + 1, clears prior decision)
    Resubmitted --> Under_Review : Reviewer picks up
    Resubmitted --> Changes_Requested : Reviewer requests changes
    Resubmitted --> Approved : Reviewer approves new rev
    Resubmitted --> Rejected : Reviewer rejects (terminal)
    Approved --> Changes_Requested : Reviewer re-opens
    Approved --> Ready_to_Merge : Reviewer verifies Quality Gate (terminal)
```

## 6. Merge Quality Gate Rules

Transitioning from `Approved` to `Ready to Merge` is enforced server-side in `qualityGateService.js` and rejects failures with HTTP `422`:

1. **Required Checklist Verified** — At least one required item exists, zero required items are `Pending` or `Failed`, and every `Passed` or `Not Applicable` required item has a `reviewerNote` of at least 5 characters.
2. **No Unresolved Blocking Findings** — Zero `Comment` records with `type: 'finding'`, `severity: 'blocking'`, and `resolved: false`.
3. **Testing Evidence Recorded** — At least 1 test category declared and `testingNotes` >= 15 characters. High-risk changes additionally require >= 2 test categories or an explicit `Integration Tests`, `Database Tests`, or `Security Tests` entry.
4. **Authorized Reviewer Approval** — Status is `Approved` (or `Ready to Merge`) with `latestDecision.decision === 'Approved'` matching the current `revision`. During transitions, the caller must also hold the `reviewer` role (`enforceActorRole: true`).

## 7. Security Controls

- `bcryptjs` password hashing (cost factor 10); `passwordHash` excluded by default (`select: false`) and stripped in `toJSON`.
- **Restricted public registration:** `POST /api/auth/register` creates `developer` accounts only (`reviewer` rejected with `403`, unknown role rejected with `400`).
- Signed JWTs verified on all protected routes; missing/expired/invalid tokens return `401`.
- Strict backend RBAC (`developer` vs `reviewer`) and project/change ownership checks returning `403`.
- Verified `assignedReviewer` references must belong to an existing user with role `reviewer` (`400`).
- Terminal-state locks prevent checklist edits (`409`) and new formal findings (`409`) on `Rejected` or `Ready to Merge` changes.
- Explicit field allowlists and `cleanString`/`cleanStringArray` helpers prevent mass assignment and MongoDB operator injection.
- `ObjectId` format validation returns `400` instead of leaking Mongoose cast errors.
- `helmet`, explicit `CORS` allowlist (strictly `CLIENT_URL` in production, localhost/`127.0.0.1` ports `5173`/`5174` in dev), rejected origins returning `403`, `1mb` JSON payload limit, and `express-rate-limit` on `/api/auth`.
- Production mode rejects missing `JWT_SECRET`, disables `USE_IN_MEMORY_DB`, and suppresses internal stack traces.
