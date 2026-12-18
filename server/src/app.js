// Сборка приложения: контекст запроса, конвейер звеньев и маршруты.
//
// Путь запроса:
//   http-сервер -> createContext -> [заголовки безопасности -> журнал -> обработка ошибок -> CORS ->
//   разбор тела -> определение пользователя -> маршрутизатор (проверка прав -> обработчик -> сервисы -> хранилище)
//   -> раздача клиента] -> отправка ответа
import { createHash } from 'node:crypto';
import http from 'node:http';
import { compress, pickEncoding } from './http/compress.js';
import { HttpError } from './http/errors.js';
import { authenticate, bodyParser, cors, errorHandler, requestLogger, securityHeaders } from './http/middleware.js';
import { compose } from './http/pipeline.js';
import { Router } from './http/router.js';
import { staticFiles } from './http/static.js';
import { authRoutes } from './routes/auth.js';
import { catalogRoutes } from './routes/catalog.js';
import { orderRoutes } from './routes/orders.js';
import { staffRoutes } from './routes/staff.js';

// Контекст: всё, что известно о запросе, и место, куда обработчики кладут ответ
function createContext(req, res) {
  // «//api/health» браузер не отправит, но прокси и скрипты могут: лишние косые черты в начале пути убираем,
  // иначе URL посчитает «api» именем сайта и запрос обойдёт маршрутизацию
  const url = new URL(req.url.replace(/^\/{2,}/, '/'), 'http://localhost');
  const ctx = {
    req, res, url,
    method: req.method,
    path: url.pathname,
    query: Object.fromEntries(url.searchParams),
    params: {},        // :id из адреса, заполняет маршрутизатор
    body: undefined,   // разобранный JSON, заполняет bodyParser
    user: null,        // заполняет authenticate
    status: 404,
    payload: undefined,
    headers: {},
    handled: false,    // true, если ответ уже отправлен напрямую (раздача файлов)
    set(name, value) { ctx.headers[name] = value; },
    ok(data, status = 200) { ctx.status = status; ctx.payload = data; },
    created(data) { ctx.ok(data, 201); },
    noContent() { ctx.status = 204; ctx.payload = undefined; }
  };
  return ctx;
}

function send(ctx) {
  if (ctx.handled) return;
  const hasBody = ctx.payload !== undefined && ctx.status !== 204;
  let data = hasBody ? Buffer.from(JSON.stringify(ctx.payload)) : Buffer.alloc(0);
  const headers = { ...ctx.headers };

  // Метка версии ответа: если у браузера уже есть такая же, сервер отвечает 304 без тела и экономит трафик
  if (hasBody && ctx.etag && ctx.status === 200) {
    headers.ETag = `W/"${createHash('sha1').update(data).digest('hex').slice(0, 16)}"`;
    if (ctx.req.headers['if-none-match'] === headers.ETag) { ctx.res.writeHead(304, headers); ctx.res.end(); return; }
  }
  if (hasBody) {
    headers['Content-Type'] = 'application/json; charset=utf-8';
    headers.Vary = 'Accept-Encoding';
    const enc = data.length >= 1024 ? pickEncoding(ctx.req) : null;
    if (enc) { data = compress(data, enc); headers['Content-Encoding'] = enc; }
    headers['Content-Length'] = data.length;
  }
  ctx.res.writeHead(ctx.status, headers);
  ctx.res.end(ctx.method === 'HEAD' ? undefined : data);
}

export function createApp({ repo, config, log = console.log }) {
  const router = new Router();
  const deps = { repo, config };
  catalogRoutes(router, deps);
  authRoutes(router, deps);
  orderRoutes(router, deps);
  staffRoutes(router, deps);

  const pipeline = compose([
    securityHeaders,
    requestLogger(log),
    errorHandler(),
    cors(config.corsOrigins),
    bodyParser(config.maxBodyBytes),
    authenticate(deps),
    router.middleware(),
    staticFiles(config, repo)
  ]);

  return http.createServer(async (req, res) => {
    let ctx;
    try { ctx = createContext(req, res); }
    catch { res.writeHead(400, { 'Content-Type': 'application/json' }); res.end('{"error":"Некорректный адрес запроса"}'); return; }
    try {
      await pipeline(ctx);
      send(ctx);
    } catch (err) {
      console.error(err);
      if (!res.headersSent) { res.writeHead(500, { 'Content-Type': 'application/json' }); res.end('{"error":"Внутренняя ошибка сервера"}'); }
      else res.destroy();
    }
  });
}

export { HttpError };
