// Модульные тесты расчёта заказа (server/src/services/pricing.js)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { HttpError } from '../src/http/errors.js';
import { calcTotals, priceItems } from '../src/services/pricing.js';

const catalog = JSON.parse(readFileSync(new URL('../../data/catalog.json', import.meta.url), 'utf8'));
const byId = Object.fromEntries(catalog.products.map(p => [p.id, p]));
const rules = { courierPrice: 300, freeFrom: 3000, maxQty: 20 };
const item = over => ({ productId: 1, flavor: 'Шоколад', sizeIndex: 0, qty: 1, ...over });
const line = price => ({ price, qty: 1 });

describe('ФТ-3.1: позиции заказа', () => {
  it('цена, название и объём берутся из каталога', () => {
    const [l] = priceItems([item({ qty: 2 })], byId, rules);
    assert.deepEqual(l, { productId: 1, name: 'Olympus Whey Isolate', flavor: 'Шоколад', size: '900 г', price: 3490, qty: 2 });
  });
  it('граничные количества 1 и 20 допустимы', () => {
    assert.equal(priceItems([item({ qty: 1 })], byId, rules)[0].qty, 1);
    assert.equal(priceItems([item({ qty: 20 })], byId, rules)[0].qty, 20);
  });
  it('недопустимые позиции отклоняются с кодом 422', () => {
    const bad = [item({ productId: 999 }), item({ sizeIndex: 9 }), item({ sizeIndex: -1 }), item({ flavor: 'Борщ' }), item({ qty: 0 }),
      item({ qty: 21 }), item({ qty: 1.5 }), item({ qty: '2' }), item({ productId: '1' }), null, 'x', 5];
    for (const b of bad) assert.throws(() => priceItems([b], byId, rules), e => e instanceof HttpError && e.status === 422, JSON.stringify(b));
  });
  it('присланная клиентом цена игнорируется', () => {
    assert.equal(priceItems([item({ price: 1 })], byId, rules)[0].price, 3490);
  });
});

describe('ФТ-4.1: доставка', () => {
  it('курьер: 300 ₽ до порога, бесплатно от порога', () => {
    assert.equal(calcTotals([line(2999)], { method: 'courier', percent: 0 }, rules).shipping, 300);
    assert.equal(calcTotals([line(3000)], { method: 'courier', percent: 0 }, rules).shipping, 0);
    assert.equal(calcTotals([line(3001)], { method: 'courier', percent: 0 }, rules).shipping, 0);
  });
  it('самовывоз бесплатный на любую сумму', () => {
    assert.equal(calcTotals([line(100)], { method: 'point', percent: 0 }, rules).shipping, 0);
  });
  it('пустой заказ не облагается доставкой', () => {
    assert.deepEqual(calcTotals([], { method: 'courier', percent: 0 }, rules), { subtotal: 0, shipping: 0, discount: 0, total: 0 });
  });
});

describe('ФТ-5.1: скидка по промокоду', () => {
  it('10 % от суммы товаров, доставка скидкой не уменьшается', () => {
    const t = calcTotals([line(2000)], { method: 'courier', percent: 10 }, rules);
    assert.deepEqual(t, { subtotal: 2000, shipping: 300, discount: 200, total: 2100 });
  });
  it('округление до рубля: 129,5 даёт 130', () => {
    assert.equal(calcTotals([line(1295)], { method: 'point', percent: 10 }, rules).discount, 130);
  });
});

describe('ФТ-3.2: инварианты итоговой суммы (случайные заказы)', () => {
  it('итог = товары + доставка − скидка; скидка не больше суммы товаров; итог не отрицателен', () => {
    let seed = 12345;
    const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
    for (let i = 0; i < 500; i++) {
      const lines = Array.from({ length: 1 + rnd(6) }, () => ({ price: 100 + rnd(7000), qty: 1 + rnd(20) }));
      const t = calcTotals(lines, { method: rnd(2) ? 'courier' : 'point', percent: [0, 10, 15, 90][rnd(4)] }, rules);
      assert.equal(t.total, t.subtotal + t.shipping - t.discount);
      assert.ok(t.discount <= t.subtotal && t.total >= 0 && Number.isInteger(t.total), JSON.stringify(t));
    }
  });
});
