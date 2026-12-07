import { useEffect } from 'react';
import { useRouteError } from 'react-router';
import { isChunkError, reloadOnce } from 'src/lib/chunk-reload';

export default function RouteError() {
  const error = useRouteError();
  const chunk = isChunkError(error);

  useEffect(() => {
    if (chunk) reloadOnce();
  }, [chunk]);

  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, textAlign: 'center', fontFamily: 'system-ui, sans-serif' }}>
      <div>
        <h1 style={{ fontSize: 20, marginBottom: 8 }}>{chunk ? 'Versi baru tersedia' : 'Terjadi kesalahan'}</h1>
        <p style={{ color: '#667085', marginBottom: 16 }}>
          {chunk ? 'Halaman perlu dimuat ulang untuk memakai versi terbaru. Jika tetap gagal, masuk ulang.' : 'Coba muat ulang halaman.'}
        </p>
        <button onClick={() => location.reload()} style={{ padding: '8px 16px', borderRadius: 8, border: 0, background: '#5d87ff', color: '#fff', cursor: 'pointer' }}>
          Muat ulang
        </button>{' '}
        <a href="/signin" style={{ marginLeft: 8 }}>Masuk ulang</a>
      </div>
    </div>
  );
}
