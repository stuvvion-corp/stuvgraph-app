import { Link, router } from '@inertiajs/react';
import { ArrowUpRight, Building2, ChevronLeft, ChevronRight, Gauge, LifeBuoy, ScrollText, Search, Server, UserPlus, Wallet } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { IssuesList, ScorePill, ScoreRing, VisibilityChart, VitalsPanel } from '@/components/dashboard/seo-panel';
import type { SeoReport } from '@/components/dashboard/seo-panel';
import {
    Chip,
    Empty,
    Legend,
    Meter,
    Panel,
    SegmentBar,
    StackedArea,
    Stat,
    compact,
    money,
    num,
    toGb,
} from '@/components/glass';

export interface TeamRow {
    id: number;
    name: string;
    slug: string;
    plan: string;
    status: string;
    owner: { name: string; email: string } | null;
    members: number;
    created_at: string | null;
    last_active: string | null;
    api_used: number;
    api_limit: number | null;
    seo_score: number | null;
}

export interface PlatformProps {
    scope: 'platform';
    period: string;
    filters: { q: string };
    totals: { teams: number; paying: number; active: number; new: number; churned: number; mrr: number };
    api: { used: number; series: { t: string; v: number }[] };
    storage: { used: number };
    plans: { name: string; count: number }[];
    webhooks: { ok: number; failed: number };
    queue: { pending: number; failed: number; oldest_s: number };
    signups: TeamRow[];
    audit: { id: number; action: string; admin: string; team: string | null; detail: string | null; method: string | null; at: string | null }[];
    seo: SeoReport & { teams_reporting: number; worst_teams: { id: number; name: string; slug: string; score: number; pages: number }[] };
    teams?: { data: TeamRow[]; current_page: number; last_page: number; total: number };
}

const PLAN_COLORS = ['oklch(0.72 0.19 295)', 'oklch(0.78 0.16 65)', 'oklch(0.72 0.17 200)', 'oklch(0.72 0.2 340)', 'oklch(0.7 0.02 260)'];

const STATUS: Record<string, { label: string; color: string }> = {
    active: { label: 'Active', color: 'var(--ok)' },
    trialing: { label: 'Trial', color: 'oklch(0.75 0.15 250)' },
    past_due: { label: 'Past due', color: 'var(--warn)' },
    unpaid: { label: 'Unpaid', color: 'var(--bad)' },
    canceled: { label: 'Canceled', color: 'var(--bad)' },
    free: { label: 'Free', color: 'oklch(0.7 0.02 260)' },
};

const AUDIT_LABEL: Record<string, string> = { 'support.enter': 'Entered', 'support.action': 'Changed', 'support.exit': 'Left' };

/** Acceso de emergencia: el super admin entra al panel completo del equipo. */
const openTeam = (slug: string) => `/${slug}/dashboard`;

