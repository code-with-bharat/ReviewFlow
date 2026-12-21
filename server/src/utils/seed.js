import bcrypt from 'bcryptjs';
import { pathToFileURL } from 'node:url';
import User from '../models/User.js';
import Project from '../models/Project.js';
import ChangeRequest from '../models/ChangeRequest.js';
import Review from '../models/Review.js';
import Comment from '../models/Comment.js';
import Counter from '../models/Counter.js';
import { assessRisk } from '../services/riskAssessmentService.js';
import { generateChecklist } from '../services/checklistService.js';
import { evaluateQualityGate } from '../services/qualityGateService.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';

export const DEMO_ACCOUNTS = [
  {
    name: 'Elena Vance',
    email: 'dev@reviewflow.demo',
    password: 'DemoDev123!',
    role: 'developer',
    title: 'Senior Software Engineer',
  },
  {
    name: 'Marcus Chen',
    email: 'reviewer@reviewflow.demo',
    password: 'DemoRev123!',
    role: 'reviewer',
    title: 'Staff Security & Code Reviewer',
  },
];

export async function seedDemoData({ onlyIfEmpty = false } = {}) {
  if (onlyIfEmpty) {
    const count = await User.countDocuments();
    if (count > 0) {
      console.log('[seed] Database already contains records — skipping demo seed.');
      return { skipped: true };
    }
  }

  console.log('[seed] Seeding clearly labeled demo data...');

  const devPass = await bcrypt.hash('DemoDev123!', 10);
  const revPass = await bcrypt.hash('DemoRev123!', 10);

  const developer = await User.findOneAndUpdate(
    { email: 'dev@reviewflow.demo' },
    {
      $setOnInsert: {
        name: 'Elena Vance',
        email: 'dev@reviewflow.demo',
        passwordHash: devPass,
        role: 'developer',
        title: 'Senior Software Engineer',
        isDemoAccount: true,
      },
    },
    { upsert: true, new: true }
  );

  const reviewer = await User.findOneAndUpdate(
    { email: 'reviewer@reviewflow.demo' },
    {
      $setOnInsert: {
        name: 'Marcus Chen',
        email: 'reviewer@reviewflow.demo',
        passwordHash: revPass,
        role: 'reviewer',
        title: 'Staff Security & Code Reviewer',
        isDemoAccount: true,
      },
    },
    { upsert: true, new: true }
  );

  const demoChangeNumbers = ['RF-101', 'RF-102', 'RF-103', 'RF-104', 'RF-105', 'RF-106'];
  const existingDemoChanges = await ChangeRequest.countDocuments({
    $or: [{ isDemo: true }, { changeNumber: { $in: demoChangeNumbers } }],
  });
  if (existingDemoChanges > 0) {
    console.log(
      '[seed] Demo change requests (or matching RF-101..RF-106 numbers) already exist — skipping duplicate insert and preserving all existing records.'
    );
    return { skipped: true };
  }

  const coreProject = await Project.findOneAndUpdate(
    { key: 'CORE' },
    {
      $setOnInsert: {
        name: 'Identity & Session Core',
        key: 'CORE',
        description:
          'Authentication gateway, JWT rotation, and RBAC policy enforcement services used across platform APIs.',
        techStack: ['Node.js', 'Express', 'MongoDB', 'JWT'],
        repositoryUrl: 'https://github.com/example-org/identity-core',
        createdBy: developer._id,
        members: [
          { user: developer._id, role: 'developer' },
          { user: reviewer._id, role: 'reviewer' },
        ],
        isDemo: true,
      },
    },
    { upsert: true, new: true }
  );

  const payProject = await Project.findOneAndUpdate(
    { key: 'PAY' },
    {
      $setOnInsert: {
        name: 'Billing Ledger API',
        key: 'PAY',
        description:
          'Invoice generation, payout scheduling, and idempotent payment webhook ingestion service.',
        techStack: ['Node.js', 'Express', 'Mongoose', 'REST'],
        repositoryUrl: 'https://github.com/example-org/billing-ledger-api',
        createdBy: developer._id,
        members: [
          { user: developer._id, role: 'developer' },
          { user: reviewer._id, role: 'reviewer' },
        ],
        isDemo: true,
      },
    },
    { upsert: true, new: true }
  );

  const webProject = await Project.findOneAndUpdate(
    { key: 'WEB' },
    {
      $setOnInsert: {
        name: 'Customer Portal UI',
        key: 'WEB',
        description:
          'React web client for account settings, usage telemetry views, and invoice downloads.',
        techStack: ['React', 'Vite', 'Axios', 'CSS'],
        repositoryUrl: 'https://github.com/example-org/customer-portal-ui',
        createdBy: developer._id,
        members: [
          { user: developer._id, role: 'developer' },
          { user: reviewer._id, role: 'reviewer' },
        ],
        isDemo: true,
      },
    },
    { upsert: true, new: true }
  );

  const now = Date.now();
  const hoursAgo = (h) => new Date(now - h * 3600 * 1000);

  // Helper to mark checklist items
  const markAllPassed = (items, note) =>
    items.map((item) => ({
      ...item,
      status: 'Passed',
      reviewerNote: note,
      updatedBy: reviewer._id,
      updatedByName: reviewer.name,
      updatedAt: hoursAgo(4),
    }));

  // RF-101: High risk, Under Review with unresolved blocking finding
  const rf101Input = {
    category: 'Authentication',
    affectedFiles: [
      'src/services/tokenService.js',
      'src/middleware/auth.js',
      'src/controllers/sessionController.js',
      'src/models/RefreshToken.js',
      'src/routes/authRoutes.js',
      'tests/auth.rotation.test.js',
    ],
    changeSize: 'Large',
    databaseImpact: 'Schema Change',
    authImpact: 'Both',
    sensitiveDataAffected: true,
    securityConsiderations: 'Refresh tokens are hashed before persistence; single-use rotation invalidates prior token family on replay.',
    testsPerformed: ['Unit Tests', 'Integration Tests', 'Security Tests'],
    testingNotes: 'Ran npm test for auth suite (24 passed). Verified expired token rejection, replay revocation, and missing Bearer header returning 401.',
  };
  const rf101Checklist = generateChecklist(rf101Input).map((item, idx) => {
    if (idx < 3) {
      return {
        ...item,
        status: 'Passed',
        reviewerNote: 'Verified against sessionController.js and automated test coverage.',
        updatedBy: reviewer._id,
        updatedByName: reviewer.name,
        updatedAt: hoursAgo(6),
      };
    }
    return item;
  });

  const rf101 = await ChangeRequest.create({
    changeNumber: 'RF-101',
    title: 'Implement rotating refresh token storage with family revocation',
    project: coreProject._id,
    author: developer._id,
    assignedReviewer: reviewer._id,
    description:
      'Adds hashed refresh token storage in MongoDB with automatic token rotation and replay detection that revokes the entire token family if a consumed token is reused.',
    reason: 'Addresses security audit item SEC-42 requiring server-side revocation for long-lived sessions.',
    ...rf101Input,
    status: 'Under Review',
    revision: 1,
    riskAssessment: assessRisk(rf101Input),
    checklist: rf101Checklist,
    history: [
      {
        action: 'submitted',
        fromStatus: '',
        toStatus: 'Submitted',
        summary: 'Submitted RF-101 for security and session review.',
        actor: developer._id,
        actorName: developer.name,
        actorRole: 'developer',
        revision: 1,
        timestamp: hoursAgo(18),
      },
      {
        action: 'under_review',
        fromStatus: 'Submitted',
        toStatus: 'Under Review',
        summary: 'Reviewer picked up RF-101 and began inspecting token rotation logic.',
        actor: reviewer._id,
        actorName: reviewer.name,
        actorRole: 'reviewer',
        revision: 1,
        timestamp: hoursAgo(7),
      },
    ],
    isDemo: true,
    createdAt: hoursAgo(18),
    updatedAt: hoursAgo(5),
  });

  await Comment.create([
    {
      changeRequest: rf101._id,
      author: reviewer._id,
      authorRole: 'reviewer',
      body: 'In sessionController.js, token family revocation should execute inside a transaction or atomic updateMany before issuing the replacement token to prevent concurrent refresh races.',
      type: 'finding',
      severity: 'blocking',
      affectedReference: 'src/controllers/sessionController.js:84',
      resolved: false,
      revision: 1,
      createdAt: hoursAgo(5),
    },
    {
      changeRequest: rf101._id,
      author: reviewer._id,
      authorRole: 'reviewer',
      body: 'Consider adding a TTL index on expiresAt so revoked/expired tokens are pruned automatically.',
      type: 'finding',
      severity: 'non-blocking',
      affectedReference: 'src/models/RefreshToken.js:29',
      resolved: false,
      revision: 1,
      createdAt: hoursAgo(5),
    },
  ]);

  await Review.create({
    changeRequest: rf101._id,
    reviewer: reviewer._id,
    decision: 'Under Review',
    summary: 'Review in progress. One blocking race-condition finding logged on token rotation.',
    revision: 1,
    qualityGateSnapshot: {
      passed: false,
      checks: evaluateQualityGate(rf101, 1, { actorRole: 'reviewer' }).checks,
    },
    createdAt: hoursAgo(7),
  });

  // RF-102: High risk, Changes Requested (missing DB tests + notes too brief)
  const rf102Input = {
    category: 'Database',
    affectedFiles: [
      'src/models/Invoice.js',
      'src/migrations/2026_add_tax_breakdown.js',
      'src/services/invoiceService.js',
      'src/controllers/invoiceController.js',
    ],
    changeSize: 'Medium',
    databaseImpact: 'Data Migration',
    authImpact: 'None',
    sensitiveDataAffected: true,
    securityConsiderations: '',
    testsPerformed: ['Manual Testing'],
    testingNotes: 'Looks fine locally',
  };
  const rf102 = await ChangeRequest.create({
    changeNumber: 'RF-102',
    title: 'Backfill tax breakdown subdocuments across historical invoices',
    project: payProject._id,
    author: developer._id,
    assignedReviewer: reviewer._id,
    description:
      'Introduces a taxBreakdown array on Invoice documents and includes a one-off migration script to populate historical invoice totals.',
    reason: 'Required for regional GST reporting exports in Q1.',
    ...rf102Input,
    status: 'Changes Requested',
    revision: 1,
    riskAssessment: assessRisk(rf102Input),
    checklist: generateChecklist(rf102Input).map((item) =>
      item.key === 'db-tests-performed'
        ? {
            ...item,
            status: 'Failed',
            reviewerNote: 'No automated migration or dry-run rollback test results attached.',
            updatedBy: reviewer._id,
            updatedByName: reviewer.name,
            updatedAt: hoursAgo(9),
          }
        : item
    ),
    latestDecision: {
      reviewer: reviewer._id,
      reviewerName: reviewer.name,
      decision: 'Changes Requested',
      summary: 'Please add dry-run migration tests, rollback plan, and verify idempotency before resubmitting.',
      revision: 1,
      decidedAt: hoursAgo(9),
    },
    history: [
      {
        action: 'submitted',
        fromStatus: '',
        toStatus: 'Submitted',
        summary: 'Submitted RF-102 for database migration review.',
        actor: developer._id,
        actorName: developer.name,
        actorRole: 'developer',
        revision: 1,
        timestamp: hoursAgo(26),
      },
      {
        action: 'changes_requested',
        fromStatus: 'Under Review',
        toStatus: 'Changes Requested',
        summary: 'Requested automated migration tests, rollback plan, and richer testing evidence.',
        actor: reviewer._id,
        actorName: reviewer.name,
        actorRole: 'reviewer',
        revision: 1,
        timestamp: hoursAgo(9),
      },
    ],
    isDemo: true,
    createdAt: hoursAgo(26),
    updatedAt: hoursAgo(9),
  });

  await Comment.create({
    changeRequest: rf102._id,
    author: reviewer._id,
    authorRole: 'reviewer',
    body: 'Testing notes ("Looks fine locally") are insufficient for a data migration touching financial records. Please run a dry-run on a representative snapshot and document row counts and rollback steps.',
    type: 'finding',
    severity: 'blocking',
    affectedReference: 'src/migrations/2026_add_tax_breakdown.js',
    resolved: false,
    revision: 1,
    createdAt: hoursAgo(9),
  });

  // RF-103: Medium risk, Ready to Merge (ALL quality gate checks PASSED)
  const rf103Input = {
    category: 'API',
    affectedFiles: [
      'src/controllers/webhookController.js',
      'src/validators/webhookValidator.js',
      'tests/webhook.api.test.js',
    ],
    changeSize: 'Medium',
    databaseImpact: 'Read Only',
    authImpact: 'None',
    sensitiveDataAffected: false,
    securityConsiderations: 'HMAC webhook signature validated with constant-time comparison before parsing payload.',
    testsPerformed: ['Unit Tests', 'API Tests', 'Integration Tests'],
    testingNotes: 'Executed supertest suite (18 passed): valid signed payload returns 200, invalid signature returns 401, duplicate event ID returns 200 idempotently, malformed JSON returns 400.',
  };
  const rf103Checklist = markAllPassed(
    generateChecklist(rf103Input),
    'Verified in webhookController.js, validator, and passing API test suite.'
  );

  const rf103 = await ChangeRequest.create({
    changeNumber: 'RF-103',
    title: 'Add idempotency key validation to payout status webhook',
    project: payProject._id,
    author: developer._id,
    assignedReviewer: reviewer._id,
    description:
      'Rejects malformed webhook payloads cleanly and checks processed event IDs so retried provider callbacks do not create duplicate ledger entries.',
    reason: 'Eliminates occasional duplicate payout status notifications during upstream retries.',
    ...rf103Input,
    status: 'Ready to Merge',
    revision: 1,
    riskAssessment: assessRisk(rf103Input),
    checklist: rf103Checklist,
    latestDecision: {
      reviewer: reviewer._id,
      reviewerName: reviewer.name,
      decision: 'Approved',
      summary: 'Clean validation and comprehensive idempotency test coverage. Quality gate passed.',
      revision: 1,
      decidedAt: hoursAgo(3),
    },
    history: [
      {
        action: 'submitted',
        fromStatus: '',
        toStatus: 'Submitted',
        summary: 'Submitted RF-103.',
        actor: developer._id,
        actorName: developer.name,
        actorRole: 'developer',
        revision: 1,
        timestamp: hoursAgo(30),
      },
      {
        action: 'approved',
        fromStatus: 'Under Review',
        toStatus: 'Approved',
        summary: 'Approved after verifying HMAC check and idempotency tests.',
        actor: reviewer._id,
        actorName: reviewer.name,
        actorRole: 'reviewer',
        revision: 1,
        timestamp: hoursAgo(4),
      },
      {
        action: 'ready_to_merge',
        fromStatus: 'Approved',
        toStatus: 'Ready to Merge',
        summary: 'All 4 quality gate checks passed. Verified Ready to Merge.',
        actor: reviewer._id,
        actorName: reviewer.name,
        actorRole: 'reviewer',
        revision: 1,
        timestamp: hoursAgo(3),
      },
    ],
    isDemo: true,
    createdAt: hoursAgo(30),
    updatedAt: hoursAgo(3),
  });

  await Comment.create({
    changeRequest: rf103._id,
    author: reviewer._id,
    authorRole: 'reviewer',
    body: 'Constant-time signature verification looks solid and API test coverage clearly demonstrates retry idempotency.',
    type: 'comment',
    revision: 1,
    createdAt: hoursAgo(4),
  });

  await Review.create({
    changeRequest: rf103._id,
    reviewer: reviewer._id,
    decision: 'Ready to Merge',
    summary: 'All quality gate checks verified; safe to merge.',
    revision: 1,
    qualityGateSnapshot: {
      passed: true,
      checks: evaluateQualityGate(rf103, 0, { actorRole: 'reviewer' }).checks,
    },
    createdAt: hoursAgo(3),
  });

  // RF-104: Low risk, Submitted (awaiting reviewer pickup)
  const rf104Input = {
    category: 'UI/Frontend',
    affectedFiles: [
      'src/components/InvoiceRow.jsx',
      'src/styles/tables.css',
    ],
    changeSize: 'Small',
    databaseImpact: 'None',
    authImpact: 'None',
    sensitiveDataAffected: false,
    securityConsiderations: 'Read-only display change; no new inputs or API calls.',
    testsPerformed: ['Manual Testing'],
    testingNotes: 'Checked invoice table alignment at 1440px, 1024px, and 390px viewports in Firefox; long currency amounts no longer wrap awkwardly.',
  };
  await ChangeRequest.create({
    changeNumber: 'RF-104',
    title: 'Fix numeric column alignment in customer invoice table',
    project: webProject._id,
    author: developer._id,
    description:
      'Applies tabular-nums and right-aligned cells for amount columns so invoice subtotals align vertically across rows on desktop and mobile.',
    reason: 'UI polish requested by support team after customer feedback.',
    ...rf104Input,
    status: 'Submitted',
    revision: 1,
    riskAssessment: assessRisk(rf104Input),
    checklist: generateChecklist(rf104Input),
    history: [
      {
        action: 'submitted',
        fromStatus: '',
        toStatus: 'Submitted',
        summary: 'Submitted RF-104 (Low risk UI polish).',
        actor: developer._id,
        actorName: developer.name,
        actorRole: 'developer',
        revision: 1,
        timestamp: hoursAgo(2),
      },
    ],
    isDemo: true,
    createdAt: hoursAgo(2),
    updatedAt: hoursAgo(2),
  });

  // RF-105: Resubmitted revision #2 after fixing finding
  const rf105Input = {
    category: 'Bug Fix',
    affectedFiles: [
      'src/services/rateLimitKey.js',
      'src/middleware/rateLimit.js',
      'tests/rateLimit.test.js',
    ],
    changeSize: 'Small',
    databaseImpact: 'None',
    authImpact: 'None',
    sensitiveDataAffected: false,
    securityConsiderations: 'Uses validated proxy header parsing when behind reverse proxy.',
    testsPerformed: ['Unit Tests', 'Regression Tests'],
    testingNotes: 'Added regression test simulating two clients sharing NAT IP with valid API keys; verified independent buckets and zero cross-tenant throttling.',
  };
  const rf105 = await ChangeRequest.create({
    changeNumber: 'RF-105',
    title: 'Scope rate-limit bucket by authenticated key instead of IP alone',
    project: coreProject._id,
    author: developer._id,
    assignedReviewer: reviewer._id,
    description:
      'Prevents shared office NAT traffic from exhausting another tenant’s request quota by scoping authenticated requests by user ID.',
    reason: 'Enterprise customers reported intermittent 429 errors during peak hours.',
    ...rf105Input,
    status: 'Resubmitted',
    revision: 2,
    riskAssessment: assessRisk(rf105Input),
    checklist: generateChecklist(rf105Input),
    history: [
      {
        action: 'submitted',
        fromStatus: '',
        toStatus: 'Submitted',
        summary: 'Submitted revision #1.',
        actor: developer._id,
        actorName: developer.name,
        actorRole: 'developer',
        revision: 1,
        timestamp: hoursAgo(40),
      },
      {
        action: 'changes_requested',
        fromStatus: 'Under Review',
        toStatus: 'Changes Requested',
        summary: 'Requested regression test for unauthenticated fallback path.',
        actor: reviewer._id,
        actorName: reviewer.name,
        actorRole: 'reviewer',
        revision: 1,
        timestamp: hoursAgo(20),
      },
      {
        action: 'resubmitted',
        fromStatus: 'Changes Requested',
        toStatus: 'Resubmitted',
        summary: 'Added regression test for unauthenticated fallback and NAT scenario. Ready for re-review.',
        actor: developer._id,
        actorName: developer.name,
        actorRole: 'developer',
        revision: 2,
        timestamp: hoursAgo(1),
      },
    ],
    isDemo: true,
    createdAt: hoursAgo(40),
    updatedAt: hoursAgo(1),
  });

  await Comment.create([
    {
      changeRequest: rf105._id,
      author: reviewer._id,
      authorRole: 'reviewer',
      body: 'Please add a regression test ensuring unauthenticated requests still fall back safely to IP-based limiting.',
      type: 'finding',
      severity: 'blocking',
      affectedReference: 'src/services/rateLimitKey.js',
      resolved: true,
      resolvedBy: reviewer._id,
      resolvedAt: hoursAgo(2),
      resolutionNote: 'Verified regression test in tests/rateLimit.test.js covers unauthenticated fallback.',
      revision: 1,
      createdAt: hoursAgo(20),
    },
    {
      changeRequest: rf105._id,
      author: developer._id,
      authorRole: 'developer',
      body: 'Added the unauthenticated IP fallback test and verified both buckets isolate properly in CI.',
      type: 'comment',
      revision: 2,
      createdAt: hoursAgo(1),
    },
  ]);

  // RF-106: Approved, awaiting final checklist verification note before Ready to Merge
  const rf106Input = {
    category: 'Performance',
    affectedFiles: [
      'src/services/usageQuery.js',
      'src/models/UsageRecord.js',
      'tests/usage.perf.test.js',
    ],
    changeSize: 'Medium',
    databaseImpact: 'Read Only',
    authImpact: 'None',
    sensitiveDataAffected: false,
    securityConsiderations: 'Retains tenantId filter in compound index query.',
    testsPerformed: ['Integration Tests', 'Database Tests'],
    testingNotes: 'Measured dashboard query latency on 120k seeded records: dropped from 640ms p95 to 42ms p95 with compound index { tenantId: 1, periodStart: -1 }.',
  };
  await ChangeRequest.create({
    changeNumber: 'RF-106',
    title: 'Optimize monthly usage aggregation with compound index',
    project: payProject._id,
    author: developer._id,
    assignedReviewer: reviewer._id,
    description:
      'Adds a compound index on UsageRecord and rewrites the monthly summary query to avoid full collection scans on large tenant accounts.',
    reason: 'Usage dashboard p95 exceeded 600ms SLA for enterprise accounts.',
    ...rf106Input,
    status: 'Approved',
    revision: 1,
    riskAssessment: assessRisk(rf106Input),
    checklist: generateChecklist(rf106Input).map((item, idx) =>
      idx === 0
        ? {
            ...item,
            status: 'Passed',
            reviewerNote: 'Scope cleanly limited to query service and index definition.',
            updatedBy: reviewer._id,
            updatedByName: reviewer.name,
            updatedAt: hoursAgo(1),
          }
        : item
    ),
    latestDecision: {
      reviewer: reviewer._id,
      reviewerName: reviewer.name,
      decision: 'Approved',
      summary: 'Good speedup verified by benchmark notes. Finish remaining checklist sign-offs to pass gate.',
      revision: 1,
      decidedAt: hoursAgo(1),
    },
    history: [
      {
        action: 'submitted',
        fromStatus: '',
        toStatus: 'Submitted',
        summary: 'Submitted RF-106 with benchmark evidence.',
        actor: developer._id,
        actorName: developer.name,
        actorRole: 'developer',
        revision: 1,
        timestamp: hoursAgo(14),
      },
      {
        action: 'approved',
        fromStatus: 'Under Review',
        toStatus: 'Approved',
        summary: 'Approved performance change; checklist sign-off still needed to pass quality gate.',
        actor: reviewer._id,
        actorName: reviewer.name,
        actorRole: 'reviewer',
        revision: 1,
        timestamp: hoursAgo(1),
      },
    ],
    isDemo: true,
    createdAt: hoursAgo(14),
    updatedAt: hoursAgo(1),
  });

  await Counter.findByIdAndUpdate(
    'changeRequest',
    { $max: { seq: 106 } },
    { upsert: true }
  );

  console.log('[seed] Demo data seeded successfully (2 users, 3 projects, 6 change requests).');
  return { skipped: false };
}

// Allow running standalone: node src/utils/seed.js
const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  connectDatabase()
    .then(() => seedDemoData())
    .then(() => disconnectDatabase())
    .then(() => process.exit(0))
    .catch(async (err) => {
      console.error('[seed] Failed:', err);
      await disconnectDatabase();
      process.exit(1);
    });
}
