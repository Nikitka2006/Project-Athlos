import { useMemo, useState } from 'react';
import * as api from '../api/index.js';
import { Link, go } from '../lib/router.jsx';
import { useAsync, useTitle } from '../lib/hooks.js';
import { plural } from '../lib/format.js';
import { useCatalog } from '../state/catalog.jsx';
import ProductCard from '../components/ProductCard.jsx';

export const SortSelect = ({ value, onChange }) => (
  <label className="field">Сортировка
    <select value={value} onChange={e => onChange(e.target.value)}>
      <option value="pop">По популярности</option>
      <option value="asc">Сначала дешёвые</option>
      <option value="desc">Сначала дорогие</option>
      <option value="rate">По рейтингу</option>
    </select>
  </label>
);

// Категория и поисковая фраза живут в адресе (их ставят ссылки и поиск в шапке),
// остальные фильтры — состояние этой страницы.
export default function Catalog({ query }) {
  const { categories, title } = useCatalog();
  const category = query.category || '';
  const q = query.q || '';
  const [brands, setBrands] = useState([]);
  const [min, setMin] = useState('');
  const [max, setMax] = useState('');
  const [sort, setSort] = useState('pop');

  const all = useAsync(() => api.getProducts({}), []);
  const list = useAsync(() => api.getProducts({ category, q, brand: brands, min, max, sort }), [category, q, brands.join('|'), min, max, sort]);

  const allBrands = useMemo(() => [...new Set((all.data || []).map(p => p.brand))], [all.data]);
  const heading = category ? title(category) : q ? 'Поиск: ' + q : 'Каталог';
  useTitle(category ? `${heading} — купить в Athlos` : q ? `Поиск: ${q} — Athlos` : 'Каталог спортивного питания — Athlos');

  const toggleBrand = b => setBrands(x => (x.includes(b) ? x.filter(i => i !== b) : [...x, b]));
  const reset = () => { setBrands([]); setMin(''); setMax(''); setSort('pop'); go('/catalog', { q }); };
  const n = list.data ? list.data.length : 0;

  return (
    <main id="main" className="wrap">
      <p className="crumbs"><Link to="/">Главная</Link> / <Link to="/catalog">Каталог</Link>{(category || q) && <span> / {heading}</span>}</p>
      <div className="toolbar">
        <div><h1>{heading}</h1><small>{list.data ? `${n} ${plural(n)}` : ''}</small></div>
        <SortSelect value={sort} onChange={setSort} />
      </div>
      <div className="shop">
        <form className="filters" onSubmit={e => e.preventDefault()} onReset={e => { e.preventDefault(); reset(); }}>
          <div>
            <h2>Категория</h2>
            <div>
              {[{ slug: '', title: 'Все' }, ...categories].map(c => (
                <label key={c.slug}>
                  <input type="radio" name="cat" checked={category === c.slug} onChange={() => go('/catalog', { q, category: c.slug })} />{c.title}
                </label>
              ))}
            </div>
          </div>
          <div>
            <h2>Цена, ₽</h2>
            <div className="range">
              <input type="number" min="0" placeholder="от 500" aria-label="Цена от" value={min} onChange={e => setMin(e.target.value)} />
              <input type="number" min="0" placeholder="до 7 000" aria-label="Цена до" value={max} onChange={e => setMax(e.target.value)} />
            </div>
          </div>
          <div>
            <h2>Бренд</h2>
            <div>
              {allBrands.map(b => <label key={b}><input type="checkbox" checked={brands.includes(b)} onChange={() => toggleBrand(b)} />{b}</label>)}
            </div>
          </div>
          <button type="reset" className="btn ghost sm">Сбросить фильтры</button>
        </form>
        <div className="grid">
          {list.error && <p className="empty">{list.error.message} <button className="btn sm" type="button" onClick={list.reload}>Повторить</button></p>}
          {list.data && list.data.map(p => <ProductCard key={p.id} p={p} />)}
          {list.data && !n && <p className="empty">Ничего не найдено. Измените фильтры или <Link to="/catalog">сбросьте поиск</Link>.</p>}
          {!list.data && !list.error && <p className="empty">Загрузка…</p>}
        </div>
      </div>
    </main>
  );
}
