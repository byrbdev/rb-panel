import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { IconCheck, IconClipboard, IconLoader2, IconX } from '@tabler/icons-react';
import { Alert, AlertDescription } from 'src/components/ui/alert';
import { Button } from 'src/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from 'src/components/ui/dialog';
import { Input } from 'src/components/ui/input';
import { Label } from 'src/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from 'src/components/ui/select';
import { post } from 'src/lib/api';
import { copyText, fmtDate, rupiah } from 'src/lib/format';
import type { Sale, Tool } from 'src/lib/types';
import { useFeedback } from 'src/components/shared/Feedback';

export interface SaleResult {
  title: string;
  sale: Sale;
  durasi: number;
  warning?: string;
}

interface FormState {
  username: string;
  tool_id: string;
  jumlah_pc: string;
  tipe: 'REGULAR' | 'FREE';
  total: string;
}
const newRequestId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : '00000000-0000-4000-8000-' + String(Date.now()).padStart(12, '0'));
const blank: FormState = { username: '', tool_id: '', jumlah_pc: '1', tipe: 'REGULAR', total: '0' };

export function AddSaleDialog({ open, onOpenChange, tools, onApproved }: { open: boolean; onOpenChange: (o: boolean) => void; tools: Tool[]; onApproved: (r: SaleResult) => void }) {
  const { toast } = useFeedback();
  const [f, setF] = useState<FormState>(blank);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  // Satu ID per penjualan: klik ganda / retry setelah timeout tidak membuat penjualan & kode dobel.
  const requestId = useRef('');

  useEffect(() => {
    if (open) {
      requestId.current = newRequestId();
      setF(blank);
      setTouched(false);
      setError('');
    }
  }, [open]);

  const tool = useMemo(() => tools.find((t) => t.id === f.tool_id), [tools, f.tool_id]);
  const pc = Number(f.jumlah_pc);
  const suggested = f.tipe === 'FREE' || !tool ? 0 : tool.harga * (Number.isFinite(pc) ? pc : 0);

  // Total otomatis mengikuti tool/jumlah PC/tipe, kecuali admin sudah mengubahnya sendiri.
  useEffect(() => {
    if (!touched) setF((s) => ({ ...s, total: String(suggested) }));
  }, [suggested, touched]);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((s) => ({ ...s, [k]: v }));

  const approve = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError('');
    if (!f.username.trim()) return setError('Nama user wajib diisi.');
    if (!f.tool_id) return setError('Pilih tool terlebih dahulu.');
    if (!Number.isInteger(pc) || pc < 1 || pc > 50) return setError('Jumlah PC harus 1–50.');
    setSaving(true);
    try {
      const d = await post<{ sale: Sale; durasi: number; warning?: string }>('/api/sales', {
        request_id: requestId.current,
        username: f.username.trim(),
        tool_id: f.tool_id,
        jumlah_pc: pc,
        tipe: f.tipe,
        total: f.tipe === 'REGULAR' ? Number(f.total) || 0 : 0,
      });
      onOpenChange(false);
      onApproved({ title: 'Penjualan Disetujui', sale: d.sale, durasi: d.durasi, warning: d.warning });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan');
    } finally {
      setSaving(false);
    }
  };

  const reject = () => {
    onOpenChange(false);
    toast.info('Penjualan ditolak — tidak ada kode yang dibuat.');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={approve} noValidate>
          <DialogHeader>
            <DialogTitle>Tambah Sales</DialogTitle>
            <DialogDescription>Setujui untuk membuat kode akses di spreadsheet tool yang dipilih, lalu disimpan ke database.</DialogDescription>
          </DialogHeader>

          {error && (
            <Alert variant="lighterror" className="mt-3 py-3">
              <AlertDescription className="text-error">{error}</AlertDescription>
            </Alert>
          )}

          <div className="my-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label htmlFor="sale-username" className="mb-2 block">
                Nama User (Username)
              </Label>
              <Input id="sale-username" value={f.username} maxLength={60} autoComplete="off" placeholder="mis. Budi" onChange={(e) => set('username', e.target.value)} />
            </div>

            <div className="sm:col-span-2">
              <Label htmlFor="sale-tool" className="mb-2 block">
                Nama Tools
              </Label>
              <Select value={f.tool_id} onValueChange={(v) => set('tool_id', v)}>
                <SelectTrigger id="sale-tool" className="w-full" aria-label="Nama Tools">
                  <SelectValue placeholder="Pilih tool..." />
                </SelectTrigger>
                <SelectContent>
                  {tools.map((t) => (
                    <SelectItem key={t.id} value={t.id} disabled={!t.connected}>
                      {t.nama}
                      {t.connected ? '' : ' (belum terhubung)'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {tool && <p className="mt-1 text-xs text-muted-foreground">Harga: {rupiah(tool.harga)} / PC</p>}
              {!tools.length && <p className="mt-1 text-xs text-muted-foreground">Belum ada tool — tambahkan dulu di menu Tools.</p>}
            </div>

            <div>
              <Label htmlFor="sale-pc" className="mb-2 block">
                Jumlah PC
              </Label>
              <Input id="sale-pc" type="number" min={1} max={50} step={1} value={f.jumlah_pc} onChange={(e) => set('jumlah_pc', e.target.value)} />
            </div>

            <div>
              <Label className="mb-2 block">Tipe</Label>
              <div role="radiogroup" aria-label="Tipe penjualan" className="grid grid-cols-2 gap-2">
                {(['REGULAR', 'FREE'] as const).map((t) => (
                  <Button key={t} type="button" role="radio" aria-checked={f.tipe === t} variant={f.tipe === t ? 'default' : 'outline'} onClick={() => set('tipe', t)}>
                    {t === 'REGULAR' ? 'Regular' : 'Free'}
                  </Button>
                ))}
              </div>
            </div>

            {f.tipe === 'REGULAR' ? (
              <div className="sm:col-span-2">
                <Label htmlFor="sale-total" className="mb-2 block">
                  Total Pembayaran
                </Label>
                <div className="flex">
                  <span className="inline-flex items-center rounded-s-lg border border-e-0 border-ld bg-muted px-3 text-sm text-muted-foreground">Rp</span>
                  <Input
                    id="sale-total"
                    type="number"
                    min={0}
                    step={1000}
                    inputMode="numeric"
                    className="rounded-s-none"
                    value={f.total}
                    onChange={(e) => {
                      setTouched(true);
                      set('total', e.target.value);
                    }}
                  />
                </div>
                <p className="mt-1 text-xs text-muted-foreground">Otomatis dari harga × jumlah PC. Bisa diubah bila ada diskon.</p>
              </div>
            ) : (
              <div className="sm:col-span-2 rounded-md bg-muted p-3 text-sm text-muted-foreground">Tipe Free tidak ada pembayaran dan tidak masuk hitungan laporan penghasilan.</div>
            )}
          </div>

          <DialogFooter className="gap-2 sm:justify-between">
            <Button type="button" variant="outlineerror" onClick={reject} disabled={saving}>
              <IconX /> Tolak
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? <IconLoader2 className="animate-spin" /> : <IconCheck />} Setuju
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function SaleResultDialog({ result, onClose }: { result: SaleResult | null; onClose: () => void }) {
  const { toast } = useFeedback();
  const copy = async (text: string) => ((await copyText(text)) ? toast.success('Disalin ke clipboard') : toast.error('Gagal menyalin, salin manual.'));
  const s = result?.sale;
  return (
    <Dialog open={!!result} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{result?.title}</DialogTitle>
          <DialogDescription className="sr-only">Rincian penjualan dan kode akses</DialogDescription>
        </DialogHeader>
        {result?.warning && (
          <Alert variant="lightwarning" className="py-3">
            <AlertDescription className="text-warning">{result.warning}</AlertDescription>
          </Alert>
        )}
        {s && (
          <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-3 text-sm">
            <dt className="text-muted-foreground">Nama</dt>
            <dd className="font-medium text-foreground">{s.username}</dd>
            <dt className="text-muted-foreground">Tool</dt>
            <dd>
              {s.tool_nama} · {s.jumlah_pc} PC
            </dd>
            <dt className="text-muted-foreground">Kode Akses</dt>
            <dd className="space-y-1.5">
              {s.kode.map((k) => (
                <div key={k} className="flex items-center gap-2">
                  <code className="text-base font-semibold">{k}</code>
                  <Button type="button" variant="ghostprimary" size="sm" className="h-7 px-2" onClick={() => copy(k)} aria-label={`Salin ${k}`}>
                    <IconClipboard size={15} />
                  </Button>
                </div>
              ))}
            </dd>
            <dt className="text-muted-foreground">Langganan</dt>
            <dd>
              Berlangganan selama {result.durasi} hari
              <div className="text-xs text-muted-foreground">Berakhir {fmtDate(s.expire)}</div>
            </dd>
          </dl>
        )}
        <DialogFooter className="gap-2">
          {s && s.kode.length > 1 && (
            <Button type="button" variant="outline" onClick={() => copy(s.kode.join('\n'))}>
              <IconClipboard /> Salin semua
            </Button>
          )}
          <Button type="button" onClick={onClose}>
            Selesai
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
