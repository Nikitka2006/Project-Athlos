// Публичные маршруты: каталог, пункты выдачи, промокоды
import { HttpError } from '../http/errors.js';
import { SORTS } from '../repo/filter.js';
import { intParam } from '../validation.js';
import { bodyOf, idParam } from './util.js';

// Публичные данные каталога: браузер может хранить копию, но каждый раз спрашивает, не изменилась ли она (ETag)
const revalidate = ctx => { ctx.etag = true; ctx.set('Cache-Control', 'no-cache'); };

export function catalogRoutes(router, { repo }) {
  router.get('/api/health', async ctx => ctx.ok({ status: 'ok', storage: repo.kind }));

  router.get('/api/categories', async ctx => { revalidate(ctx); ctx.ok(await repo.categories()); });

  // GET /api/products?category=protein&q=whey&brand=Olympus,Zeus&min=500&max=5000&sort=asc&sale=1
  router.get('/api/products', async ctx => {
    const sp = ctx.url.searchParams;
    const sort = sp.get('sort') || 'pop';
    if (!SORTS.includes(sort)) throw new HttpError(422, 'Неизвестная сортировка', { sort: 'Допустимо: ' + SORTS.join(', ') });
    revalidate(ctx);
    ctx.ok(await repo.products({
      category: sp.get('category') || undefined,
      q: (sp.get('q') || '').slice(0, 100),
      brand: sp.getAll('brand').flatMap(b => b.split(',')).map(b => b.trim()).filter(Boolean),
      min: intParam(sp.get('min'), 'min'),
      max: intParam(sp.get('max'), 'max'),
      sort,
      sale: ['1', 'true'].includes(sp.get('sale'))
    }));
  });

  router.get('/api/products/:id', async ctx => {
    const product = await repo.product(idParam(ctx));
    if (!product) throw new HttpError(404, 'Товар не найден');
    revalidate(ctx);
    ctx.ok(product);
  });

  router.get('/api/points', async ctx => { revalidate(ctx); ctx.ok(await repo.points()); });

  router.post('/api/promo/check', async ctx => {
    const code = bodyOf(ctx).code;
    const promo = typeof code === 'string' && code.trim() ? await repo.promo(code) : null;
    ctx.ok(promo ? { valid: true, percent: promo.percent } : { valid: false, percent: 0 });
  });
}
