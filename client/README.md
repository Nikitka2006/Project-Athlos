# Клиент ATHLOS (React)

```bash
npm install
npm run dev      # http://localhost:5173 (нужен запущенный сервер на порту 3000), адреса страниц без #
npm run build    # готовый сайт в dist/; его раздаёт сервер на http://localhost:3000
```

Без сервера: `API_MODE=stub npm run dev` (данные из заглушки в браузере; в Windows PowerShell: `$env:API_MODE="stub"; npm run dev`).
Адрес API можно задать переменной `API_URL`. Устройство клиента, дерево компонентов и места хранения состояния — в `docs/react-client.md`.
