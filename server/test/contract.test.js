// Контрактные тесты: правила проверки в браузере и на сервере написаны отдельно и должны давать одинаковый ответ.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as client from '../../client/src/lib/validation.js';
import { calcTotals as clientTotals } from '../../client/src/lib/pricing.js';
import { readFileSync } from 'node:fs';
import * as server from '../src/validation.js';
import { calcTotals as serverTotals } from '../src/services/pricing.js';

const same = (name, c, s, values, all = {}) => {
  for (const v of values) assert.equal(!!c(v, all), !!s(v, all), `${name}: ${JSON.stringify(v)} (клиент «${c(v, all)}», сервер «${s(v, all)}»)`);
};

describe('ФТ-1.1: клиент и сервер проверяют данные одинаково', () => {
  it('имя и фамилия, только имя', () => {
    const names = ['', 'Иван', 'Иван Петров', 'Анна-Мария Иванова', 'Д’Артаньян Гасконский', 'И. Петров', 'Иван1 Петров', '  Иван  Петров ', 'x y', `${'а'.repeat(80)} б`, '1 2', 'Ли Ян'];
    same('fullName(1)', client.fullName(1), server.fullName(1), names);
    same('fullName(0)', client.fullName(0), server.fullName(0), ['', 'А', 'Анна', 'Анна1', 'Иван Петров']);
  });
  it('электронная почта', () => {
    same('email', client.email, server.email, ['', 'a@b.ru', 'a@b', 'a@b.c', 'USER@MAIL.RU', ' a@b.ru ', 'a b@c.ru', `${'x'.repeat(250)}@b.ru`, 'иван@почта.рф']);
  });
  it('телефон', () => {
    same('phone', client.phone, server.phone, ['', '+7 900 000-00-00', '8 (900) 000-00-00', '9001234567', '123', '+380501234567', '+7 900', 'abc', '7900000000000', ' +7 900 000-00-00 ']);
  });
  it('пароль', () => {
    same('newPassword', client.newPassword, server.newPassword, ['', 'Passw0rd1', '12345678', 'abcdefgh', 'short1', `${'x'.repeat(73)}1`, 'пароль123'], {});
    same('newPassword = email', client.newPassword, server.newPassword, ['Ivan1234@mail.ru'], { email: 'ivan1234@mail.ru' });
  });
  it('адрес и сообщение', () => {
    same('address', client.address, server.address, ['', 'дом 5', '12345678', 'Москва, ул. Тверская, 12', 'улица Ленина без номера', '        ']);
    same('message', client.message, server.message, ['', 'коротко', 'Привет, это вопрос', 'я'.repeat(1001), 'a         ']);
  });
});

describe('ФТ-3.2: клиент и сервер считают заказ одинаково', () => {
  it('1000 случайных заказов', () => {
    const catalog = JSON.parse(readFileSync(new URL('../../data/catalog.json', import.meta.url), 'utf8'));
    const byId = Object.fromEntries(catalog.products.map(p => [p.id, p]));
    const rules = { courierPrice: 300, freeFrom: 3000, maxQty: 20 };
    let seed = 7;
    const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
    for (let i = 0; i < 1000; i++) {
      const items = Array.from({ length: 1 + rnd(5) }, () => {
        const p = catalog.products[rnd(catalog.products.length)];
        return { productId: p.id, flavor: p.flavors[0], sizeIndex: rnd(p.sizes.length), qty: 1 + rnd(20) };
      });
      const delivery = rnd(2) ? 'courier' : 'point';
      const percent = [0, 10][rnd(2)];
      const lines = items.map(it => ({ price: byId[it.productId].sizes[it.sizeIndex].price, qty: it.qty }));
      assert.deepEqual(clientTotals(items, byId, { delivery, percent }), serverTotals(lines, { method: delivery, percent }, rules), JSON.stringify(items));
    }
  });
});
