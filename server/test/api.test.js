import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { buyer, loginAs, orderBody, startServer } from './helpers.js';
import { signToken } from '../src/services/auth.js';

let s, api;
before(async () => { s = await startServer(); api = s.api; });
after(() => s.close());

describe('ФТ-2.1, ФТ-2.2, ФТ-2.3, ФТ-5.1: каталог, пункты выдачи, промокоды', () => {
  it('health и категории', async () => {
    assert.deepEqual((await api('GET', '/api/health')).data, { status: 'ok', storage: s.repo.kind });
    const r = await api('GET', '/api/categories');
    assert.equal(r.status, 200);
    assert.deepEqual(r.data.map(c => c.slug), ['protein', 'creatine', 'amino', 'vitamins']);
    assert.ok(r.data[0].about.usage);
  });

  it('список товаров и фильтры', async () => {
    const all = (await api('GET', '/api/products')).data;
    assert.equal(all.length, 12);
    assert.ok(all[0].reviewsCount >= all[1].reviewsCount, 'по умолчанию — по популярности');
    const ids = async q => (await api('GET', '/api/products?' + q)).data.map(p => p.id);
    assert.equal((await ids('category=creatine')).length, 2);
    assert.equal((await ids('brand=Hermes')).length, 2);
    assert.equal((await ids('brand=Hermes,Titan')).length, 4);
    assert.equal((await ids('brand=Hermes&brand=Titan')).length, 4);
    assert.deepEqual(await ids('q=whey'), [1]);
    assert.equal((await ids('sale=1')).length, 3);
    assert.equal((await ids('max=1300')).length, 4);
    assert.equal((await ids('min=3000')).length, 2);
    const asc = (await api('GET', '/api/products?sort=asc')).data.map(p => p.sizes[0].price);
    assert.deepEqual(asc, [...asc].sort((a, b) => a - b));
    assert.deepEqual(await ids('category=nope'), []);
  });

  it('некорректные параметры -> 422', async () => {
    const a = await api('GET', '/api/products?min=abc');
    assert.equal(a.status, 422);
    assert.ok(a.data.fields.min);
    assert.equal((await api('GET', '/api/products?sort=hack')).status, 422);
  });

  it('товар по id, 404 для чужих значений', async () => {
    const r = await api('GET', '/api/products/1');
    assert.equal(r.data.name, 'Olympus Whey Isolate');
    assert.equal((await api('GET', '/api/products/999')).status, 404);
    assert.equal((await api('GET', '/api/products/abc')).status, 404);
    assert.equal((await api('GET', '/api/products/1;drop')).status, 404);
  });

  it('пункты выдачи и промокоды', async () => {
    assert.equal((await api('GET', '/api/points')).data.length, 10);
    assert.deepEqual((await api('POST', '/api/promo/check', { body: { code: ' athlos10 ' } })).data, { valid: true, percent: 10 });
    assert.deepEqual((await api('POST', '/api/promo/check', { body: { code: 'BAD' } })).data, { valid: false, percent: 0 });
    assert.deepEqual((await api('POST', '/api/promo/check', { body: { code: 123 } })).data, { valid: false, percent: 0 });
  });
});

