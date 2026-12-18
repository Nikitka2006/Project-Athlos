import { useState } from 'react';
import * as api from '../api/index.js';
import { Link } from '../lib/router.jsx';
import { useAsync, useTitle } from '../lib/hooks.js';
import { plural } from '../lib/format.js';
import { useCatalog } from '../state/catalog.jsx';
import { useToast } from '../state/toast.jsx';
import ProductCard from '../components/ProductCard.jsx';
import { SortSelect } from './Catalog.jsx';

// Одна страница для категорий (/category/protein) и для акций (/sale)
export default function Category({ params, sale = false }) {
  const { categories } = useCatalog();
  const toast = useToast();
  const [sort, setSort] = useState('pop');
  const category = sale ? null : categories.find(c => c.slug === params.slug);
  const heading = sale ? 'Акции' : category?.title || 'Категория не найдена';
  useTitle(sale ? 'Акции и скидки на спортивное питание — Athlos' : `${heading} — купить в Athlos`);
  const list = useAsync(() => (category || sale ? api.getProducts({ category: category?.slug, sale, sort }) : Promise.resolve([])), [category?.slug, sale, sort]);

  if (!sale && !category) {
    return <main id="main" className="wrap"><p className="empty">Категория не найдена. <Link to="/catalog">Вернуться в каталог</Link></p></main>;
  }
  const n = list.data ? list.data.length : 0;

  return (
    <main id="main" className="catpage">
      <section className="cat-hero">
        <div className="wrap">
          <p className="crumbs"><Link to="/">Главная</Link> / <Link to="/catalog">Каталог</Link> / <span>{heading}</span></p>
          <h1>{heading}</h1>
          <p>{sale ? 'Товары со скидкой. Выбирайте и экономьте.' : category.description}</p>
        </div>
      </section>
      <div className="wrap">
        <div className="toolbar">
          <small>{list.data ? `${n} ${plural(n)}` : ''}</small>
          <SortSelect value={sort} onChange={setSort} />
        </div>
        <h2 className="sr-only">Товары</h2>
        <div className="grid">{list.data && list.data.map(p => <ProductCard key={p.id} p={p} />)}</div>
        {sale && (
          <div className="panel tip">
            <h2>Промокод ATHLOS10</h2>
            <p>Дополнительная скидка 10% на весь заказ. Введите код в корзине.</p>
            <button className="btn sm" type="button" onClick={() => { navigator.clipboard?.writeText('ATHLOS10').catch(() => {}); toast('Промокод ATHLOS10 скопирован'); }}>Скопировать код</button>
          </div>
        )}
        {!sale && <section className="tip"><h2>Как принимать</h2><p>{category.about.usage}</p></section>}
        <p className="more-wrap"><Link className="more" to="/catalog">Смотреть весь каталог</Link></p>
      </div>
    </main>
  );
}
