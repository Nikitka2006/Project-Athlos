// Маршрутизация по адресу страницы (/product/3?x=1) через History API: у каждой страницы свой настоящий адрес,
// который понимают поисковые системы. Сервер на любой такой адрес отдаёт приложение (server/src/http/static.js).
import { useEffect, useState } from 'react';

const parse = () => ({ path: location.pathname.replace(/(.)\/+$/, '$1') || '/', query: Object.fromEntries(new URLSearchParams(location.search)) });

export function useRoute() {
  const [route, setRoute] = useState(parse);
  useEffect(() => {
    const update = e => {
      setRoute(parse());
      if (!e || e.type !== 'popstate') window.scrollTo(0, 0); // при «Назад» браузер сам вернёт прокрутку
    };
    window.addEventListener('popstate', update);
    window.addEventListener('athlos:navigate', update);
    return () => { window.removeEventListener('popstate', update); window.removeEventListener('athlos:navigate', update); };
  }, []);
  return route;
}

export const href = (to, query) => {
  const qs = query ? new URLSearchParams(Object.entries(query).filter(([, v]) => v !== '' && v != null)).toString() : '';
  return to + (qs ? '?' + qs : '');
};

export function go(to, query) {
  const target = href(to, query);
  if (target !== location.pathname + location.search) history.pushState(null, '', target);
  window.dispatchEvent(new Event('athlos:navigate'));
}

// Ссылка: обычный <a href>, но переход внутри приложения без перезагрузки. Ctrl/Cmd-клик и открытие в новой вкладке работают как обычно.
export function Link({ to, query, onClick, ...rest }) {
  const target = href(to, query);
  return (
    <a
      href={target}
      onClick={e => {
        onClick?.(e);
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || rest.target === '_blank') return;
        e.preventDefault();
        go(to, query);
      }}
      {...rest}
    />
  );
}

// Безопасный путь возврата (?next=): только внутренние адреса
export const safeNext = (next, fallback) => (/^\/[\w/-]*$/.test(next || '') ? next : fallback);

// routes: [['/product/:id', Component], ...] -> { Component, params } | null
export function matchRoute(path, routes) {
  for (const [pattern, Component] of routes) {
    const names = [];
    const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, n) => { names.push(n); return '([^/]+)'; }) + '/?$');
    const m = path.match(re);
    if (m) return { Component, params: Object.fromEntries(names.map((n, i) => [n, decodeURIComponent(m[i + 1])])) };
  }
  return null;
}
