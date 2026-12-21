import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import User from '../src/models/User.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { createApp } from '../src/app.js';

let app;
let devToken;
let devId;
let otherDevToken;
let revToken;
let projectId;
let changeId;
let blockingFindingId;
let checklistKeys = [];

before(async () => {
  await connectDatabase({ useInMemory: true });
  app = createApp();
});

after(async () => {
  await disconnectDatabase();
});

test('Auth: restrict public registration to developer, provision reviewer, reject duplicates & bad logins', async () => {
  const devRes = await request(app).post('/api/auth/register').send({
    name: 'Alice Developer',
    email: 'alice@test.local',
    password: 'Password123!',
    role: 'developer',
  });
  assert.equal(devRes.status, 201);
  assert.ok(devRes.body.data.token);
  assert.equal(devRes.body.data.user.passwordHash, undefined, 'Must never expose passwordHash');
  assert.equal(devRes.body.data.user.role, 'developer');
  devToken = devRes.body.data.token;
  devId = devRes.body.data.user._id;

  const dupRes = await request(app).post('/api/auth/register').send({
    name: 'Alice Clone',
    email: 'alice@test.local',
    password: 'Password123!',
    role: 'developer',
  });
  assert.equal(dupRes.status, 409);

  // Public registration must NOT allow reviewer self-registration or unknown roles
  const revSelfReg = await request(app).post('/api/auth/register').send({
    name: 'Eve Escalation',
    email: 'eve@test.local',
    password: 'Password123!',
    role: 'reviewer',
  });
  assert.equal(revSelfReg.status, 403);

  const badRoleReg = await request(app).post('/api/auth/register').send({
    name: 'Mallory Admin',
    email: 'mallory@test.local',
    password: 'Password123!',
    role: 'admin',
  });
  assert.equal(badRoleReg.status, 400);

  const otherRes = await request(app).post('/api/auth/register').send({
    name: 'Bob Developer',
    email: 'bob@test.local',
    password: 'Password123!',
    role: 'developer',
  });
  assert.equal(otherRes.status, 201);
  otherDevToken = otherRes.body.data.token;

  // Provision reviewer account directly in DB (matching admin/seed provisioning)
  await User.create({
    name: 'Carol Reviewer',
    email: 'carol@test.local',
    passwordHash: await bcrypt.hash('Password123!', 10),
    role: 'reviewer',
    title: 'Staff Reviewer',
  });
  const revLogin = await request(app).post('/api/auth/login').send({
    email: 'carol@test.local',
    password: 'Password123!',
  });
  assert.equal(revLogin.status, 200);
  assert.equal(revLogin.body.data.user.role, 'reviewer');
  revToken = revLogin.body.data.token;

  const badLogin = await request(app).post('/api/auth/login').send({
    email: 'alice@test.local',
    password: 'WrongPassword',
  });
  assert.equal(badLogin.status, 401);

  const noAuth = await request(app).get('/api/projects');
  assert.equal(noAuth.status, 401);
});

test('Projects: ownership checks and invalid ID rejection', async () => {
  const createRes = await request(app)
    .post('/api/projects')
    .set('Authorization', `Bearer ${devToken}`)
    .send({
      name: 'Auth Service',
      key: 'AUTH',
      description: 'Authentication and authorization microservice for platform APIs.',
      techStack: 'Node.js, Express, MongoDB',
    });
  assert.equal(createRes.status, 201);
  projectId = createRes.body.data.project._id;

  // Invalid ObjectId returns 400
  const badId = await request(app)
    .get('/api/projects/not-a-valid-id')
    .set('Authorization', `Bearer ${devToken}`);
  assert.equal(badId.status, 400);

  // Unrelated developer cannot access Alice's project
  const forbidden = await request(app)
    .get(`/api/projects/${projectId}`)
    .set('Authorization', `Bearer ${otherDevToken}`);
  assert.equal(forbidden.status, 403);

  // Reviewer can access project for review
  const revView = await request(app)
    .get(`/api/projects/${projectId}`)
    .set('Authorization', `Bearer ${revToken}`);
  assert.equal(revView.status, 200);
});

