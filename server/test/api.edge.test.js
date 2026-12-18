// Граничные и негативные сценарии API: плохой ввод, гонки запросов, попытки обойти защиту
import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { buyer, orderBody, startServer } from './helpers.js';

let s, api;
before(async () => { s = await startServer(); api = s.api; });
after(() => s.close());

// запрос с произвольным путём «как есть» (fetch и URL нормализуют адрес, поэтому здесь сырой http)
const raw = (path, method = 'GET') => new Promise((resolve, reject) => {
  const req = http.request(s.url + path, { method }, res => {
    let body = '';
    res.on('data', c => { body += c; });
    res.on('end', () => resolve({ status: res.statusCode, body, headers: res.headers }));
  });
  req.on('error', reject);
  req.end();
});
const item = over => ({ productId: 1, flavor: 'Шоколад', sizeIndex: 0, qty: 1, ...over });

describe('ФТ-2.1: границы фильтров', () => {
  it('max=0 даёт пустой список, min=0 ничего не ограничивает', async () => {
    assert.deepEqual((await api('GET', '/api/products?max=0')).data, []);
    assert.equal((await api('GET', '/api/products?min=0')).data.length, 12);
  });
  it('min больше max даёт пустой список', async () => {
    assert.deepEqual((await api('GET', '/api/products?min=5000&max=100')).data, []);
  });
});

describe('ФТ-2.2: опасные строки в поиске', () => {
  it('SQL-подобные, регулярные и подстановочные символы ничего не ломают', async () => {
    for (const q of ["'; DROP TABLE products;--", '(.*', '[a-', '%', '_', '\\', '<script>alert(1)</script>', 'а'.repeat(500)]) {
      const r = await api('GET', '/api/products?q=' + encodeURIComponent(q));
      assert.equal(r.status, 200, q);
      assert.deepEqual(r.data, [], q);
    }
    assert.equal((await api('GET', '/api/products')).data.length, 12, 'каталог на месте');
  });
});

describe('устойчивость разбора адреса', () => {
  it('двойная косая черта в начале пути не обходит маршрутизацию', async () => {
    const r = await raw('//api/health');
    assert.equal(r.status, 200);
    assert.equal(JSON.parse(r.body).status, 'ok');
  });
  it('закодированные символы в адресе: ошибка клиента, а не сервера', async () => {
    assert.equal((await raw('/api/products/1%2F')).status, 404);
    assert.equal((await raw('/api/products/%E0%A4%A')).status, 400);
    assert.equal((await raw('/%')).status, 400);
  });
  it('HEAD к API: 405 с подсказкой Allow', async () => {
    const r = await raw('/api/health', 'HEAD');
    assert.equal(r.status, 405);
    assert.equal(r.headers.allow, 'GET');
  });
});

describe('ФТ-3.2: границы заказа', () => {
  it('50 позиций допустимо, 51 нет', async () => {
    assert.equal((await api('POST', '/api/orders', { body: orderBody({ items: Array.from({ length: 50 }, () => item()) }) })).status, 201);
    assert.equal((await api('POST', '/api/orders', { body: orderBody({ items: Array.from({ length: 51 }, () => item()) }) })).status, 422);
  });
  it('количество 1 и 20 допустимо, 0 и 21 нет', async () => {
    for (const qty of [1, 20]) assert.equal((await api('POST', '/api/orders', { body: orderBody({ items: [item({ qty })] }) })).status, 201, String(qty));
    for (const qty of [0, 21]) assert.equal((await api('POST', '/api/orders', { body: orderBody({ items: [item({ qty })] }) })).status, 422, String(qty));
  });
  it('курьерская доставка без адреса отклоняется, самовывоз адреса не требует', async () => {
    const noAddress = await api('POST', '/api/orders', { body: orderBody({ delivery: { method: 'courier' } }) });
    assert.equal(noAddress.status, 422);
    assert.ok(noAddress.data.fields.address);
    assert.equal((await api('POST', '/api/orders', { body: orderBody({ delivery: { method: 'point', pointId: 1 } }) })).status, 201);
  });
  it('адрес из одних цифр не считается адресом', async () => {
    const r = await api('POST', '/api/orders', { body: orderBody({ delivery: { method: 'courier', address: '12345678' } }) });
    assert.equal(r.status, 422);
  });
  it('20 одновременных заказов получают разные номера', async () => {
    const results = await Promise.all(Array.from({ length: 20 }, () => api('POST', '/api/orders', { body: orderBody() })));
    assert.ok(results.every(r => r.status === 201));
    assert.equal(new Set(results.map(r => r.data.number)).size, 20);
  });
});

