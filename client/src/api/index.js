// Единая точка доступа к данным. Компоненты импортируют только отсюда: что стоит за API, им неважно.
// Режим выбирается при сборке: API_MODE=http (по умолчанию, настоящий сервер) или API_MODE=stub (заглушка в браузере).
import * as http from './http.js';
import * as stub from './stub.js';

const impl = __API_MODE__ === 'stub' ? stub : http;

export const {
  getCategories, getProducts, getProduct, getPoints, checkPromo,
  register, login, logout, me, updateProfile,
  createOrder, getMyOrders, sendMessage,
  staffOrders, setOrderStatus, staffMessages, adminUsers, setUserRole
} = impl;
export { ApiError } from './errors.js';
