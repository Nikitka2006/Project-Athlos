// Выбор хранилища по настройкам. Остальной код работает с общим интерфейсом и не знает, что внутри.
//
//   products(filter), product(id), categories(), points(), point(id), promo(code)
//   createProduct(data), updateProduct(id, patch), deleteProduct(id)
//   userByEmail(email), userById(id), users(), createUser(data), updateUser(id, patch)
//   createOrder(order), ordersByUser(userId), orders(), orderById(id), setOrderStatus(id, status)
//   createMessage(data), messages(), close()
//
// DB=file     — JSON-файл (по умолчанию, ничего устанавливать не нужно)
// DB=postgres — PostgreSQL по адресу DATABASE_URL
export async function createRepo(config) {
  if (config.db === 'file') return (await import('./file.js')).createFileRepo(config);
  if (config.db === 'postgres') return (await import('./pg.js')).createPgRepo(config);
  throw new Error(`Неизвестное хранилище: ${config.db} (допустимо: file, postgres)`);
}