test('Change Requests: validation, risk scoring, checklist generation, RBAC', async () => {
  // Missing required fields rejected
  const invalidCr = await request(app)
    .post('/api/changes')
    .set('Authorization', `Bearer ${devToken}`)
    .send({ title: 'Too short', project: projectId });
  assert.equal(invalidCr.status, 400);

  // Assigning a non-reviewer user as assignedReviewer must be rejected (400)
  const invalidAssignee = await request(app)
    .post('/api/changes')
    .set('Authorization', `Bearer ${devToken}`)
    .send({
      title: 'Invalid reviewer assignment test',
      project: projectId,
      assignedReviewer: devId,
      description: 'Verifies developers cannot be assigned as the formal reviewer on a change request.',
      reason: 'Prevents invalid reviewer references in change metadata.',
      category: 'API',
      affectedFiles: ['src/routes/test.js'],
      changeSize: 'Small',
    });
  assert.equal(invalidAssignee.status, 400);

  // Submit high-risk auth change initially lacking testing evidence
  const crRes = await request(app)
    .post('/api/changes')
    .set('Authorization', `Bearer ${devToken}`)
    .send({
      title: 'Add JWT refresh rotation and RBAC check middleware',
      project: projectId,
      description: 'Replaces static tokens with rotating refresh tokens stored hashed in MongoDB and verifies RBAC guards.',
      reason: 'Closes audit requirement SEC-19 to prevent stale session reuse.',
      category: 'Authentication',
      affectedFiles: [
        'src/middleware/auth.js',
        'src/services/tokenService.js',
        'src/models/Session.js',
        'src/routes/auth.js',
      ],
      changeSize: 'Large',
      databaseImpact: 'Schema Change',
      authImpact: 'Both',
      sensitiveDataAffected: true,
      securityConsiderations: 'Tokens hashed with SHA-256 before persistence; constant-time checks.',
      testsPerformed: [],
      testingNotes: '',
    });

  assert.equal(crRes.status, 201);
  const cr = crRes.body.data.changeRequest;
  changeId = cr._id;
  assert.equal(cr.riskAssessment.level, 'High');
  assert.ok(cr.riskAssessment.score >= 70);
  assert.ok(cr.checklist.length >= 8);
  checklistKeys = cr.checklist.filter((i) => i.required).map((i) => i.key);

  // Unrelated developer cannot view Alice's change request
  const otherView = await request(app)
    .get(`/api/changes/${changeId}`)
    .set('Authorization', `Bearer ${otherDevToken}`);
  assert.equal(otherView.status, 403);

  // Developer cannot mark checklist items Passed
  const devChecklistAttempt = await request(app)
    .patch(`/api/changes/${changeId}/checklist/${checklistKeys[0]}`)
    .set('Authorization', `Bearer ${devToken}`)
    .send({ status: 'Passed', reviewerNote: 'Trying to self-approve.' });
  assert.equal(devChecklistAttempt.status, 403);

  // Developer cannot approve change request
  const devApprove = await request(app)
    .post(`/api/changes/${changeId}/transition`)
    .set('Authorization', `Bearer ${devToken}`)
    .send({ targetStatus: 'Under Review' });
  assert.equal(devApprove.status, 403);
});

