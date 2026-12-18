// Сквозные тесты: настоящий браузер, настоящий сервер, настоящий клиент.
// Подготовка (один раз):  npm install && npx playwright install chromium && npm run build
// Запуск:                 npm run test:e2e
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, describe, it } from 'node:test';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PORT = 3400 + Math.floor(Math.random() * 400);
const BASE = `http://localhost:${PORT}`;
const digits = s => s.replace(/\D/g, '');

let server, browser, tmp;
const jsErrors = [];

async function newPage(width = 1200) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  // внешние ресурсы (шрифты) не нужны: тесты не должны зависеть от интернета
  await ctx.route('**/*', r => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()));
  const page = await ctx.newPage();
  page.on('pageerror', e => jsErrors.push(String(e)));
  return page;
}
const login = async (page, email, password) => {
  await page.goto(BASE + '/login');
  await page.fill('#login [name=email]', email);
  await page.fill('#login [name=password]', password);
  await page.click('#login button[type=submit]');
  await page.waitForSelector('h1:has-text("Здравствуйте")');
};
const cards = page => page.locator('.grid .card');
const waitCards = (page, n) => page.waitForFunction(k => document.querySelectorAll('.grid .card').length === k, n);

before(async () => {
  if (!existsSync(path.join(root, 'client', 'dist', 'index.html'))) throw new Error('Клиент не собран: выполните «npm run build»');
  tmp = mkdtempSync(path.join(os.tmpdir(), 'athlos-e2e-'));
  server = spawn(process.execPath, ['src/index.js'], {
    cwd: path.join(root, 'server'),
    env: { ...process.env, PORT: String(PORT), DATA_FILE: path.join(tmp, 'store.json'), ATHLOS_SECRET: 'e2e-secret', DB: 'file' }
  });
  await new Promise((resolve, reject) => {
    server.stdout.on('data', d => String(d).includes('Сервер Athlos') && resolve());
    server.on('exit', code => reject(new Error('сервер не запустился, код ' + code)));
    setTimeout(() => reject(new Error('сервер не запустился за 10 секунд')), 10000);
  });
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.kill();
  if (tmp) rmSync(tmp, { recursive: true, force: true });
});

describe('ФТ-2.1, ФТ-2.2: каталог', () => {
  it('поиск, фильтры и сортировка', async () => {
    const page = await newPage();
    await page.goto(BASE + '/catalog');
    await waitCards(page, 12);
    await page.fill('.search input', 'whey');
    await page.press('.search input', 'Enter');
    await waitCards(page, 1);
    assert.match(await cards(page).first().innerText(), /Olympus Whey Isolate/);

    await page.goto(BASE + '/catalog');
    await waitCards(page, 12);
    await page.click('.filters label:has-text("Креатин") input');
    await waitCards(page, 2);
    await page.click('.filters button[type=reset]');
    await waitCards(page, 12);
    await page.fill('.range input[aria-label="Цена до"]', '1300');
    await waitCards(page, 4);
    await page.fill('.range input[aria-label="Цена до"]', '0');
    await waitCards(page, 0);
    assert.match(await page.innerText('.grid'), /Ничего не найдено/);
    await page.click('.filters button[type=reset]');
    await waitCards(page, 12);
    await page.selectOption('.toolbar select', 'asc');
    await page.waitForTimeout(300);
    const prices = (await page.locator('.grid .card .buy b').allInnerTexts()).map(t => Number(digits(t)));
    assert.deepEqual(prices, [...prices].sort((a, b) => a - b));
  });
});

