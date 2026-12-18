// Те же тесты API, но сервер работает с хранилищем PostgreSQL (repo/pg.js) поверх SQLite — см. fake-pg.js
process.env.TEST_DB = 'pg-sim';
await import('./api.test.js');
await import('./api.edge.test.js');
await import('./seo.test.js');
