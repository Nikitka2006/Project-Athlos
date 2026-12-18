// HTML для поисковых роботов и для первого экрана: та же разметка и те же классы, что у React-клиента,
// поэтому страница выглядит одинаково до и после загрузки скриптов. Клиент потом заменяет её своей.
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export { esc };

export const money = n => n.toLocaleString('ru-RU') + ' ₽';
const oldPrice = (price, d) => Math.round(price / (1 - d / 100) / 10) * 10;
const plural = n => (n % 10 === 1 && n % 100 !== 11 ? 'товар' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'товара' : 'товаров');
const tub = h => `<div class="tub" style="--h:${h}px"><span>ATHLOS</span></div>`;

export function header(categories) {
  return `<header class="site"><div class="wrap bar"><a class="logo" href="/"><i>A</i>ATHLOS</a>
<nav aria-label="Основное меню"><a href="/catalog">Каталог</a>${categories.map(c => `<a href="/category/${c.slug}">${esc(c.title)}</a>`).join('')}<a href="/sale">Акции</a></nav>
<form class="search" action="/catalog" role="search"><input name="q" placeholder="Поиск товаров" aria-label="Поиск товаров"></form>
<a class="login-link" href="/login">Войти</a><a class="cart-link" href="/cart">Корзина · <span class="cart-count">0</span></a></div></header>`;
}

export function footer(categories) {
  return `<footer class="site-f"><div class="wrap foot">
<div><a class="logo" href="/"><i>A</i>ATHLOS</a><p>Спортивное питание с греческим характером</p></div>
<div><h2>Каталог</h2>${categories.map(c => `<a href="/category/${c.slug}">${esc(c.title)}</a>`).join('')}</div>
<div><h2>Покупателям</h2><a href="/cart">Корзина</a><a href="/info/delivery">Доставка и оплата</a><a href="/info/returns">Возврат</a><a href="/points">Пункты выдачи и залы</a><a href="/login">Личный кабинет</a></div>
<div><h2>Контакты</h2><a href="tel:+78000000000">+7 (800) 000-00-00</a><a href="mailto:hello@athlos.shop">hello@athlos.shop</a><p>Ежедневно, 9:00–21:00</p></div>
</div><div class="wrap copy">© 2026 Athlos. Учебный проект интернет-магазина спортивного питания.</div></footer>`;
}

export function card(p, categories) {
  const first = p.sizes[0];
  const cat = categories.find(c => c.slug === p.category);
  return `<article class="card"><a class="card-img" href="/product/${p.id}">${p.tag ? `<span class="badge">${esc(p.tag)}</span>` : ''}${tub(170)}</a>
<div class="card-body"><small>${esc(cat ? cat.title : '')}</small><h3><a href="/product/${p.id}">${esc(p.name)} ${esc(first.label)}</a></h3>
<div class="rate">★ ${p.rating} · ${p.reviewsCount} отзывов</div>
<div class="buy"><span><b>${money(first.price)}</b>${p.discountPercent > 0 ? ` <s>${money(oldPrice(first.price, p.discountPercent))}</s>` : ''}</span><button class="btn sm" type="button">В корзину</button></div></div></article>`;
}

const crumbs = items => `<p class="crumbs">${items.map(([href, t]) => (href ? `<a href="${href}">${esc(t)}</a>` : `<span>${esc(t)}</span>`)).join(' / ')}</p>`;
const grid = (list, categories) => `<div class="grid">${list.map(p => card(p, categories)).join('')}</div>`;