describe('ФТ-2.3, ФТ-3.1, ФТ-5.1, ФТ-4.1, ФТ-3.2: от карточки товара до заказа гостя', () => {
  it('выбор объёма, корзина, промокод, проверка формы, оформление', async () => {
    const page = await newPage();
    await page.goto(BASE + '/product/1');
    await page.waitForSelector('.product h1');
    assert.equal(digits(await page.innerText('.price b')), '3490');
    await page.click('.chip:has-text("2 кг")');
    assert.equal(digits(await page.innerText('.price b')), '6890');
    await page.click('button:has-text("Добавить в корзину")');
    assert.equal(await page.innerText('.cart-count'), '1');

    await page.goto(BASE + '/cart');
    await page.waitForSelector('.item');
    assert.equal(digits(await page.innerText('.row.total b')), '6890');
    await page.fill('.promo input', 'ATHLOS10');
    await page.click('.promo button');
    await page.waitForFunction(() => document.querySelector('.row.total b').textContent.replace(/\D/g, '') === '6201');

    await page.click('button[form=order]');
    const ids = await page.locator('#order .field-err').evaluateAll(els => els.map(e => e.id));
    assert.deepEqual(ids.sort(), ['err-address', 'err-fullname', 'err-phone']);
    await page.fill('#order [name=fullname]', 'Иван Петров');
    await page.fill('#order [name=phone]', '+7 900 000-00-00');
    await page.fill('#order [name=address]', 'Москва, ул. Тверская, 12, кв. 5');
    await page.click('button[form=order]');
    await page.waitForSelector('.panel h2:has-text("Спасибо")');
    assert.match(await page.innerText('main'), /№ 10000\d/);
    assert.match(await page.innerText('main'), /6\s?201/);
    assert.equal(await page.innerText('.cart-count'), '0');
  });
});

describe('ФТ-1.1, ФТ-1.2: регистрация, вход, кабинет', () => {
  it('ошибки формы, создание аккаунта, заказ в кабинете, выход и вход', async () => {
    const page = await newPage();
    await page.goto(BASE + '/register');
    await page.click('#reg button[type=submit]');
    assert.equal(await page.locator('#reg .field-err').count(), 6);
    await page.fill('#reg [name=fullname]', 'Иван');
    await page.fill('#reg [name=email]', 'abc');
    await page.fill('#reg [name=phone]', '123');
    await page.fill('#reg [name=password]', 'abcdefgh');
    await page.fill('#reg [name=password2]', 'zzz');
    await page.click('#reg button[type=submit]');
    assert.match(await page.innerText('#err-password'), /цифра/);
    assert.match(await page.innerText('#err-password2'), /не совпадают/);

    await page.fill('#reg [name=fullname]', 'Иван Петров');
    await page.fill('#reg [name=email]', 'ivan@mail.ru');
    await page.fill('#reg [name=phone]', '+7 900 000-00-00');
    await page.fill('#reg [name=password]', 'Passw0rd1');
    await page.fill('#reg [name=password2]', 'Passw0rd1');
    await page.check('#reg [name=agree]');
    await page.click('#reg button[type=submit]');
    await page.waitForSelector('h1:has-text("Здравствуйте")');

    await page.goto(BASE + '/product/5');
    await page.click('button:has-text("Добавить в корзину")');
    await page.goto(BASE + '/cart');
    await page.waitForSelector('#order');
    assert.equal(await page.inputValue('#order [name=fullname]'), 'Иван Петров');
    await page.fill('#order [name=address]', 'Казань, ул. Баумана, 19, кв. 2');
    await page.click('button[form=order]');
    await page.waitForSelector('.panel h2:has-text("Спасибо")');
    assert.equal(digits(await page.innerText('main b >> nth=1')), '1590'); // 1290 + доставка 300

    await page.goto(BASE + '/account');
    await page.waitForSelector('#orders .row');
    assert.match(await page.innerText('#orders'), /Новый/);
    await page.click('button:has-text("Выйти")');
    await page.waitForSelector('.hero');

    await page.goto(BASE + '/login');
    await page.fill('#login [name=email]', 'ivan@mail.ru');
    await page.fill('#login [name=password]', 'wrongpass1');
    await page.click('#login button[type=submit]');
    await page.waitForSelector('#login .err:not(:empty)');
    assert.match(await page.innerText('#login .err'), /Неверный email или пароль/);
  });
});

