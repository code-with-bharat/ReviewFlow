import { ApiError } from '../utils/ApiError.js';
import { cleanString, cleanStringArray, isValidObjectId } from '../utils/sanitize.js';
import {
  CHANGE_CATEGORIES,
  CHANGE_SIZES,
  DATABASE_IMPACTS,
  AUTH_IMPACTS,
} from '../models/ChangeRequest.js';

function normalizeFileList(raw) {
  if (Array.isArray(raw)) {
    return cleanStringArray(raw, { maxItems: 100, maxItemLength: 240 });
  }
  if (typeof raw === 'string') {
    return cleanStringArray(raw.split(/[\n,]+/), { maxItems: 100, maxItemLength: 240 });
  }
  return [];
}

function normalizeTests(raw) {
  if (Array.isArray(raw)) {
    return cleanStringArray(raw, { maxItems: 20, maxItemLength: 60 });
  }
  if (typeof raw === 'string') {
    return cleanStringArray(raw.split(','), { maxItems: 20, maxItemLength: 60 });
  }
  return [];
}

export function validateChangeRequestCreate(body = {}) {
  const errors = [];
  const title = cleanString(body.title, { maxLength: 140 });
  const project = cleanString(body.project, { maxLength: 40 });
  const description = cleanString(body.description, { maxLength: 4000 });
  const reason = cleanString(body.reason, { maxLength: 1500 });
  const category = cleanString(body.category, { maxLength: 40 });
  const affectedFiles = normalizeFileList(body.affectedFiles);
  const changeSize = cleanString(body.changeSize, { maxLength: 30 });
  const databaseImpact = cleanString(body.databaseImpact || 'None', { maxLength: 30 });
  const authImpact = cleanString(body.authImpact || 'None', { maxLength: 30 });
  const sensitiveDataAffected = Boolean(body.sensitiveDataAffected);
  const securityConsiderations = cleanString(body.securityConsiderations, { maxLength: 1500 });
  const testsPerformed = normalizeTests(body.testsPerformed);
  const testingNotes = cleanString(body.testingNotes, { maxLength: 3000 });
  const assignedReviewer = body.assignedReviewer ? cleanString(body.assignedReviewer, { maxLength: 40 }) : null;

  if (title.length < 5) errors.push('Change title must be at least 5 characters.');
  if (!isValidObjectId(project)) errors.push('A valid project ID is required.');
  if (description.length < 15) errors.push('Description must be at least 15 characters.');
  if (reason.length < 10) errors.push('Reason for the change must be at least 10 characters.');
  if (!CHANGE_CATEGORIES.includes(category)) {
    errors.push(`Category must be one of: ${CHANGE_CATEGORIES.join(', ')}.`);
  }
  if (affectedFiles.length === 0) errors.push('List at least one affected file path.');
  if (!CHANGE_SIZES.includes(changeSize)) {
    errors.push(`Change size must be one of: ${CHANGE_SIZES.join(', ')}.`);
  }
  if (!DATABASE_IMPACTS.includes(databaseImpact)) {
    errors.push(`Database impact must be one of: ${DATABASE_IMPACTS.join(', ')}.`);
  }
  if (!AUTH_IMPACTS.includes(authImpact)) {
    errors.push(`Authentication/authorization impact must be one of: ${AUTH_IMPACTS.join(', ')}.`);
  }
  if (assignedReviewer && !isValidObjectId(assignedReviewer)) {
    errors.push('Assigned reviewer must be a valid user ID.');
  }

  if (errors.length) throw new ApiError(400, errors[0], errors);

  return {
    title,
    project,
    assignedReviewer,
    description,
    reason,
    category,
    affectedFiles,
    changeSize,
    databaseImpact,
    authImpact,
    sensitiveDataAffected,
    securityConsiderations,
    testsPerformed,
    testingNotes,
  };
}

export function validateChangeRequestUpdate(body = {}) {
  const errors = [];
  const updates = {};

  if (body.title !== undefined) {
    const title = cleanString(body.title, { maxLength: 140 });
    if (title.length < 5) errors.push('Change title must be at least 5 characters.');
    updates.title = title;
  }
  if (body.description !== undefined) {
    const description = cleanString(body.description, { maxLength: 4000 });
    if (description.length < 15) errors.push('Description must be at least 15 characters.');
    updates.description = description;
  }
  if (body.reason !== undefined) {
    const reason = cleanString(body.reason, { maxLength: 1500 });
    if (reason.length < 10) errors.push('Reason must be at least 10 characters.');
    updates.reason = reason;
  }
  if (body.category !== undefined) {
    const category = cleanString(body.category, { maxLength: 40 });
    if (!CHANGE_CATEGORIES.includes(category)) {
      errors.push(`Category must be one of: ${CHANGE_CATEGORIES.join(', ')}.`);
    }
    updates.category = category;
  }
  if (body.affectedFiles !== undefined) {
    const affectedFiles = normalizeFileList(body.affectedFiles);
    if (affectedFiles.length === 0) errors.push('List at least one affected file path.');
    updates.affectedFiles = affectedFiles;
  }
  if (body.changeSize !== undefined) {
    const changeSize = cleanString(body.changeSize, { maxLength: 30 });
    if (!CHANGE_SIZES.includes(changeSize)) {
      errors.push(`Change size must be one of: ${CHANGE_SIZES.join(', ')}.`);
    }
    updates.changeSize = changeSize;
  }
  if (body.databaseImpact !== undefined) {
    const databaseImpact = cleanString(body.databaseImpact, { maxLength: 30 });
    if (!DATABASE_IMPACTS.includes(databaseImpact)) {
      errors.push(`Database impact must be one of: ${DATABASE_IMPACTS.join(', ')}.`);
    }
    updates.databaseImpact = databaseImpact;
  }
  if (body.authImpact !== undefined) {
    const authImpact = cleanString(body.authImpact, { maxLength: 30 });
    if (!AUTH_IMPACTS.includes(authImpact)) {
      errors.push(`Auth impact must be one of: ${AUTH_IMPACTS.join(', ')}.`);
    }
    updates.authImpact = authImpact;
  }
  if (body.sensitiveDataAffected !== undefined) {
    updates.sensitiveDataAffected = Boolean(body.sensitiveDataAffected);
  }
  if (body.securityConsiderations !== undefined) {
    updates.securityConsiderations = cleanString(body.securityConsiderations, { maxLength: 1500 });
  }
  if (body.testsPerformed !== undefined) {
    updates.testsPerformed = normalizeTests(body.testsPerformed);
  }
  if (body.testingNotes !== undefined) {
    updates.testingNotes = cleanString(body.testingNotes, { maxLength: 3000 });
  }

  if (errors.length) throw new ApiError(400, errors[0], errors);
  return updates;
}
