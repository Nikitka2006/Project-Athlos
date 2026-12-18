# ATHLOS — интернет-магазин спортивного питания

Проект для курса «Разработка web-приложений»: одно приложение, к которому с каждой практической работой добавляется новый слой.
Название — от греческого «ἆθλος» («состязание, подвиг»).

## Структура репозитория

```
design/       Figma-прототип (athlos-prototype.fig) и превью                              pr1
html-static/  8 страниц на семантическом HTML, без CSS и JS                               pr2
site/         сайт на HTML, CSS и JavaScript (вёрстка, адаптивность, проверка форм)       pr3, pr5
framework/    главная и каталог, пересобранные на Tailwind CSS                            pr4
client/       клиент на React (компоненты, состояние, работа с API)                       pr6
server/       REST API на Node.js (маршруты, роли, расчёт заказа, автотесты)              pr7
db/           схема и начальные данные PostgreSQL                                         pr8
cms/          WordPress + WooCommerce: установка, тема, плагины, наполнение               pr9, pr10
tests/        сквозные тесты в браузере (Playwright)                                      pr11
tools/        замеры скорости, нагрузка, аудит, проверка запуска, матрица трассировки     pr11, pr12, pr13
data/         каталог товаров (общий источник для клиента, сервера, базы и CMS)
docs/         отчёт и описание каждой работы
Dockerfile, docker-compose.yml, .env.example, .github/    развёртывание и автопроверка   pr13
```

Каждая работа помечена Git-тегом: `pr1` … `pr13`.
Быстрый запуск

```bash
```
# 1. сервер и сайт (данные в файле, больше ничего ставить не нужно)
cd client \&\& npm install \&\& npm run build \&\& cd ..
cd server \&\& npm start
```
```
Для разработки клиента отдельно: `cd client \&\& npm run dev` (порт 5173) при запущенном сервере.
```bash
```
2. то же, но с базой PostgreSQL
docker compose up -d db
cd server \&\& npm install
DB=postgres DATABASE\_URL=postgres://athlos:athlos@localhost:5432/athlos npm start
```
```
 3. магазин на WordPress
node cms/setup.mjs      # http://localhost:8080
```
```
4. Соберка и запуск приложение вместе с PostgreSQL:

   ```bash
   docker compose up --pull always --build -d
   ```

5. Проверка состояние контейнеров и доступности сайта:

   ```bash
   docker compose ps
   ```

   Дождаться, пока `db` станет `healthy`, а приложение — `healthy`. Откройте http://localhost:3000; API проверки доступно по http://localhost:3000/api/health. Для локального подключения к PostgreSQL используется порт `5433`.
6. Ппроверка основных сценарии:

   ```bash
   node tools/smoke.mjs
   ```

   Успех подтверждают отметки `✓` и итоговая строка `Всё работает.` Команда создаёт тестовый заказ в базе.

Данные базы сохраняются в Docker volume при обычном `docker compose down`. Команда `docker compose down -v` удаляет этот том и все сохранённые данные.

Подробности о проверке, обновлении, резервных копиях и подготовке к публикации — в `docs/deploy.md`.

## Запуск без Docker


```bash
cd client && npm install && npm run build && cd ..
cd server && npm start
# откройте http://localhost:3000
```

Для разработки клиента отдельно: `cd client && npm run dev` (порт 5173) при запущенном сервере.
Сервер с PostgreSQL вместо файла: `docker compose up -d db`, затем  запуск с переменными `DB=postgres` и `DATABASE_URL` (подробности в `docs/database.md`).
Магазин на WordPress: `node cms/setup.mjs` (`cms/README.md`).

Статические версии из первых работ открываются без сервера: `html-static/index.html`, `site/index.html`, `framework/public/index.html`.

Вход для сотрудников (демонстрационные пароли, перед публикацией их нужно сменить): `admin@athlos.shop` / `Admin2026!` и `manager@athlos.shop` / `Manager2026!`.
Покупатели регистрируются на сайте.

## Тесты и проверки

```bash
npm run test            # модульные и интеграционные тесты сервера и клиента (Node.js, без браузера)
npm install && npx playwright install chromium
npm run build && npm run test:e2e   # сквозные тесты в браузере
npm run trace           # какие требования проверяются какими тестами
cd server && npm run test:pg        # те же тесты API на настоящем PostgreSQL (docker compose up -d db)
npm run audit           # поисковая оптимизация, структура, доступность, контраст (сайт должен быть запущен)
npm run perf            # скорость загрузки страниц в браузере с эмуляцией мобильной сети
npm run load            # нагрузка: 1000 пользователей одновременно
```

## Документация

| Файл | О чём |
|---|---|
| `docs/css-framework.md` | CSS-фреймворки, пересборка на Tailwind, где помог и где помешал (работа 4) |
| `docs/react-client.md` | компоненты и где хранится состояние (работа 6) |
| `docs/server.md` | архитектура, путь запроса, API, роли, безопасность (работа 7) |
| `docs/database.md` | схема, выбор СУБД, запросы (работа 8) |
| `docs/cms.md` | обзор CMS, установка, тема, плагины, своя доработка, сравнение с приложением (работы 9–10) |
| `docs/requirements.md`, `docs/testing.md` | требования, набор тестов, матрица трассировки, дефекты (работа 11) |
| `docs/optimization.md` | замеры «до и после», SEO, удобство использования, нагрузка (работа 12) |
| `docs/deploy.md` | развёртывание с нуля, HTTPS, геопривязка, индексация, мониторинг (работа 13) |
