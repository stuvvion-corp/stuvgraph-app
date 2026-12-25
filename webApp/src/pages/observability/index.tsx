import { Head } from '@inertiajs/react';
import { Activity, KeyRound, Route as RouteIcon } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Empty, Legend, num, Panel, StackedArea, Stat } from '@/components/glass';
import { cn } from '@/lib/utils';
import { Period, pointLabel, useCall, useLoad, type Call } from './shared';
import { Sites, WebAnalytics } from './web';

type Props = {
    canManage: boolean;
    plan: { name: string; limits: Record<string, number | null> };
    dataBase: string;
    endpoints: Record<string, string>;
    /** Secciones que la API ya atiende. */
    tabs: readonly (typeof TABS)[number][];
};

const BASE_VERSION = /\/v\d+(?=\/?$)/.exec(import.meta.env.VITE_STUVGRAPH_API_BASE_URL ?? '')?.[0];
/** La API registra la ruta interna (`/api/v1/…`); se muestra la pública, `/v2/…`. */
const publicPath = (path: string) => (BASE_VERSION ? path.replace(/^(\/v\d+)?\/api\/v1(?=\/)/, BASE_VERSION) : path);
const n = (v: unknown) => Number(v ?? 0).toLocaleString();
const usd = (c: number) => `$${(c / 100).toFixed(2)}`;
const input = 'h-9 w-full rounded-md border bg-transparent px-3 text-sm';
const btn = 'h-9 rounded-md bg-primary px-3 text-sm text-primary-foreground disabled:opacity-50';
const TABS = ['overview', 'logs', 'web', 'alerts', 'sites', 'usage'] as const;

