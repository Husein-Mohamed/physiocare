'use client';

import { format, startOfDay } from 'date-fns';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

/**
 * Single-series charts in the brand blue (validated: ≥3:1 on both surfaces).
 * One series → no legend; the card title names it. Every chart ships a hover
 * tooltip and a visually-hidden data table for screen readers.
 */

const axis = {
  stroke: 'var(--muted)',
  fontSize: '0.75rem', // rem, so axis labels scale with the rest of the UI
  tickLine: false,
  axisLine: { stroke: 'var(--chart-axis)' },
} as const;

/** The root font size in px, so axis widths grow with the rem-based axis labels. */
const rootPx = () => (typeof document === 'undefined' ? 16 : parseFloat(getComputedStyle(document.documentElement).fontSize) || 16);

/** Width in px for a Y axis whose longest label has `chars` characters (labels are 0.75rem). */
const axisWidth = (chars: number) => {
  const px = rootPx() * 0.75;
  return Math.ceil(Math.max(2.5 * px, chars * px * 0.62 + px * 0.6));
};

function ChartTooltip({
  active,
  payload,
  label,
  unit,
  labelFormat,
}: {
  active?: boolean;
  payload?: { value: number }[];
  label?: string;
  unit: string;
  labelFormat: (l: string) => string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-border bg-surface px-3 py-2 text-xs shadow-md">
      <p className="text-muted">{label ? labelFormat(label) : ''}</p>
      <p className="mt-0.5 font-semibold text-fg tabular">
        {payload[0].value} {unit}
      </p>
    </div>
  );
}

/** Round y-axis ticks (0, 5, 10, 15 — never 0, 4, 8, 13). */
function niceTicks(maxValue: number) {
  const step = maxValue <= 5 ? 1 : maxValue <= 10 ? 2 : maxValue <= 25 ? 5 : 10;
  const top = Math.max(step * 2, Math.ceil(maxValue / step) * step);
  return Array.from({ length: top / step + 1 }, (_, i) => i * step);
}

/** Indexes of the first session on each distinct day, thinned to at most `max`, evenly spread. */
function sessionDayTicks(times: number[], max = 6) {
  const firsts = times.flatMap((t, i) => (i === 0 || startOfDay(t).getTime() !== startOfDay(times[i - 1]).getTime() ? [i] : []));
  if (firsts.length <= max) return firsts;
  return [...new Set(Array.from({ length: max }, (_, k) => firsts[Math.round((k * (firsts.length - 1)) / (max - 1))]))];
}

