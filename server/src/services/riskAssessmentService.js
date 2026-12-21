/**
 * Explainable, deterministic, rule-based risk assessment engine for ReviewFlow.
 *
 * IMPORTANT: This service is a heuristic scoring model based strictly on the
 * structured metadata submitted by the developer. It does NOT perform static
 * code analysis, detect vulnerabilities, or prove code security.
 *
 * Scoring range: 0–100 (clamped)
 * Levels:
 *   0–29   -> Low
 *   30–59  -> Medium
 *   60–100 -> High
 */

export const METHODOLOGY_VERSION = '1.0';

const AUTH_IMPACT_POINTS = {
  None: { points: 0, severity: 'info' },
  Authentication: { points: 22, severity: 'high' },
  Authorization: { points: 20, severity: 'high' },
  Both: { points: 28, severity: 'high' },
};

const DB_IMPACT_POINTS = {
  None: { points: 0, severity: 'info' },
  'Read Only': { points: 4, severity: 'low' },
  'Schema Change': { points: 16, severity: 'high' },
  'Data Migration': { points: 22, severity: 'high' },
};

const CHANGE_SIZE_POINTS = {
  Small: { points: 2, severity: 'low', label: 'Small change (< ~50 LOC)' },
  Medium: { points: 7, severity: 'medium', label: 'Medium change (~50–200 LOC)' },
  Large: { points: 13, severity: 'high', label: 'Large change (~200–500 LOC)' },
  'Extra Large': { points: 18, severity: 'high', label: 'Extra large change (> ~500 LOC)' },
};

const CATEGORY_BONUS_POINTS = {
  Authentication: 0, // Already accounted for in authImpact if declared; handled below if mismatch
  Authorization: 0,
  Database: 0,
  API: 6,
  Performance: 8,
  'Bug Fix': 4,
  'UI/Frontend': 0,
  General: 2,
};

function fileCountScore(count) {
  if (count <= 2) return { points: 2, severity: 'low', detail: `${count} file(s) modified — narrow blast radius.` };
  if (count <= 5) return { points: 6, severity: 'medium', detail: `${count} files modified — moderate coordination footprint.` };
  if (count <= 10) return { points: 10, severity: 'medium', detail: `${count} files modified — broader cross-module surface.` };
  return { points: 14, severity: 'high', detail: `${count} files modified — wide blast radius increases regression risk.` };
}

