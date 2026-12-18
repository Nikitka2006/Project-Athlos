import { Link } from '../lib/router.jsx';
import { useTitle } from '../lib/hooks.js';

export default function NotFound() {
  useTitle('Страница не найдена — Athlos');
  return (
    <main id="main" className="wrap">
      <div className="panel auth">
        <h1>Страница не найдена</h1>
        <p>Возможно, адрес набран с ошибкой.</p>
        <Link className="btn" to="/">На главную</Link>
      </div>
    </main>
  );
}
