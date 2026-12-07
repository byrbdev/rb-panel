import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { get } from 'src/lib/api';

const AuthCtx = createContext<{ username: string }>({ username: 'Admin' });

/** Memuat nama admin dari sesi. Bila sesi habis, api() mengarahkan ke /signin. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [username, setUsername] = useState('Admin');
  useEffect(() => {
    let alive = true;
    get<{ username: string }>('/api/auth/me')
      .then((r) => alive && setUsername(r.username))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return <AuthCtx.Provider value={{ username }}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
