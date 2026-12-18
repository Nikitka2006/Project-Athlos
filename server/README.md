# Сервер ATHLOS (Node.js)

```bash
npm start        # http://localhost:3000, данные в data/store.json
npm test         # автотесты API (встроенный test runner Node.js 22)
```

Режим PostgreSQL: `docker compose up -d db` в корне проекта, затем `npm install` и
`DB=postgres DATABASE_URL=postgres://athlos:athlos@localhost:5432/athlos npm start`. Проверка на настоящей базе: `npm run test:pg`.

Настройки (переменные окружения): `PORT`, `ATHLOS_SECRET`, `CORS_ORIGINS`, `DB`, `DATABASE_URL`, `DATA_FILE`, `CLIENT_DIR`,
`ADMIN_PASSWORD`, `MANAGER_PASSWORD`. Архитектура, путь запроса, список маршрутов, роли и безопасность — в `docs/server.md`,
база данных — в `docs/database.md`.
