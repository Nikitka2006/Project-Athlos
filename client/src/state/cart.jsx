// Глобальное состояние корзины и способа получения. Хранится в localStorage, чтобы переживать перезагрузку.
import { createContext, useContext, useEffect, useMemo, useReducer } from 'react';
import { useStored } from '../lib/hooks.js';
import { MAX_QTY } from '../lib/pricing.js';

const KEY = 'athlos:cart';
const Ctx = createContext(null);
export const useCart = () => useContext(Ctx);

const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(v) ? v : []; } catch { return []; } };

// item: { productId, flavor, sizeIndex, qty }
function reducer(items, action) {
  switch (action.type) {
    case 'add': {
      const { productId, flavor, sizeIndex, qty } = action;
      const i = items.findIndex(x => x.productId === productId && x.flavor === flavor && x.sizeIndex === sizeIndex);
      if (i < 0) return [...items, { productId, flavor, sizeIndex, qty }];
      return items.map((x, n) => (n === i ? { ...x, qty: Math.min(MAX_QTY, x.qty + qty) } : x));
    }
    case 'delta': return items.map((x, n) => (n === action.index ? { ...x, qty: Math.max(1, Math.min(MAX_QTY, x.qty + action.delta)) } : x));
    case 'remove': return items.filter((_, n) => n !== action.index);
    case 'clear': return [];
    default: return items;
  }
}

export function CartProvider({ children }) {
  const [items, dispatch] = useReducer(reducer, undefined, load);
  const [delivery, setDelivery] = useStored('athlos:delivery', 'courier');
  const [pointId, setPointId] = useStored('athlos:point', null);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* ничего */ } }, [items]);

  const value = useMemo(() => ({
    items,
    count: items.reduce((n, i) => n + i.qty, 0),
    add: (productId, flavor, sizeIndex, qty = 1) => dispatch({ type: 'add', productId, flavor, sizeIndex, qty }),
    changeQty: (index, delta) => dispatch({ type: 'delta', index, delta }),
    remove: index => dispatch({ type: 'remove', index }),
    clear: () => dispatch({ type: 'clear' }),
    delivery, setDelivery, pointId, setPointId
  }), [items, delivery, pointId, setDelivery, setPointId]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