export function assessRisk(input = {}) {
  const {
    category = 'General',
    affectedFiles = [],
    changeSize = 'Small',
    databaseImpact = 'None',
    authImpact = 'None',
    sensitiveDataAffected = false,
    securityConsiderations = '',
    testsPerformed = [],
    testingNotes = '',
  } = input;

  const factors = [];
  const recommendedFocus = new Set();

  // 1. Auth / Authz impact (explicit field or inferred floor from category)
  const effectiveAuthImpact =
    authImpact !== 'None'
      ? authImpact
      : category === 'Authentication'
        ? 'Authentication'
        : category === 'Authorization'
          ? 'Authorization'
          : 'None';

  const authRule = AUTH_IMPACT_POINTS[effectiveAuthImpact] || AUTH_IMPACT_POINTS.None;
  if (authRule.points > 0) {
    const inferredNote = authImpact === 'None' ? ' (inferred from change category)' : '';
    factors.push({
      factor: 'Authentication / Authorization Impact',
      points: authRule.points,
      severity: authRule.severity,
      detail: `${effectiveAuthImpact} logic affected${inferredNote}. Errors here can bypass access controls.`,
    });
    recommendedFocus.add('Verify token/session handling, credential safety, and negative access-control cases.');
    if (effectiveAuthImpact === 'Authorization' || effectiveAuthImpact === 'Both') {
      recommendedFocus.add('Confirm backend enforces role and resource-ownership checks for every endpoint.');
    }
  }

  // 2. Database impact (explicit field or slight floor for Database category)
  const effectiveDbImpact =
    databaseImpact !== 'None'
      ? databaseImpact
      : category === 'Database'
        ? 'Schema Change'
        : 'None';

  const dbRule = DB_IMPACT_POINTS[effectiveDbImpact] || DB_IMPACT_POINTS.None;
  if (dbRule.points > 0) {
    const inferredNote = databaseImpact === 'None' ? ' (inferred from change category)' : '';
    factors.push({
      factor: 'Database Operation Impact',
      points: dbRule.points,
      severity: dbRule.severity,
      detail: `${effectiveDbImpact} impact${inferredNote}. Verify compatibility, validation, and rollback plan.`,
    });
    if (effectiveDbImpact === 'Schema Change' || effectiveDbImpact === 'Data Migration') {
      recommendedFocus.add('Review schema backwards compatibility, indexes, and rollback/recovery steps.');
    } else {
      recommendedFocus.add('Check query filters, pagination, and avoidance of unintended data exposure.');
    }
  }

  // 3. Sensitive data handling
  if (sensitiveDataAffected) {
    factors.push({
      factor: 'Sensitive Data Exposure Surface',
      points: 12,
      severity: 'high',
      detail: 'Developer declared sensitive data or PII is touched by this change.',
    });
    recommendedFocus.add('Ensure sensitive fields are masked/excluded from API responses and application logs.');
  }

  // 4. Category-specific complexity bonus (avoid double-counting Auth/DB)
  const catPoints = CATEGORY_BONUS_POINTS[category] || 0;
  if (catPoints > 0) {
    factors.push({
      factor: 'Change Category Risk',
      points: catPoints,
      severity: catPoints >= 8 ? 'medium' : 'low',
      detail: `${category} changes carry inherent behavioral or integration risk.`,
    });
    if (category === 'API') {
      recommendedFocus.add('Verify request validation, HTTP status codes, and consistent error contracts.');
    } else if (category === 'Performance') {
      recommendedFocus.add('Review benchmark evidence and ensure optimizations do not alter correctness.');
    } else if (category === 'Bug Fix') {
      recommendedFocus.add('Verify root cause is addressed and a regression test covers the defect.');
    }
  }

  // 5. Change size
  const sizeRule = CHANGE_SIZE_POINTS[changeSize] || CHANGE_SIZE_POINTS.Small;
  factors.push({
    factor: 'Change Size',
    points: sizeRule.points,
    severity: sizeRule.severity,
    detail: sizeRule.label,
  });
  if (changeSize === 'Large' || changeSize === 'Extra Large') {
    recommendedFocus.add('Inspect carefully for unintended side effects; consider decomposing future changes.');
  }

  // 6. Affected file count
  const fileCount = Array.isArray(affectedFiles) ? affectedFiles.length : 0;
  const fileRule = fileCountScore(Math.max(fileCount, 1));
  factors.push({
    factor: 'Affected File Footprint',
    points: fileRule.points,
    severity: fileRule.severity,
    detail: fileRule.detail,
  });

  // 7. Testing evidence gaps
  const normalizedTests = Array.isArray(testsPerformed)
    ? testsPerformed.map((t) => String(t).toLowerCase())
    : [];
  const trimmedNotes = typeof testingNotes === 'string' ? testingNotes.trim() : '';

  if (normalizedTests.length === 0) {
    factors.push({
      factor: 'Missing Testing Declaration',
      points: 15,
      severity: 'high',
      detail: 'No test categories were recorded as performed.',
    });
    recommendedFocus.add('Require developer to run relevant tests and record outcomes before merge.');
  }

  if (trimmedNotes.length < 15) {
    factors.push({
      factor: 'Insufficient Testing Evidence',
      points: 10,
      severity: 'medium',
      detail: 'Testing notes are empty or too brief (< 15 characters) to verify what was tested.',
    });
    recommendedFocus.add('Request concrete test evidence (commands, test names, scenarios, or results).');
  }

  const isAuthChange = effectiveAuthImpact !== 'None';
  const isDbMutation = effectiveDbImpact === 'Schema Change' || effectiveDbImpact === 'Data Migration';

  if (isAuthChange && !normalizedTests.some((t) => t.includes('security') || t.includes('integration') || t.includes('api') || t.includes('unit'))) {
    factors.push({
      factor: 'Missing Auth Verification Coverage',
      points: 8,
      severity: 'high',
      detail: 'Auth-impacting change lacks unit, integration, API, or security test coverage.',
    });
  } else if (isDbMutation && !normalizedTests.some((t) => t.includes('database') || t.includes('integration'))) {
    factors.push({
      factor: 'Missing Database Verification Coverage',
      points: 8,
      severity: 'high',
      detail: 'Schema/migration change lacks database or integration test evidence.',
    });
  }

  // 8. Security considerations omitted for sensitive/auth/db changes
  const trimmedSecurity = typeof securityConsiderations === 'string' ? securityConsiderations.trim() : '';
  if ((isAuthChange || isDbMutation || sensitiveDataAffected) && trimmedSecurity.length < 10) {
    factors.push({
      factor: 'Security Considerations Undocumented',
      points: 6,
      severity: 'medium',
      detail: 'High-sensitivity change does not document security considerations or threat checks.',
    });
    recommendedFocus.add('Clarify threat surface, input sanitization, and authorization boundaries with the author.');
  }

  // Final sum & clamp
  const rawScore = factors.reduce((sum, f) => sum + f.points, 0);
  const score = Math.min(100, Math.max(0, rawScore));

  let level = 'Low';
  if (score >= 60) {
    level = 'High';
  } else if (score >= 30) {
    level = 'Medium';
  }

  if (recommendedFocus.size === 0) {
    recommendedFocus.add('Confirm change matches stated intent and passes standard regression checks.');
  }

  return {
    score,
    maxScore: 100,
    level,
    factors,
    recommendedFocus: Array.from(recommendedFocus),
    methodologyVersion: METHODOLOGY_VERSION,
    assessedAt: new Date(),
  };
}
