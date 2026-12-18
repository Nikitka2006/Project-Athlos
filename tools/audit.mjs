// Аудит поисковой оптимизации, структуры и удобства использования.
//   node tools/audit.mjs [адрес] [--hash]
// Сервер должен быть запущен, клиент собран. --hash: адреса вида /#/catalog (до работы 12).
// Что проверяется: 1) что видит поисковый робот без выполнения скриптов; 2) robots.txt, sitemap.xml и коды ответов;
// 3) структура страниц и доступность в браузере; 4) контраст текста по WCAG 2.1 (NFR_U4).
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const BASE = (args.find(a => a.startsWith('http')) || 'http://localhost:3000').replace(/\/$/, '');
const HASH = args.includes('--hash');
const url = p => (HASH ? `${BASE}/#${p}` : BASE + p);
const ok = v => (v ? '✓' : '✗');
const out = [];
const say = s => out.push(s);
let problems = 0;
const check = (cond, text) => { if (!cond) problems++; say(`- ${ok(cond)} ${text}`); };

const publicPages = ['/', '/catalog', '/category/protein', '/sale', '/product/1', '/points', '/info'];
const allPages = [...publicPages, '/cart', '/login', '/register'];

/* 1. Что видит робот без JavaScript */
say('### 1. Что видит поисковый робот без выполнения скриптов\n');
say('| Адрес | Заголовок страницы | Описание | Один h1 | Текста в теле, символов | Канонический адрес |');
say('|---|---|---|---|---|---|');
const rawTitles = new Set();
for (const p of publicPages) {
  const res = await fetch(HASH ? BASE + '/' : BASE + p);
  const html = await res.text();
  const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1] || '';
  rawTitles.add(title);
  const desc = /<meta name="description" content="[^"]+"/.test(html);
  const h1 = (html.match(/<h1[\s>]/g) || []).length;
  const body = (html.match(/<body[^>]*>([\s\S]*)<\/body>/) || [])[1] || '';
  const text = body.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  say(`| ${HASH ? p + ' (фрагмент #)' : p} | ${title.slice(0, 45) || '—'} | ${ok(desc)} | ${h1 === 1 ? '✓' : '✗ (' + h1 + ')'} | ${text.length} | ${ok(/rel="canonical"/.test(html))} |`);
}
say('');
check(rawTitles.size === publicPages.length, `у каждой страницы свой заголовок в HTML, который получает робот (разных заголовков: ${rawTitles.size} из ${publicPages.length})`);
if (HASH) say('- Замечание: часть адреса после «#» на сервер не отправляется, поэтому для поисковой системы все страницы сайта выглядят как один адрес `/`.');

/* 2. Служебные файлы и коды ответов */
say('\n### 2. Служебные файлы и коды ответов\n');
const robots = await fetch(BASE + '/robots.txt'); const robotsText = await robots.text();
check(robots.status === 200 && /text\/plain/.test(robots.headers.get('content-type') || '') && /Sitemap:/i.test(robotsText), 'есть robots.txt со ссылкой на карту сайта');
const sm = await fetch(BASE + '/sitemap.xml'); const smText = await sm.text();
const smUrls = (smText.match(/<loc>/g) || []).length;
check(sm.status === 200 && /xml/.test(sm.headers.get('content-type') || '') && smUrls > 0, `есть sitemap.xml (адресов: ${smUrls})`);
for (const [p, want] of [['/product/99999', 404], ['/category/nope', 404], ['/nope/nope', 404], ['/product/1', 200]]) {
  const r = await fetch(BASE + p);
  check(r.status === want, `${p} отвечает кодом ${r.status} (нужен ${want})`);
}
const priv = await fetch(BASE + '/cart'); const privHtml = await priv.text();
check(/name="robots" content="noindex/.test(privHtml) || /noindex/.test(priv.headers.get('x-robots-tag') || ''), 'личные страницы (корзина, кабинет) закрыты от индексации');
const gz = await fetch(BASE + '/', { headers: { 'Accept-Encoding': 'gzip' } });
check(gz.headers.get('content-encoding') === 'gzip', 'сервер сжимает ответы (gzip)');
const asset = (await (await fetch(BASE + '/')).text()).match(/(?:src|href)="([^"]+\.(?:js|css))"/);
if (asset) {
  const a = await fetch(new URL(asset[1], BASE + '/'), { headers: { 'Accept-Encoding': 'gzip' } });
  check(/max-age=\d{6,}/.test(a.headers.get('cache-control') || '') && /immutable/.test(a.headers.get('cache-control') || ''), `скрипты и стили кэшируются надолго (${asset[1]}: ${a.headers.get('cache-control')})`);
  check(a.headers.get('content-encoding') === 'gzip' || a.headers.get('content-encoding') === 'br', 'скрипты и стили сжаты');
}

