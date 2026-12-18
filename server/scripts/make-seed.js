// Генерирует db/02_seed.sql из data/catalog.json: каталог, пункты выдачи, промокоды, роли и учётные записи сотрудников.
//   node scripts/make-seed.js        (из папки server)
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../src/config.js';
import { hashPassword } from '../src/services/auth.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const catalog = JSON.parse(await readFile(path.join(root, 'data', 'catalog.json'), 'utf8'));
const q = v => (typeof v === 'number' ? String(v) : "'" + String(v).replace(/'/g, "''") + "'");
const row = (...vals) => '(' + vals.map(q).join(', ') + ')';
const out = [];

out.push('-- ATHLOS: начальные данные. Файл создан скриптом server/scripts/make-seed.js из data/catalog.json — правьте каталог там.');
out.push('-- Учётные записи сотрудников — только для демонстрации, пароли указаны в README. В рабочей среде смените их.\n');

out.push('INSERT INTO roles (id, name) VALUES (1, \'customer\'), (2, \'manager\'), (3, \'admin\');\n');

const staff = [];
for (const s of config.demoStaff) staff.push(row(s.fullname, s.email, s.phone, await hashPassword(s.password), s.role === 'admin' ? 3 : 2));
out.push('INSERT INTO users (fullname, email, phone, password_hash, role_id) VALUES\n  ' + staff.join(',\n  ') + ';\n');

out.push('INSERT INTO categories (id, slug, title, description, about_description, about_composition, about_usage) VALUES\n  ' +
  catalog.categories.map((c, i) => row(i + 1, c.slug, c.title, c.description, c.about.description, c.about.composition, c.about.usage)).join(',\n  ') + ';\n');

const brands = [...new Set(catalog.products.map(p => p.brand))];
out.push('INSERT INTO brands (id, name) VALUES\n  ' + brands.map((b, i) => row(i + 1, b)).join(',\n  ') + ';\n');

const catId = Object.fromEntries(catalog.categories.map((c, i) => [c.slug, i + 1]));
out.push('INSERT INTO products (id, category_id, brand_id, name, tag, discount_percent, rating, reviews_count) VALUES\n  ' +
  catalog.products.map(p => row(p.id, catId[p.category], brands.indexOf(p.brand) + 1, p.name, p.tag, p.discountPercent, p.rating, p.reviewsCount)).join(',\n  ') + ';\n');

out.push('INSERT INTO product_sizes (product_id, position, label, price) VALUES\n  ' +
  catalog.products.flatMap(p => p.sizes.map((s, i) => row(p.id, i, s.label, s.price))).join(',\n  ') + ';\n');
out.push('INSERT INTO product_flavors (product_id, position, name) VALUES\n  ' +
  catalog.products.flatMap(p => p.flavors.map((f, i) => row(p.id, i, f))).join(',\n  ') + ';\n');

out.push('INSERT INTO pickup_points (id, type, city, name, address, hours) VALUES\n  ' +
  catalog.points.map(p => row(p.id, p.type, p.city, p.name, p.address, p.hours)).join(',\n  ') + ';\n');
out.push('INSERT INTO promo_codes (code, discount_percent) VALUES\n  ' + catalog.promoCodes.map(c => row(c.code, c.percent)).join(',\n  ') + ';\n');

// после вставки значений id вручную счётчики нужно подвинуть, иначе следующая вставка получит уже занятый номер
out.push('-- Счётчики идентификаторов продолжают после загруженных строк');
for (const [table, col] of [['categories', 'id'], ['brands', 'id'], ['products', 'id'], ['pickup_points', 'id']]) {
  out.push(`SELECT setval(pg_get_serial_sequence('${table}', '${col}'), (SELECT max(${col}) FROM ${table}));`);
}
out.push('');

await writeFile(path.join(root, 'db', '02_seed.sql'), out.join('\n'));
console.log('db/02_seed.sql создан:', catalog.products.length, 'товаров,', catalog.points.length, 'пунктов,', config.demoStaff.length, 'сотрудника');