export function AdminView({ period, filters, totals, api, storage, plans, webhooks, queue, signups, audit, seo, teams }: PlatformProps) {
    const deliveries = webhooks.ok + webhooks.failed;
    const rate = deliveries ? (webhooks.ok / deliveries) * 100 : null;
    const queueColor = queue.failed > 0 ? 'var(--bad)' : queue.oldest_s > 300 ? 'var(--warn)' : 'var(--ok)';

    return (
        <div className="space-y-4">
            <div className="grid gap-4 lg:grid-cols-12">
                <Panel
                    className="lg:col-span-8"
                    icon={<Gauge className="size-4" />}
                    title="API requests across all teams"
                    action={<Legend items={[{ label: 'Requests', color: PLAN_COLORS[0] }]} />}
                >
                    <p className="mb-4 text-5xl font-semibold tracking-tight tabular-nums">{compact(api.used)}</p>
                    <StackedArea
                        height={240}
                        labels={api.series.map((d) => d.t)}
                        series={[{ name: 'Requests', color: PLAN_COLORS[0], values: api.series.map((d) => d.v) }]}
                        format={compact}
                    />
                </Panel>

                <div className="grid gap-4 lg:col-span-4">
                    <Stat label="Monthly recurring revenue" value={money(totals.mrr)} hint={`${num(totals.paying)} paying teams · ${num(totals.churned)} churned in this period`} />

                    <Panel icon={<Wallet className="size-4" />} title="Plans">
                        {plans.length === 0 ? (
                            <Empty>No teams on a plan yet.</Empty>
                        ) : (
                            <>
                                <SegmentBar parts={plans.map((p, i) => ({ label: p.name, value: p.count, color: PLAN_COLORS[i % PLAN_COLORS.length] }))} />
                                <ul className="mt-4 space-y-2">
                                    {plans.map((p, i) => (
                                        <li key={p.name} className="flex items-center gap-2 text-sm">
                                            <span className="size-2 rounded-full" style={{ background: PLAN_COLORS[i % PLAN_COLORS.length] }} />
                                            <span>{p.name}</span>
                                            <span className="ml-auto tabular-nums text-muted-foreground">{num(p.count)}</span>
                                        </li>
                                    ))}
                                </ul>
                            </>
                        )}
                    </Panel>
                </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <Stat label="Teams" value={num(totals.teams)} hint="Registered on the platform" />
                <Stat label="Active teams" value={num(totals.active)} hint={`Used the API in this period · ${totals.teams ? Math.round((totals.active / totals.teams) * 100) : 0}% of all teams`} />
                <Stat label="New teams" value={`+${num(totals.new)}`} hint="Created in this period" />
                <Stat label="Media storage" value={`${toGb(storage.used)} GB`} hint="Across all teams" />
            </div>

            {/* Posicionamiento de todos los sitios */}
            <div className="grid gap-4 lg:grid-cols-12">
                <Panel
                    className="lg:col-span-8"
                    icon={<Search className="size-4" />}
                    title="Search visibility across teams"
                    action={<Legend items={[{ label: 'Visits', color: 'var(--ok)' }, { label: 'Crawlers', color: 'oklch(0.75 0.15 280)' }]} />}
                >
                    {seo.has_data ? (
                        <>
                            <p className="mb-3 text-3xl font-semibold tracking-tight tabular-nums">
                                {num(seo.visits ?? 0)} <span className="text-base font-normal text-muted-foreground">visits reported</span>
                            </p>
                            <VisibilityChart seo={seo} />
                        </>
                    ) : (
                        <Empty>No team has connected its frontend yet. Events arrive at /api/v1/seo/collect.</Empty>
                    )}
                </Panel>

                <Panel className="lg:col-span-4" icon={<Building2 className="size-4" />} title="Weakest sites">
                    <div className="mb-4 flex items-center gap-4">
                        <ScoreRing score={seo.score} size={110} />
                        <p className="text-sm text-muted-foreground">
                            <span className="text-foreground tabular-nums">{num(seo.teams_reporting)}</span> of {num(totals.teams)} teams report SEO data.
                        </p>
                    </div>
                    {seo.worst_teams.length === 0 ? (
                        <Empty>No audited pages yet.</Empty>
                    ) : (
                        <ul className="space-y-1.5">
                            {seo.worst_teams.map((t) => (
                                <li key={t.id} className="glass-inset flex items-center gap-3 rounded-xl px-3 py-2.5">
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-medium">{t.name}</p>
                                        <p className="text-xs text-muted-foreground">{num(t.pages)} pages</p>
                                    </div>
                                    <ScorePill score={t.score} />
                                </li>
                            ))}
                        </ul>
                    )}
                </Panel>
            </div>

            {seo.issues.length > 0 && (
                <Panel icon={<Search className="size-4" />} title="Most common SEO issues on the platform">
                    <IssuesList issues={seo.issues} />
                </Panel>
            )}

            <VitalsPanel vitals={seo.vitals} />

            <TeamsDirectory teams={teams} period={period} query={filters.q} />

            <Panel icon={<ScrollText className="size-4" />} title="Support access log">
                {audit.length === 0 ? (
                    <Empty>No one has entered a team in support mode yet.</Empty>
                ) : (
                    <ul className="space-y-1.5">
                        {audit.map((a) => (
                            <li key={a.id} className="glass-inset flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm">
                                <Chip>{AUDIT_LABEL[a.action] ?? a.action}</Chip>
                                <span className="min-w-0 flex-1 truncate">
                                    <span className="font-medium">{a.admin}</span>
                                    {a.team && <span className="text-muted-foreground"> · {a.team}</span>}
                                    {a.method && <span className="font-mono text-xs text-muted-foreground"> · {a.method} /{a.detail}</span>}
                                </span>
                                <span className="text-xs text-muted-foreground">{a.at}</span>
                            </li>
                        ))}
                    </ul>
                )}
            </Panel>

            <div className="grid gap-4 lg:grid-cols-12">
                <Panel className="lg:col-span-5" icon={<Server className="size-4" />} title="System health">
                    <ul className="space-y-1.5 text-sm">
                        <HealthRow label="Queued jobs" value={num(queue.pending)} />
                        <HealthRow label="Failed jobs" value={num(queue.failed)} color={queue.failed > 0 ? 'var(--bad)' : undefined} />
                        <HealthRow label="Oldest waiting job" value={`${num(queue.oldest_s)} s`} color={queueColor} />
                        <HealthRow label="Webhook success" value={rate === null ? '—' : `${rate.toFixed(1)}%`} color={rate !== null && rate < 95 ? 'var(--warn)' : undefined} />
                    </ul>
                </Panel>

                <Panel className="lg:col-span-7" icon={<UserPlus className="size-4" />} title="Latest sign-ups">
                    {signups.length === 0 ? (
                        <Empty>No teams yet.</Empty>
                    ) : (
                        <ul className="space-y-1.5">
                            {signups.map((s) => (
                                <li key={s.id} className="glass-inset flex items-center gap-3 rounded-xl px-3 py-2.5">
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-medium">{s.name}</p>
                                        <p className="truncate text-xs text-muted-foreground">{s.owner?.email ?? 'No owner'}</p>
                                    </div>
                                    <Chip>{s.plan}</Chip>
                                    <span className="w-24 text-right text-xs text-muted-foreground">{s.created_at}</span>
                                </li>
                            ))}
                        </ul>
                    )}
                </Panel>
            </div>
        </div>
    );
}

