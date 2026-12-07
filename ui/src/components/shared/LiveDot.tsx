import { useSyncExternalStore } from 'react';
import { getLive, subscribeLive } from 'src/lib/live';

const LABEL = { live: 'Live — data diperbarui otomatis', connecting: 'Menyambungkan realtime…', offline: 'Realtime terputus — memuat ulang berkala' } as const;
const COLOR = { live: 'bg-success', connecting: 'bg-warning', offline: 'bg-error' } as const;

/** Titik status Realtime di header (hijau = langsung, kuning = menyambung, merah = putus). */
export function LiveDot() {
  const s = useSyncExternalStore(subscribeLive, getLive);
  return (
    <span className="mr-1 flex items-center gap-1.5 px-1 text-xs text-muted-foreground sm:mr-2" title={LABEL[s]} role="status" aria-label={LABEL[s]}>
      <span className={`h-2 w-2 rounded-full ${COLOR[s]} ${s === 'live' ? '' : 'animate-pulse'}`} />
      <span className="hidden sm:inline">{s === 'live' ? 'Live' : s === 'connecting' ? 'Menyambung' : 'Offline'}</span>
    </span>
  );
}
