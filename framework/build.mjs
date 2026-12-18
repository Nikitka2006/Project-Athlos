// Сборка страниц на Tailwind CSS:
//   1) создаёт HTML (public/index.html, public/catalog.html) из data/catalog.json;
//   2) находит в нём все классы и просит Tailwind собрать только нужные правила;
//   3) сжимает результат в public/tailwind.css.
// Запуск: npm install && npm run build. Затем открыть public/index.html в браузере.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { transform } from 'esbuild';
import { compile } from 'tailwindcss';

const here = path.dirname(fileURLToPath(import.meta.url));
const catalog = JSON.parse(readFileSync(path.join(here, '..', 'data', 'catalog.json'), 'utf8'));
const money = n => n.toLocaleString('ru-RU').replace(/\s/g, '\u00a0') + '\u00a0₽';
const oldPrice = (price, d) => Math.round(price / (1 - d / 100) / 10) * 10;
const title = slug => catalog.categories.find(c => c.slug === slug).title;

/* ---------- повторяющиеся куски разметки ---------- */
const focus = 'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand';
const btn = `inline-block rounded-xl bg-brand px-7 py-3.5 text-center text-base font-bold text-white hover:bg-brand-dark ${focus}`;
const btnSm = `rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-white hover:bg-brand-dark ${focus}`;
const tub = h => `<div class="tub" style="--h:${h}px"><span>ATHLOS</span></div>`;

const nav = [['catalog.html', 'Каталог'], ...catalog.categories.map(c => ['catalog.html#' + c.slug, c.title]), ['catalog.html#sale', 'Акции']];

