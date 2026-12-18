// Проверка данных товара для панели администратора
import { HttpError } from '../http/errors.js';

const int = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const text = (v, min, max) => typeof v === 'string' && v.trim().length >= min && v.trim().length <= max;

// partial = true: для PATCH, проверяются только присланные поля
export function cleanProduct(body, categories, partial = false) {
  const f = {};
  const out = {};
  const has = k => body[k] !== undefined;
  const need = k => !partial || has(k);

  if (need('name')) { if (text(body.name, 2, 120)) out.name = body.name.trim(); else f.name = 'От 2 до 120 символов'; }
  if (need('brand')) { if (text(body.brand, 2, 60)) out.brand = body.brand.trim(); else f.brand = 'От 2 до 60 символов'; }
  if (need('category')) { if (categories.some(c => c.slug === body.category)) out.category = body.category; else f.category = 'Неизвестная категория'; }
  if (need('sizes')) {
    const ok = Array.isArray(body.sizes) && body.sizes.length >= 1 && body.sizes.length <= 6
      && body.sizes.every(s => s && text(s.label, 1, 30) && int(s.price, 1, 1000000));
    if (ok) out.sizes = body.sizes.map(s => ({ label: s.label.trim(), price: s.price })); else f.sizes = 'Нужен хотя бы один объём: { label, price } с целой ценой';
  }
  if (need('flavors')) {
    const ok = Array.isArray(body.flavors) && body.flavors.length >= 1 && body.flavors.length <= 20 && body.flavors.every(x => text(x, 1, 40));
    if (ok) out.flavors = body.flavors.map(x => x.trim()); else f.flavors = 'Нужен хотя бы один вкус';
  }
  if (need('discountPercent') && (has('discountPercent') || !partial)) {
    const v = body.discountPercent ?? 0;
    if (int(v, 0, 90)) out.discountPercent = v; else f.discountPercent = 'Целое число от 0 до 90';
  }
  if (has('rating')) { if (typeof body.rating === 'number' && body.rating >= 0 && body.rating <= 5) out.rating = body.rating; else f.rating = 'Число от 0 до 5'; }
  else if (!partial) out.rating = 0;
  if (has('reviewsCount')) { if (int(body.reviewsCount, 0, 1000000)) out.reviewsCount = body.reviewsCount; else f.reviewsCount = 'Целое неотрицательное число'; }
  else if (!partial) out.reviewsCount = 0;
  if (has('tag')) { if (typeof body.tag === 'string' && body.tag.length <= 20) out.tag = body.tag.trim(); else f.tag = 'Не длиннее 20 символов'; }
  else if (!partial) out.tag = '';

  if (Object.keys(f).length) throw new HttpError(422, 'Проверьте данные товара', f);
  if (partial && !Object.keys(out).length) throw new HttpError(422, 'Нет полей для изменения');
  return out;
}