describe('NFR_SC2: попытки обойти защиту', () => {
  it('роль из запроса регистрации игнорируется (подмена полей)', async () => {
    const r = await api('POST', '/api/auth/register', { body: { ...buyer, role: 'admin', role_id: 3, isAdmin: true } });
    assert.equal(r.status, 201);
    assert.equal(r.data.user.role, 'customer');
    assert.equal((await api('GET', '/api/staff/orders', { token: r.data.token })).status, 403);
  });
  it('ключ __proto__ в теле не даёт прав', async () => {
    const res = await fetch(s.url + '/api/auth/register', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: '{"fullname":"Пётр Первый","email":"proto@mail.ru","phone":"+7 900 111-11-11","password":"Passw0rd1","__proto__":{"role":"admin"}}'
    });
    assert.equal(res.status, 201);
    assert.equal((await res.json()).user.role, 'customer');
  });
  it('одновременная регистрация одного email: ровно одна успешная', async () => {
    const body = { fullname: 'Гонка Данных', email: 'race@mail.ru', phone: '+7 900 222-22-22', password: 'Passw0rd1' };
    const results = await Promise.all(Array.from({ length: 6 }, () => api('POST', '/api/auth/register', { body })));
    assert.equal(results.filter(r => r.status === 201).length, 1);
    assert.equal(results.filter(r => r.status === 409).length, 5);
  });
  it('в ответах API нет хэшей паролей', async () => {
    const login = await api('POST', '/api/auth/login', { body: { email: 'admin@athlos.shop', password: 'Admin2026!' } });
    const users = await api('GET', '/api/admin/users', { token: login.data.token });
    assert.equal(JSON.stringify([login.data, users.data]).includes('scrypt'), false);
  });
});

describe('NFR_SC3: данные банковских карт не хранятся', () => {
  it('лишние поля с номером карты не попадают в заказ', async () => {
    const r = await api('POST', '/api/orders', { body: { ...orderBody(), card: '4111111111111111', payment: 'Картой онлайн', customer: { ...orderBody().customer, card: '4111111111111111' } } });
    assert.equal(r.status, 201);
    assert.equal(JSON.stringify(r.data).includes('4111'), false);
    const login = await api('POST', '/api/auth/login', { body: { email: 'manager@athlos.shop', password: 'Manager2026!' } });
    const all = await api('GET', '/api/staff/orders', { token: login.data.token });
    assert.equal(JSON.stringify(all.data).includes('4111'), false);
  });
});

describe('NFR_P3: время отклика', () => {
  it('поиск и фильтры: 95-й перцентиль меньше 1 секунды', async () => {
    const queries = ['q=whey', 'category=protein&sort=asc', 'brand=Hermes,Titan&max=2000', 'sale=1', 'q=креатин&sort=rate'];
    const times = [];
    for (let i = 0; i < 100; i++) {
      const t = performance.now();
      const r = await api('GET', '/api/products?' + queries[i % queries.length]);
      times.push(performance.now() - t);
      assert.equal(r.status, 200);
    }
    times.sort((a, b) => a - b);
    const p95 = times[Math.floor(times.length * 0.95) - 1];
    assert.ok(p95 < 1000, `p95 = ${p95.toFixed(1)} мс`);
  });
});
