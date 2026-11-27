import React from 'react';
import clsx from 'clsx';
import type { InsightChart, InsightChartBar } from '@features/insights/charts';
import { MaterialIcon } from '@components/ui/MaterialIcon';

/**
 * Mini chart rendered inside \"Entender a análise\" (design reference:
 * `design/detalhes_do_insight` and `design/dashboard_insights`).
 *
 * The chart is evidence, not decoration: bars plot the exact numbers used by
 * the engine (means, rates, counts or the two compared values), the line
 * plots the daily aggregated series and leaves days without an answer as
 * visible gaps — never as zero — and the scatter plots the paired days of a
 * numeric x numeric association. Labels follow the global privacy mode (name
 * or abbreviation) and values are always shown.
 */

const CHART_HEIGHT = 96;
const LINE_HEIGHT = 112;
const PLOT_PADDING = 10;

function barHeightPercent(bar: InsightChartBar, scaleMax: number): number {
  if (bar.value < 0) return 0;
  if (scaleMax <= 0) return 0;
  return Math.min(100, (bar.value / scaleMax) * 100);
}

function chartSummary(chart: InsightChart): string {
  switch (chart.kind) {
    case 'bars':
      return `${chart.label} (${chart.scaleLabel}): ${chart.bars
        .map((bar) => `${bar.label} ${bar.display}`)
        .join(', ')}`;
    case 'line':
      return `${chart.label}: um ponto por dia com registro; dias sem resposta ficam em branco.`;
    case 'scatter':
      return `${chart.label}: ${chart.points.length} dias pareados (${chart.xLabel} por ${chart.yLabel}).`;
  }
}

const BarsChart: React.FC<{ chart: Extract<InsightChart, { kind: 'bars' }> }> = ({ chart }) => (
  <div className="flex flex-col gap-1">
    <div className="flex items-center justify-between font-label-code text-label-code text-on-surface-variant">
      <span>{chart.scaleLabel}</span>
    </div>
    <div
      className="flex items-end gap-3 rounded-lg bg-surface-container-low px-space-md pt-space-sm pb-1"
      style={{ height: CHART_HEIGHT + 32 }}
    >
      {chart.bars.map((bar) => (
        <div key={bar.label} className="flex-1 min-w-0 h-full grid grid-rows-[24px_1fr] justify-items-center">
          <span className="font-label-md text-label-md text-on-surface font-semibold truncate">
            {bar.display}
          </span>
          <div className="w-full h-full flex items-end justify-center border-b border-outline-variant/40">
            <div
              className="w-full max-w-10 rounded-t-md bg-primary/75"
              style={{ height: `${barHeightPercent(bar, chart.scaleMax)}%` }}
              aria-hidden="true"
            />
          </div>
        </div>
      ))}
    </div>
    <ul className="flex items-start gap-3">
      {chart.bars.map((bar) => (
        <li key={bar.label} className="flex-1 min-w-0 flex flex-col">
          <span className="font-body-sm text-body-sm text-on-surface-variant leading-snug">{bar.label}</span>
          {bar.caption && (
            <span className="font-label-code text-label-code text-outline">{bar.caption}</span>
          )}
        </li>
      ))}
    </ul>
  </div>
);