describe('ФТ-1.1, ФТ-1.2, NFR_SC2: регистрация, вход, профиль, токены, ограничение попыток', () => {
  let token;
  it('проверка данных на сервере', async () => {
    const r = await api('POST', '/api/auth/register', { body: { fullname: 'Иван', email: 'abc', phone: '1', password: 'abcdefgh' } });
    assert.equal(r.status, 422);
    assert.deepEqual(Object.keys(r.data.fields).sort(), ['email', 'fullname', 'password', 'phone']);
    assert.equal((await api('POST', '/api/auth/register', { body: {} })).status, 422);
  });

  it('успешная регистрация: роль customer, хэш пароля наружу не отдаётся', async () => {
    const r = await api('POST', '/api/auth/register', { body: buyer });
    assert.equal(r.status, 201);
    assert.equal(r.data.user.role, 'customer');
    assert.ok(r.data.token);
    assert.equal(r.data.user.passwordHash, undefined);
    assert.equal(JSON.stringify(r.data).includes('scrypt'), false);
    token = r.data.token;
  });

  it('повторный email (в другом регистре) -> 409', async () => {
    const r = await api('POST', '/api/auth/register', { body: { ...buyer, email: 'IVAN@mail.ru' } });
    assert.equal(r.status, 409);
    assert.ok(r.data.fields.email);
  });

  it('вход: верные и неверные данные', async () => {
    assert.equal((await api('POST', '/api/auth/login', { body: { email: buyer.email, password: 'wrong-pass1' } })).status, 401);
    assert.equal((await api('POST', '/api/auth/login', { body: { email: 'nobody@mail.ru', password: 'wrong-pass1' } })).status, 401);
    assert.equal((await api('POST', '/api/auth/login', { body: { email: buyer.email } })).status, 422);
    const ok = await api('POST', '/api/auth/login', { body: { email: ' Ivan@Mail.ru ', password: buyer.password } });
    assert.equal(ok.status, 200);
    assert.equal(ok.data.user.email, 'ivan@mail.ru');
  });

  it('/me: с токеном, без токена, с подделанным и просроченным', async () => {
    assert.equal((await api('GET', '/api/auth/me', { token })).data.user.fullname, 'Иван Петров');
    assert.equal((await api('GET', '/api/auth/me')).status, 401);
    assert.equal((await api('GET', '/api/auth/me', { token: token.slice(0, -2) + 'xx' })).status, 401);
    assert.equal((await api('GET', '/api/auth/me', { token: signToken({ sub: 3 }, 'чужой-секрет', 60) })).status, 401);
    assert.equal((await api('GET', '/api/auth/me', { token: signToken({ sub: 3 }, s.config.secret, -10) })).status, 401);
    assert.equal((await api('GET', '/api/auth/me', { token: signToken({ sub: 99999 }, s.config.secret, 60) })).status, 401);
  });

  it('профиль можно изменить, роль через профиль не меняется', async () => {
    const r = await api('PATCH', '/api/auth/me', { token, body: { fullname: 'Иван Сидоров', phone: '8 (900) 111-22-33', role: 'admin' } });
    assert.equal(r.status, 200);
    assert.equal(r.data.user.fullname, 'Иван Сидоров');
    assert.equal(r.data.user.role, 'customer');
    assert.equal((await api('PATCH', '/api/auth/me', { token, body: { fullname: 'А', phone: '1' } })).status, 422);
    assert.equal((await api('PATCH', '/api/auth/me', { body: { fullname: 'Иван Сидоров', phone: '+7 900 000-00-00' } })).status, 401);
  });

  it('перебор пароля блокируется (429)', async () => {
    const server = await startServer({ loginMaxFailures: 3 });
    try {
      for (let i = 0; i < 3; i++) assert.equal((await server.api('POST', '/api/auth/login', { body: { email: 'admin@athlos.shop', password: 'wrong-pass1' } })).status, 401);
      assert.equal((await server.api('POST', '/api/auth/login', { body: { email: 'admin@athlos.shop', password: 'Admin2026!' } })).status, 429);
      // другой аккаунт не заблокирован
      assert.equal((await server.api('POST', '/api/auth/login', { body: { email: 'manager@athlos.shop', password: 'Manager2026!' } })).status, 200);
    } finally { await server.close(); }
  });
});

