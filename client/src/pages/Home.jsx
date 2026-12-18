import * as api from '../api/index.js';
import { Link } from '../lib/router.jsx';
import { useAsync, useTitle } from '../lib/hooks.js';
import { plural } from '../lib/format.js';
import { useCatalog } from '../state/catalog.jsx';
import ProductCard from '../components/ProductCard.jsx';
import Status from '../components/Status.jsx';
import Tub from '../components/Tub.jsx';

export default function Home() {
  const { categories } = useCatalog();
  const products = useAsync(() => api.getProducts({ sort: 'pop' }), []);
  useTitle('Athlos — спортивное питание: протеин, креатин, аминокислоты и витамины');

  return (
    <main id="main">
      <section className="hero">
        <div className="wrap">
          <div>
            <h1>Сила, достойная олимпийцев</h1>
            <p>Протеин, креатин, аминокислоты и витамины с доставкой по всей России. Только сертифицированные добавки.</p>
            <div className="actions">
              <Link className="btn" to="/catalog">Перейти в каталог</Link>
              <Link className="btn ghost" to="/category/protein">Выбрать протеин</Link>
            </div>
          </div>
          <div className="hero-art" aria-hidden="true">
            <div style={{ position: 'absolute', left: '14%', top: '24%' }}><Tub h={250} /></div>
            <div style={{ position: 'absolute', left: '56%', top: '36%' }}><Tub h={190} /></div>
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <div className="sec-head"><h2>Категории</h2></div>
          <div className="cats">
            {categories.map(c => {
              const n = products.data ? products.data.filter(p => p.category === c.slug).length : null;
              return <Link key={c.slug} className="cat" to={`/category/${c.slug}`}><b>{c.title}</b>{n !== null && <small>{n} {plural(n)}</small>}</Link>;
            })}
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <div className="sec-head"><h2>Хиты продаж</h2><Link className="more" to="/catalog">Весь каталог</Link></div>
          <Status state={products} />
          {products.data && <div className="grid">{products.data.slice(0, 4).map(p => <ProductCard key={p.id} p={p} />)}</div>}
        </div>
      </section>

      <section className="sec alt">
        <div className="wrap perks">
          <Link to="/info/returns"><b>Сертифицированная продукция</b><small>Документы на каждую партию</small></Link>
          <Link to="/points"><b>Доставка от 1 дня</b><small>Курьер, пункты выдачи и залы-партнёры</small></Link>
          <Link to="/info/delivery"><b>Удобная оплата</b><small>Онлайн или при получении</small></Link>
        </div>
      </section>
    </main>
  );
}