export const pages = {
  home({ categories, products }) {
    return `<main id="main"><section class="hero"><div class="wrap"><div><h1>Сила, достойная олимпийцев</h1>
<p>Протеин, креатин, аминокислоты и витамины с доставкой по всей России. Только сертифицированные добавки.</p>
<div class="actions"><a class="btn" href="/catalog">Перейти в каталог</a><a class="btn ghost" href="/category/protein">Выбрать протеин</a></div></div>
<div class="hero-art" aria-hidden="true"><div style="position:absolute;left:14%;top:24%">${tub(250)}</div><div style="position:absolute;left:56%;top:36%">${tub(190)}</div></div></div></section>
<section class="sec"><div class="wrap"><div class="sec-head"><h2>Категории</h2></div><div class="cats">${categories.map(c => { const n = products.filter(p => p.category === c.slug).length; return `<a class="cat" href="/category/${c.slug}"><b>${esc(c.title)}</b><small>${n} ${plural(n)}</small></a>`; }).join('')}</div></div></section>
<section class="sec"><div class="wrap"><div class="sec-head"><h2>Хиты продаж</h2><a class="more" href="/catalog">Весь каталог</a></div>${grid(products.slice(0, 4), categories)}</div></section>
<section class="sec alt"><div class="wrap perks"><a href="/info/returns"><b>Сертифицированная продукция</b><small>Документы на каждую партию</small></a><a href="/points"><b>Доставка от 1 дня</b><small>Курьер, пункты выдачи и залы-партнёры</small></a><a href="/info/delivery"><b>Удобная оплата</b><small>Онлайн или при получении</small></a></div></section></main>`;
  },
  catalog({ categories, products }) {
    return `<main id="main" class="wrap">${crumbs([['/', 'Главная'], ['/catalog', 'Каталог']])}<div class="toolbar"><div><h1>Каталог</h1><small>${products.length} ${plural(products.length)}</small></div></div>
<h2 class="sr-only">Товары</h2>${grid(products, categories)}</main>`;
  },
  category({ category, products, categories }) {
    return `<main id="main" class="catpage"><section class="cat-hero"><div class="wrap">${crumbs([['/', 'Главная'], ['/catalog', 'Каталог'], [null, category.title]])}<h1>${esc(category.title)}</h1><p>${esc(category.description)}</p></div></section>
<div class="wrap"><div class="toolbar"><small>${products.length} ${plural(products.length)}</small></div><h2 class="sr-only">Товары</h2>${grid(products, categories)}
<section class="tip"><h2>Как принимать</h2><p>${esc(category.about.usage)}</p></section></div></main>`;
  },
  sale({ categories, products }) {
    return `<main id="main" class="catpage"><section class="cat-hero"><div class="wrap">${crumbs([['/', 'Главная'], ['/catalog', 'Каталог'], [null, 'Акции']])}<h1>Акции</h1><p>Товары со скидкой. Выбирайте и экономьте.</p></div></section>
<div class="wrap"><h2 class="sr-only">Товары</h2>${grid(products, categories)}<div class="panel tip"><h2>Промокод ATHLOS10</h2><p>Дополнительная скидка 10% на весь заказ. Введите код в корзине.</p></div></div></main>`;
  },
  product({ product: p, category }) {
    const price = p.sizes[0].price;
    return `<main id="main" class="wrap">${crumbs([['/', 'Главная'], ['/catalog', 'Каталог'], [`/category/${category.slug}`, category.title], [null, p.name]])}
<div class="product"><div class="gallery">${tub(380)}</div><div class="info"><small>${esc(category.title)}</small><h1>${esc(p.name)}</h1>
<div class="rate">★ ${p.rating} · ${p.reviewsCount} отзывов · В наличии</div>
<div class="price"><b>${money(price)}</b>${p.discountPercent > 0 ? `<s>${money(oldPrice(price, p.discountPercent))}</s><span class="badge">−${p.discountPercent}%</span>` : ''}</div>
<div class="opt"><h2>Вкус</h2><p>${p.flavors.map(esc).join(', ')}</p></div><div class="opt"><h2>Объём</h2><p>${p.sizes.map(s => `${esc(s.label)} — ${money(s.price)}`).join('; ')}</p></div>
<dl class="facts"><div><dt>Бренд</dt><dd>${esc(p.brand)}</dd></div><div><dt>Категория</dt><dd>${esc(category.title)}</dd></div><div><dt>Доставка</dt><dd>Завтра, бесплатно от 3 000 ₽</dd></div></dl></div></div>
<div class="tabs"><div class="tabpanel"><h2>Описание</h2><p>${esc(category.about.description)}</p><h2>Состав</h2><p>${esc(category.about.composition)}</p><h2>Применение</h2><p>${esc(category.about.usage)}</p></div></div></main>`;
  },
  info() {
    return `<main id="main" class="wrap info-page">${crumbs([['/', 'Главная'], [null, 'Доставка, оплата и возврат']])}
<section id="delivery"><h1>Доставка и оплата</h1><p>Курьер привозит заказ на следующий день. Стоимость доставки 300 ₽, а при заказе от 3 000 ₽ она бесплатная. Заказ можно бесплатно забрать в <a href="/points">пункте выдачи или зале-партнёре</a>.</p><p>Оплатить можно картой на сайте или при получении.</p></section>
<section id="returns"><h2>Возврат</h2><p>Непрошедшие срок годности товары в закрытой упаковке можно вернуть в течение 14 дней. Напишите нам через форму на странице или на hello@athlos.shop.</p></section></main>`;
  },
  points({ points }) {
    return `<main id="main" class="wrap">${crumbs([['/', 'Главная'], [null, 'Пункты выдачи и залы']])}<h1>Пункты выдачи и залы</h1>
<p class="lead">Заберите заказ в удобном пункте выдачи или в зале-партнёре. Получение бесплатное. Адреса демонстрационные.</p>
<h2 class="sr-only">Список пунктов</h2><div class="grid points">${points.map(p => `<article class="point"><span class="badge">${p.type === 'gym' ? 'Спортзал' : 'Пункт выдачи'}</span><h3>${esc(p.name)}</h3><p>${esc(p.city)}, ${esc(p.address)}</p><small>${esc(p.hours)}</small></article>`).join('')}</div></main>`;
  },
  private() { return '<main id="main" class="wrap"><div class="state">Загрузка…</div></main>'; },
  notFound() { return '<main id="main" class="wrap"><div class="panel auth"><h1>Страница не найдена</h1><p>Возможно, адрес набран с ошибкой.</p><a class="btn" href="/">На главную</a></div></main>'; }
};
