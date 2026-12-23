import { Head, Link, router } from '@inertiajs/react';
import { Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { StatusBadge, type Tone } from '@/components/admin/cells';
import { ConfirmDelete } from '@/components/admin/confirm-delete';
import type { Collection } from '@/components/admin/entry-picker';
import { EmptyState, LoadError, Loading } from '@/components/admin/load-state';
import { ResourceHeader } from '@/components/admin/resource-header';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useAction, useResource } from '@/hooks/use-resource';
import { useTeamSlug } from '@/hooks/use-team-slug';
import { plainText } from '@/lib/ai';
import { diffWords } from '@/lib/text-diff';
import { api } from '@/platform/api';
import type { AiJob, AiJobEntry } from '@/platform/types';
import { LANG_LABELS } from '@/types/helpers';

type Props = { id: string | null; collections: Collection[]; locales: string[]; defaultLocale: string };
const POLL_MS = 4_000;
const language = (l: string) => LANG_LABELS[l] ?? l.toUpperCase();
const ITEM: Record<AiJobEntry['status'], { label: string; tone: Tone }> = {
    PENDING: { label: 'Waiting', tone: 'gray' }, READY: { label: 'To review', tone: 'amber' }, APPLIED: { label: 'Applied', tone: 'green' },
    DISCARDED: { label: 'Discarded', tone: 'gray' }, FAILED: { label: 'Failed', tone: 'red' },
};
const jobTitle = (j: AiJob, collections: Collection[]) => {
    const type = collections.find((c) => c.apiId === j.contentType)?.name ?? j.contentType;
    return j.kind === 'TRANSLATE' ? `${type}: translate to ${language(j.locale)}` : `${type}: titles and descriptions for search (${language(j.locale)})`;
};

export default function AiJobs({ id, ...props }: Props) {
    return id ? <Detail key={id} id={id} collections={props.collections} /> : <List {...props} />;
}

