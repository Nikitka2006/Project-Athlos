// Хранилище в JSON-файле (pr7). Подходит для демонстрации: данные переживают перезапуск сервера.
// Интерфейс тот же, что у хранилища PostgreSQL (pr8), поэтому остальной код про выбор хранилища не знает.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { hashPassword } from '../services/auth.js';
import { filterProducts } from './filter.js';

const clone = v => (v === undefined ? v : structuredClone(v));
const duplicate = () => Object.assign(new Error('Такой email уже зарегистрирован'), { code: 'DUPLICATE_EMAIL' });

export async function createFileRepo(config) {
  let db;
  try { db = JSON.parse(await readFile(config.dataFile, 'utf8')); }
  catch (err) { if (err.code !== 'ENOENT') throw err; }

  let queue = Promise.resolve();
  // запись через временный файл и переименование: файл не повреждается, если сервер остановят на середине записи
  const save = () => {
    const job = queue.then(async () => {
      await mkdir(path.dirname(config.dataFile), { recursive: true });
      const tmp = config.dataFile + '.tmp';
      await writeFile(tmp, JSON.stringify(db, null, 1));
      await rename(tmp, config.dataFile);
    });
    queue = job.catch(() => {});
    return job;
  };

  if (!db) {
    const catalog = JSON.parse(await readFile(config.catalogFile, 'utf8'));
    db = {
      seq: { users: 0, orders: 0, messages: 0, products: Math.max(...catalog.products.map(p => p.id)) },
      categories: catalog.categories, products: catalog.products, points: catalog.points, promoCodes: catalog.promoCodes,
      users: [], orders: [], messages: []
    };
    for (const s of config.demoStaff) {
      db.users.push({ id: ++db.seq.users, fullname: s.fullname, email: s.email, phone: s.phone, role: s.role, passwordHash: await hashPassword(s.password), createdAt: new Date().toISOString() });
    }
    await save();
  }

  return {
    kind: 'file',
    async close() { await queue; },

    /* каталог */
    async categories() { return clone(db.categories); },
    async products(filter) { return clone(filterProducts(db.products, db.categories, filter)); },
    async product(id) { return clone(db.products.find(p => p.id === id)); },
    async points() { return clone(db.points); },
    async point(id) { return clone(db.points.find(p => p.id === id)); },
    async promo(code) { return clone(db.promoCodes.find(c => c.code === String(code).trim().toUpperCase())); },
    async createProduct(data) {
      const p = { id: ++db.seq.products, ...data };
      db.products.push(p); await save(); return clone(p);
    },
    async updateProduct(id, patch) {
      const p = db.products.find(x => x.id === id);
      if (!p) return undefined;
      Object.assign(p, patch); await save(); return clone(p);
    },
    async deleteProduct(id) {
      const i = db.products.findIndex(x => x.id === id);
      if (i < 0) return false;
      db.products.splice(i, 1); await save(); return true;
    },

    /* пользователи */
    async userByEmail(email) { return clone(db.users.find(u => u.email === email.trim().toLowerCase())); },
    async userById(id) { return clone(db.users.find(u => u.id === id)); },
    async users() { return clone(db.users); },
    async createUser({ fullname, email, phone, passwordHash, role = 'customer' }) {
      email = email.trim().toLowerCase();
      if (db.users.some(u => u.email === email)) throw duplicate();
      const u = { id: ++db.seq.users, fullname, email, phone, role, passwordHash, createdAt: new Date().toISOString() };
      db.users.push(u); await save(); return clone(u);
    },
    async updateUser(id, patch) {
      const u = db.users.find(x => x.id === id);
      if (!u) return undefined;
      Object.assign(u, patch); await save(); return clone(u);
    },

    /* заказы */
    async createOrder(order) {
      const id = ++db.seq.orders;
      const o = { id, number: 100000 + id, status: 'new', createdAt: new Date().toISOString(), ...order };
      db.orders.push(o); await save(); return clone(o);
    },
    async ordersByUser(userId) { return clone(db.orders.filter(o => o.userId === userId).reverse()); },
    async orders() { return clone([...db.orders].reverse()); },
    async orderById(id) { return clone(db.orders.find(o => o.id === id)); },
    async setOrderStatus(id, status) {
      const o = db.orders.find(x => x.id === id);
      if (!o) return undefined;
      o.status = status; await save(); return clone(o);
    },

    /* сообщения */
    async createMessage({ fullname, email, msg }) {
      const m = { id: ++db.seq.messages, fullname, email, msg, createdAt: new Date().toISOString() };
      db.messages.push(m); await save(); return clone(m);
    },
    async messages() { return clone([...db.messages].reverse()); }
  };
}
