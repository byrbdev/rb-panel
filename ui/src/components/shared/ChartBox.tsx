import Chart from 'react-apexcharts';
import type { ApexOptions } from 'apexcharts';
import { useTheme } from 'src/components/provider/theme-provider';

interface Props {
  type: 'bar' | 'area';
  labels: string[];
  name: string;
  values: number[];
  color: 'primary' | 'secondary';
  height?: number;
  formatY?: (v: number) => string;
  formatTip?: (v: number) => string;
}

const COLORS = {
  primary: { light: '#5d87ff', dark: '#7d9eff' },
  secondary: { light: '#2fa8f0', dark: '#49beff' },
} as const;

const compact = (v: number) => (v >= 1e6 ? `${+(v / 1e6).toFixed(1)} jt` : v >= 1e3 ? `${Math.round(v / 1e3)} rb` : String(Math.round(v)));

/** Grafik ApexCharts bergaya template (warna dari token tema, ikut mode gelap). */
export default function ChartBox({ type, labels, name, values, color, height = 280, formatY = compact, formatTip }: Props) {
  const { theme } = useTheme();
  const dark = theme === 'dark' || (theme === 'system' && window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  // Warna harus hex (bukan var(--…)): ApexCharts tidak bisa membuat gradient dari CSS variable,
  // sehingga area chart sebelumnya nyaris tak terlihat.
  const hex = COLORS[color][dark ? 'dark' : 'light'];
  const options: ApexOptions = {
    chart: { toolbar: { show: false }, type, fontFamily: 'inherit', foreColor: '#7C8FAC', height, width: '100%', background: 'transparent', animations: { enabled: false } },
    colors: [hex],
    plotOptions: { bar: { borderRadius: 6, borderRadiusApplication: 'end', columnWidth: labels.length > 12 ? '60%' : '34%' } },
    stroke: type === 'area' ? { curve: 'smooth', width: 3, colors: [hex] } : { width: 0 },
    fill: type === 'area'
      ? { type: 'gradient', colors: [hex], gradient: { shadeIntensity: 1, opacityFrom: dark ? 0.55 : 0.4, opacityTo: dark ? 0.08 : 0.04, stops: [0, 95, 100] } }
      : { opacity: 1 },
    markers: type === 'area' ? { size: 4, colors: [dark ? '#1c2536' : '#ffffff'], strokeColors: hex, strokeWidth: 2, hover: { size: 6 } } : { size: 0 },
    dataLabels: { enabled: false },
    legend: { show: false },
    grid: { borderColor: dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)', strokeDashArray: 3 },
    xaxis: {
      categories: labels,
      axisBorder: { show: false },
      axisTicks: { show: false },
      tickAmount: labels.length > 12 ? 6 : undefined,
      labels: { rotate: 0, hideOverlappingLabels: true },
    },
    yaxis: { min: 0, labels: { formatter: (v: number) => formatY(v) } },
    tooltip: { theme: dark ? 'dark' : 'light', y: { formatter: (v: number) => (formatTip ?? formatY)(v) } },
    // Layar kecil: grafik lebih pendek, label sumbu lebih jarang, batang lebih lebar.
    responsive: [
      {
        breakpoint: 640,
        options: {
          chart: { height: 220 },
          plotOptions: { bar: { borderRadius: 4, columnWidth: labels.length > 12 ? '70%' : '50%' } },
          xaxis: { tickAmount: Math.min(labels.length, 5), labels: { rotate: 0, hideOverlappingLabels: true, trim: false, style: { fontSize: '10px' }, formatter: (v: string) => (labels.length <= 12 ? String(v).replace(/\s\d{2}$/, '') : String(v)) } },
          yaxis: { labels: { style: { fontSize: '11px' }, formatter: (v: number) => formatY(v) } },
          markers: { size: type === 'area' ? 3 : 0 },
        },
      },
    ],
  };
  return <Chart type={type} height={height} options={options} series={[{ name, data: values }]} />;
}
