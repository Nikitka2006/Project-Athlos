// Заглушка API (pr6): «сервер» живёт в браузере. Данные каталога берутся из data/catalog.json,
// пользователи, заказы и сообщения хранятся в localStorage.
// Функции возвращают промисы и ведут себя так же, как настоящий API, поэтому позже заменяются без правки компонентов.
import catalog from '../../../data/catalog.json';
import { ApiError } from './errors.js';
import { calcTotals, MAX_QTY } from '../lib/pricing.js';

const delay = (value, ms = 60) => new Promise(resolve => setTimeout(() => resolve(structuredClone(value)), ms));
const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));

const sorters = {
  pop: (a, b) => b.reviewsCount - a.reviewsCount,
  asc: (a, b) => a.sizes[0].price - b.sizes[0].price,
  desc: (a, b) => b.sizes[0].price - a.sizes[0].price,
  rate: (a, b) => b.rating - a.rating
};

/* ---- каталог ---- */
export const getCategories = () => delay(catalog.categories);

export function getProducts({ category, q, brand = [], min, max, sort = 'pop', sale } = {}) {
  const text = (q || '').toLowerCase().trim();
  // пустое поле — нет границы, 0 — настоящая граница
  const bound = v => (v === '' || v == null || Number.isNaN(Number(v)) ? undefined : Number(v));
  const lo = bound(min) ?? 0, hi = bound(max) ?? Infinity;
  const titles = Object.fromEntries(catalog.categories.map(c => [c.slug, c.title]));
  const list = catalog.products
    .filter(p => (!category || p.category === category)
      && (!sale || p.discountPercent > 0)
      && (!brand.length || brand.includes(p.brand))
      && p.sizes[0].price >= lo && p.sizes[0].price <= hi
      && (!text || (p.name + ' ' + p.brand + ' ' + titles[p.category]).toLowerCase().includes(text)))
    .sort(sorters[sort] || sorters.pop);
  return delay(list);
}

export function getProduct(id) {
  const p = catalog.products.find(x => x.id === Number(id));
  return p ? delay(p) : Promise.reject(new ApiError(404, 'Товар не найден'));
}

export const getPoints = () => delay(catalog.points);

export function checkPromo(code) {
  const found = catalog.promoCodes.find(c => c.code === String(code || '').trim().toUpperCase());
  return delay(found ? { valid: true, percent: found.percent } : { valid: false, percent: 0 });
}

/* ---- пользователи (демо: пароль хранится как хэш в браузере; в реальном проекте этим занимается сервер) ---- */
async function hash(text) {
  try {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('athlos:' + text));
    return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
  } catch { return btoa(unescape(encodeURIComponent(text))); }
}
const publicUser = u => ({ id: u.id, fullname: u.fullname, email: u.email, phone: u.phone, role: 'customer' });
const sessionUser = () => read('athlos:users', []).find(u => u.email === localStorage.getItem('athlos:session')) || null;

export async function register({ fullname, email, phone, password }) {
  const users = read('athlos:users', []);
  email = email.trim().toLowerCase();
  if (users.some(u => u.email === email)) throw new ApiError(409, 'Этот email уже зарегистрирован', { email: 'Этот email уже зарегистрирован' });
  const user = { id: Date.now(), fullname: fullname.trim(), email, phone: phone.trim(), hash: await hash(password) };
  write('athlos:users', [...users, user]);
  localStorage.setItem('athlos:session', email);
  return delay(publicUser(user));
}

export async function login({ email, password }) {
  const user = read('athlos:users', []).find(u => u.email === email.trim().toLowerCase());
  if (!user || user.hash !== await hash(password)) throw new ApiError(401, 'Неверный email или пароль');
  localStorage.setItem('athlos:session', user.email);
  return delay(publicUser(user));
}

export const logout = () => { localStorage.removeItem('athlos:session'); return delay(null, 0); };
export const me = () => { const u = sessionUser(); return delay(u ? publicUser(u) : null, 0); };

export function updateProfile({ fullname, phone }) {
  const current = sessionUser();
  if (!current) return Promise.reject(new ApiError(401, 'Нужно войти в аккаунт'));
  const users = read('athlos:users', []).map(u => (u.id === current.id ? { ...u, fullname: fullname.trim(), phone: phone.trim() } : u));
  write('athlos:users', users);
  return delay(publicUser(users.find(u => u.id === current.id)));
}

/* ---- заказы и сообщения ---- */
export async function createOrder({ customer, delivery, payment, promo, items }) {
  if (!items?.length) throw new ApiError(422, 'Корзина пуста');
  const byId = Object.fromEntries(catalog.products.map(p => [p.id, p]));
  for (const i of items) {
    const p = byId[i.productId];
    if (!p || !p.sizes[i.sizeIndex] || !p.flavors.includes(i.flavor) || !(i.qty >= 1 && i.qty <= MAX_QTY)) throw new ApiError(422, 'В заказе есть недоступный товар');
  }
  const percent = promo ? (catalog.promoCodes.find(c => c.code === promo.trim().toUpperCase())?.percent || 0) : 0;
  const totals = calcTotals(items, byId, { delivery: delivery.method, percent });
  const point = delivery.method === 'point' ? catalog.points.find(p => p.id === Number(delivery.pointId)) : null;
  if (delivery.method === 'point' && !point) throw new ApiError(422, 'Выберите пункт выдачи', { delivery: 'Выберите пункт выдачи' });
  const orders = read('athlos:orders', []);
  const user = sessionUser();
  const order = {
    id: orders.length + 1,
    number: 100001 + orders.length,
    status: 'new',
    userEmail: user ? user.email : null,
    customer,
    deliveryText: point ? `${point.name}, ${point.city}, ${point.address}` : delivery.address,
    payment,
    ...totals,
    items: items.map(i => ({ productId: i.productId, name: byId[i.productId].name, flavor: i.flavor, size: byId[i.productId].sizes[i.sizeIndex].label, price: byId[i.productId].sizes[i.sizeIndex].price, qty: i.qty })),
    createdAt: new Date().toISOString()
  };
  write('athlos:orders', [...orders, order]);
  return delay(order);
}

export function getMyOrders() {
  const user = sessionUser();
  return delay(user ? read('athlos:orders', []).filter(o => o.userEmail === user.email).reverse() : []);
}

export function sendMessage({ fullname, email, msg }) {
  write('athlos:messages', [...read('athlos:messages', []), { fullname, email, msg, createdAt: new Date().toISOString() }]);
  return delay({ ok: true });
}
