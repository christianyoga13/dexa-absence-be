import { createHash } from 'crypto';

export const JWT_ALGORITHM = 'HS256' as const;
export const JWT_ISSUER = process.env.JWT_ISSUER || 'wfh-api-gateway';
export const JWT_AUDIENCE = process.env.JWT_AUDIENCE || 'wfh-frontend';
export const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '15m';
export const JWT_REFRESH_EXPIRES_IN = process.env.JWT_REFRESH_EXPIRES_IN || '7d';

export const AUTH_COOKIE_NAME = 'wfh_access_token';
export const REFRESH_COOKIE_NAME = 'wfh_refresh_token';

const MIN_JWT_SECRET_LENGTH = 32;
const ACCESS_COOKIE_MAX_AGE_MS = 15 * 60 * 1000;
const REFRESH_COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function isCookieSecure(): boolean {
  return (
    process.env.NODE_ENV === 'production' ||
    process.env.COOKIE_SECURE === 'true'
  );
}

export function getAuthCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: isCookieSecure(),
    path: '/',
    maxAge: ACCESS_COOKIE_MAX_AGE_MS,
  };
}

export function getRefreshCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: isCookieSecure(),
    path: '/api/auth',
    maxAge: REFRESH_COOKIE_MAX_AGE_MS,
  };
}

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret || secret.length < MIN_JWT_SECRET_LENGTH) {
    throw new Error(
      `JWT_SECRET environment variable must be set and at least ${MIN_JWT_SECRET_LENGTH} characters long.`,
    );
  }
  return secret;
}

export function getJwtRefreshSecret(): string {
  const refreshSecret = process.env.JWT_REFRESH_SECRET?.trim();
  if (refreshSecret) {
    if (refreshSecret.length < MIN_JWT_SECRET_LENGTH) {
      throw new Error(
        `JWT_REFRESH_SECRET environment variable must be at least ${MIN_JWT_SECRET_LENGTH} characters long.`,
      );
    }
    return refreshSecret;
  }
  return createHash('sha256')
    .update(`${getJwtSecret()}:refresh-token-key`)
    .digest('hex');
}

export function extractCookieValue(req: any, cookieName: string): string | null {
  const rawCookie: string | undefined = req?.headers?.cookie;
  if (!rawCookie) return null;
  for (const part of rawCookie.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key === cookieName) {
      return decodeURIComponent(part.slice(eqIdx + 1).trim());
    }
  }
  return null;
}
