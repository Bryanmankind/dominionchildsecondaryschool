import crypto from 'node:crypto';

export function hashSecret(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifySecret(plain: string, stored: string): boolean {
  if (!stored || !stored.startsWith('scrypt:')) {
    return false;
  }
  const parts = stored.split(':');
  if (parts.length !== 3) {
    return false;
  }
  const [, salt, originalHex] = parts;
  if (!salt || !originalHex) {
    return false;
  }
  const derived = crypto.scryptSync(plain, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, original);
}

export interface SessionTokenPayload {
  sub: number;
  role: string;
  name: string;
  jti: string;
  iat: number;
  exp: number;
}

export function signSessionToken(
  payload: Omit<SessionTokenPayload, 'jti' | 'iat' | 'exp'>,
  secret: string,
  ttlSeconds = 60 * 60 * 12
): string {
  const now = Math.floor(Date.now() / 1000);
  const fullPayload: SessionTokenPayload = {
    ...payload,
    jti: crypto.randomUUID(),
    iat: now,
    exp: now + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', secret)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

export function verifySessionToken(token: string, secret: string): SessionTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(encoded)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionTokenPayload;
    const now = Math.floor(Date.now() / 1000);
    if (!parsed.exp || parsed.exp < now || !parsed.sub || !parsed.role) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function generateSecurePin(length = 10): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += alphabet[crypto.randomInt(0, alphabet.length)];
  }
  return result;
}

export function generateReferenceCode(prefix = 'DCSS'): string {
  const num = crypto.randomInt(100000, 999999);
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${prefix}-${num}-${suffix}`;
}

export class SlidingWindowRateLimiter {
  private readonly maxAttempts: number;
  private readonly windowMs: number;
  private readonly store = new Map<string, number[]>();

  constructor(maxAttempts: number, windowMs: number) {
    this.maxAttempts = maxAttempts;
    this.windowMs = windowMs;
  }

  check(key: string): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
    const now = Date.now();
    const cutoff = now - this.windowMs;
    const attempts = (this.store.get(key) ?? []).filter((ts) => ts > cutoff);
    if (attempts.length === 0) {
      this.store.delete(key);
      return { allowed: true, remaining: this.maxAttempts, retryAfterSeconds: 0 };
    }
    this.store.set(key, attempts);
    if (attempts.length >= this.maxAttempts) {
      const oldest = attempts[0];
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      return { allowed: false, remaining: 0, retryAfterSeconds };
    }
    return {
      allowed: true,
      remaining: this.maxAttempts - attempts.length,
      retryAfterSeconds: 0,
    };
  }

  recordFailure(key: string): void {
    const now = Date.now();
    const cutoff = now - this.windowMs;
    const attempts = (this.store.get(key) ?? []).filter((ts) => ts > cutoff);
    attempts.push(now);
    this.store.set(key, attempts);
  }

  reset(key: string): void {
    this.store.delete(key);
  }
}

export function isValidImageUrlOrDataUri(value: string | null | undefined): boolean {
  if (!value) return true;
  if (value.startsWith('/src/assets/images/') || value.startsWith('/uploads/')) {
    return !value.includes('..') && /\.(jpg|jpeg|png|webp)$/i.test(value);
  }
  const match = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(value);
  if (match) {
    return value.length <= 2 * 1024 * 1024;
  }
  return false;
}
