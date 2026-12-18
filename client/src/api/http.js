// Настоящий API (pr7): запросы к серверу по HTTP. Те же функции, что в stub.js.
// Токен входа хранится в localStorage и отправляется в заголовке Authorization.
import { ApiError } from './errors.js';

const BASE = __API_URL__;
const TOKEN_KEY = 'athlos:token';
const token = () => { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } };
const setToken = t => { try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch { /* ничего */ } };

function toQuery(params = {}) {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '' || value === false) continue;
    if (Array.isArray(value)) value.forEach(v => sp.append(key, v));
    else sp.append(key, value === true ? '1' : value);
  }
  const s = sp.toString();
  return s ? '?' + s : '';
}

// Одинаковые запросы за каталогом (категории, товары, пункты) выполняются один раз: страницы часто просят одно и то же.
// Данные хранятся 30 секунд; запрос, который уже летит, повторно не отправляется.
const cache = new Map();
function cachedGet(path, query) {
  const key = path + toQuery(query);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 30000) return hit.promise;
  const promise = request('GET', path, { query });
  cache.set(key, { at: Date.now(), promise });
  promise.catch(() => cache.delete(key)); // ошибку не запоминаем
  return promise;
}

async function request(method, path, { body, query } = {}) {
  let res;
  try {
    res = await fetch(BASE + path + toQuery(query), {
      method,
      headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(token() ? { Authorization: 'Bearer ' + token() } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
  } catch {
    throw new ApiError(0, 'Нет связи с сервером. Проверьте подключение и попробуйте ещё раз.');
  }
  if (res.status === 204) return null;
  let data = null;
  try { data = await res.json(); } catch { /* пустой или не JSON */ }
  if (!res.ok) {
    if (res.status === 401 && token() && path !== '/auth/login') { setToken(null); throw new ApiError(401, 'Сессия истекла. Войдите снова.'); }
    throw new ApiError(res.status, data?.error || 'Ошибка сервера (' + res.status + ')', data?.fields);
  }
  return data;
}

/* ---- каталог ---- */
export const getCategories = () => cachedGet('/categories');
// sort=pop сервер применяет сам, поэтому «по популярности» и «без сортировки» — один и тот же запрос
export const getProducts = ({ category, q, brand, min, max, sort, sale } = {}) => cachedGet('/products', { category, q, brand, min, max, sort: sort === 'pop' ? '' : sort, sale });
export const getProduct = id => cachedGet(`/products/${encodeURIComponent(id)}`);
export const getPoints = () => cachedGet('/points');
export const checkPromo = code => request('POST', '/promo/check', { body: { code } });

/* ---- пользователи ---- */
export async function register(data) {
  const { user, token: t } = await request('POST', '/auth/register', { body: data });
  setToken(t);
  return user;
}
export async function login(data) {
  const { user, token: t } = await request('POST', '/auth/login', { body: data });
  setToken(t);
  return user;
}
export const logout = async () => { setToken(null); };
export async function me() {
  if (!token()) return null;
  try { return (await request('GET', '/auth/me')).user; }
  catch (err) { if (err.status === 401 || err.status === 0) { if (err.status === 401) setToken(null); return null; } throw err; }
}
export const updateProfile = async data => (await request('PATCH', '/auth/me', { body: data })).user;

/* ---- заказы и сообщения ---- */
export const createOrder = data => request('POST', '/orders', { body: data });
export const getMyOrders = () => request('GET', '/orders');
export const sendMessage = data => request('POST', '/messages', { body: data });

/* ---- сотрудники ---- */
export const staffOrders = () => request('GET', '/staff/orders');
export const setOrderStatus = (id, status) => request('PATCH', `/staff/orders/${id}`, { body: { status } });
export const staffMessages = () => request('GET', '/staff/messages');
export const adminUsers = () => request('GET', '/admin/users');
export const setUserRole = (id, role) => request('PATCH', `/admin/users/${id}`, { body: { role } });
