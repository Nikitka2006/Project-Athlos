// Модульные тесты правил проверки данных (server/src/validation.js)
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { HttpError } from '../src/http/errors.js';
import { address, assertValid, email, fullName, intParam, message, newPassword, optional, phone, required, validate } from '../src/validation.js';

const accepts = (rule, ...values) => values.forEach(v => assert.equal(rule(v, {}), '', `должно приниматься: ${JSON.stringify(v)}`));
const rejects = (rule, ...values) => values.forEach(v => assert.notEqual(rule(v, {}), '', `должно отклоняться: ${JSON.stringify(v)}`));

describe('ФТ-1.1: имя при регистрации и в заказе', () => {
  it('имя и фамилия: допустимые значения', () => {
    accepts(fullName(1), 'Иван Петров', 'Анна-Мария Иванова', 'Д’Артаньян Гасконский', 'И. Петров', 'John Smith', '  Иван Петров  ', 'Иван  Петров', 'Ли Ян');
  });
  it('имя и фамилия: недопустимые значения', () => {
    rejects(fullName(1), '', 'Иван', 'Иван1 Петров', '1 2', 'Иван_Петров', `${'а'.repeat(80)} б`, null, undefined, 123, {});
  });
  it('только имя (форма вопроса)', () => {
    accepts(fullName(0), 'Анна', 'Иван Петров');
    rejects(fullName(0), 'А', '', 'Анна1');
  });
});

describe('ФТ-1.1: электронная почта', () => {
  it('допустимые адреса', () => accepts(email, 'a@b.ru', 'ivan.petrov+shop@mail.example.com', 'USER@MAIL.RU', ' a@b.ru '));
  it('недопустимые адреса', () => rejects(email, '', 'abc', 'a@b', 'a@b.c', '@b.ru', 'a b@c.ru', 'a@@b.ru', `${'x'.repeat(250)}@b.ru`, null));
});

describe('ФТ-1.2: телефон', () => {
  it('допустимые форматы', () => accepts(phone, '+7 900 000-00-00', '8 (900) 000-00-00', '9001234567', '+7(900)0000000', '+380501234567', '8 800 555 35 35'));
  it('недопустимые значения', () => rejects(phone, '', '123', 'abc', '+7 900', '7900000000000', '+7 900 000-00-0a', '+7 +7 900 000 00 00', null));
});

describe('ФТ-1.1: пароль', () => {
  it('допустимые пароли', () => accepts(newPassword, 'Passw0rd1', 'пароль123', 'a1234567'));
  it('слабые пароли отклоняются', () => rejects(newPassword, 'short1', '12345678', 'abcdefgh', `${'x'.repeat(73)}1`, null));
  it('пароль не должен совпадать с почтой', () => {
    assert.notEqual(newPassword('Ivan1234@mail.ru', { email: 'ivan1234@MAIL.ru' }), '');
    assert.equal(newPassword('Passw0rd1', { email: 'ivan@mail.ru' }), '');
  });
});

describe('ФТ-3.2: адрес доставки', () => {
  it('допустимые адреса', () => accepts(address, 'Москва, ул. Тверская, 12', 'г. Казань, Баумана 19'));
  it('недопустимые адреса', () => rejects(address, '', 'дом 5', 'улица Ленина без номера', '12345678', '        ', null));
});

describe('ФТ-7.1: сообщение обращения', () => {
  it('длина от 10 до 1000 символов без учёта пробелов по краям', () => {
    accepts(message, 'Привет, это вопрос', 'я'.repeat(1000));
    rejects(message, '', 'коротко', 'я'.repeat(1001), 'a         ', null);
  });
});

describe('вспомогательные правила', () => {
  it('required и optional', () => {
    assert.equal(required()('x'), '');
    assert.notEqual(required()('   '), '');
    assert.equal(optional(email)(''), '');
    assert.notEqual(optional(email)('bad'), '');
  });
  it('validate возвращает только первую ошибку поля и пустой объект при успехе', () => {
    assert.deepEqual(validate({ a: 'x' }, { a: [required()] }), {});
    const r = validate({ a: '' }, { a: [required('первая'), () => 'вторая'] });
    assert.deepEqual(r, { a: 'первая' });
  });
  it('assertValid бросает HttpError 422 с полями', () => {
    assert.throws(() => assertValid({ a: '' }, { a: [required()] }), e => e instanceof HttpError && e.status === 422 && 'a' in e.fields);
  });
  it('intParam: пусто, число, мусор', () => {
    assert.equal(intParam(undefined, 'x'), undefined);
    assert.equal(intParam(null, 'x'), undefined, 'отсутствующий параметр в строке запроса приходит как null');
    assert.equal(intParam('', 'x'), undefined);
    assert.equal(intParam('0', 'x'), 0);
    assert.equal(intParam('15', 'x'), 15);
    for (const bad of ['-1', '1.5', 'abc', '1e', 'Infinity']) assert.throws(() => intParam(bad, 'x'), HttpError, bad);
  });
});
