import { Link, go, safeNext } from '../lib/router.jsx';
import { useForm, useTitle } from '../lib/hooks.js';
import { email, required } from '../lib/validation.js';
import { useAuth } from '../state/auth.jsx';
import { Field } from '../components/Field.jsx';

export default function Login({ query }) {
  useTitle('Вход — Athlos');
  const auth = useAuth();
  const form = useForm({ email: '', password: '' }, { email: [required(), email], password: [required()] });
  const submit = async v => {
    await auth.login({ email: v.email, password: v.password });
    go(safeNext(query.next, '/account'));
  };
  return (
    <main id="main" className="wrap">
      <form id="login" ref={form.ref} noValidate className="panel auth" onSubmit={form.handle(submit)}>
        <h1>Вход</h1>
        <Field label="Электронная почта" form={form} name="email" type="email" autoComplete="email" placeholder="name@mail.ru" />
        <Field label="Пароль" form={form} name="password" type="password" autoComplete="current-password" placeholder="Ваш пароль" />
        <p className="err" role="alert">{form.formError}</p>
        <button className="btn" type="submit" disabled={form.submitting}>Войти</button>
        <p className="alt">Нет аккаунта? <Link to="/register" query={{ next: query.next }}>Зарегистрироваться</Link></p>
      </form>
    </main>
  );
}
