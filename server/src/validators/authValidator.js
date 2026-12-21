import { ApiError } from '../utils/ApiError.js';
import { cleanString } from '../utils/sanitize.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateRegister(body = {}) {
  const errors = [];
  const name = cleanString(body.name, { maxLength: 80 });
  const email = cleanString(body.email, { maxLength: 120 }).toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';
  const role = cleanString(body.role || 'developer', { maxLength: 20 }).toLowerCase();
  const title = cleanString(body.title, { maxLength: 80 });

  if (name.length < 2) errors.push('Name must be at least 2 characters.');
  if (!EMAIL_RE.test(email)) errors.push('A valid email address is required.');
  if (password.length < 8) errors.push('Password must be at least 8 characters.');
  if (password.length > 128) errors.push('Password must be 128 characters or fewer.');

  if (errors.length) throw new ApiError(400, errors[0], errors);

  // Public registration is restricted to Developer accounts only to prevent privilege escalation.
  if (body.role !== undefined && role !== 'developer') {
    if (!['developer', 'reviewer'].includes(role)) {
      throw new ApiError(400, 'Invalid role specified. Public registration creates Developer accounts only.');
    }
    throw new ApiError(
      403,
      'Public registration creates Developer accounts only. Reviewer accounts must be provisioned by an administrator or the local seed script.'
    );
  }

  return { name, email, password, role: 'developer', title };
}

export function validateLogin(body = {}) {
  const email = cleanString(body.email, { maxLength: 120 }).toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';

  if (!EMAIL_RE.test(email) || !password) {
    throw new ApiError(400, 'Email and password are required.');
  }

  return { email, password };
}
