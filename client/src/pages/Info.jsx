import { useEffect, useState } from 'react';
import * as api from '../api/index.js';
import { Link } from '../lib/router.jsx';
import { useForm, useTitle } from '../lib/hooks.js';
import { email, fullName, message, required } from '../lib/validation.js';
import { Field } from '../components/Field.jsx';

export default function Info({ params }) {
  useTitle('Доставка, оплата и возврат — Athlos');
  const [sent, setSent] = useState(false);
  const form = useForm({ fullname: '', email: '', msg: '' }, {
    fullname: [required(), fullName(0)],
    email: [required(), email],
    msg: [required(), message]
  });

  // /info/returns прокручивает к нужному разделу
  useEffect(() => { if (params.section) document.getElementById(params.section)?.scrollIntoView(); }, [params.section]);

  const submit = async v => {
    await api.sendMessage({ fullname: v.fullname.trim(), email: v.email.trim(), msg: v.msg.trim() });
    form.setValues({ fullname: '', email: '', msg: '' });
    setSent(true);
  };

  return (
    <main id="main" className="wrap info-page">
      <p className="crumbs"><Link to="/">Главная</Link> / Доставка, оплата и возврат</p>
      <section id="delivery">
        <h1>Доставка и оплата</h1>
        <p>Курьер привозит заказ на следующий день. Стоимость доставки 300 ₽, а при заказе от 3 000 ₽ она бесплатная. Заказ можно бесплатно забрать в <Link to="/points">пункте выдачи или зале-партнёре</Link>.</p>
        <p>Оплатить можно картой на сайте или при получении.</p>
      </section>
      <section id="returns">
        <h2>Возврат</h2>
        <p>Непрошедшие срок годности товары в закрытой упаковке можно вернуть в течение 14 дней. Напишите нам через форму ниже или на hello@athlos.shop.</p>
      </section>
      <form id="ask" ref={form.ref} noValidate className="panel" onSubmit={form.handle(submit)}>
        <h2>Задать вопрос</h2>
        <Field label="Имя" form={form} name="fullname" autoComplete="name" placeholder="Ваше имя" />
        <Field label="Электронная почта" form={form} name="email" type="email" autoComplete="email" placeholder="name@mail.ru" />
        <Field as="textarea" label="Сообщение" form={form} name="msg" rows={4} />
        <p className="err" role="alert">{form.formError}</p>
        <button className="btn" type="submit" disabled={form.submitting}>Отправить</button>
        <p role="status">{sent ? 'Спасибо, мы ответим на почту в течение дня.' : ''}</p>
      </form>
    </main>
  );
}
