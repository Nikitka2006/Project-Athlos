// Запуск настоящего сервера на свободном порту во временной папке — тесты ходят в него по HTTP
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app.js';
import { config as base } from '../src/config.js';
import { createRepo } from '../src/repo/index.js';
import { createPgRepo } from '../src/repo/pg.js';
import { createFakePool, resetRealDatabase } from './fake-pg.js';

export async function startServer(overrides = {}) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'athlos-'));
  const clientDir = path.join(dir, 'client');
  await mkdir(clientDir);
  // упрощённый собранный клиент: страница с местами для данных страницы и файл с хэшем в имени
  await writeFile(path.join(clientDir, 'index.html'), '<!doctype html><html lang="ru"><head><title>app</title><meta name="description" content="x"><!--SEO_HEAD--></head><body><div id="root"><!--SEO_BODY--></div></body></html>');
  await writeFile(path.join(clientDir, 'app.js'), 'console.log(1)');
  await mkdir(path.join(clientDir, 'assets'));
  await writeFile(path.join(clientDir, 'assets', 'app-ABC123.js'), 'console.log("версия");\n'.repeat(200));
  await writeFile(path.join(dir, 'secret.txt'), 'TOP SECRET');

  const config = { ...base, dataFile: path.join(dir, 'store.json'), clientDir, loginMaxFailures: 5, corsOrigins: ['http://localhost:5173'], ...overrides };
  // TEST_DB=pg-sim — хранилище PostgreSQL поверх SQLite; TEST_DB=postgres — настоящий PostgreSQL (npm run test:pg)
  let repo = overrides.repo;
  if (!repo && process.env.TEST_DB === 'pg-sim') repo = await createPgRepo(config, { pool: await createFakePool() });
  else if (!repo && process.env.TEST_DB === 'postgres') {
    const url = process.env.TEST_DATABASE_URL || 'postgres://athlos:athlos@localhost:5432/athlos_test';
    await resetRealDatabase(url);
    repo = await createPgRepo({ ...config, databaseUrl: url });
  }
  repo = repo || await createRepo(config);
  const server = createApp({ repo, config, log: () => {} });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}`;

  // api('POST', '/api/orders', { body, token }) -> { status, data, headers }
  async function api(method, pth, { body, token, headers } = {}) {
    const res = await fetch(url + pth, {
      method,
      headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}), ...headers },
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    const text = await res.text();
    let data;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    return { status: res.status, data, headers: res.headers };
  }

  return {
    url, api, repo, config, dir,
    async close() {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
      await repo.close();
      await rm(dir, { recursive: true, force: true });
    }
  };
}

export const buyer = { fullname: 'Иван Петров', email: 'ivan@mail.ru', phone: '+7 900 000-00-00', password: 'Passw0rd1' };

export async function loginAs(api, email, password) {
  const r = await api('POST', '/api/auth/login', { body: { email, password } });
  return r.data.token;
}

export const orderBody = (over = {}) => ({
  customer: { fullname: 'Иван Петров', phone: '+7 900 000-00-00', email: 'ivan@mail.ru' },
  delivery: { method: 'courier', address: 'Москва, ул. Тверская, 12, кв. 5' },
  payment: 'Картой онлайн',
  items: [{ productId: 1, flavor: 'Шоколад', sizeIndex: 0, qty: 1 }],
  ...over
});
