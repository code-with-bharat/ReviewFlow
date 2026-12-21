import ChangeRequest from '../models/ChangeRequest.js';
import Comment from '../models/Comment.js';
import { evaluateQualityGate } from '../services/qualityGateService.js';
import { canViewChangeRequest } from './changeRequestController.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { isValidObjectId } from '../utils/sanitize.js';
import {
  validateCommentCreate,
  validateResolveFinding,
} from '../validators/reviewValidator.js';

export const addComment = asyncHandler(async (req, res) => {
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

  const payload = validateCommentCreate(req.body, req.user.role);

  if (payload.type === 'finding' && ['Rejected', 'Ready to Merge'].includes(cr.status)) {
    throw new ApiError(
      409,
      `New findings cannot be logged when a change request is in terminal "${cr.status}" status.`
    );
  }

  if (payload.parentComment) {
    const parent = await Comment.findOne({ _id: payload.parentComment, changeRequest: cr._id });
    if (!parent) {
      throw new ApiError(404, 'Parent comment not found on this change request.');
    }
  }

  const comment = await Comment.create({
    changeRequest: cr._id,
    author: req.user._id,
    authorRole: req.user.role,
    parentComment: payload.parentComment,
    body: payload.body,
    type: payload.type,
    severity: payload.severity,
    affectedReference: payload.affectedReference,
    revision: cr.revision,
  });

  const actionLabel =
    payload.type === 'finding'
      ? `finding_${payload.severity}`
      : 'comment_added';
  const summary =
    payload.type === 'finding'
      ? `Logged ${payload.severity} finding${payload.affectedReference ? ` on ${payload.affectedReference}` : ''}.`
      : `Added a review comment.`;

  cr.history.push({
    action: actionLabel,
    fromStatus: cr.status,
    toStatus: cr.status,
    summary,
    actor: req.user._id,
    actorName: req.user.name,
    actorRole: req.user.role,
    revision: cr.revision,
  });

  await cr.save();
  await comment.populate('author', 'name email role title');

  const unresolvedBlockingCount = await Comment.countDocuments({
    changeRequest: cr._id,
    type: 'finding',
    severity: 'blocking',
    resolved: false,
  });

  const qualityGate = evaluateQualityGate(cr, unresolvedBlockingCount, {
    actorRole: req.user.role,
  });

  res.status(201).json({
    success: true,
    data: {
      comment,
      unresolvedBlockingCount,
      qualityGate,
    },
  });
});

export const resolveFinding = asyncHandler(async (req, res) => {
  const { id, commentId } = req.params;
  if (!isValidObjectId(id) || !isValidObjectId(commentId)) {
    throw new ApiError(400, 'Invalid change request or finding ID.');
  }

  if (req.user.role !== 'reviewer') {
    throw new ApiError(403, 'Only an authorized reviewer can mark findings as resolved.');
  }

  const cr = await ChangeRequest.findById(id);
  if (!cr) {
    throw new ApiError(404, 'Change request not found.');
  }

  const finding = await Comment.findOne({ _id: commentId, changeRequest: cr._id });
  if (!finding) {
    throw new ApiError(404, 'Finding not found on this change request.');
  }
  if (finding.type !== 'finding') {
    throw new ApiError(400, 'Only formal findings can be resolved.');
  }
  if (finding.resolved) {
    throw new ApiError(409, 'This finding is already marked as resolved.');
  }

  const { resolutionNote } = validateResolveFinding(req.body);

  finding.resolved = true;
  finding.resolvedBy = req.user._id;
  finding.resolvedAt = new Date();
  finding.resolutionNote = resolutionNote;
  await finding.save();

  cr.history.push({
    action: 'finding_resolved',
    fromStatus: cr.status,
    toStatus: cr.status,
    summary: `Resolved ${finding.severity} finding: ${resolutionNote}`,
    actor: req.user._id,
    actorName: req.user.name,
    actorRole: req.user.role,
    revision: cr.revision,
  });
  await cr.save();

  await finding.populate('author', 'name email role title');
  await finding.populate('resolvedBy', 'name email role');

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
      comment: finding,
      unresolvedBlockingCount,
      qualityGate,
    },
  });
});
