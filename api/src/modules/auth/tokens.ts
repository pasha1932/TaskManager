import jwt, { type SignOptions } from "jsonwebtoken";
import { config } from "../../shared/config.js";
import { UnauthorizedError } from "../../shared/errors.js";
import { createHash, randomBytes } from "node:crypto";
import type { Response, Request } from "express";

export function signAccessToken(userId: string): string {
  return jwt.sign({}, config.JWT_ACCESS_SECRET, {subject: userId, expiresIn: config.ACCESS_TOKEN_TTL as SignOptions['expiresIn']})
}

export function verifyAccessToken(token: string): string {
  try {
    const payload = jwt.verify(token, config.JWT_ACCESS_SECRET, {algorithms: ['HS256']});
    if (typeof payload === 'string' || !payload.sub) {
      throw new UnauthorizedError('Invalid or expired token');
    }
    return payload.sub;
  } catch {
    throw new UnauthorizedError('Invalid or expired token')
  }
}

export function generateRefreshToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');  
}

const refreshCookieOptions = {
  httpOnly: true,
  secure: config.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/api/auth',
} as const;

export const REFRESH_TOKEN_TTL_MS = config.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000;

export function setRefreshCookie(res: Response, token: string): void {
  res.cookie('refresh_token', token, {
    ...refreshCookieOptions, maxAge: REFRESH_TOKEN_TTL_MS
  });
}
export function clearRefreshCookie(res: Response): void {
  res.clearCookie('refresh_token', refreshCookieOptions)
}

export function getRefreshCookie(req: Request): string | undefined {
  const cookies = req.cookies as Record<string, string | undefined>;
  return cookies.refresh_token;
}