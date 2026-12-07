import { useState, type FormEvent } from 'react';
import { IconActivity, IconClipboard, IconDots, IconLoader2, IconLogout, IconPlug, IconPlugOff } from '@tabler/icons-react';
import CardBox from 'src/components/shared/CardBox';
import { EmptyRow, ErrorAlert, PageHeader, SkeletonRows } from 'src/components/shared/Common';
import { useFeedback } from 'src/components/shared/Feedback';
import { useAuth } from 'src/components/provider/auth-provider';
import { Alert, AlertDescription } from 'src/components/ui/alert';
import { Badge } from 'src/components/ui/badge';
import { Button } from 'src/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from 'src/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from 'src/components/ui/dropdown-menu';
import { Input } from 'src/components/ui/input';
import { Label } from 'src/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from 'src/components/ui/table';
import { useAsync } from 'src/hooks/useAsync';
import { SpeedTest } from 'src/components/shared/SpeedTest';
import { get, post, put } from 'src/lib/api';
import { copyText } from 'src/lib/format';
import type { Tool } from 'src/lib/types';
// Kode Apps Script ditampilkan apa adanya supaya selalu sama dengan file di repo.
import appsScript from '../../../apps-script/Code.gs?raw';

interface SettingsResponse {
  settings: { prefix: string; durasi: number };
  tools: Tool[];
  master: { configured: boolean };
}
type TestState = Record<string, { ok: boolean; detail: string }>;
interface Conn {
  tool: Tool;
  script_url: string;
  token: string;
  sheet_name: string;
}

