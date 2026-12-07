import '@testing-library/jest-dom/vitest';
import { afterEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';

import { clearCache } from 'src/lib/cache';

afterEach(() => {
  cleanup();
  clearCache();
});

// ApexCharts tidak bisa merender SVG di jsdom — cukup kerangka yang memuat datanya.
vi.mock('react-apexcharts', () => ({
  default: ({ series, options }: { series: { name: string; data: number[] }[]; options: { xaxis?: { categories?: string[] } } }) => (
    <div data-testid="apex" data-name={series[0].name} data-values={JSON.stringify(series[0].data)} data-labels={JSON.stringify(options.xaxis?.categories ?? [])} />
  ),
}));

// Polyfill yang dibutuhkan Radix di jsdom.
Object.assign(window.HTMLElement.prototype, {
  hasPointerCapture: () => false,
  setPointerCapture: () => undefined,
  releasePointerCapture: () => undefined,
  scrollIntoView: () => undefined,
});
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;
window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
