/**
 * Backend-enforced Quality Gate evaluator.
 *
 * A change request can transition to "Ready to Merge" ONLY when ALL checks pass:
 *   1. checklist_complete: Every required checklist item is "Passed" or "Not Applicable"
 *      with a documented reviewer note (>= 5 chars). No required item is Pending or Failed.
 *   2. no_blocking_findings: Zero unresolved blocking findings exist on the change request.
 *   3. testing_evidence: At least 1 test category is declared and testingNotes >= 15 chars.
 *      For High-risk changes, at least 2 test categories (or an explicit Security/Integration/Database
 *      test category) must be recorded.
 *   4. reviewer_approval: Change is in "Approved" status with a reviewer approval recorded
 *      for the current revision, and caller holds the "reviewer" role.
 */

export function evaluateQualityGate(changeRequest, unresolvedBlockingCount = 0, options = {}) {
  const checklist = Array.isArray(changeRequest.checklist) ? changeRequest.checklist : [];
  const requiredItems = checklist.filter((item) => item.required !== false);

  const pendingRequired = requiredItems.filter((item) => item.status === 'Pending');
  const failedRequired = requiredItems.filter((item) => item.status === 'Failed');
  const undocumentedRequired = requiredItems.filter(
    (item) =>
      (item.status === 'Passed' || item.status === 'Not Applicable') &&
      (!item.reviewerNote || item.reviewerNote.trim().length < 5)
  );

  const checklistPassed =
    requiredItems.length > 0 &&
    pendingRequired.length === 0 &&
    failedRequired.length === 0 &&
    undocumentedRequired.length === 0;

  let checklistDetail;
  if (requiredItems.length === 0) {
    checklistDetail = 'No required checklist items found.';
  } else if (failedRequired.length > 0) {
    checklistDetail = `${failedRequired.length} required checklist item(s) marked Failed.`;
  } else if (pendingRequired.length > 0) {
    checklistDetail = `${pendingRequired.length} of ${requiredItems.length} required item(s) still Pending.`;
  } else if (undocumentedRequired.length > 0) {
    checklistDetail = `${undocumentedRequired.length} reviewed item(s) missing required verification note.`;
  } else {
    checklistDetail = `All ${requiredItems.length} required checklist items verified with notes.`;
  }

  // 2. Unresolved blocking findings
  const noBlockingPassed = unresolvedBlockingCount === 0;
  const blockingDetail = noBlockingPassed
    ? 'Zero unresolved blocking findings.'
    : `${unresolvedBlockingCount} unresolved blocking finding(s) must be resolved before merge.`;

  // 3. Testing evidence
  const tests = Array.isArray(changeRequest.testsPerformed) ? changeRequest.testsPerformed : [];
  const notesLen = typeof changeRequest.testingNotes === 'string' ? changeRequest.testingNotes.trim().length : 0;
  const isHighRisk = changeRequest.riskAssessment?.level === 'High';
  const hasStrongTestType = tests.some((t) =>
    /security|integration|database/i.test(String(t))
  );

  const meetsBaseTesting = tests.length >= 1 && notesLen >= 15;
  const meetsHighRiskTesting = !isHighRisk || tests.length >= 2 || hasStrongTestType;
  const testingPassed = meetsBaseTesting && meetsHighRiskTesting;

  let testingDetail;
  if (tests.length === 0) {
    testingDetail = 'No tests performed have been recorded.';
  } else if (notesLen < 15) {
    testingDetail = 'Testing notes/evidence must be at least 15 characters.';
  } else if (!meetsHighRiskTesting) {
    testingDetail = 'High-risk changes require at least 2 test categories or an Integration/Database/Security test.';
  } else {
    testingDetail = `${tests.length} test category(ies) recorded with verification notes (${notesLen} chars).`;
  }

  // 4. Reviewer approval for current revision
  const latestDecision = changeRequest.latestDecision || {};
  const approvedForCurrentRev =
    (changeRequest.status === 'Approved' || changeRequest.status === 'Ready to Merge') &&
    (latestDecision.decision === 'Approved' || changeRequest.status === 'Ready to Merge') &&
    (latestDecision.revision === changeRequest.revision || changeRequest.status === 'Ready to Merge');

  const enforceActorRole = options.enforceActorRole === true;
  const actorCheck = !enforceActorRole || !options.actorRole
    ? true
    : options.actorRole === 'reviewer';
  const approvalPassed = approvedForCurrentRev && actorCheck;

  let approvalDetail;
  if (!actorCheck) {
    approvalDetail = 'Only an authorized reviewer can mark a change Ready to Merge.';
  } else if (!approvedForCurrentRev) {
    approvalDetail = `Requires explicit reviewer approval for revision #${changeRequest.revision}.`;
  } else {
    approvalDetail = `Approved by ${latestDecision.reviewerName || 'authorized reviewer'} for revision #${changeRequest.revision}.`;
  }

  const checks = [
    {
      key: 'checklist_complete',
      label: 'Required Checklist Verified',
      passed: checklistPassed,
      detail: checklistDetail,
    },
    {
      key: 'no_blocking_findings',
      label: 'No Unresolved Blocking Findings',
      passed: noBlockingPassed,
      detail: blockingDetail,
    },
    {
      key: 'testing_evidence',
      label: 'Testing Evidence Recorded',
      passed: testingPassed,
      detail: testingDetail,
    },
    {
      key: 'reviewer_approval',
      label: 'Authorized Reviewer Approval',
      passed: approvalPassed,
      detail: approvalDetail,
    },
  ];

  const passed = checks.every((c) => c.passed);

  return {
    passed,
    passedCount: checks.filter((c) => c.passed).length,
    totalCount: checks.length,
    checks,
    evaluatedAt: new Date(),
  };
}
