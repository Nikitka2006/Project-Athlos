// Настройки сервера. Всё, что может отличаться на разных машинах, берётся из переменных окружения.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = process.env;

export const config = {
  port: Number(env.PORT || 3000),
  // секрет для подписи токенов; в рабочей среде обязательно задать свой
  secret: env.ATHLOS_SECRET || 'dev-secret-change-me',
  tokenTtlSec: 7 * 24 * 3600,
  // с каких адресов браузеру разрешено обращаться к API (клиент в режиме разработки)
  corsOrigins: (env.CORS_ORIGINS || 'http://localhost:5173').split(',').map(s => s.trim()),
  // публичный адрес сайта для канонических ссылок и карты сайта (если не задан, берётся из запроса)
  siteUrl: env.SITE_URL ? env.SITE_URL.replace(/\/$/, '') : '',
  maxBodyBytes: 100 * 1024,
  loginMaxFailures: 10,            // неудачных входов за окно
  loginWindowMs: 15 * 60 * 1000,

  // правила магазина
  courierPrice: 300,
  freeFrom: 3000,
  maxQty: 20,

  // хранилище: file (JSON-файл) или postgres (нужен DATABASE_URL)
  db: env.DB || 'file',
  databaseUrl: env.DATABASE_URL,
  dataFile: env.DATA_FILE || path.join(root, 'data', 'store.json'),
  catalogFile: path.resolve(root, '..', 'data', 'catalog.json'),

  // собранный клиент раздаётся с того же адреса, что и API
  clientDir: env.CLIENT_DIR || path.resolve(root, '..', 'client', 'dist'),

  // учётные записи сотрудников, которые создаются при первом запуске (только для демонстрации!)
  demoStaff: [
    { fullname: 'Администратор Athlos', email: 'admin@athlos.shop', phone: '+7 900 000-00-01', role: 'admin', password: env.ADMIN_PASSWORD || 'Admin2026!' },
    { fullname: 'Менеджер Athlos', email: 'manager@athlos.shop', phone: '+7 900 000-00-02', role: 'manager', password: env.MANAGER_PASSWORD || 'Manager2026!' }
  ]
};