export default function Settings() {
  const { toast, confirm } = useFeedback();
  const { username } = useAuth();
  const q = useAsync(() => get<SettingsResponse>('/api/settings'), '/api/settings');
  const tools = q.data?.tools ?? [];
  const [tests, setTests] = useState<TestState>({});

  // Pengaturan kode
  const [prefix, setPrefix] = useState<string | null>(null);
  const [durasi, setDurasi] = useState<string | null>(null);
  const [setErr, setSetErr] = useState('');
  const [savingSet, setSavingSet] = useState(false);
  const prefixVal = prefix ?? q.data?.settings.prefix ?? 'RB-';
  const durasiVal = durasi ?? String(q.data?.settings.durasi ?? 30);

  const saveSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (savingSet) return;
    setSetErr('');
    setSavingSet(true);
    try {
      const d = await put<{ settings: { prefix: string; durasi: number } }>('/api/settings', { prefix: prefixVal, durasi: Number(durasiVal) });
      setPrefix(d.settings.prefix);
      setDurasi(String(d.settings.durasi));
      toast.success('Pengaturan disimpan');
    } catch (err) {
      setSetErr(err instanceof Error ? err.message : 'Gagal menyimpan');
    } finally {
      setSavingSet(false);
    }
  };

  // Koneksi tool
  const [conn, setConn] = useState<Conn | null>(null);
  const [connErr, setConnErr] = useState('');
  const [connOk, setConnOk] = useState('');
  const [busy, setBusy] = useState<'' | 'test' | 'save'>('');

  const openConnect = (t: Tool) => {
    setConnErr('');
    setConnOk('');
    setConn({ tool: t, script_url: '', token: '', sheet_name: t.sheet_name });
  };
  // Hanya kirim field yang diisi; kosong = pertahankan nilai tersimpan di server.
  const payload = (c: Conn) => ({ sheet_name: c.sheet_name.trim() || 'Sheet1', ...(c.script_url.trim() ? { script_url: c.script_url.trim() } : {}), ...(c.token.trim() ? { token: c.token.trim() } : {}) });

  const testForm = async () => {
    if (!conn) return;
    setConnErr('');
    setConnOk('');
    setBusy('test');
    try {
      const r = await post<{ spreadsheet: string; sheet: string; rows: number }>(`/api/tools/${encodeURIComponent(conn.tool.id)}/test`, payload(conn));
      setConnOk(`Terhubung ke “${r.spreadsheet}” · tab ${r.sheet} · ${r.rows} kode.`);
    } catch (e) {
      setConnErr(e instanceof Error ? e.message : 'Gagal');
    } finally {
      setBusy('');
    }
  };

  const testTool = async (t: Tool) => {
    try {
      const r = await post<{ spreadsheet: string; rows: number }>(`/api/tools/${encodeURIComponent(t.id)}/test`, {});
      setTests((s) => ({ ...s, [t.id]: { ok: true, detail: `${r.spreadsheet} · ${r.rows} kode` } }));
      toast.success(`${t.nama}: tersambung`);
    } catch (e) {
      const m = e instanceof Error ? e.message : 'Gagal';
      setTests((s) => ({ ...s, [t.id]: { ok: false, detail: m } }));
      toast.error(`${t.nama}: ${m}`);
    }
  };

  const saveConn = async (e: FormEvent) => {
    e.preventDefault();
    if (!conn) return;
    setConnErr('');
    const p = payload(conn);
    if (!conn.tool.connected && !('script_url' in p)) return setConnErr('URL Apps Script wajib diisi.');
    setBusy('save');
    try {
      await put('/api/tools/' + encodeURIComponent(conn.tool.id), p);
      const t = conn.tool;
      setConn(null);
      toast.success(`Koneksi ${t.nama} disimpan`);
      setTests((s) => {
        const n = { ...s };
        delete n[t.id];
        return n;
      });
      await q.reload();
      await testTool(t);
    } catch (err) {
      setConnErr(err instanceof Error ? err.message : 'Gagal menyimpan');
    } finally {
      setBusy('');
    }
  };

  const disconnect = async (t: Tool) => {
    const yes = await confirm({ title: `Putuskan ${t.nama}?`, text: 'URL dan token dihapus dari panel. Kode di spreadsheet tidak berubah, tetapi tool ini tidak bisa dipilih untuk penjualan baru.', confirmLabel: 'Putuskan', destructive: true });
    if (!yes) return;
    try {
      await put('/api/tools/' + encodeURIComponent(t.id), { disconnect: true });
      toast.success('Koneksi diputus');
      await q.reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Gagal');
    }
  };

  const logout = async () => {
    try {
      await post('/api/auth/logout');
    } finally {
      window.location.href = '/signin';
    }
  };

  const status = (t: Tool) => {
    const r = tests[t.id];
    if (r) return r.ok ? <Badge variant="lightSuccess">Tersambung</Badge> : <Badge variant="lightError">Gagal</Badge>;
    return t.connected ? <Badge variant="lightPrimary">Tersimpan</Badge> : <Badge variant="gray">Belum terhubung</Badge>;
  };

  return (
    <>
      <PageHeader title="Setting" subtitle="Koneksi spreadsheet dan aturan kode akses" />
      <ErrorAlert message={q.error} />

      <div className="grid grid-cols-12 gap-4 sm:gap-6">
        <div className="col-span-12 space-y-6 xl:col-span-8">
          <CardBox className="p-0">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4 sm:px-6 sm:pt-6">
              <h5 className="card-title">Koneksi Spreadsheet Tools</h5>
              {q.data && <Badge variant={q.data.master.configured ? 'lightSuccess' : 'lightError'}>{q.data.master.configured ? 'Database terhubung' : 'Database belum diset'}</Badge>}
            </div>
            <p className="px-4 pt-2 text-sm text-muted-foreground sm:px-6">Setiap tool punya spreadsheet sendiri. Kode akses dibuat otomatis dan disimpan ke spreadsheet tool yang dipilih saat penjualan disetujui.</p>
            <div className="mt-4">
              <Table className="rtable">
                <TableHeader>
                  <TableRow>
                    <TableHead className="ps-6">Tool</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Tab</TableHead>
                    <TableHead className="pe-6 text-end">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {q.loading && !q.data ? (
                    <SkeletonRows rows={4} cols={4} />
                  ) : tools.length === 0 ? (
                    <EmptyRow colSpan={4} empty="Belum ada tool. Tambahkan dulu di menu Tools." />
                  ) : (
                    tools.map((t) => (
                      <TableRow key={t.id}>
                        <TableCell className="ps-6" data-role="title">
                          <div className="font-medium text-foreground">{t.nama}</div>
                          {t.connected && <div className="font-mono text-xs text-muted-foreground">Script {t.script_hint}</div>}
                        </TableCell>
                        <TableCell data-label="Status">
                          <div className="min-w-0">
                          {status(t)}
                          {tests[t.id]?.detail && <div className="mt-1 max-w-[260px] truncate text-xs text-muted-foreground" title={tests[t.id].detail}>{tests[t.id].detail}</div>}
                          </div>
                        </TableCell>
                        <TableCell data-label="Tab">{t.sheet_name}</TableCell>
                        <TableCell className="pe-6 text-end" data-role="actions">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" aria-label={`Aksi ${t.nama}`}>
                                <IconDots />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => openConnect(t)}>
                                <IconPlug size={16} /> {t.connected ? 'Ubah koneksi' : 'Hubungkan'}
                              </DropdownMenuItem>
                              <DropdownMenuItem disabled={!t.connected} onClick={() => testTool(t)}>
                                <IconActivity size={16} /> Tes koneksi
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem disabled={!t.connected} className="text-error focus:text-error" onClick={() => disconnect(t)}>
                                <IconPlugOff size={16} /> Putuskan
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </CardBox>

          <CardBox>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h5 className="card-title">Google Apps Script</h5>
              <Button variant="outline" size="sm" onClick={async () => ((await copyText(appsScript)) ? toast.success('Kode disalin') : toast.error('Gagal menyalin'))}>
                <IconClipboard /> Salin kode
              </Button>
            </div>
            <ol className="ms-4 mt-3 list-decimal space-y-1 text-sm text-muted-foreground">
              <li>Buka spreadsheet → <em>Extensions → Apps Script</em>, tempel kode di bawah.</li>
              <li><em>Project Settings → Script properties</em>: isi <code>TOKEN</code> (acak, ≥ 32 karakter) dan <code>SHEET_NAME</code> bila tab bukan <code>Sheet1</code>. Opsional agar HWID pelanggan tampil realtime: <code>PANEL_URL</code> (alamat panel) + <code>TOOL_ID</code> (tertera di dialog Hubungkan).</li>
              <li><em>Deploy → New deployment → Web app</em>: Execute as <strong>Me</strong>, access <strong>Anyone</strong>. Salin URL <code>/exec</code>.</li>
              <li>Kembali ke sini → <em>Hubungkan</em> pada tool terkait, isi URL dan TOKEN yang sama.</li>
            </ol>
            <p className="mt-2 text-sm text-muted-foreground">Kode yang sama dipakai di spreadsheet setiap tool. Spreadsheet hanya dipakai untuk kode akses; semua data panel ada di Supabase.</p>
            <pre className="mt-3 max-h-72 overflow-auto rounded-md border border-ld bg-muted p-3 text-xs sm:max-h-80 sm:p-4"><code>{appsScript}</code></pre>
          </CardBox>
        </div>

        <div className="col-span-12 grid grid-cols-1 content-start gap-4 sm:gap-6 md:grid-cols-2 xl:col-span-4 xl:grid-cols-1">
          <CardBox>
            <h5 className="card-title mb-4">Kode Akses &amp; Langganan</h5>
            <form onSubmit={saveSettings} noValidate>
              {setErr && (
                <Alert variant="lighterror" className="mb-4 py-3">
                  <AlertDescription className="text-error">{setErr}</AlertDescription>
                </Alert>
              )}
              <div className="mb-4">
                <Label htmlFor="set-prefix" className="mb-2 block">
                  Prefix kode
                </Label>
                <Input id="set-prefix" className="font-mono uppercase" maxLength={9} autoComplete="off" value={prefixVal} onChange={(e) => setPrefix(e.target.value)} />
                <p className="mt-1 text-xs text-muted-foreground">
                  Contoh hasil: <code>{prefixVal.toUpperCase()}K7QX-M2TD</code>
                </p>
              </div>
              <div className="mb-5">
                <Label htmlFor="set-durasi" className="mb-2 block">
                  Durasi langganan (hari)
                </Label>
                <Input id="set-durasi" type="number" min={1} max={3650} step={1} value={durasiVal} onChange={(e) => setDurasi(e.target.value)} />
              </div>
              <Button type="submit" className="w-full" disabled={savingSet || !q.data}>
                {savingSet && <IconLoader2 className="animate-spin" />} Simpan
              </Button>
            </form>
          </CardBox>

          <CardBox>
            <h5 className="card-title mb-3">Akun Admin</h5>
            <p className="text-xs text-muted-foreground">Masuk sebagai</p>
            <p className="mb-3 font-medium text-foreground">{username}</p>
            <p className="mb-4 text-xs text-muted-foreground">
              Akun admin dikelola di Supabase (Authentication → Users, dan tabel <code>admins</code>).
            </p>
            <Button variant="outline" className="w-full" onClick={logout}>
              <IconLogout /> Keluar
            </Button>
          </CardBox>
          <SpeedTest />
        </div>
      </div>

      <Dialog open={!!conn} onOpenChange={(o) => !o && setConn(null)}>
        <DialogContent className="sm:max-w-lg">
          {conn && (
            <form onSubmit={saveConn} noValidate>
              <DialogHeader>
                <DialogTitle>Hubungkan {conn.tool.nama}</DialogTitle>
                <DialogDescription>URL dan token disimpan di server (tabel terkunci, tidak pernah dikirim ke browser). ID tool ini untuk Script property <code>TOOL_ID</code>: <code className="select-all break-all">{conn.tool.id}</code></DialogDescription>
              </DialogHeader>
              {connErr && (
                <Alert variant="lighterror" className="mt-3 py-3">
                  <AlertDescription className="text-error">{connErr}</AlertDescription>
                </Alert>
              )}
              {connOk && (
                <Alert variant="lightsuccess" className="mt-3 py-3">
                  <AlertDescription className="text-success">{connOk}</AlertDescription>
                </Alert>
              )}
              <div className="my-4 space-y-4">
                <div>
                  <Label htmlFor="c-url" className="mb-2 block">
                    URL Web App Apps Script
                  </Label>
                  <Input id="c-url" className="font-mono" spellCheck={false} autoComplete="off" value={conn.script_url} onChange={(e) => setConn({ ...conn, script_url: e.target.value })} placeholder={conn.tool.connected ? `Tersimpan (${conn.tool.script_hint}) — kosongkan untuk mempertahankan` : 'https://script.google.com/macros/s/.../exec'} />
                </div>
                <div>
                  <Label htmlFor="c-token" className="mb-2 block">
                    TOKEN
                  </Label>
                  <Input id="c-token" type="password" className="font-mono" spellCheck={false} autoComplete="new-password" value={conn.token} onChange={(e) => setConn({ ...conn, token: e.target.value })} placeholder={conn.tool.has_token ? 'Tersimpan — kosongkan untuk mempertahankan' : 'Sama dengan Script property TOKEN'} />
                </div>
                <div>
                  <Label htmlFor="c-sheet" className="mb-2 block">
                    Nama tab kode akses
                  </Label>
                  <Input id="c-sheet" maxLength={80} value={conn.sheet_name} onChange={(e) => setConn({ ...conn, sheet_name: e.target.value })} placeholder="Sheet1" />
                </div>
              </div>
              <DialogFooter className="gap-2 sm:justify-between">
                <Button type="button" variant="outline" onClick={testForm} disabled={!!busy}>
                  {busy === 'test' && <IconLoader2 className="animate-spin" />} Tes koneksi
                </Button>
                <div className="grid grid-cols-2 gap-2 sm:flex">
                  <Button type="button" variant="outline" onClick={() => setConn(null)}>
                    Batal
                  </Button>
                  <Button type="submit" disabled={!!busy}>
                    {busy === 'save' && <IconLoader2 className="animate-spin" />} Simpan
                  </Button>
                </div>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