function List({ collections, locales, defaultLocale }: Omit<Props, 'id'>) {
    const team = useTeamSlug();
    const { data, error, reload } = useResource<AiJob[]>('api/v1/ai/jobs');
    const { busy, run } = useAction();
    const targets = locales.filter((l) => l !== defaultLocale);
    const [kind, setKind] = useState<AiJob['kind']>(targets.length ? 'TRANSLATE' : 'SEO');
    const [type, setType] = useState(collections.find((c) => c.apiId === 'page')?.apiId ?? collections[0]?.apiId ?? '');
    const [locale, setLocale] = useState(targets[0] ?? defaultLocale);
    const [onlyMissing, setOnlyMissing] = useState(true);
    const options = kind === 'TRANSLATE' ? targets : [defaultLocale];
    const target = options.includes(locale) ? locale : options[0];

    const start = () => run(async () => {
        const r = await api.post<{ data: AiJob }>('api/v1/ai/jobs', { kind, contentType: type, locale: target, onlyMissing });
        router.visit(`/${team}/ai-jobs/${r.data.id}`);
    });

    return (
        <div className="space-y-6 p-6">
            <Head title="Bulk AI" />
            <ResourceHeader title="Bulk AI" description="Translate a whole content type, or fill in its titles and descriptions for search. You review everything before it is saved." icon={Sparkles} />
            <section className="grid gap-4 rounded-lg border p-4 sm:grid-cols-2 lg:grid-cols-4">
                <Choice id="job-kind" label="What to do" value={kind} onChange={(v) => setKind(v as AiJob['kind'])}
                    options={[...(targets.length ? [{ value: 'TRANSLATE', label: 'Translate' }] : []), { value: 'SEO', label: 'Titles and descriptions for search' }]} />
                <Choice id="job-type" label="Content" value={type} onChange={setType} options={collections.map((c) => ({ value: c.apiId, label: c.name }))} />
                {target && <Choice id="job-locale" label={kind === 'TRANSLATE' ? `From ${language(defaultLocale)} to` : 'Language'} value={target} onChange={setLocale} options={options.map((l) => ({ value: l, label: language(l) }))} />}
                <div className="flex items-end"><Button className="w-full" onClick={start} disabled={busy || !type || !target}>{busy ? 'Starting…' : 'Start'}</Button></div>
                <label className="flex items-center gap-2 text-sm sm:col-span-2 lg:col-span-4">
                    <Checkbox checked={onlyMissing} onCheckedChange={(v) => setOnlyMissing(v === true)} />
                    Only where it is missing. Turn it off to redo everything.
                </label>
            </section>

            {error ? <LoadError message={error} onRetry={reload} /> : !data ? <Loading /> : data.length === 0 ? <EmptyState title="Nothing here yet">Start a job above. Up to 200 entries at a time.</EmptyState> : (
                <ul className="divide-y rounded-lg border">
                    {data.map((j) => (
                        <li key={j.id}>
                            <Link href={`/${team}/ai-jobs/${j.id}`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-muted">
                                <span>
                                    <span className="block font-medium">{jobTitle(j, collections)}</span>
                                    <span className="block text-sm text-muted-foreground">{new Date(j.createdAt).toLocaleString()} · {j.total} {j.total === 1 ? 'entry' : 'entries'}</span>
                                </span>
                                <StatusBadge value={j.paused ? 'Paused' : j.running ? 'Working' : j.ready ? `${j.ready} to review` : 'Finished'} tone={j.paused ? 'amber' : j.running ? 'blue' : j.ready ? 'amber' : 'green'} />
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

function Detail({ id, collections }: { id: string; collections: Collection[] }) {
    const team = useTeamSlug();
    const { data: job, error, reload } = useResource<AiJob>(`api/v1/ai/jobs/${id}`);
    const { busy, run } = useAction();
    const [skipped, setSkipped] = useState<Set<string>>(new Set());
    const [pending, setPending] = useState(true);
    const [deleting, setDeleting] = useState(false);
    const running = !!job?.running;

    useEffect(() => {
        if (!running) return;
        const timer = setInterval(reload, POLL_MS);
        return () => clearInterval(timer);
    }, [running, reload]);

    const ready = useMemo(() => (job?.entries ?? []).filter((e) => e.status === 'READY'), [job]);
    const chosen = ready.filter((e) => !skipped.has(e.id));

    if (error && !job) return <div className="p-6"><LoadError message={error} onRetry={reload} /></div>;
    if (!job) return <Loading />;

    const base = `api/v1/ai/jobs/${id}`;
    const act = (path: string, body: unknown, done: string) => run(async () => { await api.post(`${base}/${path}`, body); await reload(); }, done);
    const finished = job.total - job.pending;
    const toggle = (entryId: string) => setSkipped((prev) => { const next = new Set(prev); if (!next.delete(entryId)) next.add(entryId); return next; });

    return (
        <div className="space-y-6 p-6">
            <Head title="Bulk AI" />
            <Link href={`/${team}/ai-jobs`} className="text-sm text-muted-foreground hover:underline">← All jobs</Link>
            <ResourceHeader title={jobTitle(job, collections)} icon={Sparkles} actions={
                <>
                    {job.failed > 0 && <Button variant="outline" disabled={busy} onClick={() => act('retry', {}, 'Trying again.')}>Retry {job.failed} failed</Button>}
                    <Button variant="ghost" size="icon" aria-label="Delete job" onClick={() => setDeleting(true)}><Trash2 className="size-4" /></Button>
                </>
            } />

            {job.total === 0 && <EmptyState title="There was nothing to do">Every entry already has this content.</EmptyState>}
            {job.pending > 0 && (
                <div className="space-y-2" role="status">
                    <Progress value={(finished / job.total) * 100} aria-label="Progress" />
                    <p className="text-sm text-muted-foreground">{finished} of {job.total} done. You can leave this page; it keeps working.</p>
                </div>
            )}
            {job.paused && <p role="alert" className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">Paused: {job.paused}</p>}

            {ready.length > 0 && (
                <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-background p-3">
                    <label className="flex items-center gap-2 text-sm">
                        <Switch checked={pending} onCheckedChange={setPending} />
                        Keep changes to published content unpublished until I publish them
                    </label>
                    <div className="flex gap-2">
                        <Button variant="outline" disabled={busy || !chosen.length} onClick={() => act('discard', { entryIds: chosen.map((e) => e.id) }, 'Discarded.')}>Discard {chosen.length}</Button>
                        <Button disabled={busy || !chosen.length} onClick={() => act('apply', { entryIds: chosen.map((e) => e.id), pending }, 'Applied.')}>Apply {chosen.length}</Button>
                    </div>
                </div>
            )}

            <ul className="space-y-3">
                {(job.entries ?? []).map((e) => (
                    <li key={e.id} className="rounded-lg border">
                        <div className="flex items-center gap-3 px-4 py-3">
                            {e.status === 'READY' && <Checkbox checked={!skipped.has(e.id)} onCheckedChange={() => toggle(e.id)} aria-label={`Include ${e.title ?? 'entry'}`} />}
                            <p className="min-w-0 flex-1 truncate font-medium">{e.title ?? 'Untitled'}</p>
                            <StatusBadge value={ITEM[e.status].label} tone={ITEM[e.status].tone} />
                        </div>
                        {e.error && <p className="border-t px-4 py-2 text-sm text-destructive">{e.error}</p>}
                        {e.status === 'READY' && e.changes.length > 0 && (
                            <div className="space-y-3 border-t p-4">
                                {e.changes.map((c) => <Change key={c.path} {...c} />)}
                            </div>
                        )}
                    </li>
                ))}
            </ul>
            <ConfirmDelete open={deleting} title="Delete this job?" description="Proposals you have not applied are lost. Applied ones stay in your content." onCancel={() => setDeleting(false)}
                onConfirm={() => run(async () => { await api.del(base); router.visit(`/${team}/ai-jobs`); }, 'Job deleted.')} />
        </div>
    );
}

const fieldLabel = (path: string) => ({ title: 'Title', content: 'Content', 'seo.title': 'Search title', 'seo.description': 'Search description' } as Record<string, string>)[path] ?? path.replace(/[./]/g, ' · ');

function Change({ path, before, after }: AiJobEntry['changes'][number]) {
    return (
        <div>
            <p className="mb-1 text-xs font-semibold text-muted-foreground">{fieldLabel(path)}</p>
            <p className="max-h-60 overflow-y-auto text-sm break-words whitespace-pre-wrap">
                {before ? diffWords(plainText(before), plainText(after)).map((p, i) => p.kind === 'same' ? <span key={i}>{p.text}</span>
                    : p.kind === 'added' ? <ins key={i} className="bg-emerald-100 no-underline dark:bg-emerald-900/50">{p.text}</ins>
                        : <del key={i} className="bg-red-100 dark:bg-red-900/50">{p.text}</del>) : plainText(after)}
            </p>
        </div>
    );
}

function Choice({ id, label, value, onChange, options }: { id: string; label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
    return (
        <div className="space-y-1.5">
            <Label htmlFor={id}>{label}</Label>
            <Select value={value} onValueChange={onChange}>
                <SelectTrigger id={id} className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent position="popper">{options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
            </Select>
        </div>
    );
}

AiJobs.layout = { breadcrumbs: [{ title: 'Bulk AI', href: '#' }] };
