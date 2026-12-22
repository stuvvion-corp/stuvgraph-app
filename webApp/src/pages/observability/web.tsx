import { Gauge, Globe, Link2, MonitorSmartphone, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Empty, Legend, num, Panel, SegmentBar, Stat, StackedArea } from '@/components/glass';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Period, useLoad, type Call } from './shared';

type Totals = { views: number; visits: number };
type Vital = { name: string; p75: number; rating: Rating; samples: number; good: number; fair: number; poor: number };
type Rating = 'good' | 'fair' | 'poor';
type Site = { id: string; name: string; domain: string; siteKey: string; lastSeenAt: string | null };
type Web = {
    period: string; totals: Totals; previous: Totals; series: Array<Totals & { at: string }>; vitals: Vital[];
    pages: Array<Totals & { path: string; lcpP75: number | null }>; referrers: Share[]; devices: Share[];
};
type Share = { name: string; count: number };

const COLOR: Record<Rating, string> = { good: 'var(--ok)', fair: 'var(--warn)', poor: 'var(--bad)' };
const RATING: Record<Rating, string> = { good: 'Good', fair: 'Needs improvement', poor: 'Poor' };
const VITAL: Record<string, string> = {
    LCP: 'Largest Contentful Paint', INP: 'Interaction to Next Paint', CLS: 'Cumulative Layout Shift', FCP: 'First Contentful Paint', TTFB: 'Time to First Byte',
};
const DEVICE: Record<string, string> = { mobile: 'Mobile', tablet: 'Tablet', desktop: 'Desktop' };
const measure = (name: string, v: number) => (name === 'CLS' ? v.toFixed(2) : v >= 1000 ? `${(v / 1000).toFixed(1)} s` : `${Math.round(v)} ms`);
const change = (now: number, before: number) => {
    if (!before) return 'No data in the previous period';
    const pct = Math.round(((now - before) / before) * 100);
    return `${pct > 0 ? '+' : ''}${pct}% vs previous period`;
};

