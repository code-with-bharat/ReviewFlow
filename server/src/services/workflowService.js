import { ApiError } from '../utils/ApiError.js';

/**
 * Valid status transitions and required roles.
 *
 * Developers:
 *   Changes Requested -> Resubmitted
 *
 * Reviewers:
 *   Submitted         -> Under Review
 *   Under Review      -> Changes Requested | Approved | Rejected
 *   Resubmitted       -> Under Review | Changes Requested | Approved | Rejected
 *   Approved          -> Ready to Merge (requires passing Quality Gate!) | Changes Requested
 *
 * Terminal states: Rejected, Ready to Merge
 */
export const ALLOWED_TRANSITIONS = {
  Submitted: {
    'Under Review': ['reviewer'],
  },
  'Under Review': {
    'Changes Requested': ['reviewer'],
    Approved: ['reviewer'],
    Rejected: ['reviewer'],
  },
  'Changes Requested': {
    Resubmitted: ['developer'],
  },
  Resubmitted: {
    'Under Review': ['reviewer'],
    'Changes Requested': ['reviewer'],
    Approved: ['reviewer'],
    Rejected: ['reviewer'],
  },
  Approved: {
    'Ready to Merge': ['reviewer'],
    'Changes Requested': ['reviewer'],
  },
  Rejected: {},
  'Ready to Merge': {},
};

export function assertValidTransition(currentStatus, targetStatus, userRole) {
  if (currentStatus === targetStatus) {
    throw new ApiError(400, `Change request is already in "${currentStatus}" status.`);
  }

  const fromMap = ALLOWED_TRANSITIONS[currentStatus];
  if (!fromMap) {
    throw new ApiError(400, `Unknown current status: "${currentStatus}".`);
  }

  const allowedRoles = fromMap[targetStatus];
  if (!allowedRoles) {
    const validTargets = Object.keys(fromMap);
    const suggestion = validTargets.length
      ? `Valid transitions from "${currentStatus}": ${validTargets.join(', ')}.`
      : `"${currentStatus}" is a terminal status and cannot transition further.`;
    throw new ApiError(
      409,
      `Invalid status transition from "${currentStatus}" to "${targetStatus}". ${suggestion}`
    );
  }

  if (!allowedRoles.includes(userRole)) {
    throw new ApiError(
      403,
      `Role "${userRole}" is not authorized to transition a change from "${currentStatus}" to "${targetStatus}".`
    );
  }

  return true;
}

export function getAllowedNextStatuses(currentStatus, userRole) {
  const fromMap = ALLOWED_TRANSITIONS[currentStatus] || {};
  return Object.entries(fromMap)
    .filter(([, roles]) => roles.includes(userRole))
    .map(([status]) => status);
}
