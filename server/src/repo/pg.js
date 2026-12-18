// Хранилище в PostgreSQL (pr8). Интерфейс тот же, что у файлового хранилища (repo/file.js).
// Все запросы параметризованные ($1, $2 …): значения передаются отдельно от текста запроса, это защита от SQL-инъекций.
// Многошаговые изменения (заказ с позициями, правка товара) выполняются в транзакции: либо всё, либо ничего.

const duplicateEmail = () => Object.assign(new Error('Такой email уже зарегистрирован'), { code: 'DUPLICATE_EMAIL' });
const iso = v => (v instanceof Date ? v.toISOString() : new Date(v).toISOString());
const likeEscape = s => s.replace(/[\\%_]/g, c => '\\' + c);

// цена основного объёма — по ней идут фильтр по цене и сортировка
const FIRST_PRICE = '(SELECT s.price FROM product_sizes s WHERE s.product_id = p.id ORDER BY s.position LIMIT 1)';
const ORDER_BY = {
  pop: 'p.reviews_count DESC, p.id',
  asc: `${FIRST_PRICE} ASC, p.id`,
  desc: `${FIRST_PRICE} DESC, p.id`,
  rate: 'p.rating DESC, p.id'
};

const PRODUCT_SELECT = `
  SELECT p.id, c.slug AS category, p.name, b.name AS brand, p.tag, p.discount_percent, p.rating, p.reviews_count
  FROM products p
  JOIN categories c ON c.id = p.category_id
  JOIN brands b ON b.id = p.brand_id`;

const USER_SELECT = `
  SELECT u.id, u.fullname, u.email, u.phone, u.password_hash, r.name AS role, u.created_at
  FROM users u JOIN roles r ON r.id = u.role_id`;

const mapUser = r => r && ({ id: r.id, fullname: r.fullname, email: r.email, phone: r.phone, passwordHash: r.password_hash, role: r.role, createdAt: iso(r.created_at) });