describe('ФТ-6.3, ФТ-7.1: роли и панель сотрудника', () => {
  it('покупатель не видит панель, менеджер меняет статус, покупатель его видит', async () => {
    const buyer = await newPage();
    await login(buyer, 'ivan@mail.ru', 'Passw0rd1');
    await buyer.goto(BASE + '/admin');
    await buyer.waitForSelector('h1');
    assert.match(await buyer.innerText('h1'), /Нет доступа/);

    const manager = await newPage();
    await login(manager, 'manager@athlos.shop', 'Manager2026!');
    await manager.click('a:has-text("Панель сотрудника")');
    await manager.waitForSelector('#staff-orders');
    assert.deepEqual(await manager.locator('[role=tab]').allInnerTexts(), ['Заказы', 'Обращения']);
    await manager.selectOption('#staff-orders select >> nth=0', 'confirmed');
    await manager.waitForFunction(() => document.querySelector('#toast').textContent.includes('подтверждён'));

    await buyer.goto(BASE + '/account');
    await buyer.reload();
    await buyer.waitForFunction(() => document.querySelector('#orders')?.textContent.includes('Подтверждён'));
  });
  it('администратор видит вкладку «Пользователи»', async () => {
    const admin = await newPage();
    await login(admin, 'admin@athlos.shop', 'Admin2026!');
    await admin.click('a:has-text("Панель сотрудника")');
    await admin.waitForSelector('#staff-orders');
    assert.ok((await admin.locator('[role=tab]').allInnerTexts()).includes('Пользователи'));
  });
});

describe('NFR_U1: адаптивность', () => {
  it('на ширине 320 px нет горизонтальной прокрутки', async () => {
    const page = await newPage(320);
    await page.goto(BASE);
    await page.evaluate(() => localStorage.setItem('athlos:cart', JSON.stringify([{ productId: 1, flavor: 'Шоколад', sizeIndex: 0, qty: 2 }])));
    const over = [];
    for (const r of ['/', '/catalog', '/category/protein', '/sale', '/product/1', '/cart', '/login', '/register', '/points', '/info']) {
      await page.goto(BASE + r);
      await page.reload();
      await page.waitForTimeout(250);
      if (await page.evaluate(() => document.documentElement.scrollWidth) > 320) over.push(r);
    }
    assert.deepEqual(over, []);
  });
});

describe('NFR_U2, NFR_U3: простота заказа и язык интерфейса', () => {
  it('заказ от карточки товара занимает не больше 4 шагов; интерфейс на русском', async () => {
    const page = await newPage();
    await page.goto(BASE + '/product/5');
    await page.waitForSelector('.product h1');
    assert.equal(await page.evaluate(() => document.documentElement.lang), 'ru');
    await page.evaluate(() => { window.__steps = 0; window.addEventListener('hashchange', () => { window.__steps++; }); });
    await page.click('button:has-text("Купить в 1 клик")');           // шаг 1: переход в корзину
    await page.waitForSelector('#order');
    await page.fill('#order [name=fullname]', 'Анна Смирнова');
    await page.fill('#order [name=phone]', '+7 911 111-11-11');
    await page.fill('#order [name=address]', 'Москва, ул. Арбат, 10, кв. 4');
    await page.click('button[form=order]');                           // шаг 2: отправка формы
    await page.waitForSelector('.panel h2:has-text("Спасибо")');
    const steps = await page.evaluate(() => window.__steps) + 1;
    assert.ok(steps <= 4, `шагов: ${steps}`);
  });
});

describe('SEO: заголовок страницы', () => {
  it('заголовок вкладки после загрузки приложения совпадает с заголовком, который сервер отдал роботу', async () => {
    const page = await newPage();
    for (const path of ['/', '/catalog', '/category/protein', '/sale', '/product/1', '/product/5', '/points', '/info']) {
      const fromServer = (await (await fetch(BASE + path)).text()).match(/<title>([^<]*)<\/title>/)[1].replace(/&amp;/g, '&');
      await page.goto(BASE + path);
      await page.waitForFunction(() => document.documentElement.dataset.ready);
      await page.waitForTimeout(300);
      assert.equal(await page.title(), fromServer, path);
    }
  });
  it('переход по ссылкам не перезагружает страницу и меняет адрес и заголовок', async () => {
    const page = await newPage();
    await page.goto(BASE + '/');
    await page.waitForFunction(() => document.documentElement.dataset.ready);
    await page.evaluate(() => { window.__marker = 'жив'; });
    await page.click('header nav a:has-text("Креатин")');
    await page.waitForURL(BASE + '/category/creatine');
    await page.waitForFunction(() => document.title.startsWith('Креатин'));
    assert.equal(await page.evaluate(() => window.__marker), 'жив', 'страница не перезагружалась');
    await page.goBack();
    await page.waitForURL(BASE + '/');
    await page.waitForFunction(() => document.title.startsWith('Athlos — спортивное питание'));
  });
});

describe('устойчивость', () => {
  it('в ходе всех сценариев не было ошибок JavaScript', () => assert.deepEqual(jsErrors, []));
});
