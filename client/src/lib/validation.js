// Проверка форм кодом. Каждое правило получает значение (и все значения формы)
// и возвращает текст ошибки или пустую строку.
// Те же правила повторены на сервере (server/src/validation.js): проверке в браузере доверять нельзя.
const NAME = n => new RegExp("^[\\p{L}][\\p{L}'’.-]*(\\s+[\\p{L}][\\p{L}'’.-]*){" + n + ",}$", 'u');
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const required = (msg = 'Заполните это поле') => v => (String(v ?? '').trim() ? '' : msg);

export const fullName = (words = 1) => v => {
  v = v.trim();
  if (v.length < 2 || v.length > 80) return 'Введите ' + (words ? 'имя и фамилию' : 'имя') + ' (от 2 до 80 символов)';
  return NAME(words).test(v) ? '' : words ? 'Укажите имя и фамилию буквами, через пробел' : 'Имя может содержать только буквы';
};

export const email = v => (v.trim().length <= 254 && EMAIL.test(v.trim()) ? '' : 'Введите адрес в формате name@mail.ru');

export function phoneOk(v) {
  if (!/^\+?[\d\s()\-]+$/.test(v)) return false;
  const d = v.replace(/\D/g, '');
  if (v.startsWith('+') && d[0] !== '7') return d.length >= 11 && d.length <= 15;
  return (d.length === 11 && /^[78]/.test(d)) || (d.length === 10 && d[0] === '9');
}
export const phone = v => (phoneOk(v.trim()) ? '' : 'Введите номер, например +7 900 000-00-00');

export const newPassword = (v, all) => {
  if (v.length < 8) return 'Пароль не короче 8 символов';
  if (v.length > 72) return 'Пароль не длиннее 72 символов';
  if (!/\p{L}/u.test(v) || !/\d/.test(v)) return 'Нужна хотя бы одна буква и одна цифра';
  if (all.email && v.toLowerCase() === all.email.trim().toLowerCase()) return 'Пароль не должен совпадать с почтой';
  return '';
};
export const samePassword = (v, all) => (v === all.password ? '' : 'Пароли не совпадают');
export const address = v => (v.trim().length >= 8 && /\d/.test(v) && /\p{L}/u.test(v) ? '' : 'Укажите город, улицу и номер дома');
export const message = v => (v.trim().length >= 10 && v.trim().length <= 1000 ? '' : 'Сообщение должно быть от 10 до 1000 символов');
export const agreed = v => (v ? '' : 'Нужно согласие на обработку данных');

// schema: { поле: [правило, правило, ...] } — выполняются по порядку, показывается первая ошибка
export function validate(values, schema) {
  const errors = {};
  for (const [name, rules] of Object.entries(schema)) {
    for (const rule of rules) {
      const msg = rule(values[name], values);
      if (msg) { errors[name] = msg; break; }
    }
  }
  return errors;
}
