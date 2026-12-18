import Tub from './Tub.jsx';
import { Link } from '../lib/router.jsx';
import { money, oldPrice } from '../lib/format.js';
import { useCatalog } from '../state/catalog.jsx';
import { useCart } from '../state/cart.jsx';
import { useToast } from '../state/toast.jsx';

export default function ProductCard({ p }) {
  const { title } = useCatalog();
  const cart = useCart();
  const toast = useToast();
  const first = p.sizes[0];
  return (
    <article className="card">
      <Link className="card-img" to={`/product/${p.id}`}>
        {p.tag && <span className="badge">{p.tag}</span>}
        <Tub h={170} />
      </Link>
      <div className="card-body">
        <small>{title(p.category)}</small>
        <h3><Link to={`/product/${p.id}`}>{p.name} {first.label}</Link></h3>
        <div className="rate">★ {p.rating} · {p.reviewsCount} отзывов</div>
        <div className="buy">
          <span>
            <b>{money(first.price)}</b>
            {p.discountPercent > 0 && <> <s>{money(oldPrice(first.price, p.discountPercent))}</s></>}
          </span>
          <button className="btn sm" onClick={() => { cart.add(p.id, p.flavors[0], 0, 1); toast('Добавлено в корзину'); }}>В корзину</button>
        </div>
      </div>
    </article>
  );
}
