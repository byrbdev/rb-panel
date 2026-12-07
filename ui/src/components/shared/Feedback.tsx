// Toast, konfirmasi, dan prompt — dibangun dari komponen template (Dialog, Button, Input, Label).
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { IconAlertTriangle, IconCheck, IconInfoCircle, IconX } from '@tabler/icons-react';
import { Button } from 'src/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from 'src/components/ui/dialog';
import { Input } from 'src/components/ui/input';
import { Label } from 'src/components/ui/label';

type ToastKind = 'success' | 'error' | 'info';
interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
}

export interface ConfirmOptions {
  title: string;
  text?: string;
  confirmLabel?: string;
  destructive?: boolean;
}
export interface PromptOptions {
  title: string;
  text?: string;
  label: string;
  initial?: string;
  confirmLabel?: string;
  type?: 'text' | 'number';
}

interface FeedbackApi {
  toast: Record<ToastKind, (message: string) => void>;
  confirm: (o: ConfirmOptions) => Promise<boolean>;
  prompt: (o: PromptOptions) => Promise<string | null>;
}

const Ctx = createContext<FeedbackApi | null>(null);

const TOAST_STYLE: Record<ToastKind, { icon: typeof IconCheck; cls: string }> = {
  success: { icon: IconCheck, cls: 'bg-lightsuccess text-success' },
  error: { icon: IconAlertTriangle, cls: 'bg-lighterror text-error' },
  info: { icon: IconInfoCircle, cls: 'bg-lightinfo text-info' },
};

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const seq = useRef(0);
  const [confirmState, setConfirmState] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null);
  const [promptState, setPromptState] = useState<(PromptOptions & { resolve: (v: string | null) => void }) | null>(null);
  const [promptValue, setPromptValue] = useState('');

  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const push = useCallback(
    (kind: ToastKind) => (message: string) => {
      const id = ++seq.current;
      setToasts((t) => [...t.slice(-3), { id, kind, message }]);
      window.setTimeout(() => dismiss(id), kind === 'error' ? 6000 : 3500);
    },
    [dismiss]
  );

  const api = useMemo<FeedbackApi>(
    () => ({
      toast: { success: push('success'), error: push('error'), info: push('info') },
      confirm: (o) => new Promise<boolean>((resolve) => setConfirmState({ ...o, resolve })),
      prompt: (o) =>
        new Promise<string | null>((resolve) => {
          setPromptValue(o.initial ?? '');
          setPromptState({ ...o, resolve });
        }),
    }),
    [push]
  );

  const closeConfirm = (v: boolean) => {
    confirmState?.resolve(v);
    setConfirmState(null);
  };
  const closePrompt = (v: string | null) => {
    promptState?.resolve(v);
    setPromptState(null);
  };

  return (
    <Ctx.Provider value={api}>
      {children}

      <div className="pointer-events-none fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-[100] flex flex-col gap-2 sm:inset-x-auto sm:right-4 sm:w-[380px] [&>*]:pointer-events-auto" aria-live="polite">
        {toasts.map((t) => {
          const { icon: I, cls } = TOAST_STYLE[t.kind];
          return (
            <div key={t.id} role={t.kind === 'error' ? 'alert' : 'status'} className="flex items-start gap-3 rounded-lg border border-ld bg-background p-3 shadow-md">
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${cls}`}>
                <I size={18} />
              </span>
              <p className="flex-1 pt-1 text-sm text-foreground">{t.message}</p>
              <button type="button" onClick={() => dismiss(t.id)} aria-label="Tutup" className="text-muted-foreground hover:text-foreground">
                <IconX size={16} />
              </button>
            </div>
          );
        })}
      </div>

      <Dialog open={!!confirmState} onOpenChange={(o) => !o && closeConfirm(false)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{confirmState?.title}</DialogTitle>
            {confirmState?.text && <DialogDescription>{confirmState.text}</DialogDescription>}
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => closeConfirm(false)}>
              Batal
            </Button>
            <Button variant={confirmState?.destructive ? 'error' : 'default'} onClick={() => closeConfirm(true)}>
              {confirmState?.confirmLabel ?? 'Ya, lanjutkan'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!promptState} onOpenChange={(o) => !o && closePrompt(null)}>
        <DialogContent className="sm:max-w-md">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              closePrompt(promptValue);
            }}
          >
            <DialogHeader>
              <DialogTitle>{promptState?.title}</DialogTitle>
              {promptState?.text && <DialogDescription>{promptState.text}</DialogDescription>}
            </DialogHeader>
            <div className="my-4">
              <Label htmlFor="prompt-input" className="mb-2 block">
                {promptState?.label}
              </Label>
              <Input id="prompt-input" type={promptState?.type ?? 'text'} value={promptValue} onChange={(e) => setPromptValue(e.target.value)} autoFocus />
            </div>
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={() => closePrompt(null)}>
                Batal
              </Button>
              <Button type="submit">{promptState?.confirmLabel ?? 'OK'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Ctx.Provider>
  );
}

export function useFeedback(): FeedbackApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('useFeedback harus di dalam FeedbackProvider');
  return v;
}
