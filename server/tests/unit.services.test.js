import test from 'node:test';
import assert from 'node:assert/strict';
import { assessRisk } from '../src/services/riskAssessmentService.js';
import { generateChecklist } from '../src/services/checklistService.js';
import { assertValidTransition } from '../src/services/workflowService.js';
import { evaluateQualityGate } from '../src/services/qualityGateService.js';

test('riskAssessmentService: deterministic scoring differentiates low vs high risk changes', () => {
  const lowChange = {
    category: 'UI/Frontend',
    affectedFiles: ['src/components/Button.jsx'],
    changeSize: 'Small',
    databaseImpact: 'None',
    authImpact: 'None',
    sensitiveDataAffected: false,
    testsPerformed: ['Manual Testing'],
    testingNotes: 'Verified button contrast, hover state, and keyboard focus in Firefox.',
  };

  const highChange = {
    category: 'Authentication',
    affectedFiles: [
      'src/auth.js',
      'src/middleware/auth.js',
      'src/models/User.js',
      'src/routes/auth.js',
      'src/services/jwt.js',
      'src/services/session.js',
    ],
    changeSize: 'Large',
    databaseImpact: 'Schema Change',
    authImpact: 'Both',
    sensitiveDataAffected: true,
    securityConsiderations: '',
    testsPerformed: [],
    testingNotes: '',
  };

  const r1 = assessRisk(lowChange);
  const r1Repeat = assessRisk(lowChange);
  const r2 = assessRisk(highChange);

  assert.equal(r1.score, r1Repeat.score, 'Risk scoring must be deterministic');
  assert.equal(r1.level, 'Low');
  assert.equal(r2.level, 'High');
  assert.ok(r2.score > r1.score + 40, 'High-risk auth/db/untested change must score substantially higher');
  assert.ok(r2.factors.length >= 5, 'Should explain contributing factors');
  assert.ok(r2.recommendedFocus.length >= 2, 'Should emit recommended review focus');
});

test('checklistService: generates contextual items and preserves existing status on merge', () => {
  const authDbInput = {
    category: 'Authentication',
    authImpact: 'Both',
    databaseImpact: 'Data Migration',
    sensitiveDataAffected: true,
  };

  const initial = generateChecklist(authDbInput);
  const keys = new Set(initial.map((i) => i.key));

  assert.ok(keys.has('auth-logic-reviewed'), 'Auth checklist item missing');
  assert.ok(keys.has('authz-server-side'), 'Authz checklist item missing');
  assert.ok(keys.has('db-migration-rollback'), 'Migration rollback item missing');
  assert.ok(keys.has('sec-sensitive-data'), 'Sensitive data item missing');
  assert.equal(keys.size, initial.length, 'Checklist keys must be unique');

  // Simulate reviewer marking first item Passed, then regenerating on resubmission
  initial[0].status = 'Passed';
  initial[0].reviewerNote = 'Confirmed scope matches SEC-42.';
  const merged = generateChecklist(authDbInput, initial);
  assert.equal(merged[0].status, 'Passed');
  assert.equal(merged[0].reviewerNote, 'Confirmed scope matches SEC-42.');
});

test('workflowService: enforces state machine transitions and role checks', () => {
  // Valid
  assert.equal(assertValidTransition('Submitted', 'Under Review', 'reviewer'), true);
  assert.equal(assertValidTransition('Changes Requested', 'Resubmitted', 'developer'), true);
  assert.equal(assertValidTransition('Approved', 'Ready to Merge', 'reviewer'), true);

  // Invalid skip
  assert.throws(() => assertValidTransition('Submitted', 'Ready to Merge', 'reviewer'), /Invalid status transition/);
  assert.throws(() => assertValidTransition('Submitted', 'Approved', 'reviewer'), /Invalid status transition/);

  // Unauthorized role
  assert.throws(() => assertValidTransition('Submitted', 'Under Review', 'developer'), /not authorized/);
  assert.throws(() => assertValidTransition('Approved', 'Ready to Merge', 'developer'), /not authorized/);
  assert.throws(() => assertValidTransition('Changes Requested', 'Resubmitted', 'reviewer'), /not authorized/);

  // Terminal state
  assert.throws(() => assertValidTransition('Rejected', 'Approved', 'reviewer'), /terminal status/);
  assert.throws(() => assertValidTransition('Ready to Merge', 'Changes Requested', 'reviewer'), /terminal status/);
});

