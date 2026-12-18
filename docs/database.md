# База данных (работа 8)

Сервер хранит данные в **PostgreSQL**. Схема лежит в `db/01_schema.sql`, начальные данные в `db/02_seed.sql`.

## Как запустить

```bash
docker compose up -d db                  # PostgreSQL 16; при первом запуске создаёт таблицы и данные
cd server
npm install                              # один раз: ставит драйвер pg
DB=postgres DATABASE_URL=postgres://athlos:athlos@localhost:5432/athlos npm start
```

Без Docker: поставьте PostgreSQL, создайте базу и выполните `DATABASE_URL=... npm run db:init`
(`-- --reset` пересоздаёт таблицы). Файловое хранилище из работы 7 остаётся режимом по умолчанию (`DB=file`).

Проверка на настоящей базе: `docker compose up -d db`, затем `cd server && npm run test:pg`. Тесты API стирают и заново
создают базу **athlos_test**, основная база не затрагивается.

## Схема

```mermaid
erDiagram
  roles ||--o{ users : "роль"
  users ||--o{ orders : "оформляет"
  categories ||--o{ products : "содержит"
  brands ||--o{ products : "выпускает"
  products ||--|{ product_sizes : "объёмы и цены"
  products ||--|{ product_flavors : "вкусы"
  orders ||--|{ order_items : "состав"
  products |o--o{ order_items : "куплен как"
  pickup_points |o--o{ orders : "выдача"

  roles {
    smallint id PK
    text name UK
  }
  users {
    int id PK
    text email UK
    text password_hash
    smallint role_id FK
  }
  categories {
    smallint id PK
    text slug UK
  }
  brands {
    int id PK
    text name UK
  }
  products {
    int id PK
    smallint category_id FK
    int brand_id FK
    text name
    smallint discount_percent
    real rating
  }
  product_sizes {
    int product_id FK
    smallint position
    text label
    int price
  }
  product_flavors {
    int product_id FK
    smallint position
    text name
  }
  orders {
    int id PK
    int user_id FK
    text status
    text delivery_method
    int total
  }
  order_items {
    int order_id FK
    int product_id FK
    text product_name
    int price
    smallint qty
  }
  pickup_points {
    int id PK
    text type
    text city
  }
  promo_codes {
    text code PK
    smallint discount_percent
    boolean is_active
  }
  messages {
    int id PK
    text email
    text body
  }
```

Та же схема картинкой: `docs/diagrams/db-schema.png`. Номер заказа для покупателя вычисляется как `100000 + id`.

### Как схема связана с моделью из отчёта

Логическая модель в отчёте (`docs/diagrams/er.png`) описывает магазин целиком. В базе реализован срез, который нужен
работающему приложению: `User` и `Role`, `Category`, `Brand`, `Product`, `Product_Variant` (здесь таблицы объёмов и вкусов),
`Order`, `Order_Item`, `Promo_Code`. Пункты выдачи и обращения покупателей добавлены как отдельные таблицы.
Пока не реализованы `Payment`, `Delivery` как отдельные сущности (оплата и доставка хранятся в заказе), `Cart`, `Stock`,
`Review`, `Address`, `Bonus_Account`, `Return_Request`, `Marking_Code` и вход через внешних провайдеров. Они появятся, когда
понадобятся функциям, которых в приложении ещё нет.

### Решения, которые стоит уметь объяснить

- **Ограничения целостности в самой базе.** Внешние ключи, `UNIQUE` на email, `CHECK` на статус заказа, скидку, рейтинг,
  цену и количество. Даже если в сервере появится ошибка, база не примет заведомо неверные данные.
- **Заказ хранит «снимок».** Имя и телефон получателя, названия и цены товаров копируются в `orders` и `order_items`.
  Если потом изменят цену или удалят товар, история покупок не изменится. Поэтому `product_id`, `user_id` и `point_id`
  при удалении обнуляются (`ON DELETE SET NULL`), а позиции заказа удаляются вместе с заказом (`ON DELETE CASCADE`).
- **Заказ создаётся в транзакции.** Строка в `orders` и все `order_items` записываются вместе или не записываются вовсе.
- **Деньги — целые рубли** (`INTEGER`). Так нет ошибок округления, а драйвер возвращает обычные числа.
- **Роль — справочник `roles`.** Права проверяются на сервере по роли из базы, поэтому смена роли действует сразу.
- **Пароли — только хэш** (scrypt с солью), в таблице `users` пароля нет.
- **Запросы параметризованные** (`$1`, `$2`): значения передаются отдельно от текста запроса, подставить в запрос SQL нельзя.

## Почему PostgreSQL

Данные магазина по своей природе **реляционные**: покупатели связаны с заказами, заказы с позициями, позиции с товарами,
товары с категориями и брендами. Эти связи нужно держать целостными, а выборки каталога (фильтры по категории, бренду,
цене, сортировки) удобно выражаются соединениями таблиц. Поэтому выбрана реляционная СУБД, а из них PostgreSQL:

| | PostgreSQL | MongoDB | SQLite |
|---|---|---|---|
| Модель | таблицы и связи | документы | таблицы и связи |
| Целостность | внешние ключи, `CHECK`, `UNIQUE` | проверка схемы необязательна, связей между документами нет | есть, но проверок типов мягче |
| Заказ с позициями | транзакция по нескольким таблицам | заказ можно хранить одним документом | транзакции есть |
| Много одновременных запросов | рассчитан на сервер | рассчитан на сервер | одна запись за раз, подходит для малых нагрузок |
| Установка | отдельный сервер (Docker) | отдельный сервер | файл, ничего ставить не надо |

MongoDB подошла бы, если бы у товаров были сильно разные наборы характеристик, а связей между данными почти не было.
Здесь у всех товаров одинаковая структура (название, бренд, объёмы, вкусы, цена), а связи важны, поэтому её плюсы
не нужны, а минусы (дублирование данных, ручной контроль связей) остаются. SQLite хорош для прототипа и для работы 7
без установки чего-либо, но для магазина, к которому одновременно обращаются покупатели и сотрудники, нужен сервер БД.

## Примеры запросов

Каталог с ценой основного объёма и скидкой:

```sql
SELECT p.name, b.name AS brand, c.title AS category, s.price, p.discount_percent
FROM products p
JOIN brands b      ON b.id = p.brand_id
JOIN categories c  ON c.id = p.category_id
JOIN product_sizes s ON s.product_id = p.id AND s.position = 0
ORDER BY p.reviews_count DESC;
```

Выручка по статусам заказов:

```sql
SELECT status, count(*) AS orders, sum(total) AS revenue
FROM orders
GROUP BY status
ORDER BY revenue DESC;
```

Самые покупаемые товары:

```sql
SELECT product_name, sum(qty) AS sold, sum(qty * price) AS revenue
FROM order_items
GROUP BY product_name
ORDER BY sold DESC
LIMIT 5;
```
