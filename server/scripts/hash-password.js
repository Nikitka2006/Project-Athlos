// Создаёт хэш пароля для записи в базу, например при смене пароля администратора:
//   node scripts/hash-password.js "НовыйПароль123"
// Затем в базе: UPDATE users SET password_hash = '<хэш>' WHERE email = 'admin@athlos.shop';
import { hashPassword } from '../src/services/auth.js';

const password = process.argv[2];
if (!password || password.length < 8) {
  console.error('Укажите пароль не короче 8 символов: node scripts/hash-password.js "НовыйПароль123"');
  process.exit(1);
}
console.log(await hashPassword(password));
