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

const compact = (v: number) => (v >= 1e6 ? `${+(v / 1e6).toFixed(1)} jt` : v >= 1e3 ? `${Math.round(v / 1e3)} rb` : String(Math.round(v)));

/** Grafik ApexCharts bergaya template (warna dari token tema, ikut mode gelap). */
export default function ChartBox({ type, labels, name, values, color, height = 280, formatY = compact, formatTip }: Props) {
  const { theme } = useTheme();
  const dark = theme === 'dark' || (theme === 'system' && window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  const options: ApexOptions = {
    chart: { toolbar: { show: false }, type, fontFamily: 'inherit', foreColor: '#7C8FAC', height, width: '100%', background: 'transparent', animations: { enabled: false } },
    colors: [`var(--color-${color})`],
    plotOptions: { bar: { borderRadius: 6, borderRadiusApplication: 'end', columnWidth: labels.length > 12 ? '60%' : '34%' } },
    stroke: type === 'area' ? { curve: 'smooth', width: 2 } : { width: 0 },
    fill: type === 'area' ? { type: 'gradient', gradient: { shadeIntensity: 1, opacityFrom: 0.35, opacityTo: 0.02, stops: [0, 95, 100] } } : { opacity: 1 },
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
  };
  return <Chart type={type} height={height} options={options} series={[{ name, data: values }]} />;
}
