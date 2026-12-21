/**
 * Dynamic, context-specific review checklist generator.
 * Combines base review items, category-specific items, and declared impact items.
 * Preserves existing checklist item statuses/notes when regenerating on resubmission.
 */

const BASE_ITEMS = [
  {
    key: 'base-purpose-clarity',
    title: 'Change scope matches stated purpose and description',
    description: 'Confirm affected files align with the declared reason and contain no unrelated modifications.',
    category: 'General',
    required: true,
  },
  {
    key: 'base-error-handling',
    title: 'Edge cases and error handling reviewed',
    description: 'Verify invalid inputs, empty states, and failure paths are handled predictably.',
    category: 'General',
    required: true,
  },
  {
    key: 'base-test-evidence',
    title: 'Recorded testing evidence verified',
    description: 'Confirm the tests listed by the developer plausibly cover the modified behavior.',
    category: 'Testing',
    required: true,
  },
];

const CATEGORY_ITEMS = {
  Authentication: [
    {
      key: 'auth-input-validation',
      title: 'Authentication input validation implemented',
      description: 'Verify credentials, tokens, and identity fields are validated and normalized before use.',
      category: 'Authentication',
      required: true,
    },
    {
      key: 'auth-logic-reviewed',
      title: 'Authentication logic and session/token lifecycle reviewed',
      description: 'Check password hashing, JWT expiry, signature verification, and logout handling.',
      category: 'Authentication',
      required: true,
    },
    {
      key: 'auth-authz-implications',
      title: 'Authorization implications considered',
      description: 'Confirm authentication changes do not bypass or weaken role/permission gates.',
      category: 'Authentication',
      required: true,
    },
    {
      key: 'auth-error-messages',
      title: 'Authentication errors do not leak account or token details',
      description: 'Ensure failures return safe, non-enumerating error responses.',
      category: 'Authentication',
      required: true,
    },
    {
      key: 'auth-tests-performed',
      title: 'Relevant authentication tests performed',
      description: 'Verify valid login, invalid credentials, expired/missing token, and lockout/rate-limit paths.',
      category: 'Authentication',
      required: true,
    },
  ],
  Authorization: [
    {
      key: 'authz-server-side',
      title: 'Role and ownership checks enforced on backend',
      description: 'Ensure access control is checked server-side, never solely in frontend UI.',
      category: 'Authorization',
      required: true,
    },
    {
      key: 'authz-least-privilege',
      title: 'Least-privilege defaults applied',
      description: 'Verify new routes/resources default to denying unauthorized roles.',
      category: 'Authorization',
      required: true,
    },
    {
      key: 'authz-idor-check',
      title: 'Cross-user / cross-project resource access reviewed',
      description: 'Confirm users cannot modify or view another user’s protected resources by changing IDs.',
      category: 'Authorization',
      required: true,
    },
    {
      key: 'authz-negative-tests',
      title: 'Negative authorization tests recorded',
      description: 'Confirm 401/403 responses were tested for unauthenticated and unauthorized roles.',
      category: 'Authorization',
      required: true,
    },
  ],
  Database: [
    {
      key: 'db-schema-documented',
      title: 'Schema and index changes documented',
      description: 'Confirm new fields, constraints, defaults, and indexes are documented clearly.',
      category: 'Database',
      required: true,
    },
    {
      key: 'db-input-validation',
      title: 'Database query inputs validated and sanitized',
      description: 'Prevent injection, operator abuse, and unvalidated IDs reaching Mongoose queries.',
      category: 'Database',
      required: true,
    },
    {
      key: 'db-compatibility',
      title: 'Backward data compatibility considered',
      description: 'Ensure existing documents work safely with updated schema rules or migrations.',
      category: 'Database',
      required: true,
    },
    {
      key: 'db-error-handling',
      title: 'Database errors and duplicate keys handled',
      description: 'Check connection failure, validation error, and unique constraint handling.',
      category: 'Database',
      required: true,
    },
    {
      key: 'db-tests-performed',
      title: 'Relevant database tests performed',
      description: 'Verify persistence, updates, constraints, and error paths were tested.',
      category: 'Database',
      required: true,
    },
  ],
  API: [
    {
      key: 'api-request-validation',
      title: 'Request body, query, and param validation implemented',
      description: 'Confirm all client inputs are checked for presence, type, and allowed values.',
      category: 'API',
      required: true,
    },
    {
      key: 'api-status-codes',
      title: 'Correct HTTP status codes returned',
      description: 'Verify 200/201/400/401/403/404/409/500 usage matches REST semantics.',
      category: 'API',
      required: true,
    },
    {
      key: 'api-auth-checked',
      title: 'Endpoint authentication and authorization checked',
      description: 'Confirm protected routes enforce JWT auth and appropriate role permissions.',
      category: 'API',
      required: true,
    },
    {
      key: 'api-error-format',
      title: 'Consistent error response contract maintained',
      description: 'Ensure error responses follow the standard JSON schema without leaking internals.',
      category: 'API',
      required: true,
    },
    {
      key: 'api-tests-performed',
      title: 'API endpoint tests performed',
      description: 'Confirm happy-path and invalid-input requests were verified against the API.',
      category: 'API',
      required: true,
    },
  ],
  'UI/Frontend': [
    {
      key: 'ui-states',
      title: 'Loading, empty, and error states implemented',
      description: 'Verify UI handles async transitions and backend errors gracefully.',
      category: 'UI/Frontend',
      required: true,
    },
    {
      key: 'ui-validation',
      title: 'Client-side form validation mirrors backend rules',
      description: 'Confirm required fields and invalid formats display clear inline feedback.',
      category: 'UI/Frontend',
      required: true,
    },
    {
      key: 'ui-responsive',
      title: 'Responsive layout checked across desktop and narrow viewports',
      description: 'Ensure tables, forms, and navigation remain usable without overflow.',
      category: 'UI/Frontend',
      required: false,
    },
  ],
  Performance: [
    {
      key: 'perf-baseline',
      title: 'Before/after measurement or rationale recorded',
      description: 'Confirm performance improvement is substantiated by observable evidence.',
      category: 'Performance',
      required: true,
    },
    {
      key: 'perf-correctness',
      title: 'Optimization preserves functional correctness',
      description: 'Verify caching, batching, or query changes do not introduce stale or missing data.',
      category: 'Performance',
      required: true,
    },
    {
      key: 'perf-indexes',
      title: 'Query and memory footprint reviewed',
      description: 'Check for unbounded queries, N+1 loops, or unnecessary re-renders.',
      category: 'Performance',
      required: false,
    },
  ],
  'Bug Fix': [
    {
      key: 'bug-root-cause',
      title: 'Root cause documented and addressed',
      description: 'Confirm the fix resolves the underlying defect rather than masking symptoms.',
      category: 'Bug Fix',
      required: true,
    },
    {
      key: 'bug-regression-test',
      title: 'Regression test covers the fixed scenario',
      description: 'Verify a test or reproduction step confirms the bug cannot silently recur.',
      category: 'Bug Fix',
      required: true,
    },
  ],
  General: [
    {
      key: 'gen-maintainability',
      title: 'Code structure and maintainability reviewed',
      description: 'Verify changes follow repository conventions and avoid unnecessary duplication.',
      category: 'General',
      required: false,
    },
  ],
};