/* 3. Структура и доступность в браузере */
say('\n### 3. Структура и доступность (после выполнения скриптов)\n');
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await ctx.route('**/*', r => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()));
const page = await ctx.newPage();
await page.addInitScript(() => localStorage.setItem('athlos:cart', JSON.stringify([{ productId: 1, flavor: 'Шоколад', sizeIndex: 0, qty: 1 }])));
const titles = [];
const contrast = new Map();
const issues = [];
for (const p of allPages) {
  await page.goto(url(p)); await page.reload();
  await page.waitForSelector('main h1, main h2', { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => {
    const q = s => [...document.querySelectorAll(s)];
    const visible = e => { const b = e.getBoundingClientRect(); const cs = getComputedStyle(e); return b.width > 0 && b.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
    const name = e => (e.getAttribute('aria-label') || e.textContent || e.getAttribute('title') || e.getAttribute('placeholder') || '').trim();
    const heads = q('h1,h2,h3,h4').filter(visible).map(h => Number(h.tagName[1]));
    const skipped = heads.some((h, i) => i > 0 && h - heads[i - 1] > 1);
    const controls = q('input:not([type=hidden]):not([type=submit]),select,textarea').filter(visible);
    const unnamed = controls.filter(c => !(c.labels && c.labels.length) && !c.getAttribute('aria-label') && !c.getAttribute('aria-labelledby')).length;
    const buttons = q('button,a[href]').filter(visible);
    const noName = buttons.filter(b => !name(b)).length;
    const small = buttons.filter(b => { const r = b.getBoundingClientRect(); return (r.width < 24 || r.height < 24) && !(b.closest('p,li,span') && b.tagName === 'A' && getComputedStyle(b).display === 'inline'); }).length;
    // контраст
    const parse = c => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(',').map(Number); return { r: v[0], g: v[1], b: v[2], a: v.length > 3 ? v[3] : 1 }; };
    const lum = ({ r, g, b }) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const blend = (top, bottom) => ({ r: top.r * top.a + bottom.r * (1 - top.a), g: top.g * top.a + bottom.g * (1 - top.a), b: top.b * top.a + bottom.b * (1 - top.a), a: 1 });
    const bgOf = e => { let layers = []; for (let n = e; n; n = n.parentElement) { const c = parse(getComputedStyle(n).backgroundColor); if (c && c.a > 0) { layers.push(c); if (c.a === 1) break; } } let base = { r: 255, g: 255, b: 255, a: 1 }; for (const l of layers.reverse()) base = blend(l, base); return base; };
    const fails = [];
    for (const e of q('body *')) {
      if (![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
      if (!visible(e) || getComputedStyle(e).opacity === '0') continue;
      const fg0 = parse(getComputedStyle(e).color); if (!fg0) continue;
      const bg = bgOf(e); const fg = blend(fg0, bg);
      const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x); const ratio = (a + 0.05) / (b + 0.05);
      const cs = getComputedStyle(e); const size = parseFloat(cs.fontSize); const large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700);
      if (ratio < (large ? 3 : 4.5)) fails.push({ fg: `rgb(${Math.round(fg.r)},${Math.round(fg.g)},${Math.round(fg.b)})`, bg: `rgb(${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)})`, ratio: Math.round(ratio * 100) / 100, size: Math.round(size), text: e.textContent.trim().slice(0, 30) });
    }
    return {
      title: document.title, lang: document.documentElement.lang, viewport: !!document.querySelector('meta[name=viewport]'),
      desc: !!document.querySelector('meta[name=description]'), noindex: /noindex/.test(document.querySelector('meta[name=robots]')?.content || ''), h1: q('h1').filter(visible).length, skipped, unnamed, noName, small,
      main: !!document.querySelector('main'), header: !!document.querySelector('header'), footer: !!document.querySelector('footer'), nav: !!document.querySelector('nav'),
      skip: !!document.querySelector('a[href^="#"][class*=skip], a.skip-link'), fails
    };
  });
  titles.push(r.title);
  const bad = [];
  if (r.h1 !== 1) bad.push(`h1: ${r.h1}`);
  if (r.skipped) bad.push('пропущен уровень заголовка');
  if (r.unnamed) bad.push(`полей без подписи: ${r.unnamed}`);
  if (r.noName) bad.push(`кнопок и ссылок без названия: ${r.noName}`);
  if (r.small) bad.push(`элементов меньше 24×24 px: ${r.small}`);
  if (!r.main || !r.header || !r.footer || !r.nav) bad.push('нет одного из ориентиров main/header/nav/footer');
  if (!r.lang) bad.push('нет lang');
  if (!r.viewport) bad.push('нет viewport');
  if (!r.desc && !r.noindex) bad.push('нет meta description');
  issues.push([p, r.title, bad, r.skip]);
  for (const f of r.fails) { const k = `${f.fg}|${f.bg}|${f.size}`; const c = contrast.get(k) || { ...f, count: 0, pages: new Set() }; c.count++; c.pages.add(p); contrast.set(k, c); }
}
say('| Страница | Заголовок | Замечания |'); say('|---|---|---|');
for (const [p, t, bad] of issues) say(`| ${p} | ${t} | ${bad.length ? bad.join('; ') : '✓ нет'} |`);
say('');
check(new Set(titles).size === allPages.length, `заголовки вкладок уникальны (${new Set(titles).size} из ${allPages.length})`);
check(issues.every(i => i[3]), 'есть ссылка «Перейти к содержимому» для клавиатуры');
const focusOk = await page.evaluate(() => { const a = document.querySelector('a[href],button'); a.focus(); const s = getComputedStyle(a); return (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none'; });
check(focusOk, 'у сфокусированного элемента виден контур');
await browser.close();

/* 4. Контраст */
say('\n### 4. Контраст текста (WCAG 2.1, уровень AA: 4,5 для обычного текста и 3 для крупного)\n');
const list = [...contrast.values()].sort((a, b) => a.ratio - b.ratio);
check(list.length === 0, `пар цветов с недостаточным контрастом: ${list.length}`);
if (list.length) {
  say('\n| Текст | Фон | Контраст | Размер | Пример | Элементов | Страницы |'); say('|---|---|---|---|---|---|---|');
  for (const c of list) say(`| ${c.fg} | ${c.bg} | ${c.ratio} | ${c.size} px | «${c.text}» | ${c.count} | ${[...c.pages].join(', ')} |`);
}
console.log(out.join('\n'));
console.log(`\nИтого замечаний: ${problems}${list.length ? ` (и ${list.length} пар цветов с низким контрастом)` : ''}.`);
