import { Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import './css/globals.css';
import App from './App.tsx';
import Spinner from './views/spinner/Spinner.tsx';
import { load } from './lib/cache';
import { get } from './lib/api';
import { installChunkReload } from './lib/chunk-reload';

installChunkReload();

// Mulai ambil data SEKARANG, paralel dengan unduhan kode halaman (sebelumnya baru mulai setelah halaman tampil).
if (import.meta.env.MODE !== 'test') {
  const path = location.pathname.replace(/^\/app\/?/, '');
  const keys: Record<string, string[]> = { '': ['/api/users', '/api/sales'], sales: ['/api/sales'], reports: ['/api/sales'], users: ['/api/users'], tools: ['/api/tools'], settings: ['/api/settings'] };
  for (const k of keys[path] ?? []) void load(k, () => get(k)).catch(() => undefined);
}

createRoot(document.getElementById('root')!).render(
  <Suspense fallback={<Spinner />}>
    <App />
  </Suspense>
);
