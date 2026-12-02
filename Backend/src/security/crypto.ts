import { createHash, randomBytes } from 'node:crypto';
import argon2 from 'argon2';
import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import { AppError } from '../errors/app-error.js';
import type { Identity } from './repository.js';

export const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');
export const randomToken = () => randomBytes(32).toString('base64url');
export const hashPassword = (password: string) => argon2.hash(password, {
  type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1,
});
export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    if (hash.startsWith('$argon2id$')) return await argon2.verify(hash, password);
    if (/^\$2[aby]\$/.test(hash)) return await bcrypt.compare(password, hash);
    return false;
  } catch { return false; }
}

export class AccessTokens {
  private readonly key: Uint8Array;
  constructor(secret: string, readonly ttl: number, readonly now: () => Date = () => new Date()) {
    if (Buffer.byteLength(secret) < 32) throw new Error('JWT_SECRET requiere al menos 32 bytes');
    this.key = new TextEncoder().encode(secret);
  }
  async sign(identity: Identity) {
    const issued = Math.floor(this.now().getTime() / 1000);
    return new SignJWT({ sid: identity.sessionId }).setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setSubject(String(identity.userId)).setIssuer('water7').setAudience('water7-api')
      .setIssuedAt(issued).setExpirationTime(issued + this.ttl).sign(this.key);
  }
  async verify(token: string): Promise<Identity> {
    try {
      const { payload, protectedHeader } = await jwtVerify(token, this.key, {
        algorithms: ['HS256'], issuer: 'water7', audience: 'water7-api',
        currentDate: this.now(), requiredClaims: ['sub', 'sid', 'exp', 'iat'],
      });
      if (protectedHeader.typ !== 'JWT' || !/^[1-9]\d*$/.test(payload.sub ?? '') ||
          !Number.isSafeInteger(Number(payload.sub)) || typeof payload.sid !== 'string' ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(payload.sid)) throw new Error();
      return { userId: Number(payload.sub), sessionId: payload.sid };
    } catch { throw new AppError('UNAUTHORIZED', 'Sesión no válida o vencida'); }
  }
}
