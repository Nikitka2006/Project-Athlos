import { useEffect, useRef } from 'react';
import * as api from '../api/index.js';
import { Link, go } from '../lib/router.jsx';
import { useAsync, useForm, useTitle } from '../lib/hooks.js';
import { STATUS, money } from '../lib/format.js';
import { fullName, phone, required } from '../lib/validation.js';
import { useAuth } from '../state/auth.jsx';
import { useToast } from '../state/toast.jsx';
import { Field } from '../components/Field.jsx';

export default function Account() {
  useTitle('Личный кабинет — Athlos');
  const { user, logout, updateProfile } = useAuth();
  const toast = useToast();
  const leaving = useRef(false); // выход из аккаунта: после него ведём на главную, а не на страницу входа
  const orders = useAsync(() => api.getMyOrders(), [user?.id]);
  const form = useForm(
    { fullname: user?.fullname || '', email: user?.email || '', phone: user?.phone || '' },
    { fullname: [required(), fullName(1)], phone: [required(), phone] }
  );

  useEffect(() => { if (!user && !leaving.current) go('/login', { next: '/account' }); }, [user]);
  if (!user) return null;

  const save = async v => { await updateProfile({ fullname: v.fullname, phone: v.phone }); toast('Данные сохранены'); };
  const exit = async () => { leaving.current = true; await logout(); go('/'); };

  return (
    <main id="main" className="wrap">
      <p className="crumbs"><Link to="/">Главная</Link> / Личный кабинет</p>
      <h1>Здравствуйте, {user.fullname.split(' ')[0]}</h1>
      <div className="cart-grid">
        <form id="profile" ref={form.ref} noValidate className="panel" onSubmit={form.handle(save)}>
          <h2>Мои данные</h2>
          <Field label="Имя и фамилия" form={form} name="fullname" />
          <label className="field">Электронная почта<input type="email" value={user.email} readOnly /></label>
          <Field label="Телефон" form={form} name="phone" type="tel" autoComplete="tel" placeholder="+7 900 000-00-00" />
          <p className="err" role="alert">{form.formError}</p>
          <button className="btn" type="submit" disabled={form.submitting}>Сохранить</button>
        </form>
        <aside className="panel">
          <h2>Мои заказы</h2>
          <div id="orders">
            {orders.data && orders.data.map(o => (
              <div className="row" key={o.id}>
                <span>Заказ № {o.number} от {new Date(o.createdAt).toLocaleDateString('ru-RU')} · {STATUS[o.status] || o.status}</span>
                <b>{money(o.total)}</b>
              </div>
            ))}
            {orders.data && !orders.data.length && <p>Заказов пока нет. <Link to="/catalog">Перейти в каталог</Link></p>}
            {!orders.data && !orders.error && <p>Загрузка…</p>}
            {orders.error && <p>{orders.error.message}</p>}
          </div>
          {['manager', 'admin'].includes(user.role) && <p><Link className="btn sm" to="/admin">Панель сотрудника</Link></p>}
          <button className="btn ghost sm" type="button" onClick={exit}>Выйти из аккаунта</button>
        </aside>
      </div>
    </main>
  );
}