test('Review workflow & Quality Gate: reject invalid gates, then pass valid end-to-end flow', async () => {
  // 1. Reviewer starts review
  const startReview = await request(app)
    .post(`/api/changes/${changeId}/transition`)
    .set('Authorization', `Bearer ${revToken}`)
    .send({ targetStatus: 'Under Review', summary: 'Starting security review.' });
  assert.equal(startReview.status, 200);

  // 2. Developer cannot log a formal blocking finding
  const devFinding = await request(app)
    .post(`/api/changes/${changeId}/comments`)
    .set('Authorization', `Bearer ${devToken}`)
    .send({ type: 'finding', severity: 'blocking', body: 'Trying to log finding as dev' });
  assert.equal(devFinding.status, 403);

  // 3. Reviewer logs a blocking finding
  const findingRes = await request(app)
    .post(`/api/changes/${changeId}/comments`)
    .set('Authorization', `Bearer ${revToken}`)
    .send({
      type: 'finding',
      severity: 'blocking',
      affectedReference: 'src/services/tokenService.js:44',
      body: 'Revocation must happen atomically to prevent concurrent refresh replay.',
    });
  assert.equal(findingRes.status, 201);
  blockingFindingId = findingRes.body.data.comment._id;

  // 4. Reviewer requests changes
  const reqChanges = await request(app)
    .post(`/api/changes/${changeId}/transition`)
    .set('Authorization', `Bearer ${revToken}`)
    .send({
      targetStatus: 'Changes Requested',
      summary: 'Please fix atomic revocation race condition and add integration + security test evidence.',
    });
  assert.equal(reqChanges.status, 200);

  // 5. Developer updates submission with real testing evidence
  const updateCr = await request(app)
    .patch(`/api/changes/${changeId}`)
    .set('Authorization', `Bearer ${devToken}`)
    .send({
      testsPerformed: ['Unit Tests', 'Integration Tests', 'Security Tests'],
      testingNotes: 'Executed node --test auth.test.js (32 passed) covering concurrent refresh race and 401/403 enforcement.',
    });
  assert.equal(updateCr.status, 200);

  // 6. Developer resubmits (revision increments to 2 and clears stale reviewer decision)
  const resubmit = await request(app)
    .post(`/api/changes/${changeId}/transition`)
    .set('Authorization', `Bearer ${devToken}`)
    .send({ targetStatus: 'Resubmitted', summary: 'Fixed atomic update and added test evidence.' });
  assert.equal(resubmit.status, 200);
  assert.equal(resubmit.body.data.changeRequest.revision, 2);
  assert.equal(resubmit.body.data.changeRequest.latestDecision.revision, 0);
  assert.equal(resubmit.body.data.qualityGate.checks[3].passed, false);

  // 7. Reviewer approves revision 2
  const approveRes = await request(app)
    .post(`/api/changes/${changeId}/transition`)
    .set('Authorization', `Bearer ${revToken}`)
    .send({ targetStatus: 'Approved', summary: 'Code looks solid after atomic fix.' });
  assert.equal(approveRes.status, 200);

  // 8. Try Ready to Merge BEFORE checklist & blocking finding resolved -> MUST FAIL (422)!
  const prematureGate = await request(app)
    .post(`/api/changes/${changeId}/transition`)
    .set('Authorization', `Bearer ${revToken}`)
    .send({ targetStatus: 'Ready to Merge' });
  assert.equal(prematureGate.status, 422);
  assert.ok(prematureGate.body.error.details.length >= 2);

  // 9. Reviewer tries to mark checklist Passed without note -> MUST FAIL (400)
  const noNoteItem = await request(app)
    .patch(`/api/changes/${changeId}/checklist/${checklistKeys[0]}`)
    .set('Authorization', `Bearer ${revToken}`)
    .send({ status: 'Passed', reviewerNote: '' });
  assert.equal(noNoteItem.status, 400);

  // 10. Reviewer completes every required checklist item with verification notes
  for (const key of checklistKeys) {
    const itemRes = await request(app)
      .patch(`/api/changes/${changeId}/checklist/${key}`)
      .set('Authorization', `Bearer ${revToken}`)
      .send({ status: 'Passed', reviewerNote: `Verified requirement ${key} against revision 2 tests.` });
    assert.equal(itemRes.status, 200);
  }

  // 11. Try Ready to Merge with blocking finding still unresolved -> MUST FAIL (422)
  const blockedByFinding = await request(app)
    .post(`/api/changes/${changeId}/transition`)
    .set('Authorization', `Bearer ${revToken}`)
    .send({ targetStatus: 'Ready to Merge' });
  assert.equal(blockedByFinding.status, 422);

  // 12. Developer cannot resolve finding
  const devResolve = await request(app)
    .post(`/api/changes/${changeId}/comments/${blockingFindingId}/resolve`)
    .set('Authorization', `Bearer ${devToken}`)
    .send({ resolutionNote: 'I fixed it.' });
  assert.equal(devResolve.status, 403);

  // 13. Reviewer resolves blocking finding
  const resolveRes = await request(app)
    .post(`/api/changes/${changeId}/comments/${blockingFindingId}/resolve`)
    .set('Authorization', `Bearer ${revToken}`)
    .send({ resolutionNote: 'Confirmed atomic findOneAndUpdate revokes token family safely.' });
  assert.equal(resolveRes.status, 200);

  // 14. NOW Ready to Merge MUST PASS (200)!
  const mergeGatePass = await request(app)
    .post(`/api/changes/${changeId}/transition`)
    .set('Authorization', `Bearer ${revToken}`)
    .send({ targetStatus: 'Ready to Merge', summary: 'All quality gate checks verified.' });
  assert.equal(mergeGatePass.status, 200);
  assert.equal(mergeGatePass.body.data.changeRequest.status, 'Ready to Merge');

  // 14b. New formal findings cannot be logged on a terminal Ready to Merge change (409)
  const postMergeFinding = await request(app)
    .post(`/api/changes/${changeId}/comments`)
    .set('Authorization', `Bearer ${revToken}`)
    .send({
      type: 'finding',
      severity: 'blocking',
      body: 'Should be rejected after Ready to Merge.',
    });
  assert.equal(postMergeFinding.status, 409);

  // 15. Verify real dashboard stats reflect MongoDB state
  const dashRes = await request(app)
    .get('/api/dashboard')
    .set('Authorization', `Bearer ${revToken}`);
  assert.equal(dashRes.status, 200);
  assert.equal(dashRes.body.data.stats.totalProjects, 1);
  assert.equal(dashRes.body.data.stats.totalChanges, 1);
  assert.equal(dashRes.body.data.stats.readyToMergeChanges, 1);
  assert.equal(dashRes.body.data.stats.unresolvedBlockingFindings, 0);
});

test('CORS: allows dev localhost/127.0.0.1 on 5173 & 5174, rejects untrusted origin with 403', async () => {
  const allowed = [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:5174',
    'http://127.0.0.1:5174',
  ];

  for (const origin of allowed) {
    const res = await request(app).get('/api/health').set('Origin', origin);
    assert.equal(res.status, 200, `Expected 200 for allowed origin ${origin}`);
    assert.equal(res.headers['access-control-allow-origin'], origin);
  }

  const blocked = await request(app).get('/api/health').set('Origin', 'http://evil.example.com');
  assert.equal(blocked.status, 403);
  assert.equal(blocked.body.success, false);
  assert.match(blocked.body.error.message, /not allowed by CORS/i);
});
