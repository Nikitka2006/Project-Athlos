import { useEffect, useMemo, useState } from 'react';
import * as api from '../api/index.js';
import { Link } from '../lib/router.jsx';
import { useAsync, useForm, useStored, useTitle } from '../lib/hooks.js';
import { money } from '../lib/format.js';
import { calcTotals } from '../lib/pricing.js';
import { address, email, fullName, phone, required } from '../lib/validation.js';
import { useAuth } from '../state/auth.jsx';
import { useCart } from '../state/cart.jsx';
import { Field } from '../components/Field.jsx';
import Status from '../components/Status.jsx';
import Tub from '../components/Tub.jsx';

export default function Cart() {
  useTitle('Корзина — Athlos');
  const cart = useCart();
  const { user } = useAuth();
  const products = useAsync(() => api.getProducts({}), []);
  const points = useAsync(() => api.getPoints(), []);
  const [promo, setPromo] = useState('');
  const [percent, setPercent] = useState(0);
  const [promoMsg, setPromoMsg] = useState('Попробуйте ATHLOS10');
  const [done, setDone] = useState(null);

  const byId = useMemo(() => Object.fromEntries((products.data || []).map(p => [p.id, p])), [products.data]);
  const courier = cart.delivery === 'courier';
  const point = (points.data || []).find(p => p.id === cart.pointId);
  const totals = calcTotals(cart.items, byId, { delivery: cart.delivery, percent });

  // Черновик формы: при переходе на выбор пункта выдачи и обратно введённые данные не теряются
  const [draft, setDraft] = useStored('athlos:draft', {});
  const form = useForm(
    {
      fullname: draft.fullname || user?.fullname || '',
      phone: draft.phone || user?.phone || '',
      email: draft.email || user?.email || '',
      address: draft.address || '',
      pay: draft.pay || 'Картой онлайн'
    },
    {
      fullname: [required(), fullName(1)],
      phone: [required(), phone],
      email: [v => (v.trim() ? email(v) : '')],
      address: courier ? [required(), address] : []
    }
  );

  useEffect(() => { setDraft(form.values); }, [form.values, setDraft]);

  const applyPromo = async () => {
    const r = await api.checkPromo(promo);
    setPercent(r.valid ? r.percent : 0);
    setPromoMsg(r.valid ? `Промокод применён: скидка ${r.percent}%` : 'Такого промокода нет');
  };

  const submit = async v => {
    if (!courier && !cart.pointId) throw new Error('Выберите пункт выдачи или зал');
    const order = await api.createOrder({
      customer: { fullname: v.fullname.trim(), phone: v.phone.trim(), email: v.email.trim() },
      delivery: { method: cart.delivery, address: v.address.trim(), pointId: cart.pointId },
      payment: v.pay,
      promo: percent ? promo : '',
      items: cart.items
    });
    cart.clear();
    setDraft({});
    setDone(order);
    window.scrollTo(0, 0);
  };

  if (done) {
    return (
      <main id="main" className="wrap">
        <p className="crumbs"><Link to="/">Главная</Link> / Корзина</p>
        <div className="panel">
          <h2>Спасибо, заказ оформлен</h2>
          <p>Номер заказа <b>№ {done.number}</b> на сумму <b>{money(done.total)}</b>. Мы свяжемся с вами для подтверждения.</p>
          <p>Получение: {done.deliveryText}</p>
          <Link className="btn" to="/catalog">Продолжить покупки</Link>
        </div>
      </main>
    );
  }

  return (
    <main id="main" className="wrap">
      <p className="crumbs"><Link to="/">Главная</Link> / Корзина</p>
      <h1>Корзина</h1>
      {!cart.items.length && (
        <div className="panel">
          <h2>В корзине пока пусто</h2>
          <p>Добавьте товары из каталога, и они появятся здесь.</p>
          <Link className="btn" to="/catalog">Перейти в каталог</Link>
        </div>
      )}
      {cart.items.length > 0 && !products.data && <Status state={products} />}
      {cart.items.length > 0 && products.data && (
        <div className="cart-grid">
          <div>
            <div>
              <h2 className="sr-only">Товары в корзине</h2>
              {cart.items.map((item, n) => {
                const p = byId[item.productId];
                const size = p?.sizes[item.sizeIndex];
                if (!p || !size) {
                  return <article className="item" key={n}><div /><div><h3>Товар больше недоступен</h3><button className="rm" onClick={() => cart.remove(n)}>Удалить</button></div></article>;
                }
                return (
                  <article className="item" key={`${item.productId}-${item.flavor}-${item.sizeIndex}`}>
                    <Link className="thumb" to={`/product/${p.id}`}><Tub h={70} /></Link>
                    <div>
                      <h3><Link to={`/product/${p.id}`}>{p.name} {size.label}</Link></h3>
                      <small>Вкус: {item.flavor}</small><br />
                      <button className="rm" onClick={() => cart.remove(n)}>Удалить</button>
                    </div>
                    <div className="qty">
                      <button aria-label="Меньше" onClick={() => cart.changeQty(n, -1)}>−</button>
                      <span>{item.qty}</span>
                      <button aria-label="Больше" onClick={() => cart.changeQty(n, 1)}>+</button>
                    </div>
                    <div className="sum">{money(size.price * item.qty)}</div>
                  </article>
                );
              })}
            </div>
            {!user && (
              <p className="hint">Есть аккаунт? <Link to="/login" query={{ next: '/cart' }}>Войдите</Link> или <Link to="/register" query={{ next: '/cart' }}>зарегистрируйтесь</Link>, чтобы заказы сохранялись в личном кабинете.</p>
            )}
            <form id="order" ref={form.ref} noValidate className="panel" onSubmit={form.handle(submit)}>
              <h2>Данные получателя</h2>
              <Field label="Имя и фамилия" form={form} name="fullname" autoComplete="name" placeholder="Иван Петров" />
              <Field label="Телефон" form={form} name="phone" type="tel" autoComplete="tel" placeholder="+7 900 000-00-00" />
              <Field label="Электронная почта" form={form} name="email" type="email" autoComplete="email" placeholder="name@mail.ru" />
              <label className="field">Способ получения
                <select value={cart.delivery} onChange={e => cart.setDelivery(e.target.value)}>
                  <option value="courier">Курьер (бесплатно от 3 000 ₽)</option>
                  <option value="point">Пункт выдачи или зал (бесплатно)</option>
                </select>
              </label>
              {!courier && (
                <div className="point-box">
                  <b>{point ? point.name : 'Пункт не выбран'}</b>
                  <small>{point ? `${point.city}, ${point.address}. ${point.hours}` : ''}</small>
                  <Link className="btn ghost sm" to="/points" query={{ next: '/cart' }}>{point ? 'Выбрать другой пункт' : 'Выбрать пункт выдачи или зал'}</Link>
                </div>
              )}
              {courier && <Field label="Адрес доставки" form={form} name="address" autoComplete="street-address" placeholder="Город, улица, дом, квартира" />}
              <Field as="select" label="Оплата" form={form} name="pay">
                <option>Картой онлайн</option>
                <option>При получении</option>
              </Field>
              <p className="err" role="alert">{form.formError}</p>
            </form>
          </div>
          <aside className="panel summary">
            <h2>Ваш заказ</h2>
            <div className="row"><span>Товары</span><b>{money(totals.subtotal)}</b></div>
            <div className="row"><span>Доставка</span><b>{totals.shipping ? money(totals.shipping) : 'Бесплатно'}</b></div>
            <div className="row"><span>Скидка</span><b>{totals.discount ? '−' + money(totals.discount) : '0 ₽'}</b></div>
            <div className="promo">
              <input placeholder="Промокод" aria-label="Промокод" value={promo} onChange={e => setPromo(e.target.value)} />
              <button type="button" className="btn ghost sm" onClick={applyPromo}>Применить</button>
            </div>
            <small role="status">{promoMsg}</small>
            <div className="row total"><span>К оплате</span><b>{money(totals.total)}</b></div>
            <button className="btn" type="submit" form="order" disabled={form.submitting}>Оформить заказ</button>
          </aside>
        </div>
      )}
    </main>
  );
}
