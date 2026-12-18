// Расчёт заказа. Цены берутся из каталога на сервере, а не из запроса: клиент присылает только «что и сколько».
import { HttpError } from '../http/errors.js';

const bad = msg => new HttpError(422, 'В заказе есть недоступный товар', { items: msg });

export function priceItems(items, byId, { maxQty }) {
  return items.map(item => {
    if (!item || typeof item !== 'object') throw bad('Некорректная позиция заказа');
    const { productId, sizeIndex, qty, flavor } = item;
    if (![productId, sizeIndex, qty].every(Number.isInteger)) throw bad('Некорректная позиция заказа');
    const p = byId[productId];
    if (!p) throw bad(`Товар ${productId} не найден`);
    const size = p.sizes[sizeIndex];
    if (!size) throw bad(`У товара «${p.name}» нет такого объёма`);
    if (!p.flavors.includes(flavor)) throw bad(`У товара «${p.name}» нет такого вкуса`);
    if (qty < 1 || qty > maxQty) throw bad(`Количество должно быть от 1 до ${maxQty}`);
    return { productId, name: p.name, flavor, size: size.label, price: size.price, qty };
  });
}

export function calcTotals(lines, { method, percent }, { courierPrice, freeFrom }) {
  const subtotal = lines.reduce((sum, l) => sum + l.price * l.qty, 0);
  const shipping = method === 'courier' && subtotal && subtotal < freeFrom ? courierPrice : 0;
  const discount = percent ? Math.round(subtotal * percent / 100) : 0;
  return { subtotal, shipping, discount, total: subtotal + shipping - discount };
}