// pool можно передать снаружи (в тестах); иначе создаётся пул соединений с PostgreSQL по DATABASE_URL
export async function createPgRepo(config, { pool: given } = {}) {
  let pool = given;
  if (!pool) {
    if (!config.databaseUrl) throw new Error('Не задан DATABASE_URL, например postgres://athlos:athlos@localhost:5432/athlos');
    const { default: pg } = await import('pg');
    pool = new pg.Pool({ connectionString: config.databaseUrl });
  }
  const query = async (text, params = []) => (await pool.query(text, params));

  // Выполняет функцию внутри транзакции на одном соединении
  async function transaction(fn) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn((text, params = []) => client.query(text, params));
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally { client.release(); }
  }

  /* ---------- товары ---------- */
  async function attachProductParts(rows) {
    if (!rows.length) return [];
    const ids = rows.map(r => r.id);
    const marks = ids.map((_, i) => '$' + (i + 1)).join(', ');
    const sizes = (await query(`SELECT product_id, label, price FROM product_sizes WHERE product_id IN (${marks}) ORDER BY product_id, position`, ids)).rows;
    const flavors = (await query(`SELECT product_id, name FROM product_flavors WHERE product_id IN (${marks}) ORDER BY product_id, position`, ids)).rows;
    return rows.map(r => ({
      id: r.id, category: r.category, name: r.name, brand: r.brand,
      sizes: sizes.filter(s => s.product_id === r.id).map(s => ({ label: s.label, price: Number(s.price) })),
      discountPercent: Number(r.discount_percent), rating: Number(r.rating), reviewsCount: Number(r.reviews_count), tag: r.tag,
      flavors: flavors.filter(f => f.product_id === r.id).map(f => f.name)
    }));
  }

  async function product(id) {
    const rows = (await query(PRODUCT_SELECT + ' WHERE p.id = $1', [id])).rows;
    return (await attachProductParts(rows))[0];
  }

  async function brandId(run, name) {
    await run('INSERT INTO brands (name) VALUES ($1) ON CONFLICT (name) DO NOTHING', [name]);
    return (await run('SELECT id FROM brands WHERE name = $1', [name])).rows[0].id;
  }
  async function categoryId(run, slug) {
    return (await run('SELECT id FROM categories WHERE slug = $1', [slug])).rows[0].id;
  }
  async function writeParts(run, id, data) {
    if (data.sizes) {
      await run('DELETE FROM product_sizes WHERE product_id = $1', [id]);
      for (const [i, s] of data.sizes.entries()) await run('INSERT INTO product_sizes (product_id, position, label, price) VALUES ($1, $2, $3, $4)', [id, i, s.label, s.price]);
    }
    if (data.flavors) {
      await run('DELETE FROM product_flavors WHERE product_id = $1', [id]);
      for (const [i, f] of data.flavors.entries()) await run('INSERT INTO product_flavors (product_id, position, name) VALUES ($1, $2, $3)', [id, i, f]);
    }
  }

  /* ---------- заказы ---------- */
  async function attachOrderItems(rows) {
    if (!rows.length) return [];
    const ids = rows.map(r => r.id);
    const items = (await query(`SELECT order_id, product_id, product_name, flavor, size_label, price, qty FROM order_items WHERE order_id IN (${ids.map((_, i) => '$' + (i + 1)).join(', ')}) ORDER BY id`, ids)).rows;
    return rows.map(r => ({
      id: r.id, number: 100000 + r.id, status: r.status, userId: r.user_id,
      customer: { fullname: r.customer_name, phone: r.customer_phone, email: r.customer_email },
      deliveryMethod: r.delivery_method, deliveryText: r.delivery_text, pointId: r.point_id, payment: r.payment, promo: r.promo_code,
      subtotal: Number(r.subtotal), shipping: Number(r.shipping), discount: Number(r.discount), total: Number(r.total),
      items: items.filter(i => i.order_id === r.id).map(i => ({ productId: i.product_id, name: i.product_name, flavor: i.flavor, size: i.size_label, price: Number(i.price), qty: Number(i.qty) })),
      createdAt: iso(r.created_at)
    }));
  }
  const ORDER_SELECT = 'SELECT * FROM orders';

  return {
    kind: 'postgres',
    async close() { await pool.end(); },

    /* каталог */
    async categories() {
      const rows = (await query('SELECT slug, title, description, about_description, about_composition, about_usage FROM categories ORDER BY id')).rows;
      return rows.map(r => ({ slug: r.slug, title: r.title, description: r.description, about: { description: r.about_description, composition: r.about_composition, usage: r.about_usage } }));
    },

    async products({ category, q, brand = [], min, max, sort = 'pop', sale } = {}) {
      const where = [];
      const params = [];
      const add = value => { params.push(value); return '$' + params.length; };
      if (category) where.push(`c.slug = ${add(category)}`);
      if (sale) where.push('p.discount_percent > 0');
      if (brand.length) where.push(`b.name IN (${brand.map(add).join(', ')})`);
      if (min !== undefined) where.push(`${FIRST_PRICE} >= ${add(min)}`);
      if (max !== undefined) where.push(`${FIRST_PRICE} <= ${add(max)}`);
      if (q && q.trim()) where.push(`lower(p.name || ' ' || b.name || ' ' || c.title) LIKE lower(${add('%' + likeEscape(q.trim()) + '%')}) ESCAPE '\\'`);
      const sql = PRODUCT_SELECT + (where.length ? ' WHERE ' + where.join(' AND ') : '') + ' ORDER BY ' + (ORDER_BY[sort] || ORDER_BY.pop);
      return attachProductParts((await query(sql, params)).rows);
    },

    product,

    async points() {
      return (await query('SELECT id, type, city, name, address, hours FROM pickup_points ORDER BY id')).rows;
    },
    async point(id) {
      return (await query('SELECT id, type, city, name, address, hours FROM pickup_points WHERE id = $1', [id])).rows[0];
    },
    async promo(code) {
      const r = (await query('SELECT code, discount_percent FROM promo_codes WHERE code = $1 AND is_active = TRUE', [String(code).trim().toUpperCase()])).rows[0];
      return r && { code: r.code, percent: Number(r.discount_percent) };
    },

    async createProduct(data) {
      const id = await transaction(async run => {
        const row = (await run(
          'INSERT INTO products (category_id, brand_id, name, tag, discount_percent, rating, reviews_count) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id',
          [await categoryId(run, data.category), await brandId(run, data.brand), data.name, data.tag, data.discountPercent, data.rating, data.reviewsCount]
        )).rows[0];
        await writeParts(run, row.id, data);
        return row.id;
      });
      return product(id);
    },

    async updateProduct(id, patch) {
      const found = await transaction(async run => {
        if (!(await run('SELECT id FROM products WHERE id = $1', [id])).rows.length) return false;
        const sets = [];
        const params = [];
        const set = (column, value) => { params.push(value); sets.push(`${column} = $${params.length}`); };
        if (patch.name !== undefined) set('name', patch.name);
        if (patch.tag !== undefined) set('tag', patch.tag);
        if (patch.discountPercent !== undefined) set('discount_percent', patch.discountPercent);
        if (patch.rating !== undefined) set('rating', patch.rating);
        if (patch.reviewsCount !== undefined) set('reviews_count', patch.reviewsCount);
        if (patch.category !== undefined) set('category_id', await categoryId(run, patch.category));
        if (patch.brand !== undefined) set('brand_id', await brandId(run, patch.brand));
        if (sets.length) { params.push(id); await run(`UPDATE products SET ${sets.join(', ')} WHERE id = $${params.length}`, params); }
        await writeParts(run, id, patch);
        return true;
      });
      return found ? product(id) : undefined;
    },

    async deleteProduct(id) {
      return (await query('DELETE FROM products WHERE id = $1', [id])).rowCount > 0;
    },

    /* пользователи */
    async userByEmail(email) { return mapUser((await query(USER_SELECT + ' WHERE u.email = $1', [email.trim().toLowerCase()])).rows[0]); },
    async userById(id) { return mapUser((await query(USER_SELECT + ' WHERE u.id = $1', [id])).rows[0]); },
    async users() { return (await query(USER_SELECT + ' ORDER BY u.id')).rows.map(mapUser); },

    async createUser({ fullname, email, phone, passwordHash, role = 'customer' }) {
      try {
        const row = (await query(
          'INSERT INTO users (fullname, email, phone, password_hash, role_id, created_at) VALUES ($1, $2, $3, $4, (SELECT id FROM roles WHERE name = $5), $6) RETURNING id',
          [fullname, email.trim().toLowerCase(), phone, passwordHash, role, new Date().toISOString()]
        )).rows[0];
        return mapUser((await query(USER_SELECT + ' WHERE u.id = $1', [row.id])).rows[0]);
      } catch (err) {
        if (err.code === '23505') throw duplicateEmail(); // нарушение уникальности email
        throw err;
      }
    },

    async updateUser(id, patch) {
      const sets = [];
      const params = [];
      const set = (column, value) => { params.push(value); sets.push(`${column} = $${params.length}`); };
      if (patch.fullname !== undefined) set('fullname', patch.fullname);
      if (patch.phone !== undefined) set('phone', patch.phone);
      if (patch.role !== undefined) { params.push(patch.role); sets.push(`role_id = (SELECT id FROM roles WHERE name = $${params.length})`); }
      if (!sets.length) return mapUser((await query(USER_SELECT + ' WHERE u.id = $1', [id])).rows[0]);
      params.push(id);
      const res = await query(`UPDATE users SET ${sets.join(', ')} WHERE id = $${params.length}`, params);
      if (!res.rowCount) return undefined;
      return mapUser((await query(USER_SELECT + ' WHERE u.id = $1', [id])).rows[0]);
    },

    /* заказы */
    async createOrder(o) {
      const id = await transaction(async run => {
        const row = (await run(
          `INSERT INTO orders (user_id, status, customer_name, customer_phone, customer_email, delivery_method, delivery_text, point_id, payment, promo_code, subtotal, shipping, discount, total, created_at)
           VALUES ($1, 'new', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING id`,
          [o.userId, o.customer.fullname, o.customer.phone, o.customer.email, o.deliveryMethod, o.deliveryText, o.pointId, o.payment, o.promo, o.subtotal, o.shipping, o.discount, o.total, new Date().toISOString()]
        )).rows[0];
        for (const i of o.items) {
          await run('INSERT INTO order_items (order_id, product_id, product_name, flavor, size_label, price, qty) VALUES ($1, $2, $3, $4, $5, $6, $7)',
            [row.id, i.productId, i.name, i.flavor, i.size, i.price, i.qty]);
        }
        return row.id;
      });
      return (await attachOrderItems((await query(ORDER_SELECT + ' WHERE id = $1', [id])).rows))[0];
    },
    async ordersByUser(userId) { return attachOrderItems((await query(ORDER_SELECT + ' WHERE user_id = $1 ORDER BY id DESC', [userId])).rows); },
    async orders() { return attachOrderItems((await query(ORDER_SELECT + ' ORDER BY id DESC')).rows); },
    async orderById(id) { return (await attachOrderItems((await query(ORDER_SELECT + ' WHERE id = $1', [id])).rows))[0]; },
    async setOrderStatus(id, status) {
      const res = await query('UPDATE orders SET status = $1 WHERE id = $2', [status, id]);
      if (!res.rowCount) return undefined;
      return (await attachOrderItems((await query(ORDER_SELECT + ' WHERE id = $1', [id])).rows))[0];
    },

    /* сообщения */
    async createMessage({ fullname, email, msg }) {
      const row = (await query('INSERT INTO messages (fullname, email, body, created_at) VALUES ($1, $2, $3, $4) RETURNING id', [fullname, email, msg, new Date().toISOString()])).rows[0];
      return { id: row.id, fullname, email, msg };
    },
    async messages() {
      return (await query('SELECT id, fullname, email, body, created_at FROM messages ORDER BY id DESC')).rows
        .map(r => ({ id: r.id, fullname: r.fullname, email: r.email, msg: r.body, createdAt: iso(r.created_at) }));
    }
  };
}
