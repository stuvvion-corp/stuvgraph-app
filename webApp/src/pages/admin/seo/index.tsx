import { bridgeFetch } from '@/lib/api';
import { Head, usePage } from '@inertiajs/react';
import { CircleAlert, CircleCheck, CircleX, Copy, Info, Loader2, Search } from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { ScoreRing, SearchConsolePanel } from '@/components/dashboard/seo-panel';
import type { SearchConsoleReport } from '@/components/dashboard/seo-panel';
import { Ambient, Chip, Empty, Glass, Panel, Segmented, num } from '@/components/glass';
import { cn } from '@/lib/utils';

type Status = 'pass' | 'warn' | 'fail' | 'info';
interface Check { id: string; status: Status; label: string; detail: string | null; fix: string | null }
interface Category { key: string; label: string; score: number | null; checks: Check[] }
interface Report {
    final_url: string; score: number; grade: string; keyword: string | null;
    summary: { passed: number; warnings: number; failed: number };
    categories: Category[];
    stats: Record<string, number>;
    headings: { level: number; text: string }[];
    keywords: { term: string; count: number; density: number }[];
}
interface Analysis {
    language: string; words: number; sentences: number; avg_sentence_words: number; reading_time_min: number;
    readability: { score: number; label: string } | null;
    keywords: { term: string; count: number; density: number }[];
    keyword: { term: string; count: number; density: number; in_first_100: boolean } | null;
}
interface HistoryItem { id: number; url: string; keyword: string | null; score: number; grade: string; at: string | null }

const TABS = ['checker', 'content', 'schema', 'search-console'] as const;
type Tab = (typeof TABS)[number];
const TAB_LABEL: Record<Tab, string> = { checker: 'Site checker', content: 'Content analyzer', schema: 'Schema generator', 'search-console': 'Search Console' };

const STATUS_ICON: Record<Status, ReactNode> = {
    pass: <CircleCheck className="size-4" style={{ color: 'var(--ok)' }} />,
    warn: <CircleAlert className="size-4" style={{ color: 'var(--warn)' }} />,
    fail: <CircleX className="size-4" style={{ color: 'var(--bad)' }} />,
    info: <Info className="size-4 text-muted-foreground" />,
};

const input = 'glass-inset w-full rounded-lg px-3 py-2 text-sm outline-none focus-visible:ring-1 focus-visible:ring-ring placeholder:text-muted-foreground';

async function post<T>(url: string, body: unknown): Promise<{ ok: boolean; data: T & { message?: string } }> {
    const xsrf = decodeURIComponent(document.cookie.split('; ').find((c) => c.startsWith('XSRF-TOKEN='))?.split('=')[1] ?? '');
    const res = await bridgeFetch(url, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-XSRF-TOKEN': xsrf },
        body: JSON.stringify(body),
    });

    return { ok: res.ok, data: await res.json().catch(() => ({ message: 'Unexpected response from the server.' })) };
}

export default function SeoIndex({ history, schemaTypes, dailyLimit, searchConsole }: { history: HistoryItem[]; schemaTypes: string[]; dailyLimit: number; searchConsole: { configured: boolean; report: SearchConsoleReport | null } }) {
    const slug = (usePage().props as unknown as { currentTeam: { slug: string } }).currentTeam.slug;
    const base = `/${slug}/seo`;
    const initial = new URLSearchParams(window.location.search).get('tab');
    const [tab, setTab] = useState<Tab>((TABS as readonly string[]).includes(initial ?? '') ? (initial as Tab) : 'checker');

    return (
        <>
            <Head title="SEO tools" />
            <div className="relative isolate -mt-[76px] min-h-full pt-[76px]">
                <Ambient tone="tenant" />
                <div className="mx-auto max-w-[1400px] space-y-6 p-6 pt-10 lg:p-8 lg:pt-12">
                    <Segmented label="SEO tool" value={tab} options={TABS} onChange={setTab} format={(t) => TAB_LABEL[t]} />
                    {tab === 'checker' && <Checker base={base} history={history} dailyLimit={dailyLimit} />}
                    {tab === 'content' && <ContentTool base={base} />}
                    {tab === 'schema' && <SchemaTool base={base} types={schemaTypes} />}
                    {tab === 'search-console' && <SearchConsoleTab base={base} configured={searchConsole.configured} initial={searchConsole.report} />}
                </div>
            </div>
        </>
    );
}

