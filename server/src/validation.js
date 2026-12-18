// Проверка данных на сервере. Правила повторяют клиентские (client/src/lib/validation.js),
// но на сервере они главные: запрос можно отправить и в обход сайта.
import { HttpError } from './http/errors.js';

const NAME = n => new RegExp("^[\\p{L}][\\p{L}'’.-]*(\\s+[\\p{L}][\\p{L}'’.-]*){" + n + ",}$", 'u');
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const str = v => (typeof v === 'string' ? v : '');

export const required = (msg = 'Заполните это поле') => v => (str(v).trim() ? '' : msg);

export const fullName = (words = 1) => v => {
  v = str(v).trim();
  if (v.length < 2 || v.length > 80) return 'Введите ' + (words ? 'имя и фамилию' : 'имя') + ' (от 2 до 80 символов)';
  return NAME(words).test(v) ? '' : words ? 'Укажите имя и фамилию буквами, через пробел' : 'Имя может содержать только буквы';
};

export const email = v => (str(v).trim().length <= 254 && EMAIL.test(str(v).trim()) ? '' : 'Введите адрес в формате name@mail.ru');
export const optional = rule => v => (str(v).trim() ? rule(v) : '');

export function phoneOk(v) {
  if (!/^\+?[\d\s()\-]+$/.test(v)) return false;
  const d = v.replace(/\D/g, '');
  if (v.startsWith('+') && d[0] !== '7') return d.length >= 11 && d.length <= 15;
  return (d.length === 11 && /^[78]/.test(d)) || (d.length === 10 && d[0] === '9');
}
export const phone = v => (phoneOk(str(v).trim()) ? '' : 'Введите номер, например +7 900 000-00-00');

export const newPassword = (v, all) => {
  v = str(v);
  if (v.length < 8) return 'Пароль не короче 8 символов';
  if (v.length > 72) return 'Пароль не длиннее 72 символов';
  if (!/\p{L}/u.test(v) || !/\d/.test(v)) return 'Нужна хотя бы одна буква и одна цифра';
  if (str(all.email).trim().toLowerCase() === v.toLowerCase()) return 'Пароль не должен совпадать с почтой';
  return '';
};
export const address = v => (str(v).trim().length >= 8 && /\d/.test(str(v)) && /\p{L}/u.test(str(v)) ? '' : 'Укажите город, улицу и номер дома');
export const message = v => (str(v).trim().length >= 10 && str(v).trim().length <= 1000 ? '' : 'Сообщение должно быть от 10 до 1000 символов');

// schema: { поле: [правило, ...] } -> { поле: 'текст ошибки' } (пустой объект, если всё верно)
export function validate(values, schema) {
  const fields = {};
  for (const [name, rules] of Object.entries(schema)) {
    for (const rule of rules) {
      const msg = rule(values[name], values);
      if (msg) { fields[name] = msg; break; }
    }
  }
  return fields;
}

export function assertValid(values, schema, message = 'Проверьте данные формы') {
  const fields = validate(values, schema);
  if (Object.keys(fields).length) throw new HttpError(422, message, fields);
}

// Целое число из строки запроса или ошибка 422
export function intParam(value, name) {
  if (value === undefined || value === null || value === '') return undefined; // нет параметра (searchParams.get даёт null)
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0) throw new HttpError(422, `Параметр ${name} должен быть целым неотрицательным числом`, { [name]: 'Некорректное значение' });
  return n;
}