const Card = ({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) => (
    <div className="rounded-xl border bg-muted/20 p-4">
        <p className="font-mono text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
        <p className="mt-1 text-2xl font-semibold">{value}</p>
        {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
    </div>
);

function Overview({ call }: { call: Call }) {
    const [period, setPeriod] = useState('24h');
    const { data: d, error } = useLoad(() => call('GET', 'overview', undefined, { period }), [period]);
    const t = d?.totals;
    const delta = d?.previous.requests ? Math.round(((t.requests - d.previous.requests) / d.previous.requests) * 100) : null;

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground">Requests made with your API keys. What you do in Studio is not counted.</p>
                <Period value={period} onChange={setPeriod} />
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            {!d && !error && <p className="text-sm text-muted-foreground">Loading…</p>}
            {d && (
                <>
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        <Stat label="Requests" value={num(t.requests)} hint={delta === null ? 'No data in the previous period' : `${delta > 0 ? '+' : ''}${delta}% vs previous period`} />
                        <Stat label="Server errors (5xx)" value={t.requests ? `${t.error_rate}%` : '—'} hint={`${num(t.errors_5xx)} server errors · ${num(t.errors_4xx)} client errors (4xx)`} />
                        <Stat label="Response time (p95)" value={t.requests ? `${num(t.latency_ms.p95)} ms` : '—'} hint={t.requests ? `Average ${num(t.latency_ms.avg)} · p50 ${num(t.latency_ms.p50)} · p99 ${num(t.latency_ms.p99)} ms` : 'No requests in this period'} />
                        <Stat label="Data sent" value={bytes(t.bytes)} hint="Size of the responses" />
                    </div>
                    <Panel icon={<Activity className="size-4" />} title="Requests" action={<Legend items={[{ label: 'Without server error', color: 'var(--ok)' }, ...(t.errors_5xx ? [{ label: 'Server errors', color: 'var(--bad)' }] : [])]} />}>
                        {!t.requests ? <Empty>No requests in this period.</Empty> : (
                            <StackedArea
                                labels={d.series.map((s: any) => pointLabel(s.t, period))}
                                series={[
                                    { name: 'Without server error', color: 'var(--ok)', values: d.series.map((s: any) => s.requests - s.errors) },
                                    ...(t.errors_5xx ? [{ name: 'Server errors', color: 'var(--bad)', values: d.series.map((s: any) => s.errors) }] : []),
                                ]}
                            />
                        )}
                    </Panel>
                    <div className="grid gap-4 xl:grid-cols-3">
                        <Panel className="xl:col-span-2" icon={<RouteIcon className="size-4" />} title="Endpoints">
                            {d.routes.length === 0 ? <Empty>No requests in this period.</Empty> : (
                                <Table head={['Endpoint', 'Requests', 'Server errors', 'Average', 'p95']}>
                                    {d.routes.map((r: any) => (
                                        <tr key={r.route + r.method} className="border-t">
                                            <td className="break-all py-2 pr-4 font-mono text-xs"><span className="mr-2 text-muted-foreground">{r.method}</span>{publicPath(r.route)}</td>
                                            <Num>{num(r.requests)}</Num>
                                            <Num className={r.error_rate > 1 ? 'text-destructive' : ''}>{r.error_rate}%</Num>
                                            <Num>{num(r.avg_ms)} ms</Num>
                                            <Num>{num(r.p95)} ms</Num>
                                        </tr>
                                    ))}
                                </Table>
                            )}
                        </Panel>
                        <Panel icon={<KeyRound className="size-4" />} title="API keys">
                            {d.consumers.length === 0 ? <Empty>No requests in this period.</Empty> : (
                                <Table head={['Key', 'Requests', 'Server errors']}>
                                    {d.consumers.map((c: any, i: number) => (
                                        <tr key={i} className="border-t"><td className="py-2 pr-4">{c.credential ?? 'Deleted key'}</td><Num>{num(c.requests)}</Num><Num>{num(c.errors)}</Num></tr>
                                    ))}
                                </Table>
                            )}
                        </Panel>
                    </div>
                    <p className="text-xs text-muted-foreground">Your plan keeps {num(d.retention_days)} days of history.</p>
                </>
            )}
        </div>
    );
}

const Num = ({ children, className }: { children: ReactNode; className?: string }) => <td className={cn('py-2 pl-4 text-right tabular-nums', className)}>{children}</td>;
const Table = ({ head, children }: { head: string[]; children: ReactNode }) => (
    <div className="overflow-x-auto">
        <table className="w-full text-sm">
            <thead className="text-xs text-muted-foreground"><tr>{head.map((h, i) => <th key={h} className={cn('pb-2 font-normal', i === 0 ? 'text-left' : 'pl-4 text-right')}>{h}</th>)}</tr></thead>
            <tbody>{children}</tbody>
        </table>
    </div>
);
const bytes = (v: number) => (v < 1024 ? `${v} B` : v < 1048576 ? `${(v / 1024).toFixed(1)} KB` : v < 1073741824 ? `${(v / 1048576).toFixed(1)} MB` : `${(v / 1073741824).toFixed(2)} GB`);

function Waterfall({ log, trace }: { log: any; trace: any }) {
    const total = Math.max(log.duration_ms, 1);
    if (!trace) return <p className="text-sm text-muted-foreground">No trace stored. Traces are kept for slow (≥ threshold), failed or N+1 requests.</p>;
    return (
        <div className="space-y-1">
            <p className="text-xs text-muted-foreground">
                {trace.query_count} queries · {trace.db_ms} ms DB · {trace.duplicate_queries} repeated · {trace.external_count} external calls
            </p>
            {trace.spans.map((s: any, i: number) => (
                <div key={i} className="relative h-6 rounded bg-muted/40">
                    <div
                        className={cn('absolute h-full rounded px-1 text-[10px] leading-6 text-white', s.type === 'db' ? 'bg-sky-600' : 'bg-violet-600')}
                        style={{ left: `${Math.max(0, (s.start_ms / total) * 100)}%`, width: `${Math.max((s.duration_ms / total) * 100, 0.8)}%` }}
                        title={`${s.name} — ${s.duration_ms} ms`}
                    >
                        <span className="whitespace-nowrap">{s.duration_ms} ms</span>
                    </div>
                    <span className="pointer-events-none absolute right-1 max-w-[60%] truncate font-mono text-[10px] text-muted-foreground">{s.name}</span>
                </div>
            ))}
        </div>
    );
}

function Logs({ call }: { call: Call }) {
    const [f, setF] = useState({ status: '', method: '', q: '', period: '24h' });
    const [rows, setRows] = useState<any[]>([]);
    const [next, setNext] = useState<number | null>(null);
    const [detail, setDetail] = useState<any>(null);
    const [loaded, setLoaded] = useState(false);
    const [error, setError] = useState('');

    const load = (before?: number) =>
        call('GET', 'logs', undefined, { ...f, before_id: before, limit: 50 })
            .then((r) => { setRows(before ? (p) => [...p, ...r.data] : r.data); setNext(r.next_before_id); setError(''); })
            .catch((e) => setError(e.message)).finally(() => setLoaded(true));

    useEffect(() => { load(); /* eslint-disable-next-line */ }, [f]);

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
                <select className={cn(input, 'w-28')} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
                    <option value="">All status</option>{['2xx', '3xx', '4xx', '5xx'].map((s) => <option key={s}>{s}</option>)}
                </select>
                <select className={cn(input, 'w-28')} value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}>
                    <option value="">Method</option>{['GET', 'POST', 'PATCH', 'DELETE'].map((s) => <option key={s}>{s}</option>)}
                </select>
                <input className={cn(input, 'max-w-xs')} placeholder="Search path…" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
                <Period value={f.period} onChange={(period) => setF({ ...f, period })} />
            </div>
            {error && <p className="text-sm text-red-500">{error}</p>}
            {loaded && !error && rows.length === 0 && <Empty>No requests match in this period.</Empty>}
            <div className="overflow-x-auto">
            <table className="w-full text-sm">
                {rows.length > 0 && (
                    <thead className="text-left text-xs text-muted-foreground"><tr>{['Time', 'Method', 'Endpoint', 'Status', 'Duration', 'API key'].map((h) => <th key={h} className="pb-2 pr-4 font-normal">{h}</th>)}</tr></thead>
                )}
                <tbody>
                    {rows.map((r) => (
                        <tr key={r.id} onClick={() => call('GET', `logs/${r.id}`).then(setDetail)} className="cursor-pointer border-t hover:bg-muted/30">
                            <td className="whitespace-nowrap py-2 pr-4 text-xs text-muted-foreground">{new Date(r.created_at + 'Z').toLocaleString()}</td>
                            <td className="pr-4 font-mono text-xs">{r.method}</td>
                            <td className="break-all pr-4 font-mono text-xs">{publicPath(r.path)}</td>
                            <td className={cn('pr-4 font-mono', r.status >= 500 ? 'text-red-500' : r.status >= 400 ? 'text-amber-500' : 'text-emerald-500')}>{r.status}</td>
                            <td className="whitespace-nowrap pr-4 tabular-nums">{num(r.duration_ms)} ms</td>
                            <td className="text-xs text-muted-foreground">{r.credential}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
            </div>
            {next && <button className={btn} onClick={() => load(next)}>Load more</button>}
            {detail && (
                <div className="fixed inset-y-0 right-0 z-50 w-full max-w-2xl overflow-auto border-l bg-background p-6 shadow-xl">
                    <button className="float-right text-sm" onClick={() => setDetail(null)}>Close</button>
                    <h3 className="font-mono text-sm">{detail.log.method} {publicPath(detail.log.path)}</h3>
                    <p className="mb-4 text-xs text-muted-foreground">{detail.log.status} · {detail.log.duration_ms} ms · id {detail.log.request_id}</p>
                    {detail.log.error && <pre className="mb-4 overflow-auto rounded-lg bg-red-500/10 p-3 text-xs text-red-500">{detail.log.error}</pre>}
                    {detail.trace !== undefined && <Waterfall log={detail.log} trace={detail.trace} />}
                </div>
            )}
        </div>
    );
}

function Alerts({ call, canManage }: { call: Call; canManage: boolean }) {
    const { data, reload, error } = useLoad(() => call('GET', 'alerts'), []);
    const [form, setForm] = useState({ name: '', metric: 'error_rate', threshold: 2, window_minutes: 5, channel: 'email', target: '' });
    const [msg, setMsg] = useState('');
    const create = () => call('POST', 'alerts', form).then(() => { setMsg(''); reload(); }).catch((e) => setMsg(e.message));

    return (
        <div className="space-y-4">
            {error && <p className="text-sm text-red-500">{error}</p>}
            {data?.data.map((a: any) => (
                <div key={a.id} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                    <div>
                        <p className="font-medium">{a.name} <span className={cn('ml-2 rounded px-1.5 text-xs', a.state === 'firing' ? 'bg-red-500/20 text-red-500' : 'bg-emerald-500/20 text-emerald-500')}>{a.state}</span></p>
                        <p className="text-xs text-muted-foreground">{a.metric} &gt; {a.threshold} over {a.window_minutes} min → {a.target} · last {a.last_value ?? '—'}</p>
                    </div>
                    {canManage && <button className="text-xs text-red-500" onClick={() => call('DELETE', `alerts/${a.id}`).then(reload)}>Delete</button>}
                </div>
            ))}
            {canManage && (
                <div className="grid gap-2 rounded-lg border p-4 md:grid-cols-3">
                    <input className={input} placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                    <select className={input} value={form.metric} onChange={(e) => setForm({ ...form, metric: e.target.value })}>
                        {['error_rate', 'p95_latency', 'requests', 'quota_usage', 'webhook_failures'].map((m) => <option key={m}>{m}</option>)}
                    </select>
                    <input className={input} type="number" placeholder="Threshold" value={form.threshold} onChange={(e) => setForm({ ...form, threshold: Number(e.target.value) })} />
                    <input className={input} type="number" placeholder="Window (min)" value={form.window_minutes} onChange={(e) => setForm({ ...form, window_minutes: Number(e.target.value) })} />
                    <select className={input} value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })}><option value="email">Email</option><option value="url">Webhook URL</option></select>
                    <input className={input} placeholder={form.channel === 'email' ? 'you@company.com' : 'https://…'} value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })} />
                    <button className={btn} onClick={create}>Create alert</button>
                    {msg && <p className="text-sm text-red-500 md:col-span-2">{msg}</p>}
                </div>
            )}
        </div>
    );
}