SeoIndex.layout = () => ({ headerTitle: true, breadcrumbs: [{ title: 'SEO tools', href: '#' }] });

/* ───────────── Verificador de sitio ───────────── */

function Checker({ base, history, dailyLimit }: { base: string; history: HistoryItem[]; dailyLimit: number }) {
    const [url, setUrl] = useState('');
    const [keyword, setKeyword] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [report, setReport] = useState<Report | null>(null);
    const [past, setPast] = useState(history);

    const run = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        const { ok, data } = await post<{ id: number; result: Report }>(`${base}/check`, { url, keyword: keyword || null });
        setBusy(false);

        if (!ok) return setError(data.message ?? 'The check failed. Please try again.');

        setReport(data.result);
        setPast((h) => [{ id: data.id, url: data.result.final_url, keyword: data.result.keyword, score: data.result.score, grade: data.result.grade, at: 'just now' }, ...h].slice(0, 10));
    };

    const reopen = async (id: number) => {
        const res = await bridgeFetch(`${base}/checks/${id}`, { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
        if (res.ok) setReport((await res.json()).result);
    };

    return (
        <div className="space-y-4">
            <Glass className="p-5">
                <form onSubmit={run} className="grid gap-3 md:grid-cols-[1fr_240px_auto]">
                    <label className="block">
                        <span className="mb-1 block text-xs text-muted-foreground">Page URL</span>
                        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://your-site.com/page" required className={input} />
                    </label>
                    <label className="block">
                        <span className="mb-1 block text-xs text-muted-foreground">Main keyword (optional)</span>
                        <input value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="e.g. coffee roasting" maxLength={100} className={input} />
                    </label>
                    <button type="submit" disabled={busy} className="glass-thumb mt-auto inline-flex h-[38px] items-center justify-center gap-2 rounded-lg px-5 text-sm font-medium disabled:opacity-60">
                        {busy ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}
                        {busy ? 'Analyzing…' : 'Analyze'}
                    </button>
                </form>
                <p className="mt-3 text-xs text-muted-foreground">
                    We fetch the page like a search engine does and check meta tags, content, links, speed, structured data and AI-search readiness. Up to {dailyLimit} checks per day.
                </p>
                {error && <p role="alert" className="mt-3 text-sm" style={{ color: 'var(--bad)' }}>{error}</p>}
            </Glass>

            {report ? <ReportView report={report} /> : (
                <Panel icon={<Search className="size-4" />} title="Recent checks">
                    {past.length === 0 ? <Empty>Run your first check to see a full SEO report.</Empty> : (
                        <ul className="space-y-1.5">
                            {past.map((h) => (
                                <li key={h.id}>
                                    <button type="button" onClick={() => reopen(h.id)} className="glass-inset flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors hover:bg-foreground/10">
                                        <span className="min-w-0 flex-1 truncate">{h.url}{h.keyword && <span className="text-muted-foreground"> · {h.keyword}</span>}</span>
                                        <Chip>{h.grade} · {h.score}</Chip>
                                        <span className="w-20 text-right text-xs text-muted-foreground">{h.at}</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </Panel>
            )}
        </div>
    );
}

function ReportView({ report }: { report: Report }) {
    const [open, setOpen] = useState<string | null>(null);

    return (
        <div className="space-y-4">
            <div className="grid gap-4 lg:grid-cols-12">
                <Glass className="flex items-center gap-6 p-6 lg:col-span-4">
                    <ScoreRing score={report.score} />
                    <div className="min-w-0">
                        <p className="text-4xl font-semibold leading-none">{report.grade}</p>
                        <p className="mt-2 truncate text-xs text-muted-foreground">{report.final_url}</p>
                        <div className="mt-3 flex flex-wrap gap-1.5">
                            <Chip>{STATUS_ICON.pass}{report.summary.passed}</Chip>
                            <Chip>{STATUS_ICON.warn}{report.summary.warnings}</Chip>
                            <Chip>{STATUS_ICON.fail}{report.summary.failed}</Chip>
                        </div>
                    </div>
                </Glass>

                <Panel className="lg:col-span-8" icon={<Search className="size-4" />} title="Score by category">
                    <ul className="grid gap-2 sm:grid-cols-2">
                        {report.categories.map((c) => (
                            <li key={c.key} className="glass-inset rounded-xl p-3">
                                <div className="flex items-center justify-between text-sm"><span>{c.label}</span><span className="tabular-nums font-medium">{c.score ?? '—'}</span></div>
                                <div className="glass-track mt-2 h-1.5 overflow-hidden">
                                    <div className="h-full rounded-full" style={{ width: `${c.score ?? 0}%`, background: (c.score ?? 0) >= 80 ? 'var(--ok)' : (c.score ?? 0) >= 50 ? 'var(--warn)' : 'var(--bad)' }} />
                                </div>
                            </li>
                        ))}
                    </ul>
                </Panel>
            </div>

            {report.categories.map((c) => {
                const issues = c.checks.filter((k) => k.status === 'fail' || k.status === 'warn').length;

                return (
                    <Panel key={c.key} icon={<Search className="size-4" />} title={c.label} action={<span>{issues === 0 ? 'No issues' : `${issues} to improve`}</span>}>
                        <ul className="space-y-1.5">
                            {c.checks.map((k) => (
                                <li key={k.id} className="glass-inset rounded-xl">
                                    <button type="button" onClick={() => setOpen(open === `${c.key}.${k.id}` ? null : `${c.key}.${k.id}`)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm" aria-expanded={open === `${c.key}.${k.id}`}>
                                        {STATUS_ICON[k.status]}
                                        <span className="font-medium">{k.label}</span>
                                        <span className="min-w-0 flex-1 truncate text-muted-foreground">{k.detail}</span>
                                    </button>
                                    {open === `${c.key}.${k.id}` && (k.fix || k.detail) && (
                                        <div className="border-t border-foreground/5 px-3 py-2.5 text-sm text-muted-foreground">
                                            {k.detail && <p>{k.detail}</p>}
                                            {k.fix && <p className="mt-1 text-foreground"><span className="font-medium">How to fix: </span>{k.fix}</p>}
                                        </div>
                                    )}
                                </li>
                            ))}
                        </ul>
                    </Panel>
                );
            })}

            <div className="grid gap-4 lg:grid-cols-2">
                <Panel icon={<Search className="size-4" />} title="Top keywords on the page">
                    {report.keywords.length === 0 ? <Empty>Not enough repeated terms found.</Empty> : (
                        <div className="flex flex-wrap gap-1.5">
                            {report.keywords.map((k) => <Chip key={k.term}>{k.term}<span className="tabular-nums text-muted-foreground">{k.count} · {k.density}%</span></Chip>)}
                        </div>
                    )}
                </Panel>
                <Panel icon={<Search className="size-4" />} title="Heading outline">
                    {report.headings.length === 0 ? <Empty>No headings found.</Empty> : (
                        <ul className="space-y-1 text-sm">
                            {report.headings.map((h, i) => (
                                <li key={i} className="truncate" style={{ paddingLeft: (h.level - 1) * 16 }}><span className="mr-2 text-xs uppercase text-muted-foreground">h{h.level}</span>{h.text}</li>
                            ))}
                        </ul>
                    )}
                </Panel>
            </div>
        </div>
    );
}

/* ───────────── Analizador de contenido ───────────── */

function ContentTool({ base }: { base: string }) {
    const [text, setText] = useState('');
    const [keyword, setKeyword] = useState('');
    const [result, setResult] = useState<Analysis | null>(null);
    const [error, setError] = useState<string | null>(null);

    const run = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        const { ok, data } = await post<Analysis>(`${base}/analyze`, { text, keyword: keyword || null });
        ok ? setResult(data) : setError(data.message ?? 'Could not analyze the text.');
    };

    return (
        <div className="grid gap-4 lg:grid-cols-12">
            <Glass className="p-5 lg:col-span-7">
                <form onSubmit={run} className="space-y-3">
                    <label className="block">
                        <span className="mb-1 block text-xs text-muted-foreground">Paste your article or page copy</span>
                        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={14} required className={cn(input, 'resize-y')} placeholder="Write or paste your content…" />
                    </label>
                    <div className="flex flex-wrap items-end gap-3">
                        <label className="block flex-1">
                            <span className="mb-1 block text-xs text-muted-foreground">Target keyword (optional)</span>
                            <input value={keyword} onChange={(e) => setKeyword(e.target.value)} className={input} maxLength={100} />
                        </label>
                        <button type="submit" className="glass-thumb inline-flex h-[38px] items-center rounded-lg px-5 text-sm font-medium">Analyze text</button>
                    </div>
                    {error && <p role="alert" className="text-sm" style={{ color: 'var(--bad)' }}>{error}</p>}
                </form>
            </Glass>

            <Panel className="lg:col-span-5" icon={<Search className="size-4" />} title="Analysis">
                {!result ? <Empty>Words, reading time, readability and keyword density appear here.</Empty> : (
                    <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-2">
                            {[['Words', num(result.words)], ['Reading time', `${result.reading_time_min} min`], ['Sentences', num(result.sentences)], ['Words / sentence', String(result.avg_sentence_words)]].map(([k, v]) => (
                                <div key={k} className="glass-inset rounded-xl p-3"><p className="text-xs text-muted-foreground">{k}</p><p className="text-lg font-semibold tabular-nums">{v}</p></div>
                            ))}
                        </div>
                        {result.readability && <p className="text-sm"><span className="text-muted-foreground">Readability ({result.language === 'es' ? 'Fernández-Huerta' : 'Flesch'}): </span><span className="font-medium">{result.readability.label} ({result.readability.score})</span></p>}
                        {result.keyword && (
                            <p className="text-sm"><span className="text-muted-foreground">“{result.keyword.term}”: </span><span className="font-medium">{result.keyword.count}× · {result.keyword.density}%</span>{result.keyword.in_first_100 ? ' · in the first 100 words' : ' · not in the first 100 words'}</p>
                        )}
                        <div className="flex flex-wrap gap-1.5">{result.keywords.map((k) => <Chip key={k.term}>{k.term}<span className="tabular-nums text-muted-foreground">{k.count}</span></Chip>)}</div>
                    </div>
                )}
            </Panel>
        </div>
    );
}

/* ───────────── Generador de schema.org ───────────── */

type Field = { key: string; label: string; area?: boolean; type?: string };
const FIELDS: Record<string, Field[]> = {
    Article: [{ key: 'headline', label: 'Headline' }, { key: 'description', label: 'Description', area: true }, { key: 'author', label: 'Author' }, { key: 'datePublished', label: 'Published', type: 'date' }, { key: 'image', label: 'Image URLs (one per line)', area: true }, { key: 'publisher', label: 'Publisher' }, { key: 'url', label: 'Page URL' }],
    Product: [{ key: 'name', label: 'Name' }, { key: 'description', label: 'Description', area: true }, { key: 'sku', label: 'SKU' }, { key: 'brand', label: 'Brand' }, { key: 'price', label: 'Price' }, { key: 'currency', label: 'Currency (USD)' }, { key: 'image', label: 'Image URLs (one per line)', area: true }, { key: 'url', label: 'Product URL' }],
    FAQPage: [],
    Organization: [{ key: 'name', label: 'Name' }, { key: 'url', label: 'Website' }, { key: 'logo', label: 'Logo URL' }, { key: 'phone', label: 'Phone' }, { key: 'sameAs', label: 'Social profile URLs (one per line)', area: true }],
    LocalBusiness: [{ key: 'name', label: 'Name' }, { key: 'url', label: 'Website' }, { key: 'phone', label: 'Phone' }, { key: 'priceRange', label: 'Price range ($$)' }, { key: 'street', label: 'Street' }, { key: 'city', label: 'City' }, { key: 'region', label: 'Region' }, { key: 'postalCode', label: 'Postal code' }, { key: 'country', label: 'Country' }],
    BreadcrumbList: [],
    WebSite: [{ key: 'name', label: 'Name' }, { key: 'url', label: 'URL' }, { key: 'searchUrl', label: 'Search URL (…?q={search_term_string})' }],
};

function SchemaTool({ base, types }: { base: string; types: string[] }) {
    const [type, setType] = useState(types[0] ?? 'Article');
    const [data, setData] = useState<Record<string, unknown>>({});
    const [rows, setRows] = useState<Record<string, string>[]>([{}]);
    const [script, setScript] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);

    const repeater = type === 'FAQPage' ? { key: 'questions', a: 'question', b: 'answer', la: 'Question', lb: 'Answer' } : type === 'BreadcrumbList' ? { key: 'items', a: 'name', b: 'url', la: 'Name', lb: 'URL' } : null;

    const generate = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        const payload = repeater ? { [repeater.key]: rows } : data;
        const { ok, data: res } = await post<{ script: string }>(`${base}/schema`, { type, data: payload });
        ok ? setScript(res.script) : setError(res.message ?? 'Could not generate the schema.');
    };

    return (
        <div className="grid gap-4 lg:grid-cols-12">
            <Glass className="p-5 lg:col-span-6">
                <form onSubmit={generate} className="space-y-3">
                    <label className="block">
                        <span className="mb-1 block text-xs text-muted-foreground">Schema type</span>
                        <select value={type} onChange={(e) => { setType(e.target.value); setData({}); setRows([{}]); setScript(''); }} className={input}>
                            {types.map((t) => <option key={t} value={t}>{t}</option>)}
                        </select>
                    </label>

                    {FIELDS[type]?.map((f) => (
                        <label key={f.key} className="block">
                            <span className="mb-1 block text-xs text-muted-foreground">{f.label}</span>
                            {f.area
                                ? <textarea rows={3} value={String(data[f.key] ?? '')} onChange={(e) => setData({ ...data, [f.key]: e.target.value })} className={cn(input, 'resize-y')} />
                                : <input type={f.type ?? 'text'} value={String(data[f.key] ?? '')} onChange={(e) => setData({ ...data, [f.key]: e.target.value })} className={input} />}
                        </label>
                    ))}

                    {repeater && (
                        <div className="space-y-2">
                            {rows.map((r, i) => (
                                <div key={i} className="glass-inset grid gap-2 rounded-xl p-3">
                                    <input aria-label={repeater.la} placeholder={repeater.la} value={r[repeater.a] ?? ''} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, [repeater.a]: e.target.value } : x)))} className={input} />
                                    <input aria-label={repeater.lb} placeholder={repeater.lb} value={r[repeater.b] ?? ''} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, [repeater.b]: e.target.value } : x)))} className={input} />
                                </div>
                            ))}
                            <button type="button" onClick={() => setRows([...rows, {}])} className="text-sm underline-offset-2 hover:underline">+ Add another</button>
                        </div>
                    )}

                    <button type="submit" className="glass-thumb inline-flex h-[38px] items-center rounded-lg px-5 text-sm font-medium">Generate JSON-LD</button>
                    {error && <p role="alert" className="text-sm" style={{ color: 'var(--bad)' }}>{error}</p>}
                </form>
            </Glass>

            <Panel
                className="lg:col-span-6"
                icon={<Search className="size-4" />}
                title="Result"
                action={script ? (
                    <button type="button" onClick={() => { navigator.clipboard.writeText(script); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="inline-flex items-center gap-1.5 text-xs">
                        <Copy className="size-3.5" />{copied ? 'Copied' : 'Copy'}
                    </button>
                ) : undefined}
            >
                {script ? <pre className="glass-inset max-h-[560px] select-all overflow-auto rounded-xl p-4 font-mono text-xs leading-relaxed">{script}</pre> : <Empty>Fill in the form and paste the generated script in your page’s &lt;head&gt;.</Empty>}
            </Panel>
        </div>
    );
}

