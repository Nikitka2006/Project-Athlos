// Модульные тесты правил проверки форм в браузере (client/src/lib/validation.js)
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { address, agreed, email, fullName, message, newPassword, phone, phoneOk, required, samePassword, validate } from '../src/lib/validation.js';

const accepts = (rule, ...values) => values.forEach(v => assert.equal(rule(v, {}), '', `должно приниматься: ${JSON.stringify(v)}`));
const rejects = (rule, ...values) => values.forEach(v => assert.notEqual(rule(v, {}), '', `должно отклоняться: ${JSON.stringify(v)}`));

describe('ФТ-1.1: проверка форм в браузере', () => {
  it('имя и фамилия', () => {
    accepts(fullName(1), 'Иван Петров', 'Анна-Мария Иванова', 'И. Петров', 'John Smith', '  Иван Петров  ');
    rejects(fullName(1), '', 'Иван', 'Иван1 Петров', '1 2', `${'а'.repeat(80)} б`);
  });
  it('только имя', () => { accepts(fullName(0), 'Анна'); rejects(fullName(0), 'А', 'Анна1'); });
  it('почта', () => { accepts(email, 'a@b.ru', ' USER@MAIL.RU '); rejects(email, '', 'abc', 'a@b', 'a@b.c', 'a b@c.ru'); });
  it('телефон', () => {
    accepts(phone, '+7 900 000-00-00', '8 (900) 000-00-00', '9001234567', '+380501234567');
    rejects(phone, '', '123', 'abc', '+7 900', '7900000000000', '+7 +7 900 000 00 00');
    assert.equal(phoneOk('+7 900 000-00-00'), true);
  });
  it('пароль и подтверждение', () => {
    accepts(newPassword, 'Passw0rd1', 'пароль123');
    rejects(newPassword, 'short1', '12345678', 'abcdefgh');
    assert.notEqual(newPassword('Ivan1234@mail.ru', { email: 'ivan1234@mail.ru' }), '');
    assert.equal(samePassword('abc', { password: 'abc' }), '');
    assert.notEqual(samePassword('abd', { password: 'abc' }), '');
  });
  it('адрес', () => { accepts(address, 'Москва, ул. Тверская, 12'); rejects(address, '', 'дом 5', '12345678', 'улица Ленина без номера'); });
  it('сообщение и согласие', () => { accepts(message, 'Привет, это вопрос'); rejects(message, '', 'коротко', 'я'.repeat(1001)); assert.equal(agreed(true), ''); assert.notEqual(agreed(false), ''); });
});

describe('ФТ-1.1: validate собирает ошибки по полям', () => {
  it('возвращает только неверные поля и первую ошибку каждого', () => {
    const errors = validate({ a: '', b: 'ok', c: 'x' }, { a: [required('нужно')], b: [required()], c: [required(), () => 'плохо', () => 'ещё хуже'] });
    assert.deepEqual(errors, { a: 'нужно', c: 'плохо' });
  });
});
