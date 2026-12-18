import { Link, go, safeNext } from '../lib/router.jsx';
import { useForm, useTitle } from '../lib/hooks.js';
import { agreed, email, fullName, newPassword, phone, required, samePassword } from '../lib/validation.js';
import { useAuth } from '../state/auth.jsx';
import { Check, Field } from '../components/Field.jsx';

export default function Register({ query }) {
  useTitle('Регистрация — Athlos');
  const auth = useAuth();
  const form = useForm(
    { fullname: '', email: '', phone: '', password: '', password2: '', agree: false },
    {
      fullname: [required(), fullName(1)],
      email: [required(), email],
      phone: [required(), phone],
      password: [required(), newPassword],
      password2: [required(), samePassword],
      agree: [agreed]
    }
  );
  const submit = async v => {
    await auth.register({ fullname: v.fullname, email: v.email, phone: v.phone, password: v.password });
    go(safeNext(query.next, '/account'));
  };
  return (
    <main id="main" className="wrap">
      <form id="reg" ref={form.ref} noValidate className="panel auth" onSubmit={form.handle(submit)}>
        <h1>Регистрация</h1>
        <p>Создайте аккаунт, чтобы быстрее оформлять заказы и видеть их историю.</p>
        <Field label="Имя и фамилия" form={form} name="fullname" autoComplete="name" placeholder="Иван Петров" />
        <Field label="Электронная почта" form={form} name="email" type="email" autoComplete="email" placeholder="name@mail.ru" />
        <Field label="Телефон" form={form} name="phone" type="tel" autoComplete="tel" placeholder="+7 900 000-00-00" />
        <Field label="Пароль" form={form} name="password" type="password" autoComplete="new-password" placeholder="Не короче 8 символов" />
        <Field label="Повторите пароль" form={form} name="password2" type="password" autoComplete="new-password" placeholder="Ещё раз пароль" />
        <Check label="Согласен на обработку персональных данных" form={form} name="agree" />
        <p className="err" role="alert">{form.formError}</p>
        <button className="btn" type="submit" disabled={form.submitting}>Создать аккаунт</button>
        <p className="alt">Уже есть аккаунт? <Link to="/login" query={{ next: query.next }}>Войти</Link></p>
      </form>
    </main>
  );
}
