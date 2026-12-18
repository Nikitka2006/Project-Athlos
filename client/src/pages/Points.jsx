import { useState } from 'react';
import * as api from '../api/index.js';
import { Link, safeNext } from '../lib/router.jsx';
import { useAsync, useTitle } from '../lib/hooks.js';
import { useCart } from '../state/cart.jsx';
import { useToast } from '../state/toast.jsx';
import Status from '../components/Status.jsx';

export default function Points({ query }) {
  useTitle('Пункты выдачи и залы-партнёры — Athlos');
  const cart = useCart();
  const toast = useToast();
  const points = useAsync(() => api.getPoints(), []);
  const [city, setCity] = useState('');
  const [type, setType] = useState('');
  const [q, setQ] = useState('');

  if (!points.data) return <main id="main" className="wrap"><Status state={points} /></main>;

  const next = safeNext(query.next, '');
  const cities = [...new Set(points.data.map(p => p.city))];
  const text = q.trim().toLowerCase();
  const list = points.data.filter(p => (!city || p.city === city) && (!type || p.type === type)
    && (!text || (p.name + ' ' + p.address + ' ' + p.city).toLowerCase().includes(text)));
  const selected = points.data.find(p => p.id === cart.pointId);

  const choose = p => { cart.setPointId(p.id); cart.setDelivery('point'); toast('Пункт выбран'); };

  return (
    <main id="main" className="wrap">
      <p className="crumbs"><Link to="/">Главная</Link> / Пункты выдачи и залы</p>
      <h1>Пункты выдачи и залы</h1>
      <p className="lead">Заберите заказ в удобном пункте выдачи или в зале-партнёре. Получение бесплатное. Адреса демонстрационные.</p>
      <div className="toolbar pt-filters">
        <label className="field">Город
          <select value={city} onChange={e => setCity(e.target.value)}>
            <option value="">Все города</option>
            {cities.map(c => <option key={c}>{c}</option>)}
          </select>
        </label>
        <div className="seg" role="radiogroup" aria-label="Тип">
          {[['', 'Все'], ['pickup', 'Пункты выдачи'], ['gym', 'Спортзалы']].map(([v, t]) => (
            <label key={v}><input type="radio" name="ptype" value={v} checked={type === v} onChange={() => setType(v)} />{t}</label>
          ))}
        </div>
        <label className="field">Поиск<input value={q} onChange={e => setQ(e.target.value)} placeholder="Адрес или название" /></label>
      </div>
      {selected && (
        <div className="chosen">
          <span>Выбрано: <b>{selected.name}, {selected.city}, {selected.address}</b></span>
          <Link className="btn sm" to={next || '/catalog'}>{next ? 'Вернуться к заказу' : 'Перейти в каталог'}</Link>
        </div>
      )}
      <small>Найдено: {list.length}</small>
      <h2 className="sr-only">Список пунктов</h2>
      <div className="grid points">
        {list.map(p => {
          const on = selected?.id === p.id;
          return (
            <article key={p.id} className={'point' + (on ? ' on' : '')}>
              <span className="badge">{p.type === 'gym' ? 'Спортзал' : 'Пункт выдачи'}</span>
              <h3>{p.name}</h3>
              <p>{p.city}, {p.address}</p>
              <small>{p.hours}</small>
              <button className={'btn sm' + (on ? '' : ' ghost')} onClick={() => choose(p)}>{on ? 'Выбрано' : 'Выбрать'}</button>
            </article>
          );
        })}
        {!list.length && <p className="empty">Ничего не найдено. Измените город или запрос.</p>}
      </div>
    </main>
  );
}
