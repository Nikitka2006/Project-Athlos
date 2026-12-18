// Регистрация, вход, профиль
import { HttpError } from '../http/errors.js';
import { requireAuth } from '../http/middleware.js';
import { hashPassword, publicUser, signToken, verifyPassword } from '../services/auth.js';
import { assertValid, email, fullName, newPassword, phone, required } from '../validation.js';
import { bodyOf } from './util.js';

export function authRoutes(router, { repo, config }) {
  const issue = user => signToken({ sub: user.id }, config.secret, config.tokenTtlSec);

  // Ограничение числа неудачных входов: защита от перебора паролей
  const failures = new Map();
  const recent = key => {
    const now = Date.now();
    const list = (failures.get(key) || []).filter(t => now - t < config.loginWindowMs);
    if (list.length) failures.set(key, list); else failures.delete(key);
    return list;
  };
  // для несуществующего email тоже тратим время на проверку, чтобы по скорости ответа нельзя было угадать, есть ли такой аккаунт
  const dummyHash = hashPassword('dummy-password-1');

  router.post('/api/auth/register', async ctx => {
    const b = bodyOf(ctx);
    assertValid(b, { fullname: [required(), fullName(1)], email: [required(), email], phone: [required(), phone], password: [required(), newPassword] });
    try {
      const user = await repo.createUser({ fullname: b.fullname.trim(), email: b.email, phone: b.phone.trim(), passwordHash: await hashPassword(b.password) });
      ctx.created({ user: publicUser(user), token: issue(user) });
    } catch (err) {
      if (err.code === 'DUPLICATE_EMAIL') throw new HttpError(409, 'Этот email уже зарегистрирован', { email: 'Этот email уже зарегистрирован' });
      throw err;
    }
  });

  router.post('/api/auth/login', async ctx => {
    const b = bodyOf(ctx);
    assertValid(b, { email: [required(), email], password: [required()] });
    const key = `${ctx.req.socket.remoteAddress}|${b.email.trim().toLowerCase()}`;
    if (recent(key).length >= config.loginMaxFailures) throw new HttpError(429, 'Слишком много попыток входа. Попробуйте позже');
    const user = await repo.userByEmail(b.email);
    const ok = user ? await verifyPassword(b.password, user.passwordHash) : (await verifyPassword(b.password, await dummyHash), false);
    if (!ok) {
      failures.set(key, [...recent(key), Date.now()]);
      throw new HttpError(401, 'Неверный email или пароль');
    }
    failures.delete(key);
    ctx.ok({ user: publicUser(user), token: issue(user) });
  });

  router.get('/api/auth/me', requireAuth, async ctx => ctx.ok({ user: publicUser(ctx.user) }));

  router.patch('/api/auth/me', requireAuth, async ctx => {
    const b = bodyOf(ctx);
    assertValid(b, { fullname: [required(), fullName(1)], phone: [required(), phone] });
    const user = await repo.updateUser(ctx.user.id, { fullname: b.fullname.trim(), phone: b.phone.trim() });
    ctx.ok({ user: publicUser(user) });
  });
}
