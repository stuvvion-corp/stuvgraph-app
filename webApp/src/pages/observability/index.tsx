import { Head } from '@inertiajs/react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

type Props = {
    canManage: boolean;
    plan: { name: string; limits: Record<string, number | null> };
    dataBase: string;
    endpoints: Record<string, string>;
};
type Call = (method: string, path: string, body?: unknown, q?: Record<string, unknown>) => Promise<any>;

const xsrf = () => decodeURIComponent(document.cookie.match(/XSRF-TOKEN=([^;]+)/)?.[1] ?? '');
const n = (v: unknown) => Number(v ?? 0).toLocaleString();
const usd = (c: number) => `$${(c / 100).toFixed(2)}`;
const input = 'h-9 w-full rounded-md border bg-transparent px-3 text-sm';
const btn = 'h-9 rounded-md bg-primary px-3 text-sm text-primary-foreground disabled:opacity-50';
const TABS = ['overview', 'logs', 'vitals', 'alerts', 'connect', 'usage'] as const;

function useCall(base: string): Call {
    return useCallback(
        async (method, path, body, q) => {
            const qs = q ? '?' + new URLSearchParams(Object.entries(q).filter(([, v]) => v !== '' && v != null).map(([k, v]) => [k, String(v)])) : '';
            const res = await fetch(`${base}/${path}${qs}`, {
                method,
                credentials: 'same-origin',
                headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-XSRF-TOKEN': xsrf() },
                body: body ? JSON.stringify(body) : undefined,
            });
            if (res.status === 204) return null;
            const json = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(json.message ?? json.errors?.[0]?.detail ?? `HTTP ${res.status}`);
            return json;
        },
        [base],
    );
}

const Card = ({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) => (
    <div className="rounded-xl border bg-muted/20 p-4">
        <p className="font-mono text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
        <p className="mt-1 text-2xl font-semibold">{value}</p>
        {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
    </div>
);

function Period({ value, onChange }: { value: string; onChange: (v: string) => void }) {
    return (
        <div className="flex rounded-lg border bg-muted/30 p-0.5 text-sm">
            {['1h', '24h', '7d', '30d'].map((p) => (
                <button key={p} onClick={() => onChange(p)} className={cn('rounded-md px-3 py-1 uppercase', p === value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}>
                    {p}
                </button>
            ))}
        </div>
    );
}

function useLoad(fn: () => Promise<any>, deps: unknown[]) {
    const [data, setData] = useState<any>(null);
    const [error, setError] = useState('');
    useEffect(() => {
        setData(null);
        setError('');
        fn().then(setData).catch((e) => setError(e.message));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, deps);
    return { data, error, reload: () => fn().then(setData) };
}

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
                        <div key={s.t} title={`${s.t}: ${s.requests} req, ${s.errors} errors, p95 ${s.p95} ms`} className="flex flex-1 flex-col justify-end">
                            <div className="bg-red-500/80" style={{ height: `${(s.errors / max) * 100}%` }} />
                            <div className="bg-emerald-500/70" style={{ height: `${((s.requests - s.errors) / max) * 100}%` }} />
                        </div>
                    ))}
                </div>
                {!d.series.length && <p className="text-center text-sm text-muted-foreground">No requests in this period.</p>}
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
                            <td className="text-xs text-muted-foreground">{r.query_count} q</td>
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
                    <Waterfall log={detail.log} trace={detail.trace} />
                </div>
            )}
        </div>
    );
}