describe('ФТ-1.4, ФТ-3.2, ФТ-4.1, ФТ-5.1: заказы, сумма считается на сервере', () => {
  it('курьер, сумма от 3 000 ₽: доставка бесплатна', async () => {
    const r = await api('POST', '/api/orders', { body: orderBody({ items: [{ productId: 1, flavor: 'Шоколад', sizeIndex: 0, qty: 2 }] }) });
    assert.equal(r.status, 201);
    assert.equal(r.data.subtotal, 6980);
    assert.equal(r.data.shipping, 0);
    assert.equal(r.data.total, 6980);
    assert.equal(r.data.status, 'new');
    assert.match(String(r.data.number), /^10\d{4}$/);
    assert.equal(r.data.items[0].name, 'Olympus Whey Isolate');
    assert.equal(r.data.userId, null);
  });

  it('курьер, сумма меньше 3 000 ₽: доставка 300 ₽', async () => {
    const r = await api('POST', '/api/orders', { body: orderBody({ items: [{ productId: 5, flavor: 'Без вкуса', sizeIndex: 0, qty: 1 }] }) });
    assert.deepEqual([r.data.subtotal, r.data.shipping, r.data.total], [1290, 300, 1590]);
  });

  it('промокод: скидка 10%; неверный промокод -> 422', async () => {
    const r = await api('POST', '/api/orders', { body: orderBody({ promo: 'athlos10', items: [{ productId: 1, flavor: 'Шоколад', sizeIndex: 1, qty: 1 }] }) });
    assert.deepEqual([r.data.subtotal, r.data.discount, r.data.total, r.data.promo], [6890, 689, 6201, 'ATHLOS10']);
    const bad = await api('POST', '/api/orders', { body: orderBody({ promo: 'FREE' }) });
    assert.equal(bad.status, 422);
    assert.ok(bad.data.fields.promo);
  });

  it('клиент не может подсунуть свою цену', async () => {
    const r = await api('POST', '/api/orders', { body: orderBody({ items: [{ productId: 1, flavor: 'Шоколад', sizeIndex: 0, qty: 1, price: 1 }], total: 1 }) });
    assert.equal(r.data.total, 3490);
  });

  it('самовывоз: нужен существующий пункт, доставка бесплатна', async () => {
    const noPoint = await api('POST', '/api/orders', { body: orderBody({ delivery: { method: 'point' } }) });
    assert.equal(noPoint.status, 422);
    assert.ok(noPoint.data.fields.delivery);
    const r = await api('POST', '/api/orders', { body: orderBody({ delivery: { method: 'point', pointId: 2 }, items: [{ productId: 12, flavor: 'Без вкуса', sizeIndex: 0, qty: 1 }] }) });
    assert.equal(r.status, 201);
    assert.equal(r.data.shipping, 0);
    assert.ok(r.data.deliveryText.includes('Москва'));
  });

  it('недопустимые позиции и данные -> 422', async () => {
    const bad = items => api('POST', '/api/orders', { body: orderBody({ items }) });
    const item = over => ({ productId: 1, flavor: 'Шоколад', sizeIndex: 0, qty: 1, ...over });
    for (const i of [item({ productId: 999 }), item({ sizeIndex: 5 }), item({ flavor: 'Борщ' }), item({ qty: 0 }), item({ qty: 21 }), item({ qty: 1.5 }), item({ qty: '2' }), item({ sizeIndex: -1 })]) {
      assert.equal((await bad([i])).status, 422, JSON.stringify(i));
    }
    assert.equal((await bad([])).status, 422);
    assert.equal((await bad('x')).status, 422);
    assert.equal((await bad([null])).status, 422);
    const r = await api('POST', '/api/orders', { body: orderBody({ customer: { fullname: 'x', phone: '12', email: 'bad' }, delivery: { method: 'courier', address: 'дом' }, payment: 'Биткоином' }) });
    assert.deepEqual(Object.keys(r.data.fields).sort(), ['address', 'email', 'fullname', 'payment', 'phone']);
  });

  it('заказ вошедшего покупателя виден только ему', async () => {
    const t1 = await loginAs(api, buyer.email, buyer.password);
    const mine = await api('POST', '/api/orders', { token: t1, body: orderBody() });
    assert.equal(mine.status, 201);
    assert.ok(mine.data.userId);
    const other = (await api('POST', '/api/auth/register', { body: { fullname: 'Анна Смирнова', email: 'anna@mail.ru', phone: '+7 911 111-11-11', password: 'Passw0rd2' } })).data.token;
    assert.equal((await api('GET', '/api/orders', { token: other })).data.length, 0);
    const list = (await api('GET', '/api/orders', { token: t1 })).data;
    assert.equal(list.length, 1);
    assert.equal(list[0].id, mine.data.id);
    assert.equal((await api('GET', '/api/orders')).status, 401);
  });
});

