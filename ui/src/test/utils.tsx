import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { ThemeProvider } from 'src/components/provider/theme-provider';
import { FeedbackProvider } from 'src/components/shared/Feedback';
import { TooltipProvider } from 'src/components/ui/tooltip';

type Handler = (url: string, init?: RequestInit) => unknown;

/** Stub fetch: handlers dicocokkan per "METHOD /path" (tanpa query). */
export function mockApi(routes: Record<string, Handler>) {
  const calls: { method: string; url: string; body: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      const path = url.split('?')[0];
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ method, url, body });
      const h = routes[`${method} ${path}`];
      if (!h) return new Response(JSON.stringify({ success: false, message: `no mock for ${method} ${path}` }), { status: 404 });
      const out = await h(url, init);
      return new Response(JSON.stringify({ success: true, ...(out as object) }), { status: 200 });
    })
  );
  return calls;
}

export function renderPage(ui: ReactElement, path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ThemeProvider defaultTheme="light" storageKey="t">
        <TooltipProvider>
          <FeedbackProvider>{ui}</FeedbackProvider>
        </TooltipProvider>
      </ThemeProvider>
    </MemoryRouter>
  );
}
