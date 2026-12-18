// Фильтрация и сортировка товаров в памяти (используется файловым хранилищем)
const sorters = {
  pop: (a, b) => b.reviewsCount - a.reviewsCount || a.id - b.id,
  asc: (a, b) => a.sizes[0].price - b.sizes[0].price || a.id - b.id,
  desc: (a, b) => b.sizes[0].price - a.sizes[0].price || a.id - b.id,
  rate: (a, b) => b.rating - a.rating || a.id - b.id
};
export const SORTS = Object.keys(sorters);

export function filterProducts(products, categories, { category, q, brand = [], min, max, sort = 'pop', sale } = {}) {
  const titles = Object.fromEntries(categories.map(c => [c.slug, c.title]));
  const text = (q || '').toLowerCase().trim();
  const lo = min ?? 0, hi = max ?? Infinity; // 0 — настоящая граница, «нет границы» — undefined
  return products
    .filter(p => (!category || p.category === category)
      && (!sale || p.discountPercent > 0)
      && (!brand.length || brand.includes(p.brand))
      && p.sizes[0].price >= lo && p.sizes[0].price <= hi
      && (!text || (p.name + ' ' + p.brand + ' ' + titles[p.category]).toLowerCase().includes(text)))
    .sort(sorters[sort] || sorters.pop);
}
