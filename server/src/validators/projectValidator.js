import { ApiError } from '../utils/ApiError.js';
import { cleanString, cleanStringArray } from '../utils/sanitize.js';

const KEY_RE = /^[A-Z][A-Z0-9]{1,7}$/;

export function validateProjectCreate(body = {}) {
  const errors = [];
  const name = cleanString(body.name, { maxLength: 100 });
  const key = cleanString(body.key, { maxLength: 8 }).toUpperCase();
  const description = cleanString(body.description, { maxLength: 1200 });
  const repositoryUrl = cleanString(body.repositoryUrl, { maxLength: 300 });

  let techStack = [];
  if (Array.isArray(body.techStack)) {
    techStack = cleanStringArray(body.techStack, { maxItems: 20, maxItemLength: 40 });
  } else if (typeof body.techStack === 'string') {
    techStack = cleanStringArray(
      body.techStack.split(','),
      { maxItems: 20, maxItemLength: 40 }
    );
  }

  if (name.length < 2) errors.push('Project name must be at least 2 characters.');
  if (!KEY_RE.test(key)) {
    errors.push('Project key must be 2–8 uppercase letters/digits starting with a letter (e.g. CORE, PAY).');
  }
  if (description.length < 10) errors.push('Project description must be at least 10 characters.');
  if (repositoryUrl && !/^https?:\/\/.+/i.test(repositoryUrl)) {
    errors.push('Repository URL must start with http:// or https://.');
  }

  if (errors.length) throw new ApiError(400, errors[0], errors);

  return { name, key, description, techStack, repositoryUrl };
}

export function validateProjectUpdate(body = {}) {
  const updates = {};
  const errors = [];

  if (body.name !== undefined) {
    const name = cleanString(body.name, { maxLength: 100 });
    if (name.length < 2) errors.push('Project name must be at least 2 characters.');
    updates.name = name;
  }

  if (body.description !== undefined) {
    const description = cleanString(body.description, { maxLength: 1200 });
    if (description.length < 10) errors.push('Project description must be at least 10 characters.');
    updates.description = description;
  }

  if (body.techStack !== undefined) {
    updates.techStack = Array.isArray(body.techStack)
      ? cleanStringArray(body.techStack, { maxItems: 20, maxItemLength: 40 })
      : typeof body.techStack === 'string'
        ? cleanStringArray(body.techStack.split(','), { maxItems: 20, maxItemLength: 40 })
        : [];
  }

  if (body.repositoryUrl !== undefined) {
    const repositoryUrl = cleanString(body.repositoryUrl, { maxLength: 300 });
    if (repositoryUrl && !/^https?:\/\/.+/i.test(repositoryUrl)) {
      errors.push('Repository URL must start with http:// or https://.');
    }
    updates.repositoryUrl = repositoryUrl;
  }

  if (errors.length) throw new ApiError(400, errors[0], errors);
  return updates;
}
