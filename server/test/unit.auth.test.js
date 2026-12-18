// Модульные тесты паролей и токенов (server/src/services/auth.js)
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { hashPassword, publicUser, signToken, verifyPassword, verifyToken } from '../src/services/auth.js';

describe('NFR_SC2: пароли', () => {
  it('хэш не содержит пароль, у одного пароля хэши разные (соль)', async () => {
    const a = await hashPassword('Passw0rd1');
    const b = await hashPassword('Passw0rd1');
    assert.ok(a.startsWith('scrypt$') && !a.includes('Passw0rd1'));
    assert.notEqual(a, b);
  });
  it('верный пароль проходит, неверный нет', async () => {
    const h = await hashPassword('Passw0rd1');
    assert.equal(await verifyPassword('Passw0rd1', h), true);
    assert.equal(await verifyPassword('passw0rd1', h), false);
    assert.equal(await verifyPassword('', h), false);
  });
  it('испорченное хранимое значение не приводит к ошибке: проверка просто не проходит', async () => {
    for (const bad of ['', 'plain', 'scrypt$zz$zz', 'scrypt$$', 'md5$aa$bb', null, undefined]) {
      assert.equal(await verifyPassword('Passw0rd1', bad), false, String(bad));
    }
  });
  it('в публичных данных пользователя нет хэша', () => {
    const u = publicUser({ id: 1, fullname: 'А Б', email: 'a@b.ru', phone: '1', role: 'customer', passwordHash: 'scrypt$x$y' });
    assert.deepEqual(Object.keys(u).sort(), ['email', 'fullname', 'id', 'phone', 'role']);
  });
});

describe('NFR_SC2: токены', () => {
  it('подписанный токен читается', () => {
    const t = signToken({ sub: 7 }, 'secret', 60);
    assert.equal(verifyToken(t, 'secret').sub, 7);
  });
  it('чужой секрет, просроченный, изменённый и пустые токены отклоняются', () => {
    const t = signToken({ sub: 7 }, 'secret', 60);
    assert.equal(verifyToken(t, 'other'), null);
    assert.equal(verifyToken(signToken({ sub: 7 }, 'secret', -1), 'secret'), null);
    const [body, sig] = t.split('.');
    const forged = Buffer.from(JSON.stringify({ sub: 1, exp: 9999999999 })).toString('base64url');
    assert.equal(verifyToken(`${forged}.${sig}`, 'secret'), null);
    assert.equal(verifyToken(`${body}.${sig}x`, 'secret'), null);
    for (const bad of ['', '.', 'a.b', 'a.b.c', undefined, null]) assert.equal(verifyToken(bad, 'secret'), null, String(bad));
  });
});
