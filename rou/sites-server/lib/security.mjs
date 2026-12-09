import { randomBytes, randomInt, createHash, scrypt, timingSafeEqual } from 'node:crypto';

export const digest = value => createHash('sha256').update(value).digest('hex');
export const token = () => randomBytes(32).toString('hex');
export const code = () => String(randomInt(0, 1_000_000)).padStart(6, '0');
export function emailAddress(value) {
  const email = String(value || '').trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address.');
  return email;
}
export function playerName(value) {
  const name = String(value || '').normalize('NFC').trim();
  if (!/^[\p{L}\p{M}\p{N} ._'’-]{3,24}$/u.test(name) || !/[\p{L}\p{N}]/u.test(name)) throw new Error('Use 3–24 characters: letters, numbers, spaces, apostrophes, dots, hyphens or underscores.');
  return name;
}
export function checkPassword(value) {
  if (typeof value !== 'string' || value.length < 12 || value.length > 128) throw new Error('Use a password of 12–128 characters.');
  return value;
}
const derive = (password, salt) => new Promise((resolve, reject) => scrypt(password, salt, 32,
  { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (error, result) => error ? reject(error) : resolve(result)));
export async function passwordHash(password) {
  checkPassword(password);
  const salt = randomBytes(16).toString('hex');
  return `scrypt-v1:${salt}:${(await derive(password, salt)).toString('hex')}`;
}
export async function passwordMatches(password, stored) {
  if (typeof password !== 'string' || password.length > 128) return false;
  const [version, salt, hash] = String(stored).split(':');
  if (version !== 'scrypt-v1' || !salt || !/^[a-f0-9]{64}$/.test(hash || '')) return false;
  return timingSafeEqual(await derive(password, salt), Buffer.from(hash, 'hex'));
}

export function sameOrigin(request, frontendOrigin) {
  if ((request.headers.get('origin') !== new URL(request.url).origin && request.headers.get('origin') !== frontendOrigin) ||
      request.headers.get('x-atelier-request') !== '1' ||
      !request.headers.get('content-type')?.startsWith('application/json')) {
    throw Object.assign(new Error('Reload this page before trying again.'), { status: 403 });
  }
}
