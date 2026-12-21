import { ApiError } from '../utils/ApiError.js';
import { cleanString, isValidObjectId } from '../utils/sanitize.js';
import { CHECKLIST_STATUSES, WORKFLOW_STATUSES } from '../models/ChangeRequest.js';

export function validateChecklistUpdate(body = {}, userRole) {
  const status = body.status !== undefined ? cleanString(body.status, { maxLength: 30 }) : undefined;
  const reviewerNote = body.reviewerNote !== undefined ? cleanString(body.reviewerNote, { maxLength: 600 }) : undefined;
  const developerNote = body.developerNote !== undefined ? cleanString(body.developerNote, { maxLength: 600 }) : undefined;

  if (userRole === 'developer') {
    if (status !== undefined || reviewerNote !== undefined) {
      throw new ApiError(
        403,
        'Developers can record developer self-check notes only. Reviewer sign-off is required to mark items Passed, Failed, or Not Applicable.'
      );
    }
    if (developerNote === undefined) {
      throw new ApiError(400, 'developerNote is required.');
    }
    return { developerNote };
  }

  if (status !== undefined && !CHECKLIST_STATUSES.includes(status)) {
    throw new ApiError(400, `Checklist status must be one of: ${CHECKLIST_STATUSES.join(', ')}.`);
  }

  if (status && status !== 'Pending') {
    if (!reviewerNote || reviewerNote.trim().length < 5) {
      throw new ApiError(
        400,
        `Marking an item "${status}" requires a reviewer verification note of at least 5 characters.`
      );
    }
  }

  const result = {};
  if (status !== undefined) result.status = status;
  if (reviewerNote !== undefined) result.reviewerNote = reviewerNote;
  if (developerNote !== undefined) result.developerNote = developerNote;
  return result;
}

export function validateTransition(body = {}) {
  const targetStatus = cleanString(body.targetStatus, { maxLength: 40 });
  const summary = cleanString(body.summary, { maxLength: 2000 });

  if (!WORKFLOW_STATUSES.includes(targetStatus)) {
    throw new ApiError(400, `Invalid target status. Must be one of: ${WORKFLOW_STATUSES.join(', ')}.`);
  }

  if (['Changes Requested', 'Rejected'].includes(targetStatus) && summary.length < 10) {
    throw new ApiError(
      400,
      `A clear explanation (at least 10 characters) is required when transitioning to "${targetStatus}".`
    );
  }

  return { targetStatus, summary };
}

export function validateCommentCreate(body = {}, userRole) {
  const commentBody = cleanString(body.body, { maxLength: 2500 });
  const type = cleanString(body.type || 'comment', { maxLength: 20 });
  const severity = body.severity ? cleanString(body.severity, { maxLength: 20 }) : null;
  const affectedReference = cleanString(body.affectedReference, { maxLength: 240 });
  const parentComment = body.parentComment ? cleanString(body.parentComment, { maxLength: 40 }) : null;

  if (commentBody.length < 2) {
    throw new ApiError(400, 'Comment text must be at least 2 characters.');
  }
  if (!['comment', 'finding'].includes(type)) {
    throw new ApiError(400, 'Comment type must be "comment" or "finding".');
  }
  if (type === 'finding') {
    if (userRole !== 'reviewer') {
      throw new ApiError(403, 'Only reviewers can log formal review findings.');
    }
    if (!['blocking', 'non-blocking'].includes(severity)) {
      throw new ApiError(400, 'Findings must specify severity: "blocking" or "non-blocking".');
    }
  }
  if (parentComment && !isValidObjectId(parentComment)) {
    throw new ApiError(400, 'Invalid parentComment ID.');
  }

  return {
    body: commentBody,
    type,
    severity: type === 'finding' ? severity : null,
    affectedReference,
    parentComment,
  };
}

export function validateResolveFinding(body = {}) {
  const resolutionNote = cleanString(body.resolutionNote, { maxLength: 1000 });
  if (resolutionNote.length < 5) {
    throw new ApiError(400, 'Please provide a resolution note (at least 5 characters) explaining how the finding was addressed.');
  }
  return { resolutionNote };
}
