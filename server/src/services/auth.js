// Пароли и токены. Только встроенный модуль crypto.
import { createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);

// Пароль хранится не в открытом виде, а как «соль + результат медленной хэш-функции scrypt»
export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`;
}

export async function verifyPassword(password, stored) {
  const [alg, saltHex, keyHex] = String(stored || '').split('$');
  // хранимое значение должно быть именно таким, каким его делает hashPassword: соль 16 байт и ключ 64 байта.
  // Иначе (повреждённая запись, пустой ключ) пароль не принимается ни при каких условиях.
  if (alg !== 'scrypt' || !/^[0-9a-f]{32}$/.test(saltHex || '') || !/^[0-9a-f]{128}$/.test(keyHex || '')) return false;
  const expected = Buffer.from(keyHex, 'hex');
  const key = await scryptAsync(password, Buffer.from(saltHex, 'hex'), expected.length);
  return key.length === expected.length && timingSafeEqual(key, expected);
}

// Токен: base64url(данные).подпись. Подделать его без секрета нельзя, а срок действия зашит внутрь.
const sign = (body, secret) => createHmac('sha256', secret).update(body).digest('base64url');

export function signToken(payload, secret, ttlSec) {
  const body = Buffer.from(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSec })).toString('base64url');
  return `${body}.${sign(body, secret)}`;
}

export function verifyToken(token, secret) {
  const [body, sig] = String(token).split('.');
  if (!body || !sig) return null;
  const expected = Buffer.from(sign(body, secret));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    return payload.exp > Date.now() / 1000 ? payload : null;
  } catch { return null; }
}

// Что можно отдавать клиенту о пользователе (без хэша пароля)
export const publicUser = u => ({ id: u.id, fullname: u.fullname, email: u.email, phone: u.phone, role: u.role });