describe('ФТ-6.1, ФТ-6.3, ФТ-7.1, NFR_SC2: роли и права доступа', () => {
  let customer, manager, admin;
  before(async () => {
    customer = await loginAs(api, buyer.email, buyer.password);
    manager = await loginAs(api, 'manager@athlos.shop', 'Manager2026!');
    admin = await loginAs(api, 'admin@athlos.shop', 'Admin2026!');
  });

  it('покупатель и гость не попадают в служебные маршруты', async () => {
    for (const [m, p] of [['GET', '/api/staff/orders'], ['GET', '/api/staff/messages'], ['GET', '/api/admin/users'], ['POST', '/api/admin/products']]) {
      assert.equal((await api(m, p)).status, 401, 'гость ' + p);
      assert.equal((await api(m, p, { token: customer, body: m === 'POST' ? {} : undefined })).status, 403, 'покупатель ' + p);
    }
  });

  it('менеджер видит заказы и меняет статусы, но не администрирует', async () => {
    const orders = await api('GET', '/api/staff/orders', { token: manager });
    assert.equal(orders.status, 200);
    assert.ok(orders.data.length >= 6);
    const id = orders.data[0].id;
    assert.equal((await api('PATCH', `/api/staff/orders/${id}`, { token: manager, body: { status: 'confirmed' } })).data.status, 'confirmed');
    assert.equal((await api('PATCH', `/api/staff/orders/${id}`, { token: manager, body: { status: 'взорван' } })).status, 422);
    assert.equal((await api('PATCH', '/api/staff/orders/99999', { token: manager, body: { status: 'shipped' } })).status, 404);
    assert.equal((await api('GET', '/api/admin/users', { token: manager })).status, 403);
    assert.equal((await api('DELETE', '/api/admin/products/1', { token: manager })).status, 403);
    // покупатель видит новый статус своего заказа (последний заказ в списке — его)
    const mine = (await api('GET', '/api/orders', { token: customer })).data;
    assert.equal(mine[0].id, id);
    assert.equal(mine[0].status, 'confirmed');
  });

  it('ФТ-4.3, ФТ-7.3, ФТ-7.4: все пять статусов заказа назначаются и видны покупателю', async () => {
    const mine = (await api('GET', '/api/orders', { token: customer })).data[0];
    for (const status of ['new', 'confirmed', 'shipped', 'delivered', 'cancelled']) {
      assert.equal((await api('PATCH', `/api/staff/orders/${mine.id}`, { token: manager, body: { status } })).data.status, status);
      assert.equal((await api('GET', '/api/orders', { token: customer })).data.find(o => o.id === mine.id).status, status);
    }
  });

  it('администратор: список пользователей без хэшей и смена ролей', async () => {
    const users = await api('GET', '/api/admin/users', { token: admin });
    assert.equal(users.status, 200);
    assert.ok(users.data.length >= 4);
    assert.equal(JSON.stringify(users.data).includes('passwordHash'), false);
    const buyerId = users.data.find(u => u.email === buyer.email).id;
    assert.equal((await api('PATCH', `/api/admin/users/${buyerId}`, { token: admin, body: { role: 'manager' } })).data.role, 'manager');
    // права меняются сразу, без повторного входа: роль берётся из базы
    assert.equal((await api('GET', '/api/staff/orders', { token: customer })).status, 200);
    await api('PATCH', `/api/admin/users/${buyerId}`, { token: admin, body: { role: 'customer' } });
    assert.equal((await api('GET', '/api/staff/orders', { token: customer })).status, 403);
    assert.equal((await api('PATCH', `/api/admin/users/${buyerId}`, { token: admin, body: { role: 'root' } })).status, 422);
    assert.equal((await api('PATCH', '/api/admin/users/99999', { token: admin, body: { role: 'manager' } })).status, 404);
    const adminId = users.data.find(u => u.email === 'admin@athlos.shop').id;
    assert.equal((await api('PATCH', `/api/admin/users/${adminId}`, { token: admin, body: { role: 'customer' } })).status, 422);
  });

  it('ФТ-6.1, ФТ-6.4: администратор управляет товарами, в том числе скидкой', async () => {
    const draft = { name: 'Тест Протеин', brand: 'Test', category: 'protein', sizes: [{ label: '1 кг', price: 2500 }], flavors: ['Шоколад'] };
    const bad = await api('POST', '/api/admin/products', { token: admin, body: { ...draft, sizes: [{ label: '1 кг', price: -5 }], category: 'nope' } });
    assert.equal(bad.status, 422);
    assert.deepEqual(Object.keys(bad.data.fields).sort(), ['category', 'sizes']);
    const created = await api('POST', '/api/admin/products', { token: admin, body: draft });
    assert.equal(created.status, 201);
    const id = created.data.id;
    assert.equal(id, 13);
    assert.equal((await api('GET', '/api/products/' + id)).data.brand, 'Test');
    assert.equal((await api('PATCH', '/api/admin/products/' + id, { token: admin, body: { discountPercent: 20 } })).data.discountPercent, 20);
    assert.equal((await api('PATCH', '/api/admin/products/' + id, { token: admin, body: {} })).status, 422);
    assert.equal((await api('PATCH', '/api/admin/products/99999', { token: admin, body: { name: 'Нет такого' } })).status, 404);
    assert.equal((await api('DELETE', '/api/admin/products/' + id, { token: admin })).status, 204);
    assert.equal((await api('GET', '/api/products/' + id)).status, 404);
    assert.equal((await api('DELETE', '/api/admin/products/' + id, { token: admin })).status, 404);
  });
});

