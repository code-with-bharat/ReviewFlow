import dotenv from 'dotenv';

dotenv.config();

const isProduction = process.env.NODE_ENV === 'production';

if (isProduction && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET environment variable must be set in production.');
}

const DEFAULT_DEV_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:5174',
  'http://127.0.0.1:5174',
];

function parseOrigins(raw = '') {
  return String(raw)
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

const configuredOrigins = parseOrigins(process.env.CLIENT_URL);

// In production, ONLY explicitly configured CLIENT_URL origins are allowed.
// In development/test, include localhost and 127.0.0.1 on Vite ports 5173 & 5174
// so port fallback or localhost/loopback mismatches never block local testing.
const allowedOrigins = isProduction
  ? configuredOrigins
  : Array.from(new Set([...DEFAULT_DEV_ORIGINS, ...configuredOrigins]));

const config = {
  env: process.env.NODE_ENV || 'development',
  isProduction,
  port: Number.parseInt(process.env.PORT || '5000', 10),
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/reviewflow',
  useInMemoryDb: process.env.USE_IN_MEMORY_DB === 'true',
  autoSeed: process.env.AUTO_SEED === 'true',
  jwtSecret: process.env.JWT_SECRET || 'reviewflow-dev-only-change-in-production-secret',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientUrl: configuredOrigins.join(',') || DEFAULT_DEV_ORIGINS.join(','),
  allowedOrigins,
};

if (!process.env.JWT_SECRET && !isProduction) {
  // Dev convenience warning only — never silently runs without secret in production.
  console.warn('[config] Using development fallback JWT_SECRET. Set JWT_SECRET in server/.env for real deployments.');
}

export default config;
