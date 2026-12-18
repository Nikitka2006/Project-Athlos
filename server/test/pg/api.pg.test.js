// Те же тесты API на настоящем PostgreSQL. Запуск: docker compose up -d db && npm run test:pg
// База берётся из TEST_DATABASE_URL (по умолчанию postgres://athlos:athlos@localhost:5432/athlos_test) и стирается!
process.env.TEST_DB = 'postgres';
await import('../api.test.js');
await import('../api.edge.test.js');
await import('../seo.test.js');
