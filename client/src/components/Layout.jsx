import { useState } from 'react';
import { Link, go } from '../lib/router.jsx';
import { useCatalog } from '../state/catalog.jsx';
import { useAuth } from '../state/auth.jsx';
import { useCart } from '../state/cart.jsx';

export function Header({ route }) {
  const { categories } = useCatalog();
  const { user } = useAuth();
  const { count } = useCart();
  const [q, setQ] = useState('');
  const { path, query } = route;
  const on = cond => (cond ? 'on' : '');

  return (
    <header className="site">
      <div className="wrap bar">
        <Link className="logo" to="/"><i>A</i>ATHLOS</Link>
        <nav>
          <Link to="/catalog" className={on(path === '/catalog' && !query.category)}>Каталог</Link>
          {categories.map(c => <Link key={c.slug} to={`/category/${c.slug}`} className={on(path === '/category/' + c.slug)}>{c.title}</Link>)}
          <Link to="/sale" className={on(path === '/sale')}>Акции</Link>
        </nav>
        <form className="search" onSubmit={e => { e.preventDefault(); go('/catalog', { q: q.trim() }); setQ(''); }}>
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Поиск товаров" aria-label="Поиск товаров" />
        </form>
        {user
          ? <Link className="login-link" to="/account">{user.fullname.split(' ')[0]}</Link>
          : <Link className="login-link" to="/login">Войти</Link>}
        <Link className="cart-link" to="/cart">Корзина · <span className="cart-count">{count}</span></Link>
      </div>
    </header>
  );
}

export function Footer() {
  const { categories } = useCatalog();
  const { user } = useAuth();
  return (
    <footer className="site-f">
      <div className="wrap foot">
        <div><Link className="logo" to="/"><i>A</i>ATHLOS</Link><p>Спортивное питание с греческим характером</p></div>
        <div><h2>Каталог</h2>{categories.map(c => <Link key={c.slug} to={`/category/${c.slug}`}>{c.title}</Link>)}</div>
        <div>
          <h2>Покупателям</h2>
          <Link to="/cart">Корзина</Link>
          <Link to="/info/delivery">Доставка и оплата</Link>
          <Link to="/info/returns">Возврат</Link>
          <Link to="/points">Пункты выдачи и залы</Link>
          <Link to={user ? '/account' : '/login'}>Личный кабинет</Link>
        </div>
        <div>
          <h2>Контакты</h2>
          <a href="tel:+78000000000">+7 (800) 000-00-00</a>
          <a href="mailto:hello@athlos.shop">hello@athlos.shop</a>
          <p>Ежедневно, 9:00–21:00</p>
        </div>
      </div>
      <div className="wrap copy">© 2026 Athlos. Учебный проект интернет-магазина спортивного питания.</div>
    </footer>
  );
}
