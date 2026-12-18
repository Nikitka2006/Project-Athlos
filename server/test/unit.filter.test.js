// Модульные тесты поиска, фильтров и сортировки каталога (server/src/repo/filter.js)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { filterProducts } from '../src/repo/filter.js';

const { products, categories } = JSON.parse(readFileSync(new URL('../../data/catalog.json', import.meta.url), 'utf8'));
const ids = f => filterProducts(products, categories, f).map(p => p.id);

describe('ФТ-2.1: фильтры каталога', () => {
  it('без фильтров: все товары по популярности', () => {
    const list = filterProducts(products, categories, {});
    assert.equal(list.length, 12);
    assert.ok(list.every((p, i) => i === 0 || list[i - 1].reviewsCount >= p.reviewsCount));
  });
  it('по категории, бренду, нескольким брендам и акции', () => {
    assert.equal(ids({ category: 'creatine' }).length, 2);
    assert.equal(ids({ brand: ['Hermes'] }).length, 2);
    assert.equal(ids({ brand: ['Hermes', 'Titan'] }).length, 4);
    assert.equal(ids({ sale: true }).length, 3);
    assert.deepEqual(ids({ category: 'protein', brand: ['Titan'] }), []);
  });
  it('по цене основного объёма: границы включаются', () => {
    assert.deepEqual(ids({ min: 3490, max: 3490 }), [1]);
    assert.equal(ids({ max: 1300 }).length, 4);
    assert.equal(ids({ min: 3000 }).length, 2);
    assert.deepEqual(ids({ min: 5000, max: 100 }), []);
  });
  it('верхняя граница 0 означает «товаров нет», а не «без ограничения»', () => {
    assert.deepEqual(ids({ max: 0 }), []);
  });
  it('нижняя граница 0 ничего не ограничивает', () => {
    assert.equal(ids({ min: 0 }).length, 12);
  });
  it('сортировки: цена по возрастанию и убыванию, по рейтингу', () => {
    const price = f => filterProducts(products, categories, f).map(p => p.sizes[0].price);
    const asc = price({ sort: 'asc' });
    assert.deepEqual(asc, [...asc].sort((a, b) => a - b));
    const desc = price({ sort: 'desc' });
    assert.deepEqual(desc, [...desc].sort((a, b) => b - a));
    const rate = filterProducts(products, categories, { sort: 'rate' }).map(p => p.rating);
    assert.deepEqual(rate, [...rate].sort((a, b) => b - a));
  });
  it('неизвестная сортировка не ломает список', () => {
    assert.equal(ids({ sort: 'что-то' }).length, 12);
  });
});

describe('ФТ-2.2: поиск', () => {
  it('по названию, бренду и названию категории без учёта регистра', () => {
    assert.deepEqual(ids({ q: 'whey' }), [1]);
    assert.deepEqual(ids({ q: 'WHEY' }), [1]);
    assert.equal(ids({ q: 'hermes' }).length, 2);
    assert.equal(ids({ q: 'креатин' }).length, 2);
    assert.equal(ids({ q: 'КРЕАТИН' }).length, 2);
  });
  it('пустой и состоящий из пробелов запрос не фильтрует', () => {
    assert.equal(ids({ q: '' }).length, 12);
    assert.equal(ids({ q: '   ' }).length, 12);
  });
  it('нет совпадений: пустой список', () => assert.deepEqual(ids({ q: 'пельмени' }), []));
  it('символы подстановки в запросе ищутся как обычные символы', () => {
    assert.deepEqual(ids({ q: '%' }), []);
    assert.deepEqual(ids({ q: '_' }), []);
    assert.deepEqual(ids({ q: '\\' }), []);
  });
});
