import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import config from '../config/env.js';
import User from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validateRegister, validateLogin } from '../validators/authValidator.js';

function signToken(user) {
  return jwt.sign(
    {
      sub: String(user._id),
      role: user.role,
      email: user.email,
    },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );
}

export const register = asyncHandler(async (req, res) => {
  const { name, email, password, title } = validateRegister(req.body);

  const existing = await User.findOne({ email });
  if (existing) {
    throw new ApiError(409, 'An account with this email address already exists.');
  }

  const passwordHash = await bcrypt.hash(password, 10);
  // Defense-in-depth: public registration always assigns the least-privilege Developer role.
  const user = await User.create({
    name,
    email,
    passwordHash,
    role: 'developer',
    title: title || 'Software Engineer',
  });

  const token = signToken(user);

  res.status(201).json({
    success: true,
    data: {
      token,
      user: user.toJSON(),
    },
  });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = validateLogin(req.body);

  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  const passwordMatches = await bcrypt.compare(password, user.passwordHash);
  if (!passwordMatches) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  const token = signToken(user);

  res.status(200).json({
    success: true,
    data: {
      token,
      user: user.toJSON(),
    },
  });
});

export const getMe = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    data: { user: req.user.toJSON() },
  });
});

export const listReviewers = asyncHandler(async (_req, res) => {
  const reviewers = await User.find({ role: 'reviewer' })
    .select('name email role title isDemoAccount')
    .sort({ name: 1 })
    .lean();

  res.status(200).json({
    success: true,
    data: { reviewers },
  });
});
