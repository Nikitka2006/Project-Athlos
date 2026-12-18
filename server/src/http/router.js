// Таблица маршрутов: метод + шаблон адреса -> цепочка обработчиков (проверка прав, проверка данных, сам обработчик).
import { compose } from './pipeline.js';
import { HttpError } from './errors.js';

export class Router {
  constructor() { this.routes = []; }

  add(method, pattern, ...handlers) {
    const names = [];
    const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, n) => { names.push(n); return '([^/]+)'; }) + '/?$');
    this.routes.push({ method, re, names, run: compose(handlers) });
  }
  get(...a) { this.add('GET', ...a); }
  post(...a) { this.add('POST', ...a); }
  patch(...a) { this.add('PATCH', ...a); }
  delete(...a) { this.add('DELETE', ...a); }

  // Звено конвейера: ищет маршрут для /api/*, остальные адреса отдаёт дальше (раздача клиента)
  middleware() {
    return async (ctx, next) => {
      if (!ctx.path.startsWith('/api')) return next();
      ctx.set('Cache-Control', 'no-store');
      const allowed = new Set();
      for (const route of this.routes) {
        const m = route.re.exec(ctx.path);
        if (!m) continue;
        if (route.method !== ctx.method) { allowed.add(route.method); continue; }
        ctx.params = Object.fromEntries(route.names.map((n, i) => [n, decodeURIComponent(m[i + 1])]));
        await route.run(ctx);
        return;
      }
      if (allowed.size) { ctx.set('Allow', [...allowed].join(', ')); throw new HttpError(405, 'Метод не поддерживается'); }
      throw new HttpError(404, 'Маршрут не найден');
    };
  }
}
