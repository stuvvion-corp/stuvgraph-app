import { Head } from '@inertiajs/react';
import { useEffect, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Period, useCall, useLoad, type Call } from './shared';
import { Sites, WebAnalytics } from './web';

type Props = {
    canManage: boolean;
    plan: { name: string; limits: Record<string, number | null> };
    dataBase: string;
    endpoints: Record<string, string>;
    /** Secciones que la API ya atiende. */
    tabs: readonly (typeof TABS)[number][];
};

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
    if (error) return <p className="text-sm text-red-500">{error}</p>;
    if (!d) return <p className="text-sm text-muted-foreground">Loading…</p>;
    const t = d.totals;
    const max = Math.max(...d.series.map((s: any) => Number(s.requests)), 1);
    const delta = d.previous.requests ? Math.round(((t.requests - d.previous.requests) / d.previous.requests) * 100) : null;

    return (
        <div className="space-y-6">
            <div className="flex justify-end"><Period value={period} onChange={setPeriod} /></div>
            <div className="grid gap-3 md:grid-cols-4">
                <Card label="Requests" value={n(t.requests)} sub={delta === null ? '—' : `${delta >= 0 ? '+' : ''}${delta}% vs previous`} />
                <Card label="Error rate (5xx)" value={`${t.error_rate}%`} sub={`${n(t.errors_5xx)} errors · ${n(t.errors_4xx)} 4xx`} />
                <Card label="Latency p95" value={`${t.latency_ms.p95} ms`} sub={`p50 ${t.latency_ms.p50} · p99 ${t.latency_ms.p99}`} />
                <Card label="Bandwidth" value={`${(t.bytes / 1048576).toFixed(1)} MB`} />
            </div>
            <div className="rounded-xl border p-4">
                <div className="flex h-32 items-end gap-px">
                    {d.series.map((s: any) => (
                        <div key={s.t} title={`${s.t}: ${s.requests} req, ${s.errors} errors, p95 ${s.p95} ms`} className="flex h-full flex-1 flex-col justify-end">
                            <div className="bg-red-500/80" style={{ height: `${(s.errors / max) * 100}%` }} />
                            <div className="bg-emerald-500/70" style={{ height: `${((s.requests - s.errors) / max) * 100}%` }} />
                        </div>
                    ))}
                </div>
                {!t.requests && <p className="text-center text-sm text-muted-foreground">No requests in this period.</p>}
            </div>
            <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase text-muted-foreground"><tr><th>Route</th><th>Req</th><th>Error %</th><th>Avg</th><th>p95</th></tr></thead>
                <tbody>
                    {d.routes.map((r: any) => (
                        <tr key={r.route + r.method} className="border-t">
                            <td className="py-2 font-mono text-xs"><span className="mr-2 text-muted-foreground">{r.method}</span>{r.route}</td>
                            <td>{n(r.requests)}</td>
                            <td className={Number(r.error_rate) > 1 ? 'text-red-500' : ''}>{r.error_rate ?? 0}%</td>
                            <td>{r.avg_ms} ms</td>
                            <td>{r.p95} ms</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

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
    const [error, setError] = useState('');

    const load = (before?: number) =>
        call('GET', 'logs', undefined, { ...f, before_id: before, limit: 50 })
            .then((r) => { setRows(before ? (p) => [...p, ...r.data] : r.data); setNext(r.next_before_id); setError(''); })
            .catch((e) => setError(e.message));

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
            <table className="w-full text-sm">
                <tbody>
                    {rows.map((r) => (
                        <tr key={r.id} onClick={() => call('GET', `logs/${r.id}`).then(setDetail)} className="cursor-pointer border-t hover:bg-muted/30">
                            <td className="py-2 text-xs text-muted-foreground">{new Date(r.created_at + 'Z').toLocaleTimeString()}</td>
                            <td className="font-mono text-xs">{r.method}</td>
                            <td className="font-mono text-xs">{r.route}</td>
                            <td className={cn('font-mono', r.status >= 500 ? 'text-red-500' : r.status >= 400 ? 'text-amber-500' : 'text-emerald-500')}>{r.status}</td>
                            <td>{r.duration_ms} ms</td>
                            <td className="text-xs text-muted-foreground">{r.credential}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
            {next && <button className={btn} onClick={() => load(next)}>Load more</button>}
            {detail && (
                <div className="fixed inset-y-0 right-0 z-50 w-full max-w-2xl overflow-auto border-l bg-background p-6 shadow-xl">
                    <button className="float-right text-sm" onClick={() => setDetail(null)}>Close</button>
                    <h3 className="font-mono text-sm">{detail.log.method} {detail.log.path}</h3>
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
    const [tab, setTab] = useState<(typeof TABS)[number]>('overview');

    return (
        <>
            <Head title="Observability" />
            <div className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6">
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