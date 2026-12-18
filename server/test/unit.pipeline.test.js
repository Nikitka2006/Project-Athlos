// Модульные тесты конвейера и маршрутизатора (server/src/http)
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { HttpError } from '../src/http/errors.js';
import { compose } from '../src/http/pipeline.js';
import { Router } from '../src/http/router.js';

const makeCtx = (method, path) => ({ method, path, params: {}, headers: {}, set(k, v) { this.headers[k] = v; } });

describe('архитектура: конвейер обработки запроса', () => {
  it('звенья выполняются «туда» по порядку и «обратно» в обратном порядке', async () => {
    const log = [];
    const run = compose([
      async (ctx, next) => { log.push('a-вход'); await next(); log.push('a-выход'); },
      async (ctx, next) => { log.push('b-вход'); await next(); log.push('b-выход'); }
    ]);
    await run({}, async () => { log.push('обработчик'); });
    assert.deepEqual(log, ['a-вход', 'b-вход', 'обработчик', 'b-выход', 'a-выход']);
  });
  it('звено может прервать цепочку, не вызвав next', async () => {
    const log = [];
    await compose([async () => { log.push('стоп'); }, async () => { log.push('не должно выполниться'); }])({});
    assert.deepEqual(log, ['стоп']);
  });
  it('повторный вызов next отклоняется', async () => {
    await assert.rejects(compose([async (c, next) => { await next(); await next(); }, async () => {}])({}), /дважды/);
  });
  it('ошибка из звена доходит до внешнего звена', async () => {
    let caught;
    await compose([async (c, next) => { try { await next(); } catch (e) { caught = e; } }, async () => { throw new HttpError(418, 'чайник'); }])({});
    assert.equal(caught.status, 418);
  });
});

describe('архитектура: маршрутизатор', () => {
  const router = new Router();
  router.get('/api/items/:id', async ctx => { ctx.answer = ctx.params.id; });
  router.post('/api/items', async ctx => { ctx.answer = 'создано'; });
  const mw = router.middleware();

  it('находит маршрут по методу и шаблону, достаёт параметры', async () => {
    const ctx = makeCtx('GET', '/api/items/42');
    await mw(ctx, async () => {});
    assert.equal(ctx.answer, '42');
  });
  it('декодирует параметры и допускает косую черту в конце', async () => {
    const ctx = makeCtx('GET', '/api/items/%D0%B0/');
    await mw(ctx, async () => {});
    assert.equal(ctx.answer, 'а');
  });
  it('неизвестный адрес даёт 404, неверный метод 405 с заголовком Allow', async () => {
    await assert.rejects(mw(makeCtx('GET', '/api/nope'), async () => {}), e => e.status === 404);
    const ctx = makeCtx('DELETE', '/api/items');
    await assert.rejects(mw(ctx, async () => {}), e => e.status === 405);
    assert.equal(ctx.headers.Allow, 'POST');
  });
  it('адреса вне /api передаются дальше по конвейеру', async () => {
    let passed = false;
    await mw(makeCtx('GET', '/catalog'), async () => { passed = true; });
    assert.equal(passed, true);
  });
});
