# ReviewFlow Architecture

> Don't just review code. Verify that changes are safe to merge.

## 1. High-Level System Architecture

```mermaid
flowchart LR
    Browser["React + Vite Client\n(http://127.0.0.1:5173)"]
    API["Express REST API\n(http://127.0.0.1:5000/api)"]
    MW["Middleware Layer\nHelmet · CORS · JWT Auth · RBAC · Error Handler"]
    SVC["Domain Services\nRisk Engine · Checklist Generator · Workflow · Quality Gate"]
    DB[("MongoDB / Mongoose\nAtlas or Local / In-Memory Dev")]

    Browser -->|"Axios + Bearer JWT"| API
    API --> MW --> SVC --> DB
```

## 2. Backend Layering (`server/src/`)

| Layer | Responsibility | Key Files |
|---|---|---|
| `config/` | Environment parsing and MongoDB connection (Atlas, local, or opt-in dev in-memory). | `env.js`, `db.js` |
| `models/` | Mongoose schemas, validation rules, indexes, and response projection (`toJSON`). | `User.js`, `Project.js`, `ChangeRequest.js`, `Review.js`, `Comment.js`, `Counter.js` |
| `validators/` | Input sanitization, type checking, field allowlists, and `ObjectId` verification. | `authValidator.js`, `projectValidator.js`, `changeRequestValidator.js`, `reviewValidator.js` |
| `services/` | Deterministic business logic isolated from HTTP controllers. | `riskAssessmentService.js`, `checklistService.js`, `workflowService.js`, `qualityGateService.js`, `dashboardService.js` |
| `middleware/` | JWT verification, role authorization, centralized error formatting. | `auth.js`, `errorHandler.js` |
| `controllers/` | Request orchestration, ownership checks, consistent `{ success, data }` JSON envelopes. | `authController.js`, `projectController.js`, `changeRequestController.js`, `reviewController.js`, `commentController.js`, `dashboardController.js` |
| `routes/` | Express routers under `/api/*` with rate limiting on `/api/auth`. | `index.js`, `authRoutes.js`, `projectRoutes.js`, `changeRequestRoutes.js`, `dashboardRoutes.js` |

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

- **Counter** provides atomic sequential `RF-101`, `RF-102` identifiers via `findByIdAndUpdate(..., { $inc: { seq: 1 } }, { upsert: true })`.
- **ChangeRequest** embeds its deterministic `riskAssessment` snapshot, contextual `checklist` items, `latestDecision` (tied to `revision`), and append-only `history` audit trail.
- **Comment** supports both general threaded comments and formal reviewer `finding` records with `severity: 'blocking' | 'non-blocking'` and resolution metadata.
- **Review** stores a formal snapshot of every reviewer transition along with the evaluated quality gate checks at that moment.

## 4. Explainable Risk Assessment Methodology (`v1.0`)

The risk engine (`server/src/services/riskAssessmentService.js`) is a **deterministic, rule-based heuristic** scored from `0` to `100` using developer-declared metadata. It does **not** perform static code analysis, detect vulnerabilities, or prove code security.

| Factor | Points |
|---|---|
| Authentication / Authorization impact (`Authentication` / `Authorization` / `Both`) | +22 / +20 / +28 |
| Database operation impact (`Read Only` / `Schema Change` / `Data Migration`) | +4 / +16 / +22 |
| Sensitive data / PII affected flag | +12 |
| Change category baseline (`API` / `Performance` / `Bug Fix` / `General`) | +6 / +8 / +4 / +2 |
| Approximate change size (`Small` / `Medium` / `Large` / `Extra Large`) | +2 / +7 / +13 / +18 |
| Affected file count (`1–2` / `3–5` / `6–10` / `11+`) | +2 / +6 / +10 / +14 |
| Missing test categories declared | +15 |
| Insufficient testing notes (`< 15` characters) | +10 |
| Auth/DB change missing relevant test category | +8 |
| High-sensitivity change missing documented security considerations | +6 |

Thresholds:
- **0–29**: Low Risk
- **30–59**: Medium Risk
- **60–100**: High Risk

## 5. Review Workflow State Machine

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

## 6. Merge Quality Gate Rules

Transitioning from `Approved` to `Ready to Merge` is enforced server-side in `qualityGateService.js` and rejects invalid transitions with HTTP `422`:

1. **Required Checklist Verified** — Every required checklist item must be `Passed` or `Not Applicable` with a `reviewerNote` of at least 5 characters. Zero required items may be `Pending` or `Failed`.
2. **No Unresolved Blocking Findings** — Count of `Comment` records with `type: 'finding'`, `severity: 'blocking'`, and `resolved: false` must equal `0`.
3. **Testing Evidence Recorded** — At least 1 test category must be declared and `testingNotes` must be at least 15 characters. For **High-risk** changes, at least 2 test categories (or an explicit `Integration Tests`, `Database Tests`, or `Security Tests` category) are required.
4. **Authorized Reviewer Approval** — Status must be `Approved` with a reviewer decision matching the current `revision`, and the caller must hold the `reviewer` role.

## 7. Security Controls

- `bcryptjs` password hashing (cost factor 10); `passwordHash` excluded by default (`select: false`) and stripped in `toJSON`.
- Signed JWTs verified on all protected routes; missing/expired/invalid tokens return `401`.
- Strict backend RBAC (`developer` vs `reviewer`) and project/change ownership checks returning `403`.
- Explicit field allowlists and `cleanString`/`cleanStringArray` helpers prevent mass assignment and MongoDB operator injection.
- `ObjectId` format validation returns `400` instead of leaking Mongoose cast errors.
- `helmet`, explicit `CORS` origin allowlist (`CLIENT_URL`), `1mb` JSON payload limit, and `express-rate-limit` on `/api/auth`.
- Production mode rejects missing `JWT_SECRET` and disables `USE_IN_MEMORY_DB` and stack trace exposure.
