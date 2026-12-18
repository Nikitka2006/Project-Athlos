// Глобальное состояние: кто сейчас вошёл. user === null — гость.
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import * as api from '../api/index.js';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    api.me().then(setUser).catch(() => setUser(null)).finally(() => setReady(true));
  }, []);

  const value = useMemo(() => ({
    user, ready,
    login: async data => { const u = await api.login(data); setUser(u); return u; },
    register: async data => { const u = await api.register(data); setUser(u); return u; },
    logout: async () => { await api.logout(); setUser(null); },
    updateProfile: async data => { const u = await api.updateProfile(data); setUser(u); return u; }
  }), [user, ready]);

  if (!ready) return <div className="state">Загрузка…</div>;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
