// Нагрузочный замер: много «пользователей» работают с сайтом одновременно.
//   node tools/load.mjs [адрес] [число пользователей, по умолчанию 1000]
// Каждый пользователь открывает каталог и карточку товара, а каждый десятый оформляет заказ.
// Сервер нужно запускать на пустых данных (удалите server/data/store.json) и отдельно от этого скрипта.
import http from 'node:http';
import { gunzipSync } from 'node:zlib';

const BASE = new URL(process.argv.find(a => a.startsWith('http')) || 'http://localhost:3000');
const USERS = Number(process.argv.find(a => /^\d+$/.test(a)) || 1000);
const agent = new http.Agent({ keepAlive: true, maxSockets: Infinity });

const lat = { read: [], order: [] };
let errors = 0, created = 0;

function call(method, path, body, token) {
  return new Promise(resolve => {
    const t = performance.now();
    const data = body ? JSON.stringify(body) : null;
    const req = http.request({ agent, hostname: BASE.hostname, port: BASE.port, path, method, headers: { 'Accept-Encoding': 'gzip', ...(data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}) } }, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        let buf = Buffer.concat(chunks);
        if (res.headers['content-encoding'] === 'gzip') buf = gunzipSync(buf); // как браузер: распаковываем ответ
        resolve({ status: res.statusCode, ms: performance.now() - t, body: buf.toString() });
      });
    });
    req.on('error', () => resolve({ status: 0, ms: performance.now() - t, body: '' }));
    req.end(data);
  });
}
const order = i => ({
  customer: { fullname: 'Нагрузка Тестова', phone: '+7 900 000-00-00', email: `load${i}@mail.ru` },
  delivery: { method: 'courier', address: 'Москва, ул. Тверская, 12, кв. 5' },
  payment: 'Картой онлайн', items: [{ productId: 1 + (i % 12), flavor: null, sizeIndex: 0, qty: 1 }]
});

// вкус берётся у того же товара, который заказываем (товары в ответе идут не по номерам)
const flavorOf = Object.fromEntries(JSON.parse((await call('GET', '/api/products')).body).map(p => [p.id, p.flavors[0]]));
const token = JSON.parse((await call('POST', '/api/auth/login', { email: 'admin@athlos.shop', password: 'Admin2026!' })).body).token;
const ordersBefore = JSON.parse((await call('GET', '/api/staff/orders', null, token)).body).length;

const t0 = performance.now();
await Promise.all(Array.from({ length: USERS }, async (_, i) => {
  const pid = 1 + (i % 12);
  const steps = [() => call('GET', '/api/categories'), () => call('GET', '/api/products?sort=pop'), () => call('GET', `/api/products/${pid}`)];
  for (const s of steps) { const r = await s(); lat.read.push(r.ms); if (r.status !== 200) errors++; }
  if (i % 10 === 0) {
    const o = order(i); o.items[0].flavor = flavorOf[o.items[0].productId];
    const r = await call('POST', '/api/orders', o); lat.order.push(r.ms);
    if (r.status === 201) created++; else errors++;
  }
}));
const total = (performance.now() - t0) / 1000;
const ordersAfter = JSON.parse((await call('GET', '/api/staff/orders', null, token)).body).length;

const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const all = [...lat.read, ...lat.order];
console.log(`Пользователей одновременно: ${USERS}. Запросов: ${all.length}. Время: ${total.toFixed(1)} с (${Math.round(all.length / total)} запросов/с).`);
console.log('| Запросы | Количество | Медиана, мс | 95-й перцентиль, мс | 99-й, мс |');
console.log('|---|---|---|---|---|');
for (const [name, a] of [['Чтение (каталог, товар)', lat.read], ['Оформление заказа', lat.order], ['Все', all]]) console.log(`| ${name} | ${a.length} | ${Math.round(pct(a, 0.5))} | ${Math.round(pct(a, 0.95))} | ${Math.round(pct(a, 0.99))} |`);
console.log(`\nОшибок (не 200 и не 201): ${errors}. Заказов принято: ${created}. Заказов в базе прибавилось: ${ordersAfter - ordersBefore}. Потеряно заказов: ${created - (ordersAfter - ordersBefore)}.`);
process.exit(errors || created !== ordersAfter - ordersBefore ? 1 : 0);
