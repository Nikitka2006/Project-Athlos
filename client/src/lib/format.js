// Форматирование цен и слов
export const money = n => n.toLocaleString('ru-RU') + ' ₽';

export const plural = n =>
  n % 10 === 1 && n % 100 !== 11 ? 'товар'
  : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'товара'
  : 'товаров';

// «Старая» цена до скидки, округлённая до десятков
export const oldPrice = (price, discountPercent) => Math.round(price / (1 - discountPercent / 100) / 10) * 10;

// Статусы заказа
export const STATUS = { new: 'Новый', confirmed: 'Подтверждён', shipped: 'Передан в доставку', delivered: 'Выдан', cancelled: 'Отменён' };

// Роли пользователей
export const ROLES = { customer: 'Покупатель', manager: 'Менеджер', admin: 'Администратор' };