/** Visitas y Web Vitals de los sitios del cliente. */
export function WebAnalytics({ call, onConnect }: { call: Call; onConnect: () => void }) {
    const [period, setPeriod] = useState('7d');
    const [site, setSite] = useState('');
    const sites = useLoad<Site[]>(() => call('GET', 'sites'), []);
    const { data, error } = useLoad<Web>(() => call('GET', 'web', undefined, { period, site }), [period, site]);

    if (sites.data?.length === 0) {
        return (
            <Empty icon={<Globe className="size-5" />}>
                Connect a site to see its visits and Web Vitals.{' '}
                <button type="button" className="font-medium text-foreground underline underline-offset-4" onClick={onConnect}>Connect a site</button>
            </Empty>
        );
    }
    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <select aria-label="Site" className="h-9 rounded-md border bg-transparent px-3 text-sm" value={site} onChange={(e) => setSite(e.target.value)}>
                    <option value="">All sites</option>
                    {(sites.data ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
                <Period value={period} onChange={setPeriod} />
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            {!data && !error && <p className="text-sm text-muted-foreground">Loading…</p>}
            {data && <Dashboard d={data} />}
        </div>
    );
}

function Dashboard({ d }: { d: Web }) {
    const label = (at: string) => new Date(at).toLocaleString(undefined, d.period === '30d' ? { day: 'numeric', month: 'short' } : d.period === '7d' ? { day: 'numeric', month: 'short', hour: '2-digit' } : { hour: '2-digit', minute: '2-digit' });
    return (
        <>
            <div className="grid gap-4 sm:grid-cols-2">
                <Stat label="Visits" value={num(d.totals.visits)} hint={change(d.totals.visits, d.previous.visits)} />
                <Stat label="Page views" value={num(d.totals.views)} hint={change(d.totals.views, d.previous.views)} />
            </div>
            <Panel icon={<Globe className="size-4" />} title="Page views">
                {d.totals.views === 0 ? <Empty>No page views in this period.</Empty>
                    : <StackedArea labels={d.series.map((p) => label(p.at))} series={[{ name: 'Page views', color: 'var(--ok)', values: d.series.map((p) => p.views) }]} />}
            </Panel>
            <Panel icon={<Gauge className="size-4" />} title="Web Vitals" action={<Legend items={(['good', 'fair', 'poor'] as const).map((r) => ({ label: RATING[r], color: COLOR[r] }))} />}>
                {d.vitals.length === 0 ? <Empty>No measurements yet. They arrive when visitors leave a page.</Empty> : (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                        {d.vitals.map((v) => (
                            <div key={v.name} className="glass-inset rounded-xl p-4">
                                <p className="text-xs text-muted-foreground" title={VITAL[v.name]}>{v.name}</p>
                                <p className="mt-1 text-2xl font-semibold tabular-nums">{measure(v.name, v.p75)}</p>
                                <p className="mb-3 text-xs" style={{ color: COLOR[v.rating] }}>{RATING[v.rating]}</p>
                                <SegmentBar parts={(['good', 'fair', 'poor'] as const).map((r) => ({ label: RATING[r], value: v[r], color: COLOR[r] }))} />
                                <p className="mt-2 text-xs text-muted-foreground">{num(v.samples)} samples</p>
                            </div>
                        ))}
                    </div>
                )}
                <p className="mt-3 text-xs text-muted-foreground">Values are the 75th percentile, as Google measures them.</p>
            </Panel>
            <div className="grid gap-4 lg:grid-cols-2">
                <Panel icon={<Link2 className="size-4" />} title="Pages">
                    {d.pages.length === 0 ? <Empty>No pages yet.</Empty> : (
                        <Rows>{d.pages.map((p) => <Row key={p.path} right={num(p.views)}><span className="break-all font-mono text-xs">{p.path}</span>{p.lcpP75 !== null && <span className="text-xs text-muted-foreground">LCP {measure('LCP', p.lcpP75)}</span>}</Row>)}</Rows>
                    )}
                </Panel>
                <Panel icon={<MonitorSmartphone className="size-4" />} title="Sources and devices">
                    {d.referrers.length + d.devices.length === 0 ? <Empty>No visits yet.</Empty> : (
                        <Rows>
                            {d.referrers.map((r) => <Row key={r.name} right={num(r.count)}>{r.name}</Row>)}
                            {d.devices.map((r) => <Row key={r.name} right={num(r.count)}><span className="text-muted-foreground">{DEVICE[r.name] ?? r.name}</span></Row>)}
                        </Rows>
                    )}
                </Panel>
            </div>
        </>
    );
}

const Rows = ({ children }: { children: ReactNode }) => <ul className="divide-y">{children}</ul>;
const Row = ({ children, right }: { children: ReactNode; right: ReactNode }) => (
    <li className="flex items-start justify-between gap-4 py-2 text-sm"><span className="grid min-w-0">{children}</span><span className="shrink-0 tabular-nums">{right}</span></li>
);

const snippet = (sdk: string, key: string) => `<script defer src="${sdk}" data-site="${key}"></script>`;

/** Alta y baja de sitios, con el fragmento que se pega en su HTML. */
export function Sites({ call, canManage, sdk }: { call: Call; canManage: boolean; sdk: string }) {
    const { data, error, reload } = useLoad<Site[]>(() => call('GET', 'sites'), []);
    const [form, setForm] = useState({ name: '', domain: '' });
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState('');
    const [copied, setCopied] = useState('');
    const [removing, setRemoving] = useState('');

    const run = async (action: () => Promise<unknown>) => {
        setBusy(true); setMessage('');
        try { await action(); await reload(); } catch (e) { setMessage((e as Error).message); } finally { setBusy(false); }
    };
    const copy = (s: Site) => navigator.clipboard.writeText(snippet(sdk, s.siteKey)).then(() => setCopied(s.id)).catch(() => setMessage('Could not copy. Select the text instead.'));

    return (
        <div className="space-y-4">
            <p className="text-sm text-muted-foreground">Paste the script before <code>&lt;/head&gt;</code> on every page. It uses no cookies and stores no IP addresses.</p>
            {(error || message) && <p role="alert" className="text-sm text-destructive">{error || message}</p>}
            {data?.length === 0 && <Empty icon={<Globe className="size-5" />}>No sites connected yet.</Empty>}
            {data?.map((s) => (
                <section key={s.id} className="glass space-y-3 p-4 text-sm">
                    <header className="flex flex-wrap items-center justify-between gap-2">
                        <div><h2 className="font-medium">{s.name}</h2><p className="text-xs text-muted-foreground">{s.domain} · {s.lastSeenAt ? `Last event ${new Date(s.lastSeenAt).toLocaleString()}` : 'Waiting for the first visit'}</p></div>
                        {canManage && (removing === s.id
                            ? <span className="flex items-center gap-2 text-xs">Its data will be deleted.<Button size="sm" variant="destructive" disabled={busy} onClick={() => void run(() => call('DELETE', `sites/${s.id}`))}>Delete site</Button><Button size="sm" variant="ghost" onClick={() => setRemoving('')}>Cancel</Button></span>
                            : <Button size="icon" variant="ghost" aria-label={`Delete ${s.name}`} onClick={() => setRemoving(s.id)}><Trash2 className="size-4" /></Button>)}
                    </header>
                    <div className="glass-inset flex flex-wrap items-center gap-2 rounded-lg p-2">
                        <code className="min-w-0 flex-1 basis-60 break-all text-xs">{snippet(sdk, s.siteKey)}</code>
                        <Button size="sm" variant="outline" onClick={() => void copy(s)}>{copied === s.id ? 'Copied' : 'Copy'}</Button>
                    </div>
                </section>
            ))}
            {canManage && (
                <form className="glass grid gap-2 p-4 sm:grid-cols-[1fr_1fr_auto]" onSubmit={(e) => { e.preventDefault(); void run(async () => { await call('POST', 'sites', form); setForm({ name: '', domain: '' }); }); }}>
                    <Input aria-label="Name" placeholder="Name" required maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                    <Input aria-label="Domain" placeholder="example.com" required value={form.domain} onChange={(e) => setForm({ ...form, domain: e.target.value })} />
                    <Button type="submit" disabled={busy}>Connect site</Button>
                </form>
            )}
        </div>
    );
}
