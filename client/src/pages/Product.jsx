import { useState } from 'react';
import * as api from '../api/index.js';
import { Link, go } from '../lib/router.jsx';
import { useAsync, useTitle } from '../lib/hooks.js';
import { money, oldPrice } from '../lib/format.js';
import { MAX_QTY } from '../lib/pricing.js';
import { useCatalog } from '../state/catalog.jsx';
import { useCart } from '../state/cart.jsx';
import { useToast } from '../state/toast.jsx';
import ProductCard from '../components/ProductCard.jsx';
import Status from '../components/Status.jsx';
import Tub from '../components/Tub.jsx';

export default function Product({ params }) {
  const product = useAsync(() => api.getProduct(params.id), [params.id]);
  const { title: categoryTitle } = useCatalog();
  useTitle(product.data ? `${product.data.name} — ${categoryTitle(product.data.category)} — Athlos` : 'Товар — Athlos');

  if (product.error?.status === 404) {
    return <main id="main" className="wrap"><p className="empty">Товар не найден. <Link to="/catalog">Вернуться в каталог</Link></p></main>;
  }
  if (!product.data) return <main id="main" className="wrap"><Status state={product} /></main>;
  // key: при переходе на другой товар выбранные вкус, объём и вкладка сбрасываются
  return <ProductView key={product.data.id} p={product.data} />;
}

function ProductView({ p }) {
  const { categories, title } = useCatalog();
  const cart = useCart();
  const toast = useToast();
  const [flavor, setFlavor] = useState(p.flavors[0]);
  const [sizeIndex, setSizeIndex] = useState(0);
  const [qty, setQty] = useState(1);
  const [tab, setTab] = useState(0);
  const all = useAsync(() => api.getProducts({}), []);

  const about = categories.find(c => c.slug === p.category).about;
  const price = p.sizes[sizeIndex].price;
  const tabs = [
    ['Описание', about.description],
    ['Состав', about.composition],
    ['Применение', about.usage],
    [`Отзывы (${p.reviewsCount})`, `Средняя оценка ${p.rating} из 5 на основе ${p.reviewsCount} отзывов покупателей.`]
  ];
  const related = (all.data || []).filter(x => x.id !== p.id).sort((a, b) => (b.category === p.category) - (a.category === p.category)).slice(0, 4);
  const add = () => { cart.add(p.id, flavor, sizeIndex, qty); toast('Добавлено в корзину'); };

  return (
    <main id="main" className="wrap">
      <p className="crumbs"><Link to="/">Главная</Link> / <Link to="/catalog">Каталог</Link> / <Link to={`/category/${p.category}`}>{title(p.category)}</Link> / <span>{p.name}</span></p>
      <div className="product">
        <div className="gallery"><Tub h={380} /></div>
        <div className="info">
          <small>{title(p.category)}</small>
          <h1>{p.name}</h1>
          <div className="rate">★ {p.rating} · {p.reviewsCount} отзывов · В наличии</div>
          <div className="price">
            <b>{money(price)}</b>
            {p.discountPercent > 0 && <><s>{money(oldPrice(price, p.discountPercent))}</s><span className="badge">−{p.discountPercent}%</span></>}
          </div>
          <div className="opt">
            <h2>Вкус</h2>
            <div className="chips">{p.flavors.map(f => <button key={f} className={'chip' + (f === flavor ? ' on' : '')} onClick={() => setFlavor(f)}>{f}</button>)}</div>
          </div>
          <div className="opt">
            <h2>Объём</h2>
            <div className="chips">{p.sizes.map((s, i) => <button key={s.label} className={'chip' + (i === sizeIndex ? ' on' : '')} onClick={() => setSizeIndex(i)}>{s.label}</button>)}</div>
          </div>
          <div className="buy-row">
            <div className="qty">
              <button aria-label="Меньше" onClick={() => setQty(q => Math.max(1, q - 1))}>−</button>
              <span>{qty}</span>
              <button aria-label="Больше" onClick={() => setQty(q => Math.min(MAX_QTY, q + 1))}>+</button>
            </div>
            <button className="btn" onClick={add}>Добавить в корзину</button>
            <button className="btn ghost" onClick={() => { cart.add(p.id, flavor, sizeIndex, qty); go('/cart'); }}>Купить в 1 клик</button>
          </div>
          <dl className="facts">
            <div><dt>Бренд</dt><dd>{p.brand}</dd></div>
            <div><dt>Категория</dt><dd>{title(p.category)}</dd></div>
            <div><dt>Доставка</dt><dd>Завтра, бесплатно от 3 000 ₽</dd></div>
          </dl>
        </div>
      </div>
      <div className="tabs">
        <div className="tabbar" role="tablist">
          {tabs.map((t, i) => <button key={t[0]} role="tab" aria-selected={i === tab} className={i === tab ? 'on' : ''} onClick={() => setTab(i)}>{t[0]}</button>)}
        </div>
        <div className="tabpanel" role="tabpanel">{tabs[tab][1]}</div>
      </div>
      <section className="sec">
        <div className="sec-head"><h2>Похожие товары</h2></div>
        <div className="grid">{related.map(x => <ProductCard key={x.id} p={x} />)}</div>
      </section>
    </main>
  );
}