function Vitals({ call }: { call: Call }) {
    const [period, setPeriod] = useState('24h');
    const { data: d, error } = useLoad(() => call('GET', 'web-vitals', undefined, { period }), [period]);
    if (error) return <p className="text-sm text-red-500">{error}</p>;
    if (!d) return <p className="text-sm text-muted-foreground">Loading…</p>;
    return (
        <div className="space-y-6">
            <div className="flex justify-end"><Period value={period} onChange={setPeriod} /></div>
            <div className="grid gap-3 md:grid-cols-5">
                {d.vitals.map((v: any) => (
                    <Card key={v.name} label={`${v.name} p75`} value={v.p75} sub={`${n(v.samples)} samples · ${v.poor} poor`} />
                ))}
            </div>
            {!d.vitals.length && <p className="text-sm text-muted-foreground">No data yet. Connect a project in the Connect tab.</p>}
            <div className="grid gap-6 md:grid-cols-2">
                <div><h3 className="mb-2 text-sm font-medium">Slowest pages (LCP p75)</h3>{d.slowest_pages_lcp.map((p: any) => <p key={p.path} className="flex justify-between border-t py-1 font-mono text-xs"><span>{p.path}</span><span>{p.p75} ms</span></p>)}</div>
                <div><h3 className="mb-2 text-sm font-medium">Top pages</h3>{d.top_pages.map((p: any) => <p key={p.path} className="flex justify-between border-t py-1 font-mono text-xs"><span>{p.path}</span><span>{n(p.views)}</span></p>)}</div>
            </div>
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

function Connect({ call, canManage, endpoints }: { call: Call; canManage: boolean; endpoints: Record<string, string> }) {
    const { data, reload } = useLoad(() => call('GET', 'projects'), []);
    const [form, setForm] = useState({ name: '', url: '', framework: '' });
    const [key, setKey] = useState<{ id: number; key: string } | null>(null);
    const [msg, setMsg] = useState('');
    const [docs, setDocs] = useState<any>(null);
    const [fw, setFw] = useState('nextjs');

    useEffect(() => { fetch(`${endpoints.docs}?locale=${document.documentElement.lang === 'es' ? 'es' : 'en'}`).then((r) => r.json()).then(setDocs); }, []);

    const create = () =>
        call('POST', 'projects', form).then((r) => { setKey({ id: r.data.id, key: r.ingest_key }); setForm({ name: '', url: '', framework: '' }); reload(); }).catch((e) => setMsg(e.message));
    const current = docs?.frameworks.find((f: any) => f.id === fw);

    return (
        <div className="space-y-6">
            {key && (
                <div className="rounded-lg border border-amber-500/50 bg-amber-500/10 p-4 text-sm">
                    Copy your ingest key now — it will not be shown again:
                    <pre className="mt-2 overflow-auto rounded bg-background p-2 font-mono text-xs">{key.key}</pre>
                </div>
            )}
            {data?.data.map((p: any) => (
                <div key={p.id} className="space-y-2 rounded-lg border p-4 text-sm">
                    <div className="flex items-center justify-between">
                        <p className="font-medium">{p.name} <span className="text-xs text-muted-foreground">{p.key_prefix}… · {p.last_seen_at ? `last event ${new Date(p.last_seen_at).toLocaleString()}` : 'no events yet'}</span></p>
                        {canManage && (
                            <span className="space-x-3 text-xs">
                                <button onClick={() => call('POST', `projects/${p.id}/rotate-key`).then((r) => { setKey({ id: p.id, key: r.ingest_key }); reload(); })}>Rotate key</button>
                                <button className="text-red-500" onClick={() => call('DELETE', `projects/${p.id}`).then(reload)}>Delete</button>
                            </span>
                        )}
                    </div>
                    <p className="font-mono text-xs text-muted-foreground">Drain URL: {endpoints.drain}/{p.id} {p.drain_configured ? '· configured' : '· not configured'}</p>
                </div>
            ))}
            {canManage && (
                <div className="grid gap-2 rounded-lg border p-4 md:grid-cols-4">
                    <input className={input} placeholder="Project name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                    <input className={input} placeholder="https://your-site.com" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} />
                    <input className={input} placeholder="Framework (optional)" value={form.framework} onChange={(e) => setForm({ ...form, framework: e.target.value })} />
                    <button className={btn} onClick={create}>Connect project</button>
                    {msg && <p className="text-sm text-red-500 md:col-span-4">{msg}</p>}
                </div>
            )}
            {docs && (
                <div className="space-y-3 rounded-xl border p-4">
                    <h3 className="font-medium">{docs.sections[1].title}</h3>
                    <ol className="list-decimal space-y-1 pl-5 text-sm">{docs.sections[1].steps.map((s: string) => <li key={s}>{s}</li>)}</ol>
                    <div className="flex flex-wrap gap-1">
                        {docs.frameworks.map((f: any) => (
                            <button key={f.id} onClick={() => setFw(f.id)} className={cn('rounded-md border px-2 py-1 text-xs', f.id === fw && 'bg-primary text-primary-foreground')}>{f.name}</button>
                        ))}
                    </div>
                    {current && (
                        <>
                            <p className="font-mono text-xs text-muted-foreground">{current.file}</p>
                            <pre className="overflow-auto rounded-lg border bg-muted/30 p-3 text-xs">{current.code}</pre>
                            {current.note && <p className="text-xs text-muted-foreground">{current.note}</p>}
                        </>
                    )}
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

export default function Observability({ canManage, plan, dataBase, endpoints }: Props) {
    const call = useCall(dataBase);
    const [tab, setTab] = useState<(typeof TABS)[number]>('overview');

    return (
        <>
            <Head title="Observability" />
            <div className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6">
                <div className="flex items-end justify-between">
                    <h1 className="text-3xl font-semibold tracking-tight">Observability</h1>
                    <p className="text-sm text-muted-foreground">{plan.name} · {plan.limits.log_retention_days ?? 90} day(s) retention</p>
                </div>
                <div className="flex gap-1 border-b">
                    {TABS.map((t) => (
                        <button key={t} onClick={() => setTab(t)} className={cn('px-3 py-2 text-sm capitalize', t === tab ? 'border-b-2 border-primary font-medium' : 'text-muted-foreground')}>{t}</button>
                    ))}
                </div>
                {tab === 'overview' && <Overview call={call} />}
                {tab === 'logs' && <Logs call={call} />}
                {tab === 'vitals' && <Vitals call={call} />}
                {tab === 'alerts' && <Alerts call={call} canManage={canManage} />}
                {tab === 'connect' && <Connect call={call} canManage={canManage} endpoints={endpoints} />}
                {tab === 'usage' && <Usage call={call} canManage={canManage} />}
            </div>
        </>
    );
}