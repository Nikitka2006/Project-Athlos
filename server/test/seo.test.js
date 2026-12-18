// Поисковая оптимизация и скорость: заголовки страниц, robots.txt, sitemap.xml, коды ответов, сжатие, кэширование
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import { after, before, describe, it } from 'node:test';
import { startServer } from './helpers.js';

let s, api;
before(async () => { s = await startServer(); api = s.api; });
after(() => s.close());

const page = async (p, headers = {}) => { const r = await fetch(s.url + p, { headers }); return { status: r.status, headers: r.headers, html: await r.text() }; };

describe('SEO: у каждой страницы свои заголовок, описание и содержимое для робота', () => {
  it('главная: заголовок, описание, канонический адрес, Open Graph, микроразметка организации', async () => {
    const r = await page('/');
    assert.equal(r.status, 200);
    assert.match(r.html, /<title>Athlos — спортивное питание: протеин/);
    assert.match(r.html, /<meta name="description" content="Интернет-магазин спортивного питания Athlos/);
    assert.match(r.html, /<link rel="canonical" href="http:\/\/127\.0\.0\.1:\d+\/">/);
    assert.match(r.html, /<meta property="og:title"/);
    assert.match(r.html, /"@type":"Organization"/);
    assert.equal((r.html.match(/<h1[ >]/g) || []).length, 1);
    assert.match(r.html, /Сила, достойная олимпийцев/, 'текст есть в HTML без выполнения скриптов');
  });

  it('карточка товара: название, цена в микроразметке Product, рейтинг, хлебные крошки', async () => {
    const r = await page('/product/1');
    assert.equal(r.status, 200);
    assert.match(r.html, /<title>Olympus Whey Isolate — Протеин — Athlos<\/title>/);
    const ld = [...r.html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map(m => JSON.parse(m[1]));
    const product = ld.find(x => x['@type'] === 'Product');
    assert.equal(product.name, 'Olympus Whey Isolate');
    assert.equal(product.offers.price, 3490);
    assert.equal(product.offers.priceCurrency, 'RUB');
    assert.equal(product.aggregateRating.ratingValue, 4.8);
    assert.ok(ld.some(x => x['@type'] === 'BreadcrumbList'));
    assert.match(product.url, /^http:\/\/127\.0\.0\.1:\d+\/product\/1$/);
    assert.match(r.html, /<h1>Olympus Whey Isolate<\/h1>/);
  });

  it('заголовки всех публичных страниц различаются', async () => {
    const titles = [];
    for (const p of ['/', '/catalog', '/sale', '/points', '/info', '/category/protein', '/category/creatine', '/product/1', '/product/2']) {
      const r = await page(p);
      assert.equal(r.status, 200, p);
      titles.push(r.html.match(/<title>([^<]*)<\/title>/)[1]);
    }
    assert.equal(new Set(titles).size, titles.length);
  });

  it('каталог с поиском в адресе остаётся одной страницей: канонический адрес без параметров', async () => {
    assert.match((await page('/catalog?q=whey')).html, /rel="canonical" href="http:\/\/[^"]+\/catalog"/);
  });

  it('товар с опасным названием: разметка экранируется', async () => {
    const login = await api('POST', '/api/auth/login', { body: { email: 'admin@athlos.shop', password: 'Admin2026!' } });
    const created = await api('POST', '/api/admin/products', { token: login.data.token, body: { name: '<script>alert(1)</script> "Тест"', brand: 'X<b>', category: 'protein', sizes: [{ label: '1 кг', price: 100 }], flavors: ['Шоколад'] } });
    assert.equal(created.status, 201);
    const r = await page('/product/' + created.data.id);
    assert.equal(r.html.includes('<script>alert(1)</script>'), false);
    assert.match(r.html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
    assert.equal(r.html.includes('X<b>'), false);
    await api('DELETE', '/api/admin/products/' + created.data.id, { token: login.data.token });
  });
});

describe('SEO: коды ответов и служебные файлы', () => {
  it('несуществующие страницы отвечают 404, существующие 200', async () => {
    for (const [p, code] of [['/product/99999', 404], ['/category/nope', 404], ['/nope', 404], ['/nope/nope', 404], ['/info/nope', 404], ['/product/1', 200], ['/category/protein', 200], ['/info/returns', 200]]) {
      assert.equal((await page(p)).status, code, p);
    }
  });
  it('личные страницы закрыты от индексации', async () => {
    for (const p of ['/cart', '/account', '/admin', '/login', '/register']) {
      const r = await page(p);
      assert.equal(r.status, 200, p);
      assert.match(r.html, /<meta name="robots" content="noindex,nofollow">/, p);
      assert.equal(r.headers.get('x-robots-tag'), 'noindex', p);
    }
    assert.match((await page('/nope')).html, /noindex/);
  });
  it('robots.txt закрывает служебное и указывает карту сайта', async () => {
    const r = await page('/robots.txt');
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type'), /text\/plain/);
    for (const d of ['Disallow: /api/', 'Disallow: /cart', 'Disallow: /account', 'Disallow: /admin']) assert.ok(r.html.includes(d), d);
    assert.match(r.html, /Sitemap: http:\/\/127\.0\.0\.1:\d+\/sitemap\.xml/);
  });
  it('sitemap.xml содержит страницы, категории и все товары', async () => {
    const r = await page('/sitemap.xml');
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type'), /xml/);
    const urls = [...r.html.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
    assert.equal(urls.length, 5 + 4 + 12);
    assert.ok(urls.every(u => /^http:\/\/127\.0\.0\.1:\d+\//.test(u)));
    assert.ok(urls.some(u => u.endsWith('/product/12')) && urls.some(u => u.endsWith('/category/vitamins')));
    assert.ok(!urls.some(u => /cart|account|admin|login/.test(u)));
  });
  it('адрес сайта можно задать настройкой SITE_URL', async () => {
    const other = await startServer({ siteUrl: 'https://athlos.example' });
    try {
      const r = await fetch(other.url + '/product/1');
      assert.match(await r.text(), /rel="canonical" href="https:\/\/athlos\.example\/product\/1"/);
      assert.match(await (await fetch(other.url + '/robots.txt')).text(), /Sitemap: https:\/\/athlos\.example\/sitemap\.xml/);
    } finally { await other.close(); }
  });
});

describe('скорость: сжатие и кэширование', () => {
  it('ответы API сжимаются, если браузер это поддерживает', async () => {
    const plain = await fetch(s.url + '/api/products', { headers: { 'Accept-Encoding': 'identity' } });
    assert.equal(plain.headers.get('content-encoding'), null);
    const raw = await plain.text();
    const res = await fetch(s.url + '/api/products', { headers: { 'Accept-Encoding': 'gzip' }, });
    // fetch сам распаковывает, поэтому проверяем сырой ответ через заголовок и размер
    assert.equal(res.headers.get('vary'), 'Accept-Encoding');
    assert.equal(await res.text(), raw, 'после распаковки данные те же');
    const http = await import('node:http');
    const bytes = await new Promise(resolve => http.get(s.url + '/api/products', { headers: { 'Accept-Encoding': 'gzip' } }, r => {
      const chunks = []; r.on('data', c => chunks.push(c)); r.on('end', () => resolve({ enc: r.headers['content-encoding'], body: Buffer.concat(chunks) }));
    }));
    assert.equal(bytes.enc, 'gzip');
    assert.ok(bytes.body.length < raw.length / 2, `сжатие: ${bytes.body.length} из ${raw.length}`);
    assert.equal(gunzipSync(bytes.body).toString(), raw);
  });
  it('маленькие ответы не сжимаются', async () => {
    assert.equal((await fetch(s.url + '/api/health', { headers: { 'Accept-Encoding': 'gzip' } })).headers.get('content-encoding'), null);
  });
  it('метка версии (ETag): повторный запрос без изменений получает 304', async () => {
    const first = await fetch(s.url + '/api/products');
    const etag = first.headers.get('etag');
    assert.ok(etag);
    assert.equal(first.headers.get('cache-control'), 'no-cache');
    const second = await fetch(s.url + '/api/products', { headers: { 'If-None-Match': etag } });
    assert.equal(second.status, 304);
    assert.equal((await second.text()), '');
    const changed = await fetch(s.url + '/api/products?sort=asc', { headers: { 'If-None-Match': etag } });
    assert.equal(changed.status, 200, 'другой ответ — другая метка');
  });
  it('личные данные и служебные ответы не кэшируются', async () => {
    const login = await api('POST', '/api/auth/login', { body: { email: 'manager@athlos.shop', password: 'Manager2026!' } });
    const r = await fetch(s.url + '/api/staff/orders', { headers: { Authorization: 'Bearer ' + login.data.token } });
    assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.equal(r.headers.get('etag'), null);
  });
  it('файлы с хэшем в имени кэшируются на год и сжимаются; страницы приложения не кэшируются', async () => {
    const http = await import('node:http');
    const a = await new Promise(resolve => http.get(s.url + '/assets/app-ABC123.js', { headers: { 'Accept-Encoding': 'br, gzip' } }, r => { r.resume(); r.on('end', () => resolve(r.headers)); }));
    assert.match(a['cache-control'], /max-age=31536000, immutable/);
    assert.equal(a['content-encoding'], 'br');
    assert.ok(Number(a['content-length']) < 500);
    const etag = a.etag;
    assert.equal((await fetch(s.url + '/assets/app-ABC123.js', { headers: { 'If-None-Match': etag } })).status, 304);
    assert.equal((await fetch(s.url + '/')).headers.get('cache-control'), 'no-cache');
  });
});
