import { randomBytes, scrypt as _scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
const scrypt = promisify(_scrypt) as (p: string, s: Buffer, n: number) => Promise<Buffer>;
export async function hashPassword(pw: string) { const salt = randomBytes(16); const h = await scrypt(pw, salt, 64); return `scrypt$${salt.toString('base64')}$${h.toString('base64')}` }
export async function verifyPassword(pw: string, stored: string) {
  const [alg, s, h] = stored.split('$'); if (alg !== 'scrypt') return false;
  const want = Buffer.from(h, 'base64'); const got = await scrypt(pw, Buffer.from(s, 'base64'), want.length);
  return timingSafeEqual(want, got);
}
