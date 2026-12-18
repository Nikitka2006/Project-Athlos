// Категории нужны почти на каждой странице (меню, карточки, хлебные крошки), поэтому загружаем один раз.
import { createContext, useContext } from 'react';
import * as api from '../api/index.js';
import { useAsync } from '../lib/hooks.js';

const Ctx = createContext(null);
export const useCatalog = () => useContext(Ctx);

export function CatalogProvider({ children }) {
  const { data, error, reload } = useAsync(() => api.getCategories(), []);
  if (error) {
    return (
      <div className="state wrap">
        <p>Не удалось загрузить каталог: {error.message}</p>
        <button className="btn" onClick={reload}>Повторить</button>
      </div>
    );
  }
  if (!data) return <div className="state">Загрузка…</div>;
  return <Ctx.Provider value={{ categories: data, title: slug => data.find(c => c.slug === slug)?.title || '' }}>{children}</Ctx.Provider>;
}
