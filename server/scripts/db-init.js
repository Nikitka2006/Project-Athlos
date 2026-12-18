// Создаёт таблицы и загружает начальные данные в PostgreSQL.
//   npm run db:init              — если таблиц ещё нет
//   npm run db:init -- --reset   — удалить всё и создать заново (данные будут потеряны!)
// При запуске через «docker compose up» базу создаёт сам контейнер (папка db/), этот скрипт нужен для своего PostgreSQL.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const dbDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'db');
const url = process.env.DATABASE_URL || 'postgres://athlos:athlos@localhost:5432/athlos';
const reset = process.argv.includes('--reset');

const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  const exists = (await client.query("SELECT to_regclass('public.users') AS t")).rows[0].t;
  if (exists && !reset) {
    console.log('Таблицы уже есть, ничего не изменено. Чтобы пересоздать базу: npm run db:init -- --reset');
  } else {
    if (reset) await client.query('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;');
    await client.query(await readFile(path.join(dbDir, '01_schema.sql'), 'utf8'));
    await client.query(await readFile(path.join(dbDir, '02_seed.sql'), 'utf8'));
    const n = (await client.query('SELECT count(*)::int AS n FROM products')).rows[0].n;
    console.log(`База готова: таблицы созданы, загружено товаров: ${n}.`);
  }
} finally { await client.end(); }
