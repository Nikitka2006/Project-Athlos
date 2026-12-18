// Раздача собранного клиента (client/dist) с того же адреса, что и API.
//  - файлы с версией в имени (assets/app-3F2A1B.js) кэшируются на год: при изменении кода имя меняется;
//  - текстовые файлы сжимаются (brotli или gzip), результат запоминается;
//  - адреса страниц получают заголовок, описание и содержимое для поисковых роботов (seo/pages.js);
//  - robots.txt и sitemap.xml создаются из каталога.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { HttpError } from './errors.js';
import { compress, isCompressible, pickEncoding } from './compress.js';
import { fillTemplate, resolvePage } from '../seo/pages.js';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.map': 'application/json'
};

export const staticFiles = ({ clientDir, siteUrl }, repo) => {
  const root = path.resolve(clientDir);
  const cache = new Map(); // сжатые файлы: ключ «файл|время изменения|способ»

  // Адрес сайта для канонических ссылок и карты сайта: из настройки SITE_URL или из заголовков запроса
  const originOf = ctx => siteUrl || `${ctx.req.headers['x-forwarded-proto'] || 'http'}://${ctx.req.headers['x-forwarded-host'] || ctx.req.headers.host || 'localhost'}`;

  function reply(ctx, status, type, body, extra = {}) {
    ctx.handled = true;
    ctx.status = status;
    const enc = extra.compress !== false && isCompressible(type) && body.length >= 1024 ? pickEncoding(ctx.req) : null;
    const data = enc ? compress(body, enc) : body;
    ctx.res.writeHead(status, {
      ...ctx.headers, 'Content-Type': type, 'Content-Length': data.length, Vary: 'Accept-Encoding',
      ...(enc ? { 'Content-Encoding': enc } : {}), ...(extra.headers || {})
    });
    ctx.res.end(ctx.method === 'HEAD' ? undefined : data);
  }

  async function robots(ctx) {
    const origin = originOf(ctx);
    reply(ctx, 200, TYPES['.txt'], Buffer.from(`User-agent: *\nDisallow: /api/\nDisallow: /cart\nDisallow: /account\nDisallow: /admin\nDisallow: /login\nDisallow: /register\n\nSitemap: ${origin}/sitemap.xml\n`), { headers: { 'Cache-Control': 'public, max-age=3600' } });
  }

  async function sitemap(ctx) {
    const origin = originOf(ctx);
    const [categories, products] = await Promise.all([repo.categories(), repo.products({})]);
    const urls = ['/', '/catalog', '/sale', '/points', '/info', ...categories.map(c => `/category/${c.slug}`), ...products.map(p => `/product/${p.id}`)];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `  <url><loc>${origin}${u}</loc></url>`).join('\n')}\n</urlset>\n`;
    reply(ctx, 200, TYPES['.xml'], Buffer.from(xml), { headers: { 'Cache-Control': 'public, max-age=3600' } });
  }

  // Страница приложения: собранный index.html с данными конкретной страницы
  async function app(ctx, rel) {
    const template = path.join(root, 'index.html');
    const html = await readFile(template, 'utf8').catch(() => null);
    if (html === null) throw new HttpError(404, 'Клиент не собран: выполните «npm run build» в папке client');
    const page = await resolvePage(rel, repo);
    const headers = { 'Cache-Control': 'no-cache', ...(page.robots.startsWith('noindex') ? { 'X-Robots-Tag': 'noindex' } : {}) };
    reply(ctx, page.status, TYPES['.html'], Buffer.from(fillTemplate(html, page, originOf(ctx))), { headers });
  }

  return async ctx => {
    if (ctx.method !== 'GET' && ctx.method !== 'HEAD') throw new HttpError(405, 'Метод не поддерживается');
    const rel = decodeURIComponent(ctx.path);
    if (rel.includes('\0')) throw new HttpError(400, 'Некорректный адрес');
    if (rel === '/robots.txt') return robots(ctx);
    if (rel === '/sitemap.xml') return sitemap(ctx);

    // защита от выхода за пределы папки клиента (адреса вида /../../etc/passwd)
    const file = path.resolve(root, '.' + rel);
    if (file !== root && !file.startsWith(root + path.sep)) throw new HttpError(404, 'Файл не найден');

    const info = rel.endsWith('/') ? null : await stat(file).catch(() => null);
    if (!info || info.isDirectory() || path.basename(file) === 'index.html') {
      if (path.extname(rel) && path.basename(file) !== 'index.html') throw new HttpError(404, 'Файл не найден');
      return app(ctx, rel); // адрес страницы (/catalog, /product/3 …)
    }

    const ext = path.extname(file);
    const type = TYPES[ext] || 'application/octet-stream';
    const etag = `W/"${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}"`;
    const versioned = rel.startsWith('/assets/'); // имя файла содержит хэш содержимого
    const headers = { ETag: etag, 'Cache-Control': versioned ? 'public, max-age=31536000, immutable' : 'public, max-age=3600' };
    if (ctx.req.headers['if-none-match'] === etag) {
      ctx.handled = true; ctx.status = 304;
      ctx.res.writeHead(304, { ...ctx.headers, ...headers });
      ctx.res.end();
      return;
    }

    const enc = isCompressible(type) ? pickEncoding(ctx.req) : null;
    if (enc && info.size >= 1024) {
      const key = `${file}|${info.mtimeMs}|${enc}`;
      let packed = cache.get(key);
      if (!packed) { packed = compress(await readFile(file), enc, { best: true }); cache.set(key, packed); }
      ctx.handled = true;
      ctx.status = 200;
      ctx.res.writeHead(200, { ...ctx.headers, 'Content-Type': type, 'Content-Length': packed.length, Vary: 'Accept-Encoding', 'Content-Encoding': enc, ...headers });
      ctx.res.end(ctx.method === 'HEAD' ? undefined : packed);
      return;
    }
    ctx.handled = true;
    ctx.status = 200; // для журнала: ответ отправляется напрямую, минуя общую отправку
    ctx.res.writeHead(200, { ...ctx.headers, 'Content-Type': type, 'Content-Length': info.size, Vary: 'Accept-Encoding', ...headers });
    if (ctx.method === 'HEAD') { ctx.res.end(); return; }
    createReadStream(file).pipe(ctx.res);
  };
};
