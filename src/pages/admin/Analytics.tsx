import { useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { LuDownload } from 'react-icons/lu';
import { api, downloadAuthenticatedFile, unwrap } from '../../api/client';
import { Page } from '../../components/AppShell';
import { Button, Card, Empty, ErrorNote, Input, PageHeader, PageLoader, Select, Tabs, cx, naira } from '../../ui';

/*
 * Admin analytics. One toolbar (period, custom range, comparison, bucket size) is kept in the URL so a view
 * can be bookmarked or shared, and every section reads the same range. Charts are plain SVG: thin marks,
 * recessive grid, a hover tooltip on every mark, legends wherever there is more than one series.
 */

// ─── Chart tokens (reference data-viz palette, light surface) ──────────────
const C = {
  series: '#2a78d6',
  previous: '#c3c2b7',
  grid: '#e1e0d9',
  axis: '#c3c2b7',
  text2: '#52514e',
  up: '#006300',
  down: '#d03b3b',
  seq: ['#f4f3ef', '#cde2fb', '#9ec5f4', '#6da7ec', '#3987e5', '#256abf', '#184f95', '#0d366b'],
  // Triage levels are clinical states, so they wear the status palette (always with a label).
  triage: { RED: '#d03b3b', ORANGE: '#ec835a', YELLOW: '#fab219', GREEN: '#0ca30c' } as Record<string, string>,
};
const LEVELS = ['RED', 'ORANGE', 'YELLOW', 'GREEN'] as const;
const LEVEL_LABEL: Record<string, string> = { RED: 'Red · emergency', ORANGE: 'Orange · very urgent', YELLOW: 'Yellow · urgent', GREEN: 'Green · routine' };

// ─── Range state in the URL ────────────────────────────────────────────────
type Period = 'today' | 'last_7' | 'last_30' | 'last_90' | 'month' | 'quarter' | 'year' | 'custom';
type Compare = 'none' | 'previous_period' | 'previous_year';
type Group = 'auto' | 'day' | 'week' | 'month';
interface RangeQ { period: Period; compare: Compare; groupBy: Group; from?: string; to?: string }

const PERIOD_LABEL: Record<Period, string> = { today: 'Today', last_7: 'Last 7 days', last_30: 'Last 30 days', last_90: 'Last 90 days', month: 'This month', quarter: 'This quarter', year: 'This year', custom: 'Custom…' };

function useRange(): [RangeQ, (patch: Partial<RangeQ>) => void] {
  const [sp, setSp] = useSearchParams();
  const q: RangeQ = {
    period: (sp.get('period') as Period) ?? 'last_30',
    compare: (sp.get('compare') as Compare) ?? 'previous_period',
    groupBy: (sp.get('groupBy') as Group) ?? 'auto',
    ...(sp.get('period') === 'custom' ? { from: sp.get('from') ?? undefined, to: sp.get('to') ?? undefined } : {}),
  };
  const set = (patch: Partial<RangeQ>) => {
    const next = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (patch.period && patch.period !== 'custom') { next.delete('from'); next.delete('to'); }
    setSp(next, { replace: true });
  };
  return [q, set];
}
const ready = (q: RangeQ) => q.period !== 'custom' || (!!q.from && !!q.to);

function Toolbar({ q, set, range }: { q: RangeQ; set: (p: Partial<RangeQ>) => void; range?: { from: string; to: string; previousFrom: string | null; previousTo: string | null; groupBy: string } }) {
  const today = new Date(Date.now() + 3600_000).toISOString().slice(0, 10);
  return (
    <div className="mb-6 flex flex-wrap items-end gap-3 rounded-xl bg-surface p-3">
      <label className="text-xs text-muted">Period
        <Select value={q.period} onChange={(e) => set({ period: e.target.value as Period })} className="mt-1 w-auto">{Object.entries(PERIOD_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
      </label>
      {q.period === 'custom' && (
        <>
          <label className="text-xs text-muted">From<Input type="date" max={q.to ?? today} value={q.from ?? ''} onChange={(e) => set({ from: e.target.value })} className="mt-1 w-auto" /></label>
          <label className="text-xs text-muted">To<Input type="date" min={q.from} max={today} value={q.to ?? ''} onChange={(e) => set({ to: e.target.value })} className="mt-1 w-auto" /></label>
        </>
      )}
      <label className="text-xs text-muted">Compare with
        <Select value={q.compare} onChange={(e) => set({ compare: e.target.value as Compare })} className="mt-1 w-auto"><option value="previous_period">Previous period</option><option value="previous_year">Same period last year</option><option value="none">No comparison</option></Select>
      </label>
      <label className="text-xs text-muted">Group by
        <Select value={q.groupBy} onChange={(e) => set({ groupBy: e.target.value as Group })} className="mt-1 w-auto"><option value="auto">Automatic</option><option value="day">Day</option><option value="week">Week</option><option value="month">Month</option></Select>
      </label>
      {range && <p className="ml-auto text-xs text-muted">{range.from} → {range.to}{range.previousFrom ? ` vs ${range.previousFrom} → ${range.previousTo}` : ''} · by {range.groupBy} · Lagos time</p>}
    </div>
  );
}

// ─── Formatting ────────────────────────────────────────────────────────────
type Fmt = 'int' | 'pct' | 'naira' | 'secs';
const fmt = (v: number | null | undefined, f: Fmt = 'int') => {
  if (v === null || v === undefined) return '—';
  if (f === 'pct') return `${v.toFixed(1)}%`;
  if (f === 'naira') return naira(v);
  if (f === 'secs') return v < 60 ? `${Math.round(v)}s` : v < 3600 ? `${Math.floor(v / 60)}m ${Math.round(v % 60)}s` : `${(v / 3600).toFixed(1)}h`;
  return v.toLocaleString('en-NG');
};
const shortDate = (d: string, unit: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-NG', unit === 'month' ? { month: 'short', year: '2-digit', timeZone: 'UTC' } : { day: 'numeric', month: 'short', timeZone: 'UTC' });

interface Metric { current: number | null; previous: number | null; change: number | null; changePct: number | null }

/** Stat tile: the headline number, then the change against the comparison period (arrow + words, never colour alone). */
function Kpi({ label, m, f = 'int', goodWhen = 'up', hint }: { label: string; m: Metric; f?: Fmt; goodWhen?: 'up' | 'down' | 'neither'; hint?: string }) {
  const ch = m.change;
  const good = ch === null || ch === 0 || goodWhen === 'neither' ? null : (ch > 0) === (goodWhen === 'up');
  const delta = ch === null ? null : f === 'pct' ? `${ch > 0 ? '+' : ''}${ch.toFixed(1)} pts` : m.changePct === null ? `${ch > 0 ? '+' : ''}${fmt(ch, f)}` : `${m.changePct > 0 ? '+' : ''}${m.changePct.toFixed(1)}%`;
  return (
    <Card>
      <p className="text-xs text-muted" title={hint}>{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums">{fmt(m.current, f)}</p>
      {delta !== null ? (
        <p className="mt-1 text-xs tabular-nums" style={{ color: good === null ? C.text2 : good ? C.up : C.down }}>
          {ch! > 0 ? '▲' : ch! < 0 ? '▼' : '■'} {delta} <span className="text-muted">vs {fmt(m.previous, f)}</span>
        </p>
      ) : <p className="mt-1 text-xs text-muted">No comparison</p>}
    </Card>
  );
}

// ─── Charts ────────────────────────────────────────────────────────────────
function Tip({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  return <div className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg bg-black px-2.5 py-1.5 text-xs whitespace-nowrap text-white shadow" style={{ left: `${x}%`, top: `${y}%` }}>{children}</div>;
}
const niceMax = (v: number) => {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 2.5, 5, 10].map((s) => s * p).find((s) => s >= v)!;
};

/** Single-series line over time with crosshair + tooltip. */
function LineChart({ rows, value, unit, f = 'int', height = 180 }: { rows: { bucket: string }[]; value: (r: never) => number; unit: string; f?: Fmt; height?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 600, H = height, pl = 44, pr = 8, pt = 8, pb = 22;
  const vals = rows.map((r) => (value as (r: { bucket: string }) => number)(r));
  const max = niceMax(Math.max(...vals, 0));
  const x = (i: number) => pl + (rows.length <= 1 ? 0 : (i / (rows.length - 1)) * (W - pl - pr));
  const y = (v: number) => pt + (1 - v / max) * (H - pt - pb);
  const path = vals.map((v, i) => `${i ? 'L' : 'M'}${x(i)},${y(v)}`).join('');
  const labelEvery = Math.ceil(rows.length / 6);
  if (!rows.length) return <Empty>No data in this period.</Empty>;
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Line chart of ${unit}`}
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const b = e.currentTarget.getBoundingClientRect();
          const px = ((e.clientX - b.left) / b.width) * W;
          setHover(Math.max(0, Math.min(rows.length - 1, Math.round(((px - pl) / (W - pl - pr)) * (rows.length - 1)))));
        }}>
        {[0, 0.5, 1].map((t) => (
          <g key={t}>
            <line x1={pl} x2={W - pr} y1={y(max * t)} y2={y(max * t)} stroke={t === 0 ? C.axis : C.grid} strokeWidth={1} />
            <text x={pl - 6} y={y(max * t) + 4} textAnchor="end" fontSize={10} fill={C.text2}>{fmt(max * t, f === 'naira' ? 'naira' : 'int')}</text>
          </g>
        ))}
        {rows.map((r, i) => i % labelEvery === 0 && <text key={r.bucket} x={x(i)} y={H - 6} textAnchor="middle" fontSize={10} fill={C.text2}>{shortDate(r.bucket, rows.length > 14 ? 'day' : 'day')}</text>)}
        <path d={`${path}L${x(vals.length - 1)},${y(0)}L${x(0)},${y(0)}Z`} fill={C.series} opacity={0.08} />
        <path d={path} fill="none" stroke={C.series} strokeWidth={2} strokeLinejoin="round" />
        {hover !== null && (
          <>
            <line x1={x(hover)} x2={x(hover)} y1={pt} y2={H - pb} stroke={C.axis} strokeDasharray="3 3" />
            <circle cx={x(hover)} cy={y(vals[hover]!)} r={4.5} fill={C.series} stroke="#fff" strokeWidth={2} />
          </>
        )}
      </svg>
      {hover !== null && <Tip x={(x(hover) / W) * 100} y={(y(vals[hover]!) / H) * 100 - 3}><b>{fmt(vals[hover], f)}</b> {unit} · {shortDate(rows[hover]!.bucket, 'day')}</Tip>}
    </div>
  );
}

/** Stacked columns of triage levels per bucket, 2px gaps, legend + per-column tooltip. */
function TriageColumns({ rows, unit }: { rows: ({ bucket: string } & Record<(typeof LEVELS)[number], number>)[]; unit: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 600, H = 200, pl = 32, pb = 22, pt = 8;
  const totals = rows.map((r) => LEVELS.reduce((s, l) => s + r[l], 0));
  const max = niceMax(Math.max(...totals, 0));
  const band = (W - pl) / Math.max(rows.length, 1);
  const bw = Math.max(2, Math.min(28, band - 3));
  const h = (v: number) => (v / max) * (H - pt - pb);
  const labelEvery = Math.ceil(rows.length / 6);
  return (
    <div>
      <Legend items={LEVELS.map((l) => ({ label: LEVEL_LABEL[l]!, color: C.triage[l]! }))} />
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Consultations by triage level over time" onMouseLeave={() => setHover(null)}>
          {[0, 0.5, 1].map((t) => (
            <g key={t}><line x1={pl} x2={W} y1={H - pb - h(max * t)} y2={H - pb - h(max * t)} stroke={t === 0 ? C.axis : C.grid} /><text x={pl - 6} y={H - pb - h(max * t) + 4} textAnchor="end" fontSize={10} fill={C.text2}>{max * t}</text></g>
          ))}
          {rows.map((r, i) => {
            let acc = 0;
            const cx0 = pl + i * band + (band - bw) / 2;
            return (
              <g key={r.bucket} onMouseEnter={() => setHover(i)}>
                <rect x={pl + i * band} y={pt} width={band} height={H - pt - pb} fill="transparent" />
                {LEVELS.map((l) => {
                  if (!r[l]) return null;
                  const y0 = H - pb - h(acc) - h(r[l]);
                  acc += r[l];
                  return <rect key={l} x={cx0} y={y0} width={bw} height={Math.max(h(r[l]) - 2, 1)} rx={acc === totals[i] ? 3 : 0} fill={C.triage[l]} opacity={hover === null || hover === i ? 1 : 0.45} />;
                })}
                {i % labelEvery === 0 && <text x={cx0 + bw / 2} y={H - 6} textAnchor="middle" fontSize={10} fill={C.text2}>{shortDate(r.bucket, 'day')}</text>}
              </g>
            );
          })}
        </svg>
        {hover !== null && (
          <Tip x={((pl + hover * band + band / 2) / W) * 100} y={30}>
            <p className="font-semibold">{shortDate(rows[hover]!.bucket, 'day')} · {totals[hover]} {unit}</p>
            {LEVELS.map((l) => <p key={l}><span className="mr-1 inline-block size-2 rounded-sm" style={{ background: C.triage[l] }} />{l.toLowerCase()}: {rows[hover]![l]}</p>)}
          </Tip>
        )}
      </div>
    </div>
  );
}

function Legend({ items }: { items: { label: string; color: string; dashed?: boolean }[] }) {
  return <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">{items.map((i) => <span key={i.label} className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: i.color }} />{i.label}</span>)}</div>;
}

/** Ranked horizontal bars (one hue — magnitude only), value labelled at the end. */
function BarList({ rows, f = 'int', empty = 'Nothing in this period.' }: { rows: { label: string; value: number; sub?: string }[]; f?: Fmt; empty?: string }) {
  if (!rows.length) return <Empty>{empty}</Empty>;
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.label} className="group text-sm" title={`${r.label}: ${fmt(r.value, f)}${r.sub ? ` · ${r.sub}` : ''}`}>
          <div className="mb-0.5 flex justify-between gap-2"><span className="truncate">{r.label}</span><span className="tabular-nums text-muted">{fmt(r.value, f)}{r.sub ? ` · ${r.sub}` : ''}</span></div>
          <div className="h-2 rounded-full bg-neutral-100"><div className="h-2 rounded-full transition-opacity group-hover:opacity-80" style={{ width: `${(r.value / max) * 100}%`, background: C.series }} /></div>
        </li>
      ))}
    </ul>
  );
}

/** Weekday × hour demand grid on a one-hue sequential ramp. */
function Heatmap({ grid }: { grid: number[][] }) {
  const [hover, setHover] = useState<[number, number] | null>(null);
  const max = Math.max(...grid.flat(), 0);
  const step = (v: number) => (v === 0 || max === 0 ? 0 : Math.min(C.seq.length - 1, 1 + Math.floor((v / max) * (C.seq.length - 1.01))));
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  return (
    <div className="overflow-x-auto">
      <div className="relative min-w-[560px]" onMouseLeave={() => setHover(null)}>
        <div className="grid gap-[2px]" style={{ gridTemplateColumns: '36px repeat(24, minmax(0, 1fr))' }}>
          <span />
          {Array.from({ length: 24 }, (_, hr) => <span key={hr} className="text-center text-[10px] text-muted">{hr % 3 === 0 ? hr : ''}</span>)}
          {grid.map((row, d) => (
            <div key={d} className="contents">
              <span className="pr-1 text-right text-[11px] leading-5 text-muted">{days[d]}</span>
              {row.map((v, hr) => (
                <span key={hr} onMouseEnter={() => setHover([d, hr])} className={cx('h-5 rounded-[3px]', hover?.[0] === d && hover[1] === hr && 'ring-2 ring-black')} style={{ background: C.seq[step(v)] }} aria-label={`${days[d]} ${hr}:00, ${v}`} />
              ))}
            </div>
          ))}
        </div>
        {hover && <p className="mt-2 text-xs"><b>{days[hover[0]]} {String(hover[1]).padStart(2, '0')}:00–{String(hover[1] + 1).padStart(2, '0')}:00</b> · {grid[hover[0]]![hover[1]]} consultations started</p>}
        <div className="mt-2 flex items-center gap-1 text-[10px] text-muted">Fewer{C.seq.slice(1).map((c) => <span key={c} className="inline-block h-2.5 w-5 rounded-sm" style={{ background: c }} />)}More (max {max})</div>
      </div>
    </div>
  );
}

function CsvButton({ table, q }: { table: 'timeseries' | 'funnel' | 'geography' | 'hospitals' | 'doctors' | 'revenue'; q: RangeQ }) {
  const params = new URLSearchParams({ table, ...Object.fromEntries(Object.entries(q).filter(([, v]) => v)) });
  return (
    <Button variant="ghost" className="text-xs" onClick={() => downloadAuthenticatedFile(`/api/v1/admin/analytics/export?${params}`, `smartdoc-${table}.csv`).catch((e: Error) => toast.error(e.message))}>
      <LuDownload className="mr-1 inline" />CSV
    </Button>
  );
}

function Section({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return <Card className={className}><div className="mb-3 flex items-center justify-between gap-2"><h2 className="font-semibold">{title}</h2>{action}</div>{children}</Card>;
}

function Loadable<T>({ q, children }: { q: { isLoading: boolean; error: unknown; data?: T }; children: (d: T) => ReactNode }) {
  if (q.isLoading) return <PageLoader />;
  if (q.error || !q.data) return <ErrorNote error={q.error ?? new Error('No data')} />;
  return <>{children(q.data)}</>;
}

// ─── Sections ──────────────────────────────────────────────────────────────
const query = (q: RangeQ) => ({ params: { query: q } });

function Overview({ q }: { q: RangeQ }) {
  const r = useQuery({ queryKey: ['an-overview', q], enabled: ready(q), queryFn: async () => unwrap(await api.GET('/api/v1/admin/analytics/overview', query(q))) });
  const [metric, setMetric] = useState<'consultations' | 'emergencies' | 'withDoctor' | 'revenueKobo'>('consultations');
  return (
    <Loadable q={r}>{(d) => (
      <>
        <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Kpi label="Consultations" m={d.kpis.consultations} />
          <Kpi label="Emergencies (red)" m={d.kpis.emergencies} goodWhen="neither" />
          <Kpi label="Reached a doctor" m={d.kpis.reachedDoctorPct} f="pct" hint="Share of consultations a doctor took" />
          <Kpi label="Resolved by AI guidance" m={d.kpis.aiResolvedPct} f="pct" goodWhen="neither" hint="Closed consultations that never needed a doctor" />
          <Kpi label="Fees collected" m={d.kpis.revenueKobo} f="naira" />
          <Kpi label="New patients" m={d.kpis.newPatients} />
          <Kpi label="Active patients" m={d.kpis.activePatients} />
          <Kpi label="Prescriptions" m={d.kpis.prescriptions} />
          <Kpi label="Appointments booked" m={d.kpis.appointments} />
          <Kpi label="Doctors verified" m={d.kpis.doctorsVerified} />
          <Kpi label="Hospitals verified" m={d.kpis.hospitalsVerified} />
        </div>
        <Section title="Over time" action={<div className="flex items-center gap-2"><Select value={metric} onChange={(e) => setMetric(e.target.value as 'consultations')} className="w-auto text-sm"><option value="consultations">Consultations</option><option value="emergencies">Emergencies</option><option value="withDoctor">Reached a doctor</option><option value="revenueKobo">Fees collected</option></Select><CsvButton table="timeseries" q={q} /></div>}>
          <LineChart rows={d.series} value={((x: (typeof d.series)[number]) => x[metric]) as never} unit={metric === 'revenueKobo' ? '' : metric === 'withDoctor' ? 'reached a doctor' : metric} f={metric === 'revenueKobo' ? 'naira' : 'int'} height={220} />
        </Section>
      </>
    )}</Loadable>
  );
}

function Clinical({ q }: { q: RangeQ }) {
  const r = useQuery({ queryKey: ['an-clinical', q], enabled: ready(q), queryFn: async () => unwrap(await api.GET('/api/v1/admin/analytics/clinical', query(q))) });
  return (
    <Loadable q={r}>{(d) => (
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="grid grid-cols-2 gap-3 lg:col-span-2 lg:grid-cols-4">
          {LEVELS.map((l) => <Kpi key={l} label={LEVEL_LABEL[l]!} m={d.triageMix[l]!} goodWhen="neither" />)}
        </div>
        <Section title="Triage mix over time" className="lg:col-span-2"><TriageColumns rows={d.triageOverTime} unit="consultations" /></Section>
        <Section title="Most common red flags"><BarList rows={d.topRedFlags.map((f) => ({ label: f.flag.replace(/_/g, ' '), value: f.consultations }))} empty="No red flags raised in this period." /></Section>
        <Section title="Languages patients used"><BarList rows={d.languages.map((l) => ({ label: ({ en: 'English', pcm: 'Pidgin', yo: 'Yorùbá', ha: 'Hausa', ig: 'Igbo' } as Record<string, string>)[l.language] ?? l.language, value: l.consultations }))} /></Section>
        <Section title="Channels"><BarList rows={d.channels.map((c) => ({ label: c.channel.toLowerCase(), value: c.consultations }))} /><p className="mt-3 text-xs text-muted">Handed to a doctor: <b>{fmt(d.handoffRatePct, 'pct')}</b> of consultations</p></Section>
        <Section title="When patients need us (Lagos time)"><Heatmap grid={d.demandHeatmap} /></Section>
      </div>
    )}</Loadable>
  );
}

function Operations({ q }: { q: RangeQ }) {
  const r = useQuery({ queryKey: ['an-ops', q], enabled: ready(q), queryFn: async () => unwrap(await api.GET('/api/v1/admin/analytics/operations', query(q))), refetchInterval: 60_000 });
  return (
    <Loadable q={r}>{(d) => (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <Kpi label="Median time to a doctor" m={d.overall.timeToAccept.p50} f="secs" goodWhen="down" />
          <Kpi label="90th percentile" m={d.overall.timeToAccept.p90} f="secs" goodWhen="down" hint="9 in 10 patients were picked up faster than this" />
          <Kpi label="Within triage target" m={d.overall.slaMetPct} f="pct" />
          <Kpi label="Needed escalation" m={d.overall.escalatedPct} f="pct" goodWhen="down" />
          <Kpi label="Handoffs" m={d.overall.handoffs} />
        </div>
        <Section title="Response by triage level">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="text-xs text-muted"><tr><th className="py-2">Level</th><th>Target</th><th className="text-right">Handoffs</th><th className="text-right">Median</th><th className="text-right">p90</th><th className="text-right">Within target</th><th className="text-right">Escalated</th><th className="text-right">Unanswered</th></tr></thead>
              <tbody className="divide-y divide-line tabular-nums">{LEVELS.map((l) => {
                const s = d.byLevel[l];
                return <tr key={l}><td className="py-2"><span className="mr-2 inline-block size-2.5 rounded-sm" style={{ background: C.triage[l] }} />{LEVEL_LABEL[l]}</td><td>{s.slaMinutes} min</td><td className="text-right">{s.handoffs}</td><td className="text-right">{fmt(s.timeToAcceptSeconds.p50, 'secs')}</td><td className="text-right">{fmt(s.timeToAcceptSeconds.p90, 'secs')}</td><td className="text-right">{fmt(s.slaMetPct, 'pct')}</td><td className="text-right">{fmt(s.escalatedPct, 'pct')}</td><td className="text-right">{s.unanswered}</td></tr>;
              })}</tbody>
            </table>
          </div>
        </Section>
        <Section title="Right now">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {d.live.waiting.map((w) => (
              <div key={w.level} className="rounded-lg border border-line p-3">
                <p className="text-xs text-muted"><span className="mr-1.5 inline-block size-2 rounded-sm" style={{ background: C.triage[w.level] }} />{LEVEL_LABEL[w.level]}</p>
                <p className="text-xl font-bold tabular-nums">{w.waiting} waiting</p>
                <p className={cx('text-xs', w.overdue ? 'font-semibold text-red-700' : 'text-muted')}>{w.overdue ? `⚠ ${w.overdue} past target` : 'none past target'}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-sm text-muted">{d.live.doctorsOnDuty} of {d.live.verifiedDoctors} verified doctors on duty{d.live.oldestWaitingMinutes !== null ? ` · longest wait ${d.live.oldestWaitingMinutes} min` : ''}</p>
        </Section>
      </div>
    )}</Loadable>
  );
}

function Funnel({ q }: { q: RangeQ }) {
  const r = useQuery({ queryKey: ['an-funnel', q], enabled: ready(q), queryFn: async () => unwrap(await api.GET('/api/v1/admin/analytics/funnel', query(q))) });
  return (
    <Loadable q={r}>{(d) => {
      const top = Math.max(d.steps[0]?.count.current ?? 0, 1);
      return (
        <Section title="Patient journey (people who signed up in this period)" action={<CsvButton table="funnel" q={q} />}>
          <ol className="space-y-3">
            {d.steps.map((s, i) => (
              <li key={s.key} title={`${s.label}: ${fmt(s.count.current)}`}>
                <div className="mb-1 flex flex-wrap justify-between gap-2 text-sm"><span>{i + 1}. {s.label}</span><span className="tabular-nums"><b>{fmt(s.count.current)}</b> <span className="text-muted">· {fmt(s.fromStartPct, 'pct')} of sign-ups{i ? ` · ${fmt(s.fromPreviousStepPct, 'pct')} from previous step` : ''}</span></span></div>
                <div className="h-6 rounded-md bg-neutral-100"><div className="h-6 rounded-md" style={{ width: `${((s.count.current ?? 0) / top) * 100}%`, background: C.series, minWidth: s.count.current ? 4 : 0 }} /></div>
                {s.count.previous !== null && <p className="mt-0.5 text-xs text-muted">Previous period: {fmt(s.count.previous)}</p>}
              </li>
            ))}
          </ol>
        </Section>
      );
    }}</Loadable>
  );
}

function Geography({ q }: { q: RangeQ }) {
  const r = useQuery({ queryKey: ['an-geo', q], enabled: ready(q), queryFn: async () => unwrap(await api.GET('/api/v1/admin/analytics/geography', query(q))) });
  return (
    <Loadable q={r}>{(d) => (
      <div className="grid gap-4 lg:grid-cols-3">
        <Section title="Consultations by state"><BarList rows={d.rows.slice(0, 12).map((g) => ({ label: g.state, value: g.consultations }))} /></Section>
        <Section title="Supply and demand" className="lg:col-span-2" action={<CsvButton table="geography" q={q} />}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="text-xs text-muted"><tr><th className="py-2">State</th><th className="text-right">Patients</th><th className="text-right">Consultations</th><th className="text-right">Emergencies</th><th className="text-right">Hospitals</th><th className="text-right">Doctors on duty</th><th className="text-right" title="Consultations per on-duty doctor">Load / doctor</th></tr></thead>
              <tbody className="divide-y divide-line tabular-nums">{d.rows.map((g) => (
                <tr key={g.state}><td className="py-2">{g.state}</td><td className="text-right">{g.patients}</td><td className="text-right">{g.consultations}</td><td className="text-right">{g.emergencies}</td><td className="text-right">{g.hospitals}</td><td className="text-right">{g.doctorsOnDuty}</td><td className={cx('text-right', g.consultations > 0 && g.doctorsOnDuty === 0 && 'font-semibold text-red-700')}>{g.loadPerDoctor ?? (g.consultations ? '⚠ no doctors' : '—')}</td></tr>
              ))}</tbody>
            </table>
          </div>
        </Section>
      </div>
    )}</Loadable>
  );
}

function Leaderboards({ q }: { q: RangeQ }) {
  const r = useQuery({ queryKey: ['an-boards', q], enabled: ready(q), queryFn: async () => unwrap(await api.GET('/api/v1/admin/analytics/leaderboards', query(q))) });
  return (
    <Loadable q={r}>{(d) => (
      <div className="space-y-4">
        <Section title="Hospitals" action={<CsvButton table="hospitals" q={q} />}>
          {!d.hospitals.length ? <Empty>No hospital cases in this period.</Empty> : (
            <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm">
              <thead className="text-xs text-muted"><tr><th className="py-2">Hospital</th><th className="text-right">Cases</th><th className="text-right">Emergencies</th><th className="text-right">Median time to doctor</th><th className="text-right">Within target</th><th className="text-right">Fees</th></tr></thead>
              <tbody className="divide-y divide-line tabular-nums">{d.hospitals.map((h) => <tr key={h.id}><td className="py-2">{h.name}<span className="text-xs text-muted"> · {h.state ?? '—'}</span></td><td className="text-right">{h.cases}</td><td className="text-right">{h.emergencies}</td><td className="text-right">{fmt(h.medianSecondsToAccept, 'secs')}</td><td className="text-right">{fmt(h.slaMetPct, 'pct')}</td><td className="text-right">{naira(h.revenueKobo)}</td></tr>)}</tbody>
            </table></div>
          )}
        </Section>
        <Section title="Doctors" action={<CsvButton table="doctors" q={q} />}>
          {!d.doctors.length ? <Empty>No cases accepted in this period.</Empty> : (
            <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm">
              <thead className="text-xs text-muted"><tr><th className="py-2">Doctor</th><th className="text-right">Cases taken</th><th className="text-right">Median time to accept</th><th className="text-right">Within target</th><th className="text-right">Prescriptions</th></tr></thead>
              <tbody className="divide-y divide-line tabular-nums">{d.doctors.map((x) => <tr key={x.id}><td className="py-2">{x.name}</td><td className="text-right">{x.casesAccepted}</td><td className="text-right">{fmt(x.medianSecondsToAccept, 'secs')}</td><td className="text-right">{fmt(x.slaMetPct, 'pct')}</td><td className="text-right">{x.prescriptions}</td></tr>)}</tbody>
            </table></div>
          )}
        </Section>
      </div>
    )}</Loadable>
  );
}

function Revenue({ q }: { q: RangeQ }) {
  const r = useQuery({ queryKey: ['an-revenue', q], enabled: ready(q), queryFn: async () => unwrap(await api.GET('/api/v1/admin/analytics/revenue', query(q))) });
  return (
    <Loadable q={r}>{(d) => (
      <>
        <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Kpi label="Fees collected" m={d.totals.revenueKobo} f="naira" />
          <Kpi label="Payments" m={d.totals.payments} />
          <Kpi label="Average fee" m={d.totals.averageFeeKobo} f="naira" goodWhen="neither" />
          <Kpi label="Failed payments" m={d.totals.failed} goodWhen="down" />
          <Kpi label="Failure rate" m={d.totals.failureRatePct} f="pct" goodWhen="down" />
          <Kpi label="Emergencies (fee waived)" m={d.totals.emergenciesWaived} goodWhen="neither" />
        </div>
        <Section title="Fees collected over time" action={<CsvButton table="revenue" q={q} />}><LineChart rows={d.series} value={((x: (typeof d.series)[number]) => x.revenueKobo) as never} unit="" f="naira" height={220} /></Section>
      </>
    )}</Loadable>
  );
}

const TABS = { overview: 'Overview', clinical: 'Clinical', operations: 'Response times', funnel: 'Patient funnel', geography: 'Geography', leaderboards: 'Hospitals & doctors', revenue: 'Revenue' } as const;
type Tab = keyof typeof TABS;

export function AdminAnalytics() {
  const [q, set] = useRange();
  const [sp, setSp] = useSearchParams();
  const tab = (sp.get('tab') as Tab) in TABS ? (sp.get('tab') as Tab) : 'overview';
  const items = useMemo(() => (Object.keys(TABS) as Tab[]).map((value) => ({ value, label: TABS[value] })), []);
  // Read the resolved range from whichever section is cached for the toolbar caption.
  const head = useQuery({ queryKey: ['an-overview', q], enabled: ready(q), queryFn: async () => unwrap(await api.GET('/api/v1/admin/analytics/overview', query(q))) });
  return (
    <Page wide>
      <PageHeader title="Analytics" subtitle="Aggregated platform activity. No patient can be identified from these figures, and clinical content is never shown here." />
      <Toolbar q={q} set={set} range={head.data?.range} />
      <Tabs value={tab} onChange={(t) => { const n = new URLSearchParams(sp); n.set('tab', t); setSp(n, { replace: true }); }} items={items} />
      {!ready(q) ? <Empty>Pick both dates for a custom period.</Empty> : (
        <>
          {tab === 'overview' && <Overview q={q} />}
          {tab === 'clinical' && <Clinical q={q} />}
          {tab === 'operations' && <Operations q={q} />}
          {tab === 'funnel' && <Funnel q={q} />}
          {tab === 'geography' && <Geography q={q} />}
          {tab === 'leaderboards' && <Leaderboards q={q} />}
          {tab === 'revenue' && <Revenue q={q} />}
        </>
      )}
    </Page>
  );
}
