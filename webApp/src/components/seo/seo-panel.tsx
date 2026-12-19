import { Bot, CircleCheck, Globe, Search, ShieldAlert, Sparkles } from 'lucide-react';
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