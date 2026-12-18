// Определяет по адресу, что это за страница, какой у неё заголовок, описание, код ответа и содержимое для робота.
import { card, esc, footer, header, money, pages } from './render.js';

const SITE = 'Athlos';
const PRIVATE = new Set(['/cart', '/login', '/register', '/account', '/admin']);

export async function resolvePage(pathname, repo) {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  const [categories, products, points] = await Promise.all([repo.categories(), repo.products({}), repo.points()]);
  const wrap = (body) => `${header(categories)}${body}${footer(categories)}`;
  const page = (p, body) => ({ status: 200, robots: 'index,follow', ...p, body: wrap(body) });

  if (path === '/') {
    return page({
      title: 'Athlos — спортивное питание: протеин, креатин, аминокислоты и витамины',
      description: 'Интернет-магазин спортивного питания Athlos: протеин, креатин, аминокислоты и витамины с доставкой по России. Сертифицированные добавки, пункты выдачи и залы-партнёры.',
      canonical: '/', og: 'website', jsonld: [{ '@context': 'https://schema.org', '@type': 'Organization', name: SITE, url: '{origin}/', telephone: '+7 800 000-00-00', email: 'hello@athlos.shop' },
        { '@context': 'https://schema.org', '@type': 'WebSite', name: SITE, url: '{origin}/', potentialAction: { '@type': 'SearchAction', target: '{origin}/catalog?q={search_term_string}', 'query-input': 'required name=search_term_string' } }]
    }, pages.home({ categories, products }));
  }
  if (path === '/catalog') {
    return page({ title: `Каталог спортивного питания — ${SITE}`, description: `Каталог Athlos: ${products.length} товаров — протеин, креатин, аминокислоты, витамины. Фильтры по бренду и цене, доставка по России.`, canonical: '/catalog', og: 'website' }, pages.catalog({ categories, products }));
  }
  if (path === '/sale') {
    const sale = products.filter(p => p.discountPercent > 0);
    return page({ title: `Акции и скидки на спортивное питание — ${SITE}`, description: `Товары Athlos со скидкой до ${Math.max(...sale.map(p => p.discountPercent))}%, промокод ATHLOS10 даёт ещё 10% на заказ.`, canonical: '/sale', og: 'website' }, pages.sale({ categories, products: sale }));
  }
  let m = path.match(/^\/category\/([^/]+)$/);
  if (m) {
    const category = categories.find(c => c.slug === m[1]);
    if (!category) return notFound(categories);
    const list = products.filter(p => p.category === category.slug);
    return page({
      title: `${category.title} — купить в ${SITE}`, description: category.description, canonical: `/category/${category.slug}`, og: 'website',
      jsonld: [breadcrumbs([['Главная', '/'], ['Каталог', '/catalog'], [category.title, `/category/${category.slug}`]])]
    }, pages.category({ category, products: list, categories }));
  }
  m = path.match(/^\/product\/(\d+)$/);
  if (m) {
    const product = products.find(p => p.id === Number(m[1]));
    if (!product) return notFound(categories);
    const category = categories.find(c => c.slug === product.category);
    const url = `/product/${product.id}`;
    return page({
      title: `${product.name} — ${category.title} — ${SITE}`,
      description: `${product.name} (${product.brand}): ${category.about.description}`.slice(0, 160),
      canonical: url, og: 'product',
      jsonld: [{
        '@context': 'https://schema.org', '@type': 'Product', name: product.name, brand: { '@type': 'Brand', name: product.brand }, category: category.title,
        description: category.about.description, url: '{origin}' + url,
        offers: { '@type': 'Offer', price: product.sizes[0].price, priceCurrency: 'RUB', availability: 'https://schema.org/InStock', url: '{origin}' + url },
        aggregateRating: { '@type': 'AggregateRating', ratingValue: product.rating, reviewCount: product.reviewsCount }
      }, breadcrumbs([['Главная', '/'], ['Каталог', '/catalog'], [category.title, `/category/${category.slug}`], [product.name, url]])]
    }, pages.product({ product, category }));
  }
  if (path === '/points') {
    return page({ title: `Пункты выдачи и залы-партнёры — ${SITE}`, description: `${points.length} пунктов выдачи и залов-партнёров Athlos: адреса и часы работы, получение заказа бесплатно.`, canonical: '/points', og: 'website' }, pages.points({ points }));
  }
  if (path === '/info' || path === '/info/delivery' || path === '/info/returns') {
    return page({ title: `Доставка, оплата и возврат — ${SITE}`, description: 'Курьер доставляет заказ на следующий день, от 3 000 ₽ бесплатно. Оплата картой или при получении, возврат в течение 14 дней.', canonical: '/info', og: 'website' }, pages.info());
  }
  if (PRIVATE.has(path)) {
    const titles = { '/cart': 'Корзина', '/login': 'Вход', '/register': 'Регистрация', '/account': 'Личный кабинет', '/admin': 'Панель сотрудника' };
    return { status: 200, robots: 'noindex,nofollow', title: `${titles[path]} — ${SITE}`, description: '', canonical: null, og: null, body: wrap(pages.private()) };
  }
  return notFound(categories);
}

function notFound(categories) {
  return { status: 404, robots: 'noindex,nofollow', title: `Страница не найдена — ${SITE}`, description: '', canonical: null, og: null, body: `${header(categories)}${pages.notFound()}${footer(categories)}` };
}

const breadcrumbs = items => ({
  '@context': 'https://schema.org', '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name, item: '{origin}' + url }))
});

// Вставляет данные страницы в собранный index.html
export function fillTemplate(html, page, origin) {
  const url = p => origin + p;
  const head = [];
  if (page.description) head.push(`<meta name="description" content="${esc(page.description)}">`);
  head.push(`<meta name="robots" content="${page.robots}">`);
  if (page.canonical) head.push(`<link rel="canonical" href="${esc(url(page.canonical))}">`);
  if (page.og) {
    head.push(`<meta property="og:site_name" content="${SITE}">`, `<meta property="og:locale" content="ru_RU">`, `<meta property="og:type" content="${page.og}">`,
      `<meta property="og:title" content="${esc(page.title)}">`, `<meta property="og:description" content="${esc(page.description)}">`, `<meta property="og:url" content="${esc(url(page.canonical))}">`, '<meta name="twitter:card" content="summary">');
  }
  for (const data of page.jsonld || []) head.push(`<script type="application/ld+json">${JSON.stringify(data).replace(/{origin}/g, origin).replace(/</g, '\\u003c')}</script>`);
  return html
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(page.title)}</title>`)
    .replace(/<meta name="description"[^>]*>\s*/, '')
    .replace('<!--SEO_HEAD-->', head.join('\n'))
    .replace('<!--SEO_BODY-->', page.body);
}
export { card, money };
