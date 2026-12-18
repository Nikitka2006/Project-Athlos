// Создание заказа: проверка данных -> расчёт суммы на сервере -> сохранение.
import { HttpError } from '../http/errors.js';
import { address, email, fullName, optional, phone, required, validate } from '../validation.js';
import { calcTotals, priceItems } from './pricing.js';

export const PAYMENTS = ['Картой онлайн', 'При получении'];
export const STATUSES = ['new', 'confirmed', 'shipped', 'delivered', 'cancelled'];
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

export async function createOrder({ repo, config, user, body }) {
  const customer = obj(body.customer);
  const delivery = obj(body.delivery);
  const method = delivery.method;

  const fields = validate(
    { fullname: customer.fullname, phone: customer.phone, email: customer.email, address: delivery.address },
    {
      fullname: [required(), fullName(1)],
      phone: [required(), phone],
      email: [optional(email)],
      address: method === 'courier' ? [required(), address] : []
    }
  );
  if (!['courier', 'point'].includes(method)) fields.delivery = 'Выберите способ получения';
  if (!PAYMENTS.includes(body.payment)) fields.payment = 'Выберите способ оплаты';

  let point = null;
  if (method === 'point') {
    point = await repo.point(Number(delivery.pointId));
    if (!point) fields.delivery = 'Выберите пункт выдачи';
  }

  let percent = 0;
  const code = typeof body.promo === 'string' ? body.promo.trim() : '';
  if (code) {
    const promo = await repo.promo(code);
    if (promo) percent = promo.percent; else fields.promo = 'Такого промокода нет';
  }

  if (!Array.isArray(body.items) || !body.items.length || body.items.length > 50) fields.items = 'Корзина пуста или слишком большая';
  if (Object.keys(fields).length) throw new HttpError(422, 'Проверьте данные заказа', fields);

  const products = await repo.products({});
  const lines = priceItems(body.items, Object.fromEntries(products.map(p => [p.id, p])), config);
  const totals = calcTotals(lines, { method, percent }, config);

  return repo.createOrder({
    userId: user ? user.id : null,
    customer: { fullname: customer.fullname.trim(), phone: customer.phone.trim(), email: typeof customer.email === 'string' ? customer.email.trim() : '' },
    deliveryMethod: method,
    deliveryText: point ? `${point.name}, ${point.city}, ${point.address}` : delivery.address.trim(),
    pointId: point ? point.id : null,
    payment: body.payment,
    promo: percent ? code.toUpperCase() : '',
    ...totals,
    items: lines
  });
}