function TeamsDirectory({ teams, period, query }: { teams?: PlatformProps['teams']; period: string; query: string }) {
    const [q, setQ] = useState(query);
    const first = useRef(true);

    const visit = (page: number, search: string) =>
        router.get(window.location.pathname, { period, q: search || undefined, page }, { only: ['teams', 'filters'], preserveState: true, preserveScroll: true, replace: true });

    // Búsqueda con debounce; se omite la primera ejecución (los datos ya vienen cargados).
    useEffect(() => {
        if (first.current) {
            first.current = false;
            return;
        }
        const id = setTimeout(() => visit(1, q), 300);
        return () => clearTimeout(id);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [q]);

    return (
        <Panel
            icon={<LifeBuoy className="size-4" />}
            title="All teams"
            action={
                <label className="glass-pill flex items-center gap-2 rounded-lg px-3 py-1.5">
                    <Search className="size-3.5" />
                    <input
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        placeholder="Search name or slug"
                        aria-label="Search teams"
                        className="w-44 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
                    />
                </label>
            }
        >
            {!teams || teams.data.length === 0 ? (
                <Empty icon={<Building2 className="size-5" />}>{q ? 'No team matches your search.' : 'No teams yet.'}</Empty>
            ) : (
                <>
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[960px] text-left text-sm">
                            <thead className="text-xs text-muted-foreground">
                                <tr>
                                    <th className="px-3 pb-2 font-normal">Team</th>
                                    <th className="px-3 pb-2 font-normal">Owner</th>
                                    <th className="px-3 pb-2 font-normal">Plan</th>
                                    <th className="w-52 px-3 pb-2 font-normal">API this month</th>
                                    <th className="px-3 pb-2 text-center font-normal">SEO</th>
                                    <th className="px-3 pb-2 font-normal">Last API use</th>
                                    <th className="px-3 pb-2 text-right font-normal">Support</th>
                                </tr>
                            </thead>
                            <tbody>
                                {teams.data.map((t) => {
                                    const status = STATUS[t.status] ?? STATUS.free;

                                    return (
                                        <tr key={t.id} className="border-t border-foreground/5 align-top">
                                            <td className="px-3 py-3">
                                                <p className="font-medium">{t.name}</p>
                                                <p className="text-xs text-muted-foreground">
                                                    {t.slug} · {t.members} {t.members === 1 ? 'member' : 'members'} · joined {t.created_at}
                                                </p>
                                            </td>
                                            <td className="px-3 py-3">
                                                <p>{t.owner?.name ?? '—'}</p>
                                                <p className="text-xs text-muted-foreground">{t.owner?.email}</p>
                                            </td>
                                            <td className="px-3 py-3">
                                                <p>{t.plan}</p>
                                                <span className="mt-1 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                                                    <span className="size-1.5 rounded-full" style={{ background: status.color }} />
                                                    {status.label}
                                                </span>
                                            </td>
                                            <td className="px-3 py-3">
                                                <p className="mb-1.5 tabular-nums">{num(t.api_used)}</p>
                                                <Meter used={t.api_used} limit={t.api_limit} format={compact} />
                                            </td>
                                            <td className="px-3 py-3 text-center">
                                                <ScorePill score={t.seo_score} />
                                            </td>
                                            <td className="px-3 py-3 text-muted-foreground">{t.last_active ?? 'Never'}</td>
                                            <td className="px-3 py-3 text-right">
                                                <Link
                                                    href={openTeam(t.slug)}
                                                    className="glass-inset inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs transition-colors hover:bg-foreground/10"
                                                >
                                                    Open team
                                                    <ArrowUpRight className="size-3" />
                                                </Link>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    <div className="mt-3 flex items-center justify-between px-1 text-xs text-muted-foreground">
                        <span className="tabular-nums">
                            {num(teams.total)} teams · page {teams.current_page} of {teams.last_page}
                        </span>
                        <div className="flex gap-1.5">
                            <PageButton label="Previous page" disabled={teams.current_page <= 1} onClick={() => visit(teams.current_page - 1, q)}>
                                <ChevronLeft className="size-4" />
                            </PageButton>
                            <PageButton label="Next page" disabled={teams.current_page >= teams.last_page} onClick={() => visit(teams.current_page + 1, q)}>
                                <ChevronRight className="size-4" />
                            </PageButton>
                        </div>
                    </div>
                </>
            )}
        </Panel>
    );
}

function PageButton({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
    return (
        <button
            type="button"
            aria-label={label}
            disabled={disabled}
            onClick={onClick}
            className="glass-inset grid size-8 place-items-center rounded-lg transition-colors hover:bg-foreground/10 disabled:pointer-events-none disabled:opacity-40"
        >
            {children}
        </button>
    );
}

function HealthRow({ label, value, color }: { label: string; value: string; color?: string }) {
    return (
        <li className="glass-inset flex items-center gap-3 rounded-xl px-3 py-2.5">
            <span className="size-2 rounded-full" style={{ background: color ?? 'var(--ok)', boxShadow: `0 0 8px ${color ?? 'var(--ok)'}` }} />
            <span className="text-muted-foreground">{label}</span>
            <span className="ml-auto font-medium tabular-nums">{value}</span>
        </li>
    );
}