const SENSITIVE_DATA_ITEM = {
  key: 'sec-sensitive-data',
  title: 'Sensitive information is not exposed in responses or logs',
  description: 'Verify passwords, tokens, secrets, and PII are excluded from API payloads, errors, and console logs.',
  category: 'Security',
  required: true,
};

const MIGRATION_ROLLBACK_ITEM = {
  key: 'db-migration-rollback',
  title: 'Migration rollback / recovery plan confirmed',
  description: 'Verify how schema or data migration changes can be safely reverted if an issue occurs.',
  category: 'Database',
  required: true,
};

export function generateChecklist(input = {}, existingItems = []) {
  const {
    category = 'General',
    authImpact = 'None',
    databaseImpact = 'None',
    sensitiveDataAffected = false,
  } = input;

  const definitions = [...BASE_ITEMS];

  if (CATEGORY_ITEMS[category]) {
    definitions.push(...CATEGORY_ITEMS[category]);
  }

  // Add cross-cutting items based on declared impact flags
  if (authImpact === 'Authentication' || authImpact === 'Both') {
    definitions.push(...CATEGORY_ITEMS.Authentication);
  }
  if (authImpact === 'Authorization' || authImpact === 'Both') {
    definitions.push(...CATEGORY_ITEMS.Authorization);
  }
  if (databaseImpact !== 'None') {
    definitions.push(...CATEGORY_ITEMS.Database);
  }
  if (databaseImpact === 'Schema Change' || databaseImpact === 'Data Migration') {
    definitions.push(MIGRATION_ROLLBACK_ITEM);
  }
  if (sensitiveDataAffected || authImpact !== 'None') {
    definitions.push(SENSITIVE_DATA_ITEM);
  }

  // Deduplicate by key preserving insertion order
  const uniqueDefs = [];
  const seenKeys = new Set();
  for (const item of definitions) {
    if (seenKeys.has(item.key)) continue;
    seenKeys.add(item.key);
    uniqueDefs.push(item);
  }

  const existingByKey = new Map();
  for (const existing of existingItems || []) {
    if (existing?.key) {
      existingByKey.set(existing.key, existing);
    }
  }

  return uniqueDefs.map((def) => {
    const prev = existingByKey.get(def.key);
    if (prev) {
      return {
        key: def.key,
        title: def.title,
        description: def.description,
        category: def.category,
        required: def.required,
        status: prev.status || 'Pending',
        developerNote: prev.developerNote || '',
        reviewerNote: prev.reviewerNote || '',
        updatedBy: prev.updatedBy || null,
        updatedByName: prev.updatedByName || '',
        updatedAt: prev.updatedAt || null,
      };
    }
    return {
      key: def.key,
      title: def.title,
      description: def.description,
      category: def.category,
      required: def.required,
      status: 'Pending',
      developerNote: '',
      reviewerNote: '',
      updatedBy: null,
      updatedByName: '',
      updatedAt: null,
    };
  });
}
