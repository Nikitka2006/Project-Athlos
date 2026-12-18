// Матрица трассировки: какие требования проверяются какими автотестами.
//   npm run trace
// Требования берутся из docs/requirements.md, тесты — из файлов с описанием требования в названии
// (server/test, client/test, tests/e2e): «ФТ-3.2: …» или «NFR_P3: …».
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const doc = readFileSync(path.join(root, 'docs', 'requirements.md'), 'utf8');

// требования и их статус из таблиц документа
const reqs = [];
for (const line of doc.split('\n')) {
  const m = line.match(/^\|\s*((?:ФТ-\d+\.\d+)|(?:NFR_[A-Z]+\d+))\s*\|\s*([^|]+?)\s*\|\s*([^|]*?)\s*\|/);
  if (m) reqs.push({ id: m[1], title: m[2], status: m[1].startsWith('ФТ') ? m[3] : '—' });
}

// файлы тестов
const files = [];
const walk = dir => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory() && e.name !== 'node_modules') walk(p);
    else if (/\.test\.m?js$/.test(e.name)) files.push(p);
  }
};
for (const d of ['server/test', 'client/test', 'tests/e2e']) walk(path.join(root, d));

// каждое «describe('…')» и «it('…')», в названии которых есть идентификатор требования
const found = new Map();
let total = 0;
for (const f of files) {
  const text = readFileSync(f, 'utf8');
  total += (text.match(/\bit\(/g) || []).length;
  for (const m of text.matchAll(/\b(?:describe|it)\(\s*'([^']*)'/g)) {
    for (const id of m[1].match(/ФТ-\d+\.\d+|NFR_[A-Z]+\d+/g) || []) {
      if (!found.has(id)) found.set(id, new Map());
      const rel = path.relative(root, f);
      found.get(id).set(rel, (found.get(id).get(rel) || 0) + 1);
    }
  }
}

const rows = reqs.map(r => {
  const where = found.get(r.id);
  return { ...r, tests: where ? [...where.values()].reduce((a, b) => a + b, 0) : 0, files: where ? [...where.keys()].map(f => path.basename(f)).join(', ') : '' };
});
console.log('| ID | Требование | Статус | Групп и тестов с этим ID | Файлы |');
console.log('|---|---|---|---|---|');
for (const r of rows) console.log(`| ${r.id} | ${r.title.slice(0, 60)} | ${r.status} | ${r.tests || '—'} | ${r.files || '—'} |`);

const impl = rows.filter(r => r.status === 'есть' || r.status === 'часть');
const covered = impl.filter(r => r.tests > 0);
const nfr = rows.filter(r => r.id.startsWith('NFR'));
console.log(`\nТестовых случаев (it) в проекте: ${total}`);
console.log(`Реализованные и частично реализованные функциональные требования с тестами: ${covered.length} из ${impl.length}`);
console.log(`Нефункциональные требования с автотестами: ${nfr.filter(r => r.tests).length} из ${nfr.length}`);
const unknown = [...found.keys()].filter(id => !reqs.some(r => r.id === id));
if (unknown.length) console.log('Неизвестные требования в названиях тестов:', unknown.join(', '));
const missing = impl.filter(r => !r.tests).map(r => r.id);
if (missing.length) console.log('Нет тестов у:', missing.join(', '));
