// Быстрая проверка, что развёрнутый сайт работает: что должно быть видно после «docker compose up».
//   node tools/smoke.mjs [адрес]        (по умолчанию http://localhost:3000)
const BASE = (process.argv[2] || 'http://localhost:3000').replace(/\/$/, '');
let failed = 0;
const step = async (name, fn) => {
  try { const note = await fn(); console.log(`✓ ${name}${note ? ': ' + note : ''}`); }
  catch (e) { failed++; console.log(`✗ ${name}: ${e.message}`); }
};
const json = async (path, opts) => { const r = await fetch(BASE + path, opts); const body = await r.json().catch(() => null); return { r, body }; };
const must = (cond, msg) => { if (!cond) throw new Error(msg); };

await step('сервер отвечает', async () => { const { r, body } = await json('/api/health'); must(r.ok && body.status === 'ok', 'нет ответа ok'); return `хранилище ${body.storage}`; });
await step('главная страница', async () => { const r = await fetch(BASE + '/'); const t = await r.text(); must(r.ok && /<h1>/.test(t) && /Athlos/.test(t), 'страница не открылась'); });
await step('каталог из базы', async () => { const { body } = await json('/api/products'); must(Array.isArray(body) && body.length === 12, `товаров ${body?.length}, ожидалось 12`); return `${body.length} товаров`; });
await step('несуществующая страница даёт 404', async () => { must((await fetch(BASE + '/nope')).status === 404, 'код не 404'); });
let token;
await step('вход администратора', async () => {
  const { r, body } = await json('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'admin@athlos.shop', password: process.env.ADMIN_PASSWORD || 'Admin2026!' }) });
  must(r.ok && body.token, 'вход не удался (пароль мог быть изменён: задайте ADMIN_PASSWORD)'); token = body.token;
});
await step('оформление заказа и его появление у менеджера', async () => {
  const order = { customer: { fullname: 'Проверка Сайта', phone: '+7 900 000-00-00', email: '' }, delivery: { method: 'point', pointId: 1 }, payment: 'При получении', items: [{ productId: 5, flavor: 'Без вкуса', sizeIndex: 0, qty: 1 }] };
  const created = await json('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(order) });
  must(created.r.status === 201 && created.body.total === 1290, `заказ не создан (${created.r.status})`);
  const list = await json('/api/staff/orders', { headers: { Authorization: 'Bearer ' + token } });
  must(list.body.some(o => o.id === created.body.id), 'заказ не найден в списке сотрудника');
  return `заказ № ${created.body.number}`;
});
console.log(failed ? `\nНе прошло проверок: ${failed}` : '\nВсё работает.');
process.exit(failed ? 1 : 0);
