import ChangeRequest from '../models/ChangeRequest.js';
import Review from '../models/Review.js';
import Comment from '../models/Comment.js';
import { assertValidTransition } from '../services/workflowService.js';
import { evaluateQualityGate } from '../services/qualityGateService.js';
import { canViewChangeRequest } from './changeRequestController.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { isValidObjectId } from '../utils/sanitize.js';
import {
  validateChecklistUpdate,
  validateTransition,
} from '../validators/reviewValidator.js';

export const updateChecklistItem = asyncHandler(async (req, res) => {
  const { id, itemKey } = req.params;
  if (!isValidObjectId(id)) {
    throw new ApiError(400, 'Invalid change request ID.');
  }

  const cr = await ChangeRequest.findById(id);
  if (!cr) {
    throw new ApiError(404, 'Change request not found.');
  }

  const allowed = await canViewChangeRequest(cr, req.user);
  if (!allowed) {
    throw new ApiError(403, 'You do not have access to this change request.');
  }

  if (['Rejected', 'Ready to Merge'].includes(cr.status)) {
    throw new ApiError(409, `Checklist cannot be modified when change is "${cr.status}".`);
  }

  if (req.user.role === 'developer' && String(cr.author) !== String(req.user._id)) {
    throw new ApiError(403, 'Only the change author can update developer self-check notes.');
  }

  const item = cr.checklist.find((c) => c.key === itemKey);
  if (!item) {
    throw new ApiError(404, `Checklist item "${itemKey}" not found.`);
  }

  const updates = validateChecklistUpdate(req.body, req.user.role);

  if (updates.status !== undefined) item.status = updates.status;
  if (updates.reviewerNote !== undefined) item.reviewerNote = updates.reviewerNote;
  if (updates.developerNote !== undefined) item.developerNote = updates.developerNote;

  item.updatedBy = req.user._id;
  item.updatedByName = req.user.name;
  item.updatedAt = new Date();

  const summary =
    req.user.role === 'reviewer'
      ? `Checklist item "${item.title}" marked ${item.status}.`
      : `Developer added self-check note on "${item.title}".`;

  cr.history.push({
    action: req.user.role === 'reviewer' ? 'checklist_reviewed' : 'checklist_note',
    fromStatus: cr.status,
    toStatus: cr.status,
    summary,
    actor: req.user._id,
    actorName: req.user.name,
    actorRole: req.user.role,
    revision: cr.revision,
  });

  // If reviewer marks a required item Failed on an already-Approved change, pull approval notice via gate
  await cr.save();

  const unresolvedBlockingCount = await Comment.countDocuments({
    changeRequest: cr._id,
    type: 'finding',
    severity: 'blocking',
    resolved: false,
  });

  const qualityGate = evaluateQualityGate(cr, unresolvedBlockingCount, {
    actorRole: req.user.role,
  });

  res.status(200).json({
    success: true,
    data: {
      item,
      checklist: cr.checklist,
      qualityGate,
    },
  });
});