/* ───────────── Google Search Console ───────────── */

const GSC_MESSAGE: Record<string, { ok: boolean; text: string }> = {
    connected: { ok: true, text: 'Google account connected. Now choose your site.' },
    denied: { ok: false, text: 'Google did not grant access. Try again and accept the read-only permission.' },
    failed: { ok: false, text: 'We could not complete the connection with Google. Please try again.' },
    unconfigured: { ok: false, text: 'Google Search Console is not configured on this server yet. Ask your administrator.' },
};

function SearchConsoleTab({ base, configured, initial }: { base: string; configured: boolean; initial: SearchConsoleReport | null }) {
    const [report, setReport] = useState(initial);
    const [sites, setSites] = useState<{ siteUrl: string; permissionLevel: string }[] | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const notice = GSC_MESSAGE[new URLSearchParams(window.location.search).get('gsc') ?? ''];
    const connected = report !== null;

    const loadSites = async () => {
        setBusy(true);
        setError(null);
        const res = await bridgeFetch(`${base}/google/sites`, { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
        const data = await res.json().catch(() => ({}));
        setBusy(false);
        res.ok ? setSites(data.sites) : setError(data.message ?? 'Could not load your sites.');
    };

    const act = async (path: string, body: unknown = {}) => {
        setBusy(true);
        setError(null);
        const { ok, data } = await post<{ report?: SearchConsoleReport; ok?: boolean }>(`${base}/google/${path}`, body);
        setBusy(false);

        if (!ok) return setError(data.message ?? 'Something went wrong.');
        if (path === 'disconnect') { setReport(null); setSites(null); } else if (data.report) { setReport(data.report); setSites(null); }
    };

    if (!configured && !connected) {
        return <Panel icon={<Search className="size-4" />} title="Google Search Console"><Empty>Search Console is not configured on this server. Set GOOGLE_SEARCH_CONSOLE_CLIENT_ID and GOOGLE_SEARCH_CONSOLE_CLIENT_SECRET to enable it.</Empty></Panel>;
    }

    return (
        <div className="space-y-4">
            {notice && <p role="status" className="glass-inset rounded-xl px-4 py-3 text-sm" style={{ color: notice.ok ? 'var(--ok)' : 'var(--bad)' }}>{notice.text}</p>}
            {error && <p role="alert" className="glass-inset rounded-xl px-4 py-3 text-sm" style={{ color: 'var(--bad)' }}>{error}</p>}

            {!connected && (
                <Panel icon={<Search className="size-4" />} title="Connect Google Search Console">
                    <div className="grid gap-4 lg:grid-cols-2">
                        <div className="space-y-2 text-sm text-muted-foreground">
                            <p className="text-base font-medium text-foreground">See how you really rank on Google.</p>
                            <p>Get your real search queries, clicks, impressions, click-through rate and average position, straight from Google.</p>
                            <p>We only ask for <span className="text-foreground">read-only</span> access and never change anything in your Google account. You can disconnect at any time.</p>
                        </div>
                        <div className="flex items-center lg:justify-end">
                            <a href={`${base}/google/connect`} className="glass-thumb inline-flex h-10 items-center rounded-lg px-6 text-sm font-medium">Connect with Google</a>
                        </div>
                    </div>
                </Panel>
            )}

            {connected && (
                <Glass className="flex flex-wrap items-center gap-3 p-4 text-sm">
                    <span className="min-w-0 flex-1 truncate">
                        <span className="text-muted-foreground">Connected as </span>{report?.email ?? 'your Google account'}
                        <span className="text-muted-foreground"> · site </span>{report?.site ?? 'not chosen yet'}
                    </span>
                    <button type="button" onClick={loadSites} disabled={busy} className="glass-inset rounded-lg px-3 py-1.5 text-xs disabled:opacity-60">Change site</button>
                    {report?.site && <button type="button" onClick={() => act('sync')} disabled={busy} className="glass-inset rounded-lg px-3 py-1.5 text-xs disabled:opacity-60">{busy ? 'Syncing…' : 'Sync now'}</button>}
                    <button type="button" onClick={() => act('disconnect')} disabled={busy} className="glass-inset rounded-lg px-3 py-1.5 text-xs disabled:opacity-60" style={{ color: 'var(--bad)' }}>Disconnect</button>
                </Glass>
            )}

            {connected && !report?.site && sites === null && (
                <Panel icon={<Search className="size-4" />} title="Choose your site">
                    <button type="button" onClick={loadSites} disabled={busy} className="glass-thumb inline-flex h-10 items-center rounded-lg px-6 text-sm font-medium disabled:opacity-60">{busy ? 'Loading…' : 'Load my Search Console sites'}</button>
                </Panel>
            )}

            {sites !== null && (
                <Panel icon={<Search className="size-4" />} title="Choose your site">
                    {sites.length === 0 ? <Empty>No verified sites found in this Google account.</Empty> : (
                        <ul className="space-y-1.5">
                            {sites.map((s) => (
                                <li key={s.siteUrl}>
                                    <button type="button" disabled={busy} onClick={() => act('site', { site_url: s.siteUrl })} className="glass-inset flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors hover:bg-foreground/10 disabled:opacity-60">
                                        <span className="min-w-0 flex-1 truncate">{s.siteUrl}</span>
                                        <Chip>{s.permissionLevel.replace('site', '')}</Chip>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </Panel>
            )}

            {report?.site && <SearchConsolePanel report={report} />}
        </div>
    );
}
