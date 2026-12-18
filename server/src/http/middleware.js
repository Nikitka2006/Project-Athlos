// Звенья конвейера, общие для всех запросов.
import { HttpError } from './errors.js';
import { verifyToken } from '../services/auth.js';

// Заголовки безопасности для всех ответов
export const securityHeaders = async (ctx, next) => {
  ctx.set('X-Content-Type-Options', 'nosniff');
  ctx.set('X-Frame-Options', 'DENY');
  ctx.set('Referrer-Policy', 'no-referrer');
  await next();
};

// Журнал: метод, адрес, код ответа и время обработки
export const requestLogger = log => async (ctx, next) => {
  const start = Date.now();
  try { await next(); }
  finally { log(`${ctx.method} ${ctx.path} ${ctx.status} ${Date.now() - start}мс`); }
};

// Превращает любую ошибку в аккуратный JSON-ответ. Подробности внутренних ошибок клиенту не показываются.
export const errorHandler = () => async (ctx, next) => {
  try { await next(); }
  catch (err) {
    if (ctx.handled || ctx.res.headersSent) { ctx.res.destroy(); return; }
    if (err instanceof HttpError) {
      ctx.status = err.status;
      ctx.payload = { error: err.message, ...(err.fields ? { fields: err.fields } : {}) };
    } else if (err instanceof URIError) {
      ctx.status = 400;
      ctx.payload = { error: 'Некорректный адрес запроса' };
    } else {
      console.error(err);
      ctx.status = 500;
      ctx.payload = { error: 'Внутренняя ошибка сервера' };
    }
  }
};

// CORS: браузер разрешает странице с другого адреса обращаться к API только если сервер это явно позволил
export const cors = origins => async (ctx, next) => {
  const origin = ctx.req.headers.origin;
  if (origin && origins.includes(origin)) {
    ctx.set('Access-Control-Allow-Origin', origin);
    ctx.set('Vary', 'Origin');
    ctx.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    ctx.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
  }
  if (ctx.method === 'OPTIONS') { ctx.status = 204; return; }
  await next();
};

// Читает тело запроса (поток байтов), проверяет размер и разбирает JSON в ctx.body
export const bodyParser = limit => async (ctx, next) => {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(ctx.method)) return next();
  if (Number(ctx.req.headers['content-length'] || 0) > limit) throw new HttpError(413, 'Слишком большой запрос');
  const chunks = [];
  let size = 0;
  for await (const chunk of ctx.req) {
    size += chunk.length;
    if (size > limit) throw new HttpError(413, 'Слишком большой запрос');
    chunks.push(chunk);
  }
  if (size) {
    if (!String(ctx.req.headers['content-type'] || '').includes('application/json')) throw new HttpError(415, 'Ожидается JSON (Content-Type: application/json)');
    let parsed;
    try { parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
    catch { throw new HttpError(400, 'Тело запроса не является корректным JSON'); }
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) throw new HttpError(400, 'Ожидается JSON-объект');
    ctx.body = parsed;
  }
  await next();
};

// Определяет, кто делает запрос, по заголовку Authorization: Bearer <токен>. Гость остаётся с ctx.user = null.
export const authenticate = ({ repo, config }) => async (ctx, next) => {
  const m = /^Bearer (.+)$/.exec(ctx.req.headers.authorization || '');
  if (m) {
    const payload = verifyToken(m[1], config.secret);
    if (payload) ctx.user = (await repo.userById(payload.sub)) || null; // роль берём из базы, а не из токена
  }
  await next();
};

// Защита маршрутов: ставится в цепочку обработчиков перед основным обработчиком
export const requireAuth = async (ctx, next) => {
  if (!ctx.user) throw new HttpError(401, 'Нужно войти в аккаунт');
  await next();
};
export const requireRole = (...roles) => async (ctx, next) => {
  if (!ctx.user) throw new HttpError(401, 'Нужно войти в аккаунт');
  if (!roles.includes(ctx.user.role)) throw new HttpError(403, 'Недостаточно прав');
  await next();
};
