// Замер скорости загрузки страниц в настоящем браузере с эмуляцией мобильной сети.
//   node tools/measure.mjs [адрес] [--hash] [--runs=5] [--no-throttle]
// Сервер должен быть запущен (npm start в папке server, клиент собран). --hash: адреса вида /#/catalog (до работы 12).
// Эмуляция как в Lighthouse для мобильных: задержка 150 мс, 1,6 Мбит/с, процессор в 4 раза медленнее.
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const BASE = (args.find(a => a.startsWith('http')) || 'http://localhost:3000').replace(/\/$/, '');
const HASH = args.includes('--hash');
const RUNS = Number((args.find(a => a.startsWith('--runs=')) || '--runs=5').split('=')[1]);
const THROTTLE = !args.includes('--no-throttle');
const url = p => (HASH ? `${BASE}/#${p}` : BASE + p);

const pages = [
  { name: 'Главная', path: '/', ready: '.hero h1' },
  { name: 'Каталог', path: '/catalog', ready: '.grid .card' },
  { name: 'Карточка товара', path: '/product/1', ready: '.product h1' },
  { name: 'Корзина (2 товара)', path: '/cart', ready: '#order', cart: true }
];
const median = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

const browser = await chromium.launch();
const rows = [];
for (const p of pages) {
  const runs = [];
  for (let i = 0; i < RUNS; i++) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }); // новый контекст: кэш пуст
    await ctx.route('**/*', r => (r.request().url().startsWith(BASE) ? r.continue() : r.abort())); // внешние шрифты не грузим
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    if (THROTTLE) {
      await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    }
    let bytes = 0, requests = 0, api = 0;
    const urls = new Map();
    cdp.on('Network.requestWillBeSent', e => { urls.set(e.requestId, e.request.url); requests++; if (e.request.url.includes('/api/')) api++; });
    cdp.on('Network.loadingFinished', e => { bytes += e.encodedDataLength; });
    if (p.cart) await page.addInitScript(() => localStorage.setItem('athlos:cart', JSON.stringify([{ productId: 1, flavor: 'Шоколад', sizeIndex: 0, qty: 1 }, { productId: 5, flavor: 'Без вкуса', sizeIndex: 0, qty: 2 }])));
    await page.goto(url(p.path), { waitUntil: 'commit' });
    // момент появления главного содержимого отсчитывается от начала навигации
    const ready = await (await page.waitForFunction(sel => document.querySelector(sel) && performance.now(), p.ready, { timeout: 60000 })).jsonValue();
    // приложение запустилось (React отрисовал страницу): признак ставит клиент; в старых сборках его нет
    const app = await (await page.waitForFunction(() => document.documentElement.dataset.ready && performance.now(), null, { timeout: 15000 }).catch(() => null))?.jsonValue();
    await page.waitForTimeout(300);
    const paint = await page.evaluate(() => new Promise(res => {
      const fcp = performance.getEntriesByName('first-contentful-paint')[0];
      new PerformanceObserver(l => { const e = l.getEntries(); res({ fcp: fcp ? fcp.startTime : null, lcp: e[e.length - 1].startTime }); }).observe({ type: 'largest-contentful-paint', buffered: true });
      setTimeout(() => res({ fcp: fcp ? fcp.startTime : null, lcp: null }), 1000);
    }));
    runs.push({ requests, api, kb: bytes / 1024, fcp: paint.fcp, lcp: paint.lcp, ready, app });
    await ctx.close();
  }
  const m = k => median(runs.map(r => r[k]).filter(v => v != null));
  rows.push({ name: p.name, requests: m('requests'), api: m('api'), kb: m('kb'), fcp: m('fcp'), lcp: m('lcp'), ready: m('ready'), app: runs.some(r => r.app) ? m('app') : null });
}
await browser.close();

console.log(`Адрес: ${BASE}, запусков на страницу: ${RUNS}, эмуляция сети и процессора: ${THROTTLE ? 'да' : 'нет'}. Показано медианное значение.\n`);
console.log('| Страница | Запросов | из них к API | Передано, КБ | FCP, мс | LCP, мс | Содержимое видно, мс | Приложение готово, мс |');
console.log('|---|---|---|---|---|---|---|---|');
for (const r of rows) console.log(`| ${r.name} | ${r.requests} | ${r.api} | ${r.kb.toFixed(1)} | ${Math.round(r.fcp)} | ${Math.round(r.lcp)} | ${Math.round(r.ready)} | ${r.app == null ? '—' : Math.round(r.app)} |`);
