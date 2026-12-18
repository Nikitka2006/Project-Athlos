// Заказы и обращения покупателей
import { requireAuth } from '../http/middleware.js';
import { createOrder } from '../services/orders.js';
import { assertValid, email, fullName, message, required } from '../validation.js';
import { bodyOf } from './util.js';

export function orderRoutes(router, { repo, config }) {
  // Заказ можно оформить и гостем, и вошедшим покупателем (тогда он попадёт в личный кабинет)
  router.post('/api/orders', async ctx => {
    ctx.created(await createOrder({ repo, config, user: ctx.user, body: bodyOf(ctx) }));
  });

  router.get('/api/orders', requireAuth, async ctx => ctx.ok(await repo.ordersByUser(ctx.user.id)));

  router.post('/api/messages', async ctx => {
    const b = bodyOf(ctx);
    assertValid(b, { fullname: [required(), fullName(0)], email: [required(), email], msg: [required(), message] });
    await repo.createMessage({ fullname: b.fullname.trim(), email: b.email.trim(), msg: b.msg.trim() });
    ctx.created({ ok: true });
  });
}
