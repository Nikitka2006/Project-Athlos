# WordPress + WooCommerce (работа 9)

Нужны Docker и интернет.

```bash
node cms/setup.mjs
```

Скрипт запускает WordPress с базой MariaDB, устанавливает русский язык и плагин WooCommerce, настраивает рубли, создаёт категории,
12 товаров из `data/catalog.json`, страницы и менеджера магазина. Первый запуск занимает несколько минут. Скрипт можно запускать повторно:
что уже есть, пропускается.

| | Адрес | Вход |
|---|---|---|
| Сайт | http://localhost:8080 | |
| Магазин | http://localhost:8080/shop/ | |
| Админ-панель | http://localhost:8080/wp-admin/ | `admin` / `Athlos-Admin-2026` |
| Менеджер | та же панель | `manager` / `Athlos-Manager-2026` |

Пароли можно задать переменными `WP_ADMIN_PASSWORD` и `WP_MANAGER_PASSWORD` перед запуском. Это пароли для локальной разработки.

```bash
docker compose -f cms/docker-compose.yml down       # остановить (данные сохранятся)
docker compose -f cms/docker-compose.yml down -v    # удалить вместе с данными и начать заново
docker compose -f cms/docker-compose.yml run --rm wpcli wp plugin list    # любая команда WP-CLI
```

Описание, выбор CMS и подготовка к защите — в `docs/cms.md`.

## Тема и плагины (работа 10)

`cms/wp-content/themes/athlos-child` (дочерняя тема на Storefront) и `cms/wp-content/plugins/athlos-extras` (свой плагин) подключены к контейнеру
и включаются тем же `node cms/setup.mjs`. Что они делают и как проверить — в `docs/cms.md`, раздел «Работа 10».
