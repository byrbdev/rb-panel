import { useState } from 'react';
import { IconGauge, IconLoader2 } from '@tabler/icons-react';
import CardBox from 'src/components/shared/CardBox';
import { Button } from 'src/components/ui/button';
import { restAll } from 'src/lib/rest';

const ms = (n: number) => `${Math.round(n)} ms`;
const time = async (fn: () => Promise<unknown>) => {
  const t = performance.now();
  await fn();
  return performance.now() - t;
};

/** Ukur di mana waktu habis: browser→Supabase, browser→Vercel, dan Vercel→Supabase (+ region fungsi). */
export function SpeedTest() {
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState<[string, string][]>([]);
  const [err, setErr] = useState('');

  const run = async () => {
    setBusy(true);
    setErr('');
    try {
      const out: [string, string][] = [];
      await time(() => restAll('settings?select=key&limit=1')); // pemanasan koneksi
      out.push(['Browser → Supabase (langsung)', ms(await time(() => restAll('settings?select=key&limit=1')))]);
      const t0 = performance.now();
      const d = await fetch('/api/diag', { credentials: 'same-origin', cache: 'no-store' }).then((r) => r.json() as Promise<{ region: string; dbFirstMs: number; dbWarmMs: number }>);
      out.push(['Browser → Vercel → Supabase (total, bisa kena cold start)', ms(performance.now() - t0)]);
      out.push(['Region fungsi Vercel', d.region]);
      out.push(['Vercel → Supabase (pertama)', ms(d.dbFirstMs)]);
      out.push(['Vercel → Supabase (hangat)', ms(d.dbWarmMs)]);
      const t1 = performance.now();
      await fetch('/api/diag', { credentials: 'same-origin', cache: 'no-store' }).then((r) => r.json());
      out.push(['Browser → Vercel → Supabase (hangat)', ms(performance.now() - t1)]);
      setRows(out);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal mengukur');
    } finally {
      setBusy(false);
    }
  };

  return (
    <CardBox>
      <h5 className="card-title mb-1">Diagnostik kecepatan</h5>
      <p className="mb-3 text-xs text-muted-foreground">Bila panel terasa lambat, jalankan tes ini dan kirim hasilnya.</p>
      <Button variant="outline" className="w-full" onClick={run} disabled={busy}>
        {busy ? <IconLoader2 className="animate-spin" /> : <IconGauge />} Tes kecepatan
      </Button>
      {err && <p className="mt-3 text-xs text-error">{err}</p>}
      {rows.length > 0 && (
        <dl className="mt-3 space-y-1.5 text-xs">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="shrink-0 font-medium text-foreground">{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </CardBox>
  );
}
