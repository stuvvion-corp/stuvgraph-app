import { Bot, CircleCheck, Gauge, Globe, Search, ShieldAlert, Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import { Chip, Empty, Legend, Panel, StackedArea, num, toneFor } from '@/components/glass';
import { cn } from '@/lib/utils';

export interface SeoReport {
    has_data: boolean;
    score: number | null;
    pages: number;
    issues: { code: string; label: string; severity: string; count: number }[];
    worst_pages: { path: string; title: string | null; score: number; issues: number }[];
    visits: number;
    sources: { source: string; hits: number }[];
    engines: { name: string; hits: number }[];
    bots: { name: string; kind: string; hits: number }[];
    top_pages: { path: string; hits: number }[];
    series: { t: string; visits: number; bots: number }[];
    vitals: { metrics: VitalMetric[]; passed: boolean | null };
    search_console?: SearchConsoleReport | null;
}

export interface SearchConsoleReport {
    email: string | null;
    site: string | null;
    synced_at: string | null;
    error: string | null;
    totals: { clicks: number; impressions: number; ctr: number; position: number };
    series: { t: string; clicks: number; impressions: number }[];
    queries: { key: string; clicks: number; impressions: number; ctr: number; position: number }[];
    pages: { key: string; clicks: number; impressions: number; ctr: number; position: number }[];
}

export interface VitalMetric {
    metric: 'lcp' | 'inp' | 'cls' | 'fcp' | 'ttfb';
    p75: number | null;
    rating: 'good' | 'needs-improvement' | 'poor' | 'unknown';
    samples: number;
    good: number;
    poor: number;
}

const SEVERITY: Record<string, string> = {
    critical: 'var(--bad)',
    warning: 'var(--warn)',
    notice: 'oklch(0.7 0.02 260)',
};

const SOURCE_LABEL: Record<string, string> = {
    search: 'Search engines',
    ai: 'AI assistants',
    social: 'Social',
    referral: 'Other sites',
    direct: 'Direct',
};

const toneColor = (score: number) => ({ ok: 'var(--ok)', warn: 'var(--warn)', bad: 'var(--bad)' })[toneFor(100 - score)];

export function ScoreRing({ score, size = 132 }: { score: number | null; size?: number }) {
    const r = 42;
    const c = 2 * Math.PI * r;
    const value = score ?? 0;
    const color = score === null ? 'oklch(0.7 0.02 260)' : toneColor(value);

    return (
        <div className="relative shrink-0" style={{ width: size, height: size }}>
            <svg viewBox="0 0 100 100" className="absolute inset-0 size-full -rotate-90" aria-hidden>
                <circle cx="50" cy="50" r={r} fill="none" stroke="currentColor" strokeOpacity=".1" strokeWidth="8" />
                <circle
                    cx="50"
                    cy="50"
                    r={r}
                    fill="none"
                    stroke={color}
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={`${(value / 100) * c} ${c}`}
                    style={{ transition: 'stroke-dasharray .7s ease' }}
                />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-center">
                <span className="text-3xl font-semibold tabular-nums leading-none">{score ?? '—'}</span>
                <span className="text-xs leading-none text-muted-foreground">SEO score</span>
            </div>
        </div>
    );
}

export function IssuesList({ issues }: { issues: SeoReport['issues'] }) {
    if (issues.length === 0) {
        return (
            <Empty icon={<CircleCheck className="size-5" style={{ color: 'var(--ok)' }} />}>
                No SEO issues found on the pages reported so far.
            </Empty>
        );
    }

    return (
        <ul className="space-y-1.5">
            {issues.map((i) => (
                <li key={i.code} className="glass-inset flex items-center gap-3 rounded-xl px-3 py-2.5">
                    <span className="size-2 shrink-0 rounded-full" style={{ background: SEVERITY[i.severity] ?? SEVERITY.notice }} />
                    <span className="min-w-0 flex-1 truncate text-sm">{i.label}</span>
                    <Chip>
                        {num(i.count)} {i.count === 1 ? 'page' : 'pages'}
                    </Chip>
                </li>
            ))}
        </ul>
    );
}

export function VisibilityChart({ seo, height = 220 }: { seo: SeoReport; height?: number }) {
    return (
        <StackedArea
            height={height}
            labels={seo.series.map((d) => d.t)}
            series={[
                { name: 'Visits', color: 'var(--ok)', values: seo.series.map((d) => d.visits) },
                { name: 'Crawlers', color: 'oklch(0.75 0.15 280)', values: seo.series.map((d) => d.bots) },
            ]}
        />
    );
}

function RankedList({ rows, empty, right }: { rows: { key: string; label: ReactNode; hits: number }[]; empty: string; right?: (hits: number) => ReactNode }) {
    if (rows.length === 0) return <Empty>{empty}</Empty>;
    const max = Math.max(...rows.map((r) => r.hits), 1);

    return (
        <ul className="space-y-1.5">
            {rows.map((r) => (
                <li key={r.key} className="glass-inset relative overflow-hidden rounded-xl px-3 py-2.5">
                    <span aria-hidden className="absolute inset-y-0 left-0 bg-foreground/[0.06]" style={{ width: `${(r.hits / max) * 100}%` }} />
                    <div className="relative flex items-center gap-3 text-sm">
                        <span className="min-w-0 flex-1 truncate">{r.label}</span>
                        <span className="tabular-nums text-muted-foreground">{right ? right(r.hits) : num(r.hits)}</span>
                    </div>
                </li>
            ))}
        </ul>
    );
}

const SNIPPET = [
    '// middleware.ts (Next.js) — en Nuxt usa un server middleware equivalente',
    'export function middleware(req: NextRequest, event: NextFetchEvent) {',
    '  event.waitUntil(fetch(`${process.env.CMS_URL}/api/v1/seo/collect`, {',
    "    method: 'POST',",
    "    headers: { Authorization: `Bearer ${process.env.CMS_KEY}`, 'Content-Type': 'application/json' },",
    '    body: JSON.stringify({ events: [{',
    '      path: req.nextUrl.pathname,',
    "      referrer: req.headers.get('referer'),",
    "      user_agent: req.headers.get('user-agent'),",
    '      // page: { title, description, canonical, lang, h1_count, og_image } ← activa la auditoría SEO',
    '      // vitals: { lcp, inp, cls, fcp, ttfb } ← medidos con la librería web-vitals y reenviados por tu servidor',
    '    }] }),',
    '  }));',
    '}',
].join('\n');

function SetupGuide() {
    return (
        <Panel icon={<Search className="size-4" />} title="Search visibility">
            <div className="grid gap-4 lg:grid-cols-2">
                <div className="space-y-3 text-sm text-muted-foreground">
                    <p className="text-base font-medium text-foreground">Connect your frontend to see how your site performs in search.</p>
                    <p>
                        Because your site runs on your own frontend, send a small event per page view to your CMS. You get visits by source (search, AI
                        assistants, social), which crawlers visit you (Googlebot, GPTBot, ClaudeBot…) and an SEO audit of what you really render.
                    </p>
                    <p>
                        Use your existing API key. These events <span className="text-foreground">do not count</span> against your monthly API quota.
                    </p>
                </div>
                <pre className="glass-inset select-all overflow-x-auto rounded-xl p-4 font-mono text-xs leading-relaxed">{SNIPPET}</pre>
            </div>
        </Panel>
    );
}

/** Sección completa de visibilidad para el dashboard de un equipo. */
export function SeoOverview({ seo }: { seo: SeoReport }) {
    if (!seo.has_data) return <SetupGuide />;

    return (
        <div className="space-y-4">
            <VitalsPanel vitals={seo.vitals} />

            {seo.search_console?.site && <SearchConsolePanel report={seo.search_console} compact />}

            <div className="grid gap-4 lg:grid-cols-12">
                <Panel
                    className="lg:col-span-8"
                    icon={<Search className="size-4" />}
                    title="Search visibility"
                    action={<Legend items={[{ label: 'Visits', color: 'var(--ok)' }, { label: 'Crawlers', color: 'oklch(0.75 0.15 280)' }]} />}
                >
                    <p className="mb-3 text-3xl font-semibold tracking-tight tabular-nums">
                        {num(seo.visits)} <span className="text-base font-normal text-muted-foreground">visits</span>
                    </p>
                    <VisibilityChart seo={seo} />
                    <div className="mt-4 flex flex-wrap gap-1.5">
                        {seo.sources.map((s) => (
                            <Chip key={s.source}>
                                {SOURCE_LABEL[s.source] ?? s.source}
                                <span className="tabular-nums text-muted-foreground">{num(s.hits)}</span>
                            </Chip>
                        ))}
                    </div>
                </Panel>

                <Panel className="lg:col-span-4" icon={<ShieldAlert className="size-4" />} title="SEO health">
                    <div className="mb-4 flex items-center gap-4">
                        <ScoreRing score={seo.score} />
                        <p className="text-sm text-muted-foreground">
                            Average across <span className="text-foreground tabular-nums">{num(seo.pages)}</span> pages audited from what your frontend renders.
                        </p>
                    </div>
                    <IssuesList issues={seo.issues} />
                </Panel>
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
                <Panel icon={<Bot className="size-4" />} title="Crawlers">
                    <RankedList
                        empty="No crawler visits reported in this period."
                        rows={seo.bots.map((b) => ({
                            key: b.name,
                            hits: b.hits,
                            label: (
                                <span className="inline-flex items-center gap-2">
                                    {b.name}
                                    {b.kind === 'ai' && (
                                        <Chip>
                                            <Sparkles className="size-3" />
                                            AI
                                        </Chip>
                                    )}
                                </span>
                            ),
                        }))}
                    />
                </Panel>

                <Panel icon={<Globe className="size-4" />} title="Top pages">
                    <RankedList empty="No visits reported in this period." rows={seo.top_pages.map((p) => ({ key: p.path, hits: p.hits, label: <span className="font-mono text-xs">{p.path}</span> }))} />
                </Panel>

                <Panel icon={<ShieldAlert className="size-4" />} title="Pages to fix">
                    {seo.worst_pages.length === 0 ? (
                        <Empty icon={<CircleCheck className="size-5" style={{ color: 'var(--ok)' }} />}>Every audited page is in good shape.</Empty>
                    ) : (
                        <ul className="space-y-1.5">
                            {seo.worst_pages.map((p) => (
                                <li key={p.path} className="glass-inset flex items-center gap-3 rounded-xl px-3 py-2.5">
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate font-mono text-xs">{p.path}</p>
                                        <p className="text-xs text-muted-foreground">{p.issues} {p.issues === 1 ? 'issue' : 'issues'}</p>
                                    </div>
                                    <ScorePill score={p.score} />
                                </li>
                            ))}
                        </ul>
                    )}
                </Panel>
            </div>
        </div>
    );
}

export function ScorePill({ score, className }: { score: number | null; className?: string }) {
    if (score === null) return <span className={cn('text-xs text-muted-foreground', className)}>No data</span>;
    const color = toneColor(score);

    return (
        <span
            className={cn('glass-inset inline-flex min-w-10 items-center justify-center rounded-md px-2 py-0.5 text-xs font-medium tabular-nums', className)}
            style={{ color, boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${color} 35%, transparent)` }}
        >
            {score}
        </span>
    );
}

const VITAL_LABEL: Record<VitalMetric['metric'], { name: string; hint: string }> = {
    lcp: { name: 'Largest Contentful Paint', hint: 'How fast the main content shows up' },
    inp: { name: 'Interaction to Next Paint', hint: 'How quickly the page reacts to clicks' },
    cls: { name: 'Cumulative Layout Shift', hint: 'How much the layout jumps around' },
    fcp: { name: 'First Contentful Paint', hint: 'When the first content appears' },
    ttfb: { name: 'Time to First Byte', hint: 'How fast your server answers' },
};

const RATING_COLOR: Record<VitalMetric['rating'], string> = {
    good: 'var(--ok)',
    'needs-improvement': 'var(--warn)',
    poor: 'var(--bad)',
    unknown: 'oklch(0.7 0.02 260)',
};

const formatVital = (metric: VitalMetric['metric'], value: number | null) => {
    if (value === null) return '—';
    if (metric === 'cls') return value.toFixed(3);

    return value >= 1000 ? `${(value / 1000).toFixed(1)} s` : `${Math.round(value)} ms`;
};

/** Barra tipo PageSpeed: verde / naranja / rojo con un marcador en el percentil 75. */
function VitalBar({ m }: { m: VitalMetric }) {
    const max = m.poor * 1.5;
    const pos = m.p75 === null ? null : Math.min(100, (m.p75 / max) * 100);

    return (
        <div className="relative mt-3 h-1.5" aria-hidden>
            <div className="flex h-full overflow-hidden rounded-full">
                <span style={{ width: `${(m.good / max) * 100}%`, background: 'var(--ok)', opacity: 0.55 }} />
                <span style={{ width: `${((m.poor - m.good) / max) * 100}%`, background: 'var(--warn)', opacity: 0.55 }} />
                <span className="flex-1" style={{ background: 'var(--bad)', opacity: 0.55 }} />
            </div>
            {pos !== null && (
                <span
                    className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background"
                    style={{ left: `${pos}%`, background: RATING_COLOR[m.rating], boxShadow: `0 0 8px ${RATING_COLOR[m.rating]}` }}
                />
            )}
        </div>
    );
}

/** Core Web Vitals reales (percentil 75), medidos por nuestro propio sistema. */
export function VitalsPanel({ vitals }: { vitals: SeoReport['vitals'] }) {
    const hasData = vitals.metrics.some((m) => m.samples > 0);
    const verdict =
        vitals.passed === null
            ? { text: 'Not enough data yet', color: RATING_COLOR.unknown }
            : vitals.passed
              ? { text: 'Core Web Vitals passed', color: RATING_COLOR.good }
              : { text: 'Core Web Vitals need work', color: RATING_COLOR.poor };

    return (
        <Panel
            icon={<Gauge className="size-4" />}
            title="Performance"
            action={
                <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full" style={{ background: verdict.color }} />
                    {verdict.text}
                </span>
            }
        >
            {!hasData ? (
                <Empty icon={<Gauge className="size-5" />}>
                    Send <span className="font-mono text-xs">vitals</span> with your events to measure real-user LCP, INP, CLS, FCP and TTFB.
                </Empty>
            ) : (
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                    {vitals.metrics.map((m) => (
                        <div key={m.metric} className="glass-inset rounded-xl p-4">
                            <p className="text-xs text-muted-foreground">
                                <span className="font-medium uppercase text-foreground">{m.metric}</span> · {VITAL_LABEL[m.metric].name}
                            </p>
                            <p className="mt-2 text-2xl font-semibold tabular-nums leading-none" style={{ color: RATING_COLOR[m.rating] }}>
                                {formatVital(m.metric, m.p75)}
                            </p>
                            <VitalBar m={m} />
                            <p className="mt-2 text-xs text-muted-foreground">{VITAL_LABEL[m.metric].hint}</p>
                            <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">{num(m.samples)} samples · p75</p>
                        </div>
                    ))}
                </div>
            )}
        </Panel>
    );
}

/** Posición media con color: top 3 verde, top 10 ámbar, resto neutro. */
export function PositionPill({ position }: { position: number }) {
    const color = position <= 3 ? 'var(--ok)' : position <= 10 ? 'var(--warn)' : 'oklch(0.7 0.02 260)';

    return (
        <span className="glass-inset inline-flex min-w-10 justify-center rounded-md px-2 py-0.5 text-xs font-medium tabular-nums" style={{ color }}>
            {position.toFixed(1)}
        </span>
    );
}

/** Datos reales de Google Search Console: clics, impresiones, CTR y posición. */
export function SearchConsolePanel({ report, compact = false }: { report: SearchConsoleReport; compact?: boolean }) {
    const rows = compact ? report.queries.slice(0, 8) : report.queries;

    return (
        <Panel
            icon={<Search className="size-4" />}
            title="Google searches"
            action={<span>{report.site} · last 28 days{report.synced_at ? ` · synced ${report.synced_at}` : ''}</span>}
        >
            <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
                {[
                    ['Clicks', num(report.totals.clicks)],
                    ['Impressions', num(report.totals.impressions)],
                    ['Average CTR', `${report.totals.ctr}%`],
                    ['Average position', report.totals.position.toFixed(1)],
                ].map(([k, v]) => (
                    <div key={k} className="glass-inset rounded-xl p-3">
                        <p className="text-xs text-muted-foreground">{k}</p>
                        <p className="text-xl font-semibold tabular-nums">{v}</p>
                    </div>
                ))}
            </div>

            {report.series.length > 1 && (
                <div className="mb-4">
                    <StackedArea
                        height={160}
                        labels={report.series.map((d) => d.t)}
                        series={[{ name: 'Clicks', color: 'var(--ok)', values: report.series.map((d) => d.clicks) }]}
                    />
                </div>
            )}

            {report.error && <p role="alert" className="mb-3 text-sm" style={{ color: 'var(--bad)' }}>Last sync failed: {report.error}</p>}

            {rows.length === 0 ? (
                <Empty>Google has not returned search data for this site yet. It usually takes a couple of days.</Empty>
            ) : (
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[520px] text-left text-sm">
                        <thead className="text-xs text-muted-foreground">
                            <tr>
                                <th className="px-3 pb-2 font-normal">Search query</th>
                                <th className="px-3 pb-2 text-right font-normal">Clicks</th>
                                <th className="px-3 pb-2 text-right font-normal">Impressions</th>
                                <th className="px-3 pb-2 text-right font-normal">CTR</th>
                                <th className="px-3 pb-2 text-right font-normal">Position</th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((q) => (
                                <tr key={q.key} className="border-t border-foreground/5">
                                    <td className="max-w-[320px] truncate px-3 py-2">{q.key}</td>
                                    <td className="px-3 py-2 text-right tabular-nums">{num(q.clicks)}</td>
                                    <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">{num(q.impressions)}</td>
                                    <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">{q.ctr}%</td>
                                    <td className="px-3 py-2 text-right"><PositionPill position={q.position} /></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </Panel>
    );
}