export function WeekLoadChart({ data }: { data: { date: string; count: number }[] }) {
  const ticks = niceTicks(Math.max(...data.map((d) => d.count), 0));
  return (
    <figure>
      <div className="h-48" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis dataKey="date" {...axis} tickFormatter={(d: string) => format(new Date(d), 'EEE')} />
            <YAxis
              {...axis}
              axisLine={false}
              domain={[0, ticks[ticks.length - 1]]}
              ticks={ticks}
              width={axisWidth(Math.max(...ticks.map((t) => String(t).length)))}
            />
            <Tooltip
              cursor={{ fill: 'var(--surface-2)' }}
              content={<ChartTooltip unit="appointments" labelFormat={(l) => format(new Date(l), 'EEEE d MMM')} />}
            />
            <Bar dataKey="count" fill="var(--chart-series)" radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>Appointments per day, next 7 days</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.date}>
              <th scope="row">{format(new Date(d.date), 'EEEE d MMM')}</th>
              <td>{d.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

export function PainTrendChart({ data }: { data: { date: string; pain: number }[] }) {
  // One step per session (the card reads "over N sessions"); only the first session of a day gets a date label.
  const points = data.map((d, i) => ({ i, t: new Date(d.date).getTime(), pain: d.pain }));
  const ticks = sessionDayTicks(points.map((p) => p.t));
  const dateOf = (i: number) => points[i]?.t ?? 0;
  return (
    <figure>
      <div className="h-56" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis
              dataKey="i"
              type="number"
              domain={['dataMin', 'dataMax']}
              ticks={ticks}
              {...axis}
              tickFormatter={(i: number) => format(dateOf(i), 'd MMM')}
              padding={{ left: 12, right: 12 }}
            />
            <YAxis {...axis} axisLine={false} domain={[0, 10]} ticks={[0, 2, 4, 6, 8, 10]} width={axisWidth(2)} />
            <Tooltip
              cursor={{ stroke: 'var(--chart-axis)', strokeWidth: 1 }}
              content={
                <ChartTooltip unit="/ 10" labelFormat={(l) => `Session ${Number(l) + 1} · ${format(dateOf(Number(l)), 'd MMM yyyy')}`} />
              }
            />
            <Line
              type="monotone"
              dataKey="pain"
              stroke="var(--chart-series)"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              dot={{
                r: 4,
                fill: 'var(--chart-series)',
                stroke: 'var(--surface)',
                strokeWidth: 2,
              }}
              activeDot={{
                r: 6,
                fill: 'var(--chart-series)',
                stroke: 'var(--surface)',
                strokeWidth: 2,
              }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>Reported pain (0–10) by session</caption>
        <tbody>
          {data.map((d, i) => (
            <tr key={i}>
              <th scope="row">{format(new Date(d.date), 'd MMM yyyy')}</th>
              <td>{d.pain}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** Ticks at 1/2/5 × 10ⁿ steps, about four intervals, for any magnitude. */
function niceScale(maxValue: number) {
  if (maxValue <= 0) return [0, 1, 2, 3, 4];
  const rough = maxValue / 4;
  const pow = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= rough) ?? 10 * pow;
  const top = Math.ceil(maxValue / step) * step;
  return Array.from({ length: Math.round(top / step) + 1 }, (_, i) => Math.round(i * step * 100) / 100);
}

/** One bar per calendar month. Single series: the card title names it, so there is no legend. */
export function MonthlyBarChart({
  data,
  caption,
  format: fmt = (n) => String(n),
  axisFormat = fmt,
}: {
  data: { month: string; value: number }[];
  caption: string;
  format?: (n: number) => string;
  axisFormat?: (n: number) => string;
}) {
  const ticks = niceScale(Math.max(...data.map((d) => d.value), 0));
  const width = axisWidth(Math.max(...ticks.map((t) => axisFormat(t).length)));
  return (
    <figure>
      <div className="h-52" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis dataKey="month" {...axis} tickFormatter={(d: string) => format(new Date(d), 'MMM')} />
            <YAxis
              {...axis}
              axisLine={false}
              domain={[0, ticks[ticks.length - 1]]}
              ticks={ticks}
              width={width}
              tickFormatter={(n: number) => axisFormat(n)}
            />
            <Tooltip
              cursor={{ fill: 'var(--surface-2)' }}
              content={<ValueTooltip format={fmt} labelFormat={(l) => format(new Date(l), 'MMMM yyyy')} />}
            />
            <Bar dataKey="value" fill="var(--chart-series)" radius={[4, 4, 0, 0]} maxBarSize={40} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>{caption}</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.month}>
              <th scope="row">{format(new Date(d.month), 'MMMM yyyy')}</th>
              <td>{fmt(d.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

function ValueTooltip({
  active,
  payload,
  label,
  format: fmt,
  labelFormat,
}: {
  active?: boolean;
  payload?: { value: number }[];
  label?: string;
  format: (n: number) => string;
  labelFormat: (l: string) => string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-border bg-surface px-3 py-2 text-xs shadow-md">
      <p className="text-muted">{label ? labelFormat(label) : ''}</p>
      <p className="mt-0.5 font-semibold text-fg tabular">{fmt(payload[0].value)}</p>
    </div>
  );
}
