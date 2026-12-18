// Маршруты сотрудников. Роли:
//   customer — покупатель (обычный пользователь)
//   manager  — менеджер: видит заказы и обращения, меняет статус заказа
//   admin    — администратор: всё, что менеджер, а также пользователи, их роли и товары
import { HttpError } from '../http/errors.js';
import { requireRole } from '../http/middleware.js';
import { publicUser } from '../services/auth.js';
import { STATUSES } from '../services/orders.js';
import { cleanProduct } from '../services/products.js';
import { bodyOf, idParam } from './util.js';

const ROLES = ['customer', 'manager', 'admin'];

export function staffRoutes(router, { repo }) {
  const staff = requireRole('manager', 'admin');
  const admin = requireRole('admin');

  router.get('/api/staff/orders', staff, async ctx => ctx.ok(await repo.orders()));

  router.patch('/api/staff/orders/:id', staff, async ctx => {
    const status = bodyOf(ctx).status;
    if (!STATUSES.includes(status)) throw new HttpError(422, 'Неизвестный статус', { status: 'Допустимо: ' + STATUSES.join(', ') });
    const order = await repo.setOrderStatus(idParam(ctx), status);
    if (!order) throw new HttpError(404, 'Заказ не найден');
    ctx.ok(order);
  });

  router.get('/api/staff/messages', staff, async ctx => ctx.ok(await repo.messages()));

  router.get('/api/admin/users', admin, async ctx => ctx.ok((await repo.users()).map(u => ({ ...publicUser(u), createdAt: u.createdAt }))));

  router.patch('/api/admin/users/:id', admin, async ctx => {
    const id = idParam(ctx);
    const role = bodyOf(ctx).role;
    if (!ROLES.includes(role)) throw new HttpError(422, 'Неизвестная роль', { role: 'Допустимо: ' + ROLES.join(', ') });
    if (id === ctx.user.id && role !== 'admin') throw new HttpError(422, 'Нельзя снять роль администратора с самого себя', { role: 'Это сделает другой администратор' });
    const user = await repo.updateUser(id, { role });
    if (!user) throw new HttpError(404, 'Пользователь не найден');
    ctx.ok(publicUser(user));
  });

  router.post('/api/admin/products', admin, async ctx => {
    ctx.created(await repo.createProduct(cleanProduct(bodyOf(ctx), await repo.categories())));
  });

  router.patch('/api/admin/products/:id', admin, async ctx => {
    const patch = cleanProduct(bodyOf(ctx), await repo.categories(), true);
    const product = await repo.updateProduct(idParam(ctx), patch);
    if (!product) throw new HttpError(404, 'Товар не найден');
    ctx.ok(product);
  });

  router.delete('/api/admin/products/:id', admin, async ctx => {
    if (!(await repo.deleteProduct(idParam(ctx)))) throw new HttpError(404, 'Товар не найден');
    ctx.noContent();
  });
}