function Usage({ call, canManage }: { call: Call; canManage: boolean }) {
    const { data: u, reload, error } = useLoad(() => call('GET', 'usage'), []);
    const [cap, setCap] = useState('');
    const [msg, setMsg] = useState('');
    if (error) return <p className="text-sm text-red-500">{error}</p>;
    if (!u) return <p className="text-sm text-muted-foreground">Loading…</p>;
    const o = u.overage;
    const save = (enabled: boolean) =>
        call('PATCH', 'usage/overage', { enabled, cap_cents: cap === '' ? null : Math.round(Number(cap) * 100) }).then(() => { setMsg(''); reload(); }).catch((e) => setMsg(e.message));

    return (
        <div className="space-y-6">
            <p className="text-sm text-muted-foreground">Plan: {u.plan} · {u.month}</p>
            <div className="grid gap-3 md:grid-cols-2">
                {u.items.map((i: any) => (
                    <Card key={i.key} label={i.key.replace('_', ' ')} value={`${n(i.used)} ${i.unit}`}
                        sub={i.limit ? `${i.percent}% of ${n(i.limit)}` : 'Unlimited'} />
                ))}
            </div>
            <div className="space-y-3 rounded-xl border p-4 text-sm">
                <h3 className="font-medium">API overage</h3>
                {!o.available ? (
                    <p className="text-muted-foreground">Your plan has a hard cap: requests stop when the monthly quota is reached. Upgrade to enable overage.</p>
                ) : (
                    <>
                        <p>{usd(o.rate.price_cents)} per extra {n(o.rate.per)} requests. This month: {n(o.requests)} extra requests = {usd(o.cost_cents)}.</p>
                        {canManage && (
                            <div className="flex flex-wrap items-center gap-2">
                                <span>Monthly spend cap (USD, empty = no cap):</span>
                                <input className={cn(input, 'w-28')} placeholder={o.cap_cents === null ? '∞' : String(o.cap_cents / 100)} value={cap} onChange={(e) => setCap(e.target.value)} />
                                <button className={btn} onClick={() => save(true)}>{o.enabled ? 'Update' : 'Enable overage'}</button>
                                {o.enabled && <button className="h-9 rounded-md border px-3" onClick={() => save(false)}>Disable</button>}
                            </div>
                        )}
                        {msg && <p className="text-red-500">{msg}</p>}
                        {o.history.length > 0 && (
                            <table className="w-full text-xs"><tbody>
                                {o.history.map((h: any) => <tr key={h.period} className="border-t"><td className="py-1">{h.period}</td><td>{n(h.api_requests)} req</td><td>{n(h.overage_requests)} extra</td><td>{usd(h.overage_cents)}</td><td>{h.status}</td></tr>)}
                            </tbody></table>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}

export default function Observability({ canManage, dataBase, endpoints, tabs }: Props) {
    const call = useCall(dataBase);
    const [tab, setTab] = useState<(typeof TABS)[number]>(() => tabs.find((t) => t === new URLSearchParams(window.location.search).get('tab')) ?? 'overview');

    return (
        <>
            <Head title="Observability" />
            <div className="w-full space-y-6 p-4 sm:p-6">
                <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
                    <h1 className="text-3xl font-semibold tracking-tight">Observability</h1>
                    <p className="text-sm text-muted-foreground">Your API traffic and your sites' visits</p>
                </div>
                <div className="flex gap-1 overflow-x-auto border-b no-scrollbar">
                    {tabs.map((t) => (
                        <button key={t} onClick={() => setTab(t)} className={cn('px-3 py-2 text-sm capitalize', t === tab ? 'border-b-2 border-primary font-medium' : 'text-muted-foreground')}>{t}</button>
                    ))}
                </div>
                {tab === 'overview' && <Overview call={call} />}
                {tab === 'logs' && <Logs call={call} />}
                {tab === 'web' && <WebAnalytics call={call} onConnect={() => setTab('sites')} />}
                {tab === 'alerts' && <Alerts call={call} canManage={canManage} />}
                {tab === 'sites' && <Sites call={call} canManage={canManage} sdk={endpoints.sdk} />}
                {tab === 'usage' && <Usage call={call} canManage={canManage} />}
            </div>
        </>
    );
}