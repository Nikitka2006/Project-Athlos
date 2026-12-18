// Установка, настройка и наполнение WordPress + WooCommerce (работа 9).
//   node cms/setup.mjs
// Нужны Docker и интернет (скачиваются образы, плагин WooCommerce и русский язык). Скрипт можно запускать повторно:
// то, что уже создано, пропускается. Каталог товаров берётся из data/catalog.json, как и у приложения из работ 6–8.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const catalog = JSON.parse(readFileSync(path.join(here, '..', 'data', 'catalog.json'), 'utf8'));
const compose = ['compose', '-f', path.join(here, 'docker-compose.yml')];

const SITE = process.env.WP_URL || 'http://localhost:8080';
const ADMIN = { user: 'admin', password: process.env.WP_ADMIN_PASSWORD || 'Athlos-Admin-2026', email: 'admin@athlos.shop' };
const MANAGER = { user: 'manager', password: process.env.WP_MANAGER_PASSWORD || 'Athlos-Manager-2026', email: 'manager@athlos.shop' };

const log = msg => console.log('› ' + msg);
function docker(args, { inherit = false } = {}) {
  const r = spawnSync('docker', args, { encoding: 'utf8', stdio: inherit ? 'inherit' : 'pipe' });
  if (r.error) { console.error('Не удалось запустить docker: ' + r.error.message + '. Установите Docker Desktop и запустите его.'); process.exit(1); }
  return r;
}
// wp(...) — команда WP-CLI внутри контейнера; возвращает { ok, out, err }
function wp(...args) {
  const r = docker([...compose, 'run', '--rm', '-T', 'wpcli', 'php', '-d', 'memory_limit=512M', '/usr/local/bin/wp', ...args]);
  return { ok: r.status === 0, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
}
function wpOrDie(...args) {
  const r = wp(...args);
  if (!r.ok) { console.error(`Команда не выполнена: wp ${args.join(' ')}\n${r.err || r.out}`); process.exit(1); }
  return r.out;
}
const wc = (...args) => wpOrDie('wc', ...args, `--user=${ADMIN.user}`);
const money = n => n.toLocaleString('ru-RU').replace(/\s/g, ' ');
const oldPrice = (price, d) => Math.round(price / (1 - d / 100) / 10) * 10;

/* 1. Контейнеры */
log('Запускаю WordPress и базу данных (первый запуск скачивает образы, это несколько минут)');
if (docker([...compose, 'up', '-d', 'db', 'wordpress'], { inherit: true }).status !== 0) process.exit(1);

log('Жду, пока сайт ответит');
if (!process.env.CMS_SKIP_WAIT) {
  let ready = false;
  for (let i = 0; i < 60 && !ready; i++) {
    try { ready = (await fetch(SITE + '/wp-admin/install.php')).ok; } catch { /* ещё не запустился */ }
    if (!ready) await new Promise(r => setTimeout(r, 3000));
  }
  if (!ready) { console.error('Сайт не ответил за 3 минуты. Посмотрите логи: docker compose -f cms/docker-compose.yml logs'); process.exit(1); }
}

/* 2. Установка WordPress */
if (wp('core', 'is-installed').ok) {
  log('WordPress уже установлен');
} else {
  log('Устанавливаю WordPress');
  wpOrDie('core', 'install', `--url=${SITE}`, '--title=Athlos', `--admin_user=${ADMIN.user}`, `--admin_password=${ADMIN.password}`, `--admin_email=${ADMIN.email}`, '--skip-email');
}

log('Настраиваю язык, часовой пояс и адреса страниц');
wp('language', 'core', 'install', 'ru_RU');
wp('site', 'switch-language', 'ru_RU');
wpOrDie('option', 'update', 'blogdescription', 'Спортивное питание с греческим характером');
wpOrDie('option', 'update', 'timezone_string', 'Europe/Moscow');
wpOrDie('rewrite', 'structure', '/%postname%/');

/* 3. WooCommerce */
if (wp('plugin', 'is-active', 'woocommerce').ok) {
  log('WooCommerce уже включён');
} else {
  log('Устанавливаю WooCommerce');
  wpOrDie('plugin', 'install', 'woocommerce', '--activate');
}
log('Настраиваю магазин: рубли, Россия, цены без копеек');
for (const [key, value] of [
  ['woocommerce_default_country', 'RU'], ['woocommerce_currency', 'RUB'], ['woocommerce_currency_pos', 'right_space'],
  ['woocommerce_price_thousand_sep', ' '], ['woocommerce_price_decimal_sep', ','], ['woocommerce_price_num_decimals', '0'],
  ['woocommerce_weight_unit', 'kg'], ['woocommerce_calc_taxes', 'no']
]) wpOrDie('option', 'update', key, value);
wp('rewrite', 'flush', '--hard');

/* 3а. Тема и плагины (работа 10) */
if (wp('theme', 'is-installed', 'storefront').ok) {
  log('Тема Storefront уже установлена');
} else {
  log('Устанавливаю тему Storefront (родитель для нашей дочерней темы)');
  wpOrDie('theme', 'install', 'storefront');
}
log('Включаю дочернюю тему athlos-child и плагин athlos-extras (написаны вручную, лежат в cms/wp-content)');
wpOrDie('theme', 'activate', 'athlos-child');
wpOrDie('plugin', 'activate', 'athlos-extras');
if (!wp('plugin', 'is-active', 'contact-form-7').ok) {
  log('Устанавливаю плагин Contact Form 7 (форма «Задать вопрос»)');
  wpOrDie('plugin', 'install', 'contact-form-7', '--activate');
}

// Несущественные шаги не должны останавливать установку: при ошибке сообщаем, как сделать то же в админ-панели
function optional(what, manual, fn) {
  try { fn(); } catch (err) { console.warn(`! Не удалось: ${what}. Сделайте вручную: ${manual}`); }
}
const wcSoft = (...args) => { const r = wp('wc', ...args, `--user=${ADMIN.user}`); if (!r.ok) throw new Error(r.err || r.out); return r.out; };

optional('настроить доставку', 'WooCommerce → Настройки → Доставка → «Остальные регионы»: добавить «Фиксированная ставка» 300 и «Бесплатная доставка» от 3000', () => {
  const methods = JSON.parse(wcSoft('shipping_zone_method', 'list', '0', '--format=json') || '[]').map(m => m.method_id);
  if (!methods.includes('flat_rate')) wcSoft('shipping_zone_method', 'create', '0', '--method_id=flat_rate', '--settings={"cost":"300"}', '--porcelain');
  if (!methods.includes('free_shipping')) wcSoft('shipping_zone_method', 'create', '0', '--method_id=free_shipping', '--settings={"requires":"min_amount","min_amount":"3000"}', '--porcelain');
});
optional('создать купон ATHLOS10', 'Маркетинг → Купоны → Добавить: код ATHLOS10, процентная скидка 10', () => {
  if (!wcSoft('shop_coupon', 'list', '--code=ATHLOS10', '--format=ids')) {
    wcSoft('shop_coupon', 'create', '--code=ATHLOS10', '--discount_type=percent', '--amount=10', '--porcelain');
  }
});

/* 4. Категории */
log('Создаю категории');
const existing = JSON.parse(wc('product_cat', 'list', '--format=json', '--per_page=100') || '[]');
const catIds = {};
for (const c of catalog.categories) {
  const found = existing.find(e => e.name === c.title);
  catIds[c.slug] = found ? found.id : Number(wc('product_cat', 'create', `--name=${c.title}`, `--description=${c.description}`, '--porcelain'));
}

/* 5. Товары */
log('Создаю товары');
let created = 0;
for (const p of catalog.products) {
  const sku = 'ATH-' + p.id;
  if (wc('product', 'list', `--sku=${sku}`, '--format=ids')) continue;
  const first = p.sizes[0];
  const about = catalog.categories.find(c => c.slug === p.category).about;
  const args = [
    'product', 'create',
    `--name=${p.name} ${first.label}`, '--type=simple', '--status=publish', `--sku=${sku}`,
    `--regular_price=${p.discountPercent ? oldPrice(first.price, p.discountPercent) : first.price}`,
    `--description=${about.description}\n\nСостав: ${about.composition}\n\nПрименение: ${about.usage}`,
    `--short_description=Бренд: ${p.brand}. Вкусы: ${p.flavors.join(', ')}. Объёмы: ${p.sizes.map(s => `${s.label} — ${money(s.price)} ₽`).join('; ')}.`,
    `--categories=${JSON.stringify([{ id: catIds[p.category] }])}`
  ];
  if (p.discountPercent) args.push(`--sale_price=${first.price}`);
  wc(...args, '--porcelain');
  created++;
}
log(`Товаров создано: ${created}, уже было: ${catalog.products.length - created}`);

/* 6. Страницы */
log('Создаю страницы');
const pages = [
  ['delivery', 'Доставка и оплата', 'Курьер привозит заказ на следующий день. Стоимость доставки 300 ₽, а при заказе от 3 000 ₽ она бесплатная. Заказ можно бесплатно забрать в пункте выдачи или зале-партнёре.\n\nОплатить можно картой на сайте или при получении.'],
  ['returns', 'Возврат', 'Непрошедшие срок годности товары в закрытой упаковке можно вернуть в течение 14 дней. Напишите нам на hello@athlos.shop, и мы подскажем, как оформить возврат.'],
  ['contacts', 'Контакты', 'Телефон: +7 (800) 000-00-00\n\nПочта: hello@athlos.shop\n\nЕжедневно, 9:00–21:00.\n\n[athlos_promo]'],
  ['ask', 'Задать вопрос', 'Напишите нам, и мы ответим на почту в течение дня.']
];
for (const [slug, title, content] of pages) {
  if (wpOrDie('post', 'list', '--post_type=page', `--name=${slug}`, '--format=ids')) continue;
  wpOrDie('post', 'create', '--post_type=page', '--post_status=publish', `--post_name=${slug}`, `--post_title=${title}`, `--post_content=${content}`, '--porcelain');
}

// Форма Contact Form 7 на странице «Задать вопрос»: берём форму, которую плагин создаёт при установке
optional('поместить форму на страницу «Задать вопрос»', 'Контакты → Контактные формы: скопируйте шорткод формы и вставьте его на страницу «Задать вопрос»', () => {
  const formId = wpOrDie('post', 'list', '--post_type=wpcf7_contact_form', '--format=ids').split(/\s+/)[0];
  const pageId = wpOrDie('post', 'list', '--post_type=page', '--name=ask', '--format=ids').split(/\s+/)[0];
  if (formId && pageId) {
    const current = wpOrDie('post', 'get', pageId, '--field=post_content');
    if (!current.includes('[contact-form-7')) wpOrDie('post', 'update', pageId, `--post_content=${current}\n\n[contact-form-7 id="${formId}" title="Задать вопрос"]`);
  }
});

/* 7. Сотрудник магазина: роль shop_manager соответствует роли «менеджер» приложения */
if (!wp('user', 'get', MANAGER.user).ok) {
  log('Создаю менеджера магазина');
  wpOrDie('user', 'create', MANAGER.user, MANAGER.email, '--role=shop_manager', `--user_pass=${MANAGER.password}`, '--display_name=Менеджер Athlos');
}

console.log(`
Готово.
  Сайт:           ${SITE}
  Магазин:        ${SITE}/shop/
  Админ-панель:   ${SITE}/wp-admin/
  Администратор:  ${ADMIN.user} / ${ADMIN.password}
  Менеджер:       ${MANAGER.user} / ${MANAGER.password}
  Тема:           Storefront + дочерняя Athlos (cms/wp-content/themes/athlos-child)
  Свой плагин:    Athlos Extras (cms/wp-content/plugins/athlos-extras)
  Промокод:       ATHLOS10 (скидка 10%)
`);