export const transitionStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw new ApiError(400, 'Invalid change request ID.');
  }

  const { targetStatus, summary } = validateTransition(req.body);

  const cr = await ChangeRequest.findById(id);
  if (!cr) {
    throw new ApiError(404, 'Change request not found.');
  }

  const allowed = await canViewChangeRequest(cr, req.user);
  if (!allowed) {
    throw new ApiError(403, 'You do not have access to this change request.');
  }

  // Developer can only resubmit their own change request
  if (req.user.role === 'developer' && String(cr.author) !== String(req.user._id)) {
    throw new ApiError(403, 'Only the change request author can resubmit this change.');
  }

  // Enforce state machine and role authorization
  assertValidTransition(cr.status, targetStatus, req.user.role);

  const unresolvedBlockingCount = await Comment.countDocuments({
    changeRequest: cr._id,
    type: 'finding',
    severity: 'blocking',
    resolved: false,
  });

  const fromStatus = cr.status;

  // Enforce Quality Gate strictly BEFORE transitioning to Ready to Merge
  if (targetStatus === 'Ready to Merge') {
    const gate = evaluateQualityGate(cr, unresolvedBlockingCount, {
      actorRole: req.user.role,
      enforceActorRole: true,
    });

    if (!gate.passed) {
      const failingChecks = gate.checks
        .filter((c) => !c.passed)
        .map((c) => `${c.label}: ${c.detail}`);
      throw new ApiError(
        422,
        'Quality gate check failed. This change request cannot be marked Ready to Merge yet.',
        failingChecks
      );
    }
  }

  // Update revision on resubmission
  if (targetStatus === 'Resubmitted') {
    cr.revision += 1;
    // Clear previous decision so new revision requires fresh reviewer approval
    cr.latestDecision = {
      reviewer: null,
      reviewerName: '',
      decision: '',
      summary: '',
      revision: 0,
      decidedAt: null,
    };
  }

  cr.status = targetStatus;

  if (req.user.role === 'reviewer') {
    cr.assignedReviewer = cr.assignedReviewer || req.user._id;
    cr.latestDecision = {
      reviewer: req.user._id,
      reviewerName: req.user.name,
      decision: targetStatus === 'Ready to Merge' ? 'Approved' : targetStatus,
      summary: summary || `Transitioned to ${targetStatus}.`,
      revision: cr.revision,
      decidedAt: new Date(),
    };
  }

  const gateSnapshot = evaluateQualityGate(cr, unresolvedBlockingCount, {
    actorRole: req.user.role,
  });

  const historySummary = summary
    ? `${targetStatus}: ${summary}`
    : targetStatus === 'Resubmitted'
      ? `Author resubmitted revision #${cr.revision} for re-review.`
      : `Status transitioned from ${fromStatus} to ${targetStatus}.`;

  cr.history.push({
    action: targetStatus.toLowerCase().replace(/\s+/g, '_'),
    fromStatus,
    toStatus: targetStatus,
    summary: historySummary,
    actor: req.user._id,
    actorName: req.user.name,
    actorRole: req.user.role,
    revision: cr.revision,
  });

  await cr.save();

  let reviewRecord = null;
  if (req.user.role === 'reviewer') {
    reviewRecord = await Review.create({
      changeRequest: cr._id,
      reviewer: req.user._id,
      decision: targetStatus,
      summary: summary || historySummary,
      revision: cr.revision,
      qualityGateSnapshot: {
        passed: gateSnapshot.passed,
        checks: gateSnapshot.checks.map((c) => ({
          key: c.key,
          label: c.label,
          passed: c.passed,
          detail: c.detail,
        })),
      },
    });
    await reviewRecord.populate('reviewer', 'name email role title');
  }

  await cr.populate('project', 'name key description techStack');
  await cr.populate('author', 'name email role title');
  await cr.populate('assignedReviewer', 'name email role title');
  await cr.populate('latestDecision.reviewer', 'name email role title');

  res.status(200).json({
    success: true,
    data: {
      changeRequest: cr,
      review: reviewRecord,
      qualityGate: gateSnapshot,
    },
  });
});

export const getQualityGate = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw new ApiError(400, 'Invalid change request ID.');
  }

  const cr = await ChangeRequest.findById(id);
  if (!cr) {
    throw new ApiError(404, 'Change request not found.');
  }

  const allowed = await canViewChangeRequest(cr, req.user);
  if (!allowed) {
    throw new ApiError(403, 'You do not have access to this change request.');
  }

  const unresolvedBlockingCount = await Comment.countDocuments({
    changeRequest: cr._id,
    type: 'finding',
    severity: 'blocking',
    resolved: false,
  });

  const qualityGate = evaluateQualityGate(cr, unresolvedBlockingCount, {
    actorRole: req.user.role,
  });

  res.status(200).json({
    success: true,
    data: { qualityGate, unresolvedBlockingCount },
  });
});