test('qualityGateService: blocks merge when any of the 4 criteria fail and passes when all succeed', () => {
  const baseCr = {
    status: 'Approved',
    revision: 2,
    riskAssessment: { level: 'High' },
    testsPerformed: ['Unit Tests', 'Security Tests'],
    testingNotes: 'Ran full auth suite with 31 passing assertions and negative 403 checks.',
    latestDecision: { decision: 'Approved', revision: 2, reviewerName: 'Marcus Chen' },
    checklist: [
      { key: 'a', required: true, status: 'Passed', reviewerNote: 'Verified thoroughly in code.' },
      { key: 'b', required: true, status: 'Pending', reviewerNote: '' },
    ],
  };

  // Fails because checklist item 'b' is Pending
  const gatePending = evaluateQualityGate(baseCr, 0, { actorRole: 'reviewer' });
  assert.equal(gatePending.passed, false);

  // Fails because missing reviewerNote on Passed item
  const crNoNote = {
    ...baseCr,
    checklist: [
      { key: 'a', required: true, status: 'Passed', reviewerNote: 'ok' },
    ],
  };
  assert.equal(evaluateQualityGate(crNoNote, 0, { actorRole: 'reviewer' }).passed, false);

  // Complete checklist, but unresolved blocking finding exists
  const readyChecklist = [
    { key: 'a', required: true, status: 'Passed', reviewerNote: 'Verified in controller and test.' },
    { key: 'b', required: true, status: 'Not Applicable', reviewerNote: 'No schema change in this revision.' },
  ];
  const gateBlockedFinding = evaluateQualityGate(
    { ...baseCr, checklist: readyChecklist },
    1,
    { actorRole: 'reviewer' }
  );
  assert.equal(gateBlockedFinding.passed, false);

  // Complete checklist, zero blocking, but missing testing evidence
  const gateNoTests = evaluateQualityGate(
    { ...baseCr, checklist: readyChecklist, testingNotes: 'ok' },
    0,
    { actorRole: 'reviewer' }
  );
  assert.equal(gateNoTests.passed, false);

  // High risk with only 1 Manual test fails stronger test check
  const gateWeakHighRisk = evaluateQualityGate(
    { ...baseCr, checklist: readyChecklist, testsPerformed: ['Manual Testing'] },
    0,
    { actorRole: 'reviewer' }
  );
  assert.equal(gateWeakHighRisk.passed, false);

  // Non-reviewer caller fails approval check when enforceActorRole is true
  const gateDevCaller = evaluateQualityGate(
    { ...baseCr, checklist: readyChecklist },
    0,
    { actorRole: 'developer', enforceActorRole: true }
  );
  assert.equal(gateDevCaller.passed, false);

  // Read-only Developer viewing an already-approved change sees true gate state (4/4 Passed)
  const gateDevReadOnly = evaluateQualityGate(
    { ...baseCr, checklist: readyChecklist },
    0,
    { actorRole: 'developer' }
  );
  assert.equal(gateDevReadOnly.passed, true);

  // Stale approval from an older revision must NOT pass the gate
  const gateStaleApproval = evaluateQualityGate(
    {
      ...baseCr,
      revision: 3,
      latestDecision: { decision: 'Approved', revision: 2, reviewerName: 'Marcus Chen' },
      checklist: readyChecklist,
    },
    0,
    { actorRole: 'reviewer', enforceActorRole: true }
  );
  assert.equal(gateStaleApproval.passed, false);
  assert.equal(gateStaleApproval.checks[3].passed, false);

  // All criteria satisfied -> PASS!
  const gatePass = evaluateQualityGate(
    { ...baseCr, checklist: readyChecklist },
    0,
    { actorRole: 'reviewer' }
  );
  assert.equal(gatePass.passed, true);
  assert.equal(gatePass.passedCount, 4);
});
