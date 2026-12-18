// Модульные тесты форматирования (client/src/lib/format.js)
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { oldPrice, plural, money, STATUS, ROLES } from '../src/lib/format.js';

describe('ФТ-2.3: цены и подписи в карточке товара', () => {
  it('money: разделитель тысяч и знак рубля', () => {
    assert.match(money(3490), /^3\s?490\s₽$/u);
    assert.match(money(0), /^0\s₽$/u);
    assert.match(money(1234567), /^1\s?234\s?567\s₽$/u);
  });
  it('oldPrice: цена до скидки округляется до десятков', () => {
    assert.equal(oldPrice(3490, 10), 3880);
    assert.equal(oldPrice(1190, 15), 1400);
    assert.equal(oldPrice(1000, 0), 1000);
  });
  it('plural: склонение слова «товар»', () => {
    const cases = { 0: 'товаров', 1: 'товар', 2: 'товара', 4: 'товара', 5: 'товаров', 11: 'товаров', 12: 'товаров', 14: 'товаров', 21: 'товар', 22: 'товара', 25: 'товаров', 101: 'товар', 111: 'товаров', 112: 'товаров' };
    for (const [n, word] of Object.entries(cases)) assert.equal(plural(Number(n)), word, n);
  });
  it('справочники статусов и ролей', () => {
    assert.deepEqual(Object.keys(STATUS), ['new', 'confirmed', 'shipped', 'delivered', 'cancelled']);
    assert.deepEqual(Object.keys(ROLES), ['customer', 'manager', 'admin']);
  });
});
