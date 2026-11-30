import { randomBytes } from 'node:crypto';
if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET must be configured in production.');
}
// Development sessions expire on restart; no shared, published signing secret.
export const JWT_SECRET = process.env.JWT_SECRET || randomBytes(48).toString('hex');
export const SESSION_COOKIE = { httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production', path: '/' };
