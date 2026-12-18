// Модульные тесты предварительного расчёта корзины (client/src/lib/pricing.js)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { calcTotals, COURIER_PRICE, FREE_FROM, MAX_QTY } from '../src/lib/pricing.js';

const catalog = JSON.parse(readFileSync(new URL('../../data/catalog.json', import.meta.url), 'utf8'));
const byId = Object.fromEntries(catalog.products.map(p => [p.id, p]));
const it1 = (productId, sizeIndex, qty) => ({ productId, flavor: 'x', sizeIndex, qty });

describe('ФТ-3.1: корзина', () => {
  it('константы совпадают с правилами магазина', () => {
    assert.deepEqual([COURIER_PRICE, FREE_FROM, MAX_QTY], [300, 3000, 20]);
  });
  it('сумма считается по объёму и количеству', () => {
    assert.equal(calcTotals([it1(1, 0, 2)], byId, { delivery: 'point', percent: 0 }).subtotal, 6980);
    assert.equal(calcTotals([it1(1, 1, 1), it1(5, 0, 1)], byId, { delivery: 'point', percent: 0 }).subtotal, 6890 + 1290);
  });
  it('удалённый товар и несуществующий объём не ломают расчёт', () => {
    const t = calcTotals([it1(999, 0, 3), it1(1, 9, 1), it1(5, 0, 1)], byId, { delivery: 'point', percent: 0 });
    assert.equal(t.subtotal, 1290);
  });
});

describe('ФТ-4.1 и ФТ-5.1: доставка и скидка в корзине', () => {
  it('доставка 300 ₽ до порога и бесплатно с порога', () => {
    assert.equal(calcTotals([it1(5, 0, 2)], byId, { delivery: 'courier', percent: 0 }).shipping, 300);
    assert.equal(calcTotals([it1(1, 0, 1)], byId, { delivery: 'courier', percent: 0 }).shipping, 0);
    assert.equal(calcTotals([it1(5, 0, 1)], byId, { delivery: 'point', percent: 0 }).shipping, 0);
  });
  it('пустая корзина стоит 0', () => {
    assert.deepEqual(calcTotals([], byId, { delivery: 'courier', percent: 10 }), { subtotal: 0, shipping: 0, discount: 0, total: 0 });
  });
  it('промокод уменьшает сумму товаров, но не доставку', () => {
    assert.deepEqual(calcTotals([it1(5, 0, 1)], byId, { delivery: 'courier', percent: 10 }), { subtotal: 1290, shipping: 300, discount: 129, total: 1461 });
  });
});
