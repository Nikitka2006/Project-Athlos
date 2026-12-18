// Расчёт суммы заказа для предварительного показа в корзине.
// Итоговую сумму всегда считает сервер: клиенту доверять нельзя.
export const COURIER_PRICE = 300;
export const FREE_FROM = 3000;
export const MAX_QTY = 20;

export function calcTotals(items, productsById, { delivery, percent }) {
  const subtotal = items.reduce((sum, i) => {
    const size = productsById[i.productId]?.sizes[i.sizeIndex];
    return size ? sum + size.price * i.qty : sum;
  }, 0);
  const shipping = delivery === 'courier' && subtotal && subtotal < FREE_FROM ? COURIER_PRICE : 0;
  const discount = percent ? Math.round(subtotal * percent / 100) : 0;
  return { subtotal, shipping, discount, total: subtotal + shipping - discount };
}