function layout({ pageTitle, body }) {
  const links = nav.map(([h, t]) => `<a href="${h}" class="rounded-lg px-2 py-1.5 text-sm font-semibold hover:text-brand ${focus}">${t}</a>`).join('');
  const mobileLinks = nav.map(([h, t]) => `<a href="${h}" class="block rounded-lg px-3 py-2.5 font-semibold hover:bg-sand ${focus}">${t}</a>`).join('');
  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${pageTitle} — Athlos</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="tailwind.css">
</head>
<body class="flex min-h-screen flex-col bg-paper font-sans text-base text-ink">
<header class="sticky top-0 z-10 border-b border-line bg-white">
  <div class="mx-auto flex min-h-[76px] max-w-[1296px] items-center gap-4 px-4 sm:px-6 lg:gap-7">
    <a href="index.html" class="flex items-center gap-2.5 text-xl font-extrabold tracking-[.12em] sm:text-2xl ${focus}">
      <i class="grid size-8 place-items-center rounded-full bg-brand text-base font-bold not-italic text-white">A</i>ATHLOS
    </a>
    <nav aria-label="Основное меню" class="hidden items-center gap-1 lg:flex">${links}</nav>
    <a href="catalog.html" class="ml-auto hidden rounded-full bg-night px-4 py-2.5 text-sm font-semibold whitespace-nowrap text-white sm:block ${focus}">Корзина · 0</a>
    <details class="relative ml-auto sm:ml-0 lg:hidden">
      <summary class="cursor-pointer list-none rounded-lg border border-line px-3 py-2 text-sm font-semibold marker:hidden ${focus}">Меню</summary>
      <nav aria-label="Меню для телефона" class="absolute right-0 top-full mt-2 w-64 rounded-2xl border border-line bg-white p-2 shadow-lg">${mobileLinks}</nav>
    </details>
  </div>
</header>
<main class="w-full flex-1">
${body}
</main>
<footer class="bg-night text-white">
  <div class="mx-auto grid max-w-[1296px] gap-10 px-4 pb-8 pt-14 sm:px-6 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
    <div><a href="index.html" class="text-2xl font-extrabold tracking-[.12em]">ATHLOS</a><p class="mt-2 text-sm text-[#cfcac6]">Спортивное питание с греческим характером</p></div>
    <div class="grid content-start gap-2 text-sm"><h4 class="font-bold">Каталог</h4>${catalog.categories.map(c => `<a class="text-[#cfcac6] hover:text-white" href="catalog.html#${c.slug}">${c.title}</a>`).join('')}</div>
    <div class="grid content-start gap-2 text-sm"><h4 class="font-bold">Покупателям</h4><a class="text-[#cfcac6] hover:text-white" href="catalog.html">Корзина</a><a class="text-[#cfcac6] hover:text-white" href="catalog.html">Доставка и оплата</a><a class="text-[#cfcac6] hover:text-white" href="catalog.html">Пункты выдачи</a></div>
    <div class="grid content-start gap-2 text-sm"><h4 class="font-bold">Контакты</h4><a class="text-[#cfcac6] hover:text-white" href="tel:+78000000000">+7 (800) 000-00-00</a><a class="text-[#cfcac6] hover:text-white" href="mailto:hello@athlos.shop">hello@athlos.shop</a><p class="text-[#cfcac6]">Ежедневно, 9:00–21:00</p></div>
  </div>
  <div class="mx-auto max-w-[1296px] border-t border-brand-dark px-4 py-5 text-xs text-[#cfcac6] sm:px-6">© 2026 Athlos. Учебный проект интернет-магазина спортивного питания.</div>
</footer>
</body>
</html>
`;
}

function card(p) {
  const first = p.sizes[0];
  return `<article class="flex flex-col overflow-hidden rounded-2xl border border-line bg-white">
  <a href="catalog.html" class="relative grid h-52 place-items-center bg-sand sm:h-60 ${focus}">${p.tag ? `<span class="absolute left-3.5 top-3.5 rounded-lg bg-brand px-2.5 py-1 text-[11px] font-bold text-white">${p.tag}</span>` : ''}${tub(170)}</a>
  <div class="flex flex-1 flex-col gap-1 p-5">
    <small class="text-xs text-muted">${title(p.category)}</small>
    <h3 class="text-base font-bold leading-snug"><a href="catalog.html" class="hover:text-brand">${p.name} ${first.label}</a></h3>
    <div class="text-sm text-muted">★ ${p.rating} · ${p.reviewsCount} отзывов</div>
    <div class="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
      <span><b class="text-xl">${money(first.price)}</b>${p.discountPercent ? ` <s class="text-sm text-muted">${money(oldPrice(first.price, p.discountPercent))}</s>` : ''}</span>
      <button type="button" class="${btnSm}">В корзину</button>
    </div>
  </div>
</article>`;
}

/* ---------- главная ---------- */
const byPop = [...catalog.products].sort((a, b) => b.reviewsCount - a.reviewsCount);
const home = layout({
  pageTitle: 'Спортивное питание',
  body: `<section class="bg-night text-white">
  <div class="mx-auto grid max-w-[1296px] items-center gap-8 px-4 py-12 sm:px-6 md:grid-cols-2 md:py-[72px]">
    <div>
      <h1 class="mb-5 text-[32px] leading-[1.18] font-extrabold sm:text-5xl lg:text-[56px]">Сила, достойная олимпийцев</h1>
      <p class="mb-7 max-w-xl text-base text-[#cfcac6] sm:text-lg">Протеин, креатин, аминокислоты и витамины с доставкой по всей России. Только сертифицированные добавки.</p>
      <div class="flex flex-wrap gap-3">
        <a href="catalog.html" class="${btn} w-full sm:w-auto">Перейти в каталог</a>
        <a href="catalog.html#protein" class="inline-block w-full rounded-xl border-2 border-white px-7 py-3 text-center font-bold text-white hover:bg-white hover:text-night sm:w-auto ${focus}">Выбрать протеин</a>
      </div>
    </div>
    <div class="relative hidden h-[420px] md:block" aria-hidden="true">
      <div class="absolute left-1/2 top-0 aspect-square h-full -translate-x-1/2 rounded-full bg-brand-dark"></div>
      <div class="absolute left-[14%] top-[24%]">${tub(250)}</div>
      <div class="absolute left-[56%] top-[36%]">${tub(190)}</div>
    </div>
  </div>
</section>
<section class="py-10 sm:py-14">
  <div class="mx-auto max-w-[1296px] px-4 sm:px-6">
    <h2 class="mb-6 text-2xl font-bold sm:text-[32px]">Категории</h2>
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      ${catalog.categories.map(c => `<a href="catalog.html#${c.slug}" class="grid gap-1 rounded-2xl bg-sand px-6 py-7 transition-colors hover:bg-night hover:text-white ${focus}"><b class="text-xl">${c.title}</b><small class="text-sm text-muted">${catalog.products.filter(p => p.category === c.slug).length} товара</small></a>`).join('\n      ')}
    </div>
  </div>
</section>
<section class="pb-10 sm:pb-14">
  <div class="mx-auto max-w-[1296px] px-4 sm:px-6">
    <div class="mb-6 flex flex-wrap items-baseline justify-between gap-2"><h2 class="text-2xl font-bold sm:text-[32px]">Хиты продаж</h2><a href="catalog.html" class="font-semibold text-brand hover:underline">Весь каталог</a></div>
    <div class="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
      ${byPop.slice(0, 4).map(card).join('\n      ')}
    </div>
  </div>
</section>
<section class="bg-sand py-10 sm:py-14">
  <div class="mx-auto grid max-w-[1296px] gap-6 px-4 sm:px-6 md:grid-cols-3">
    ${[['Сертифицированная продукция', 'Документы на каждую партию'], ['Доставка от 1 дня', 'Курьер, пункты выдачи и залы-партнёры'], ['Удобная оплата', 'Онлайн или при получении']].map(([a, b]) => `<div class="grid gap-1"><b class="text-lg">${a}</b><small class="text-sm text-muted">${b}</small></div>`).join('\n    ')}
  </div>
</section>`
});

/* ---------- каталог ---------- */
const brands = [...new Set(catalog.products.map(p => p.brand))];
const check = (name, label) => `<label class="flex items-center gap-2.5 text-sm"><input type="checkbox" name="${name}" class="size-4 accent-brand">${label}</label>`;
const radio = (label, on) => `<label class="flex items-center gap-2.5 text-sm"><input type="radio" name="cat" class="size-4 accent-brand"${on ? ' checked' : ''}>${label}</label>`;
const catalogPage = layout({
  pageTitle: 'Каталог',
  body: `<div class="mx-auto max-w-[1296px] px-4 pb-14 sm:px-6">
  <p class="py-5 text-sm text-muted"><a href="index.html" class="hover:text-brand">Главная</a> / Каталог</p>
  <div class="mb-6 flex flex-wrap items-end justify-between gap-4">
    <div><h1 class="text-3xl font-extrabold sm:text-[40px] sm:leading-[1.15]">Каталог</h1><small class="text-sm text-muted">${catalog.products.length} товаров</small></div>
    <label class="grid gap-1.5 text-sm font-semibold text-muted">Сортировка
      <select class="rounded-xl border border-line bg-white px-3.5 py-2.5 font-normal text-ink ${focus}"><option>По популярности</option><option>Сначала дешёвые</option><option>Сначала дорогие</option><option>По рейтингу</option></select>
    </label>
  </div>
  <div class="grid gap-6 lg:grid-cols-[260px_1fr] lg:gap-8">
    <form class="grid content-start gap-6 rounded-2xl border border-line bg-white px-5 py-6" aria-label="Фильтры">
      <div class="grid gap-2.5"><h4 class="text-sm font-bold">Категория</h4>${radio('Все', true)}${catalog.categories.map(c => radio(c.title)).join('')}</div>
      <div class="grid gap-2.5"><h4 class="text-sm font-bold">Цена, ₽</h4><div class="grid grid-cols-2 gap-2"><input type="number" min="0" placeholder="от 500" aria-label="Цена от" class="min-w-0 rounded-xl border border-line px-3 py-2.5 text-sm ${focus}"><input type="number" min="0" placeholder="до 7 000" aria-label="Цена до" class="min-w-0 rounded-xl border border-line px-3 py-2.5 text-sm ${focus}"></div></div>
      <div class="grid gap-2.5"><h4 class="text-sm font-bold">Бренд</h4>${brands.map(b => check('brand', b)).join('')}</div>
      <button type="reset" class="rounded-xl border-2 border-night px-4 py-2.5 text-sm font-bold hover:bg-night hover:text-white ${focus}">Сбросить фильтры</button>
    </form>
    <div class="grid content-start gap-5 sm:grid-cols-2 xl:grid-cols-3">
      ${catalog.products.map(card).join('\n      ')}
    </div>
  </div>
</div>`
});

writeFileSync(path.join(here, 'public', 'index.html'), home);
writeFileSync(path.join(here, 'public', 'catalog.html'), catalogPage);

/* ---------- Tailwind: собираем только те классы, что встретились в HTML ---------- */
const require = createRequire(import.meta.url);
const twDir = path.dirname(require.resolve('tailwindcss/package.json'));
const input = readFileSync(path.join(here, 'src', 'input.css'), 'utf8');
const compiler = await compile(input, {
  base: here,
  // Tailwind просит подгрузить свои файлы (@import "tailwindcss"): отдаём их из папки пакета
  async loadStylesheet(id, base) {
    const file = id === 'tailwindcss' ? path.join(twDir, 'index.css')
      : id.startsWith('tailwindcss/') ? path.join(twDir, id.slice('tailwindcss/'.length) + (id.endsWith('.css') ? '' : '.css'))
      : path.resolve(base, id);
    return { path: file, base: path.dirname(file), content: readFileSync(file, 'utf8') };
  }
});
const html = home + catalogPage;
const candidates = [...new Set(html.split(/[\s"'`<>=]+/).filter(Boolean))];
const { code } = await transform(compiler.build(candidates), { loader: 'css', minify: true });
writeFileSync(path.join(here, 'public', 'tailwind.css'), code);
console.log(`Готово: public/index.html, public/catalog.html, public/tailwind.css (${(code.length / 1024).toFixed(1)} КБ)`);
