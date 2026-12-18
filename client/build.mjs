// Сборка клиента: esbuild превращает JSX и ES-модули в один файл dist/app.js (+ app.css).
//   npm run build  — разовая сборка в dist/
//   npm run dev    — сборка с пересборкой при изменениях и сервер на http://localhost:5173
import * as esbuild from 'esbuild';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const serve = process.argv.includes('--serve');

// режим данных: http — настоящий сервер (по умолчанию), stub — заглушка в браузере
const apiMode = process.env.API_MODE ?? 'http';
// адрес API: в разработке клиент (порт 5173) и сервер (порт 3000) — разные адреса;
// после «npm run build» сервер раздаёт клиент сам, и API доступен по относительному адресу /api
const apiUrl = process.env.API_URL ?? (serve ? 'http://localhost:3000/api' : '/api');

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist', { recursive: true });
cpSync('public', 'dist', { recursive: true });

// В имена файлов добавляется хэш содержимого (app-3F2A1B.js): браузер может хранить их год и не проверять,
// а при изменении кода имя меняется. Поэтому index.html создаётся после сборки и ссылается на актуальные имена.
const htmlPlugin = {
  name: 'html',
  setup(build) {
    build.onEnd(result => {
      if (!result.metafile) return;
      const [file, info] = Object.entries(result.metafile.outputs).find(([, o]) => o.entryPoint === 'src/main.jsx');
      const web = f => '/' + path.relative('dist', f).replace(/\\/g, '/');
      const html = readFileSync('public/index.html', 'utf8')
        .replace('<!--ASSET_CSS-->', info.cssBundle ? `<link rel="stylesheet" href="${web(info.cssBundle)}">` : '')
        .replace('<!--ASSET_JS-->', `<script type="module" src="${web(file)}"></script>`);
      writeFileSync('dist/index.html', html);
    });
  }
};

const options = {
  entryPoints: { app: 'src/main.jsx' },
  bundle: true,
  outdir: 'dist',
  format: 'esm',
  entryNames: 'assets/[name]-[hash]',
  metafile: true,
  plugins: [htmlPlugin],
  jsx: 'automatic',
  loader: { '.jsx': 'jsx', '.json': 'json' },
  target: 'es2020',
  sourcemap: serve,
  minify: !serve,
  logLevel: 'info',
  define: {
    'process.env.NODE_ENV': JSON.stringify(serve ? 'development' : 'production'),
    __API_MODE__: JSON.stringify(apiMode),
    __API_URL__: JSON.stringify(apiUrl)
  }
};

if (serve) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
  // fallback: на любой адрес страницы (/catalog, /product/3) отдаётся приложение, как это делает сервер
  const { port } = await ctx.serve({ servedir: 'dist', port: 5173, fallback: 'dist/index.html' });
  console.log(`Клиент: http://localhost:${port}`);
} else {
  await esbuild.build(options);
}