describe('обращения', () => {
  it('валидация, сохранение и просмотр менеджером', async () => {
    assert.equal((await api('POST', '/api/messages', { body: { fullname: 'Анна', email: 'anna@mail.ru', msg: 'коротко' } })).status, 422);
    const ok = await api('POST', '/api/messages', { body: { fullname: 'Анна', email: 'anna@mail.ru', msg: 'Есть ли доставка в Казань?' } });
    assert.equal(ok.status, 201);
    const manager = await loginAs(api, 'manager@athlos.shop', 'Manager2026!');
    const list = await api('GET', '/api/staff/messages', { token: manager });
    assert.equal(list.data[0].msg, 'Есть ли доставка в Казань?');
    assert.equal((await api('GET', '/api/staff/messages')).status, 401);
  });
});

describe('устройство HTTP-слоя', () => {
  it('неизвестный маршрут -> 404 в JSON, неверный метод -> 405 с Allow', async () => {
    const nf = await api('GET', '/api/nope');
    assert.equal(nf.status, 404);
    assert.ok(nf.data.error);
    const m = await api('DELETE', '/api/products');
    assert.equal(m.status, 405);
    assert.equal(m.headers.get('allow'), 'GET');
  });

  it('некорректный JSON -> 400, неверный Content-Type -> 415, слишком большое тело -> 413', async () => {
    const raw = (body, type = 'application/json') => fetch(s.url + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': type }, body });
    assert.equal((await raw('{oops')).status, 400);
    assert.equal((await raw('[1,2]')).status, 400);
    assert.equal((await raw('email=a', 'text/plain')).status, 415);
    assert.equal((await raw(JSON.stringify({ email: 'a@b.ru', password: 'x'.repeat(200 * 1024) }))).status, 413);
  });

  it('заголовки безопасности и защита от кэширования API', async () => {
    const r = await api('GET', '/api/health');
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(r.headers.get('cache-control'), 'no-store');
  });

  it('CORS: разрешённый источник получает заголовки, чужой — нет, preflight -> 204', async () => {
    const ok = await api('GET', '/api/health', { headers: { Origin: 'http://localhost:5173' } });
    assert.equal(ok.headers.get('access-control-allow-origin'), 'http://localhost:5173');
    const bad = await api('GET', '/api/health', { headers: { Origin: 'http://evil.example' } });
    assert.equal(bad.headers.get('access-control-allow-origin'), null);
    const pre = await fetch(s.url + '/api/orders', { method: 'OPTIONS', headers: { Origin: 'http://localhost:5173', 'Access-Control-Request-Method': 'POST' } });
    assert.equal(pre.status, 204);
    assert.match(pre.headers.get('access-control-allow-headers'), /Authorization/);
  });

  it('раздача клиента: файлы, главная для адресов без расширения, защита от выхода из папки', async () => {
    const index = await fetch(s.url + '/');
    assert.equal(index.status, 200);
    assert.match(index.headers.get('content-type'), /text\/html/);
    assert.match(await index.text(), /<title>Athlos — спортивное питание/);
    assert.equal((await fetch(s.url + '/app.js')).headers.get('content-type').split(';')[0], 'text/javascript');
    assert.equal((await fetch(s.url + '/catalog')).status, 200, 'адрес страницы приложения');
    assert.equal((await fetch(s.url + '/какой-то/путь')).status, 404, 'неизвестная страница: приложение с кодом 404');
    assert.equal((await fetch(s.url + '/missing.js')).status, 404);
    for (const p of ['/..%2fsecret.txt', '/%2e%2e/secret.txt', '/..%2f..%2f..%2fetc/passwd', '/%00']) {
      const r = await fetch(s.url + p);
      assert.notEqual(r.status, 200, p);
      assert.equal((await r.text()).includes('TOP SECRET'), false, p);
    }
    assert.equal((await fetch(s.url + '/', { method: 'POST' })).status, 405);
  });
});

describe('NFR_R4: сохранность данных', () => {
  it('данные переживают перезапуск сервера', { skip: !!process.env.TEST_DB }, async () => {
    const first = await startServer();
    await first.api('POST', '/api/auth/register', { body: buyer });
    await first.api('POST', '/api/orders', { body: orderBody() });
    first.dir && (await first.repo.close());
    const { createRepo } = await import('../src/repo/index.js');
    const repo = await createRepo(first.config);
    const second = await startServer({ repo, dataFile: first.config.dataFile });
    try {
      assert.ok(await repo.userByEmail(buyer.email));
      assert.equal((await repo.orders()).length, 1);
      const token = (await second.api('POST', '/api/auth/login', { body: { email: buyer.email, password: buyer.password } })).data.token;
      assert.ok(token);
    } finally { await second.close(); await first.close().catch(() => {}); }
  });
});