const LineChart: React.FC<{ chart: Extract<InsightChart, { kind: 'line' }> }> = ({ chart }) => {
  const width = 320;
  const height = LINE_HEIGHT;
  const values = chart.points
    .map((point) => point.value)
    .filter((value): value is number => value != null);

  let min = Math.min(...values);
  let max = Math.max(...values);
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    min = 0;
    max = 1;
  }
  if (min === max) {
    min -= 1;
    max += 1;
  }

  const slotWidth = (width - PLOT_PADDING * 2) / Math.max(chart.points.length - 1, 1);
  const xOf = (index: number) => chart.points.length === 1 ? width / 2 : PLOT_PADDING + index * slotWidth;
  const yOf = (value: number) => height - PLOT_PADDING - ((value - min) / (max - min)) * (height - PLOT_PADDING * 2);

  // One polyline per maximal run of consecutive days with a value: gaps break
  // the line instead of being drawn down to zero.
  const segments: string[] = [];
  let current: string[] = [];
  chart.points.forEach((point, index) => {
    if (point.value == null) {
      if (current.length > 0) segments.push(current.join(' '));
      current = [];
      return;
    }
    const x = xOf(index);
    const y = yOf(point.value);
    if (current.length === 0) current.push(`M ${x.toFixed(1)},${y.toFixed(1)}`);
    else current.push(`L ${x.toFixed(1)},${y.toFixed(1)}`);
  });
  if (current.length > 0) segments.push(current.join(' '));

  const splitX = xOf(chart.currentWindowStart);

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between font-label-code text-label-code text-on-surface-variant">
        <span>{chart.firstDayLabel}</span>
        <span className="text-primary font-semibold">{chart.lastDayLabel}</span>
      </div>
      <svg
        className="w-full rounded-lg bg-surface-container-low"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="xMidYMid meet"
        style={{ aspectRatio: `${width} / ${height}`, height: 'auto', display: 'block' }}
        aria-hidden="true"
      >
        {splitX > 0 && splitX < width && (
          <line
            x1={splitX}
            x2={splitX}
            y1={PLOT_PADDING}
            y2={height - PLOT_PADDING}
            stroke="currentColor"
            className="text-outline-variant"
            strokeDasharray="3 4"
            strokeWidth="1.5"
          />
        )}
        {segments.map((segment) => (
          <path
            key={segment}
            d={segment}
            fill="none"
            className="text-primary"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.5"
          />
        ))}
        {chart.points.map((point, index) => {
          if (point.value == null) return null;
          return (
            <circle
              key={point.day}
              cx={xOf(index)}
              cy={yOf(point.value)}
              className="text-primary"
              fill="currentColor"
              r="2.5"
            ><title>{`${point.day}: ${point.value}`}</title></circle>
          );
        })}
      </svg>
      <div className="flex items-center justify-between font-label-code text-label-code text-outline">
        <span>Semana anterior</span>
        <span>Últimos 7 dias</span>
      </div>
    </div>
  );
};

const ScatterChart: React.FC<{ chart: Extract<InsightChart, { kind: 'scatter' }> }> = ({ chart }) => {
  const width = 320;
  const height = LINE_HEIGHT;
  const xs = chart.points.map((point) => point.x);
  const ys = chart.points.map((point) => point.y);
  let minX = Math.min(...xs);
  let maxX = Math.max(...xs);
  let minY = Math.min(...ys);
  let maxY = Math.max(...ys);
  if (!Number.isFinite(minX) || !Number.isFinite(maxX)) {
    minX = 0;
    maxX = 1;
  }
  if (!Number.isFinite(minY) || !Number.isFinite(maxY)) {
    minY = 0;
    maxY = 1;
  }
  if (minX === maxX) {
    minX -= 1;
    maxX += 1;
  }
  if (minY === maxY) {
    minY -= 1;
    maxY += 1;
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between font-label-code text-label-code text-on-surface-variant">
        <span>{`${chart.xLabel} →`}</span>
        <span>{`${chart.yLabel} ↑`}</span>
      </div>
      <svg
        className="w-full rounded-lg bg-surface-container-low"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="xMidYMid meet"
        style={{ aspectRatio: `${width} / ${height}`, height: 'auto', display: 'block' }}
        aria-hidden="true"
      >
        {chart.points.map((point, index) => (
          <circle
            key={index}
            cx={PLOT_PADDING + ((point.x - minX) / (maxX - minX)) * (width - PLOT_PADDING * 2)}
            cy={height - PLOT_PADDING - ((point.y - minY) / (maxY - minY)) * (height - PLOT_PADDING * 2)}
            className="text-primary"
            fill="currentColor"
            opacity="0.7"
            r="3"
          ><title>{`${chart.xLabel}: ${point.x}; ${chart.yLabel}: ${point.y}`}</title></circle>
        ))}
      </svg>
      <p className="font-label-code text-label-code text-outline">
        Cada ponto é um dia pareado; pontos sobrepostos ficam mais escuros.
      </p>
    </div>
  );
};

export const InsightMiniChart: React.FC<{ chart: InsightChart }> = ({ chart }) => {
  let body: React.ReactNode = null;
  switch (chart.kind) {
    case 'bars':
      body = <BarsChart chart={chart} />;
      break;
    case 'line':
      body = <LineChart chart={chart} />;
      break;
    case 'scatter':
      body = <ScatterChart chart={chart} />;
      break;
  }

  return (
    <div
      role="img"
      aria-label={chartSummary(chart)}
      className={clsx('rounded-lg bg-surface-container-low p-space-md flex flex-col gap-space-sm')}
    >
      <div className="flex items-center gap-1 font-label-code text-label-code uppercase tracking-wider text-on-surface-variant">
        <MaterialIcon name="monitoring" size={14} />
        <span>Mini gráfico</span>
      </div>
      {body}
    </div>
  );
};

export default InsightMiniChart;