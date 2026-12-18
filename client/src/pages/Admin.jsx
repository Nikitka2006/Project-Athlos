// Панель сотрудника. Менеджер: заказы и обращения. Администратор: ещё и пользователи с ролями.
// Скрытые вкладки — удобство, а не защита: права проверяет сервер (403 на каждый служебный запрос).
import { useState } from 'react';
import * as api from '../api/index.js';
import { Link } from '../lib/router.jsx';
import { useAsync, useTitle } from '../lib/hooks.js';
import { ROLES, STATUS, money } from '../lib/format.js';
import { useAuth } from '../state/auth.jsx';
import { useToast } from '../state/toast.jsx';
import Status from '../components/Status.jsx';

const date = iso => new Date(iso).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' });

export default function Admin() {
  useTitle('Панель сотрудника — Athlos');
  const { user } = useAuth();
  const [tab, setTab] = useState('orders');

  if (!user || !['manager', 'admin'].includes(user.role)) {
    return (
      <main id="main" className="wrap">
        <div className="panel auth">
          <h1>Нет доступа</h1>
          <p>Панель доступна сотрудникам магазина.</p>
          {!user && <Link className="btn" to="/login" query={{ next: '/admin' }}>Войти</Link>}
        </div>
      </main>
    );
  }

  const tabs = [['orders', 'Заказы'], ['messages', 'Обращения'], ...(user.role === 'admin' ? [['users', 'Пользователи']] : [])];
  return (
    <main id="main" className="wrap staff">
      <p className="crumbs"><Link to="/">Главная</Link> / <Link to="/account">Личный кабинет</Link> / Панель сотрудника</p>
      <h1>Панель сотрудника</h1>
      <p>Вы вошли как {user.fullname} ({ROLES[user.role]}).</p>
      <div className="tabbar" role="tablist">
        {tabs.map(([id, title]) => <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{title}</button>)}
      </div>
      {tab === 'orders' && <Orders />}
      {tab === 'messages' && <Messages />}
      {tab === 'users' && <Users me={user} />}
    </main>
  );
}

function Orders() {
  const orders = useAsync(() => api.staffOrders(), []);
  const toast = useToast();
  const change = async (o, status) => {
    try { await api.setOrderStatus(o.id, status); toast(`Заказ № ${o.number}: ${STATUS[status].toLowerCase()}`); }
    catch (err) { toast(err.message); }
    orders.reload();
  };
  if (!orders.data) return <Status state={orders} />;
  if (!orders.data.length) return <p>Заказов пока нет.</p>;
  return (
    <div className="table-wrap">
      <table className="table" id="staff-orders">
        <thead><tr><th>№ и дата</th><th>Покупатель</th><th>Состав</th><th>Получение</th><th>Сумма</th><th>Статус</th></tr></thead>
        <tbody>
          {orders.data.map(o => (
            <tr key={o.id}>
              <td><b>№ {o.number}</b><br /><small>{date(o.createdAt)}</small></td>
              <td>{o.customer.fullname}<br /><small>{o.customer.phone}</small></td>
              <td>{o.items.map(i => `${i.name} ${i.size} × ${i.qty}`).join('; ')}</td>
              <td>{o.deliveryText}</td>
              <td><b>{money(o.total)}</b></td>
              <td>
                <select aria-label={`Статус заказа ${o.number}`} value={o.status} onChange={e => change(o, e.target.value)}>
                  {Object.entries(STATUS).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Messages() {
  const messages = useAsync(() => api.staffMessages(), []);
  if (!messages.data) return <Status state={messages} />;
  if (!messages.data.length) return <p>Обращений пока нет.</p>;
  return (
    <div className="table-wrap">
      <table className="table">
        <thead><tr><th>Дата</th><th>Имя</th><th>Почта</th><th>Сообщение</th></tr></thead>
        <tbody>
          {messages.data.map(m => <tr key={m.id}><td>{date(m.createdAt)}</td><td>{m.fullname}</td><td>{m.email}</td><td>{m.msg}</td></tr>)}
        </tbody>
      </table>
    </div>
  );
}

function Users({ me }) {
  const users = useAsync(() => api.adminUsers(), []);
  const toast = useToast();
  const change = async (u, role) => {
    try { await api.setUserRole(u.id, role); toast(`${u.fullname}: ${ROLES[role].toLowerCase()}`); }
    catch (err) { toast(err.message); }
    users.reload();
  };
  if (!users.data) return <Status state={users} />;
  return (
    <div className="table-wrap">
      <table className="table" id="staff-users">
        <thead><tr><th>Имя</th><th>Почта</th><th>Телефон</th><th>Роль</th></tr></thead>
        <tbody>
          {users.data.map(u => (
            <tr key={u.id}>
              <td>{u.fullname}</td><td>{u.email}</td><td>{u.phone}</td>
              <td>
                <select aria-label={`Роль: ${u.email}`} value={u.role} disabled={u.id === me.id} onChange={e => change(u, e.target.value)}>
                  {Object.entries(ROLES).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
