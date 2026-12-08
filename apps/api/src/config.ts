import crypto from 'crypto';

/**
 * Centralised environment configuration with safe defaults.
 *
 * NOTE: The JWT signing secret NEVER falls back to a constant. If JWT_SECRET is
 * not provided we either (a) fail startup in production, or (b) in development
 * generate a random per-boot secret so no publicly-known value is ever used.
 */
function resolveJwtSecret(): string {
  const provided = process.env.JWT_SECRET;
  if (provided && provided.trim().length > 0) {
    return provided.trim();
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET environment variable is required in production');
  }
  const random = crypto.randomBytes(32).toString('hex');
  console.warn(
    '[api] JWT_SECRET not set — generated a random per-boot secret (sessions reset on restart). Set JWT_SECRET for persistent sessions.',
  );
  return random;
}

export const config = {
  port: Number(process.env.PORT ?? 3001),
  databaseUrl: process.env.DATABASE_URL ?? 'file:./dev.db',
  jwtSecret: resolveJwtSecret(),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
  ingestUrl: process.env.INGEST_URL ?? 'http://localhost:8000',
};
