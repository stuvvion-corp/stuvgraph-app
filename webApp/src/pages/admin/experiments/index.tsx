import { Head, Link, router } from '@inertiajs/react';
import { FlaskConical, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { StatusBadge, type Tone } from '@/components/admin/cells';
import { ConfirmDelete } from '@/components/admin/confirm-delete';
import { EntryLink } from '@/components/admin/entry-link';
import { EntryPicker, type Collection } from '@/components/admin/entry-picker';
import { EmptyState, LoadError, Loading } from '@/components/admin/load-state';
import { ResourceHeader } from '@/components/admin/resource-header';
import { WysiwygField } from '@/components/pages/fields/wysiwyg-field';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { useAction, useResource } from '@/hooks/use-resource';
import { useTeamSlug } from '@/hooks/use-team-slug';
import http from '@/lib/api';
import { api } from '@/platform/api';
import type { Experiment, FieldType, Goal, Variant } from '@/platform/types';
import { LANG_LABELS } from '@/types/helpers';

type Props = { id: string | null; collections: Collection[]; locales: string[]; defaultLocale: string };
type TextField = { name: string; label: string; type: FieldType; localized: boolean };
type Source = { fields: TextField[]; values: Record<string, Record<string, any>> };
const STATUS: Record<Experiment['status'], { label: string; tone: Tone }> = { DRAFT: { label: 'Not started', tone: 'gray' }, RUNNING: { label: 'Running', tone: 'green' }, STOPPED: { label: 'Finished', tone: 'blue' } };
const percent = (n: number, digits = 1) => `${(n * 100).toFixed(digits)}%`;
const MAX_VARIANTS = 5;
const ORIGINAL: Variant = { key: 'original', name: 'Original', weight: 50, values: {} };
/** Clave libre: es lo que queda guardado en el navegador de cada visitante. */
const nextKey = (variants: Variant[]) => { let n = 1; while (variants.some((v) => v.key === `variant-${n}`)) n++; return `variant-${n}`; };

export default function Experiments({ id, ...props }: Props) {
    return id === 'new' ? <Editor {...props} /> : id ? <Detail key={id} id={id} {...props} /> : <List collections={props.collections} />;
}

function List({ collections }: { collections: Collection[] }) {
    const team = useTeamSlug();
    const { data, error, reload } = useResource<Experiment[]>('api/v1/experiments');
    return (
        <div className="space-y-6 p-6">
            <Head title="A/B tests" />
            <ResourceHeader title="A/B tests" description="Show different versions of a page to your visitors and keep the one that works best." icon={FlaskConical}
                onCreate={collections.length ? () => router.visit(`/${team}/experiments/new`) : undefined} createLabel="New test" />
            {error ? <LoadError message={error} onRetry={reload} /> : !data ? <Loading /> : data.length === 0 ? (
                <EmptyState title="No tests yet">Try another title or text on something you have already published, and measure which one brings more people to your goal.</EmptyState>
            ) : (
                <ul className="divide-y rounded-lg border">
                    {data.map((x) => (
                        <li key={x.id}>
                            <Link href={`/${team}/experiments/${x.id}`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-muted">
                                <span className="min-w-0"><span className="block truncate font-medium">{x.name}</span><span className="block text-sm text-muted-foreground">{x.entry?.title ?? 'Deleted content'} · {x.variants.length} versions</span></span>
                                <StatusBadge value={STATUS[x.status].label} tone={STATUS[x.status].tone} />
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

/** Crear una prueba, o cambiarla mientras no ha empezado. */
function Editor({ collections, locales, defaultLocale, experiment, onSaved }: Omit<Props, 'id'> & { experiment?: Experiment; onSaved?: () => void }) {
    const team = useTeamSlug();
    const { busy, run } = useAction();
    const [entry, setEntry] = useState<{ id: string; type: string; title: string } | null>(experiment?.entry ? { id: experiment.entry.id, type: experiment.entry.contentType, title: experiment.entry.title ?? 'Untitled' } : null);
    const [source, setSource] = useState<Source | null>(null);
    const [failed, setFailed] = useState<string | null>(null);
    const [name, setName] = useState(experiment?.name ?? '');
    const [variants, setVariants] = useState<Variant[]>(experiment?.variants ?? [ORIGINAL, { key: 'variant-1', name: 'Version B', weight: 50, values: {} }]);
    const [goal, setGoal] = useState<Goal>(experiment?.goal ?? { type: 'PATH', value: '' });
    const [locale, setLocale] = useState(defaultLocale);

    useEffect(() => {
        if (!entry) return;
        let current = true;
        setSource(null); setFailed(null);
        http.get<Source>(`/${team}/experiment-fields/${entry.type}/${entry.id}`).then((r) => current && setSource(r.data)).catch((e) => current && setFailed(e instanceof Error ? e.message : 'The content could not be loaded.'));
        return () => { current = false; };
    }, [team, entry]);

    const set = (i: number, patch: Partial<Variant>) => setVariants((prev) => prev.map((v, n) => (n === i ? { ...v, ...patch } : v)));
    const setValue = (i: number, l: string, field: string, value: string | undefined) => setVariants((prev) => prev.map((v, n) => {
        if (n !== i) return v;
        const own = { ...(v.values[l] ?? {}) };
        if (value === undefined) delete own[field]; else own[field] = value;
        const values = { ...v.values, [l]: own };
        if (!Object.keys(own).length) delete values[l];
        return { ...v, values };
    }));
    const changed = variants.slice(1).every((v) => Object.keys(v.values).length > 0);
    const save = () => run(async () => {
        const body = { entryId: entry!.id, name, variants, goal };
        if (experiment) { await api.put(`api/v1/experiments/${experiment.id}`, body); onSaved?.(); } else {
            const r = await api.post<{ data: Experiment }>('api/v1/experiments', body);
            router.visit(`/${team}/experiments/${r.data.id}`);
        }
    }, 'Test saved.');

    if (!entry) return (
        <div className="space-y-6 p-6">
            <Head title="New A/B test" />
            <ResourceHeader title="New A/B test" description="Choose the published content you want to test." icon={FlaskConical} />
            <div className="max-w-2xl"><EntryPicker collections={collections} action="Choose" filter={(e) => e.status === 'PUBLISHED'} onPick={(e, type) => { setEntry({ id: e.id, type, title: e.title }); if (!name) setName(`Test: ${e.title}`.slice(0, 120)); }} /></div>
        </div>
    );

    return (
        <div className={experiment ? 'space-y-6' : 'space-y-6 p-6'}>
            {!experiment && <><Head title="New A/B test" /><ResourceHeader title="New A/B test" description={`Testing “${entry.title}”`} icon={FlaskConical} /></>}
            <div className="grid max-w-3xl gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="test-name">Name</Label><Input id="test-name" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></div>
                <div className="space-y-1.5">
                    <Label htmlFor="goal-type">It works when a visitor</Label>
                    <Select value={goal.type} onValueChange={(v) => setGoal({ type: v as Goal['type'], value: '' })}>
                        <SelectTrigger id="goal-type" className="w-full"><SelectValue /></SelectTrigger>
                        <SelectContent position="popper"><SelectItem value="PATH">Reaches a page</SelectItem><SelectItem value="EVENT">Does something my site reports</SelectItem></SelectContent>
                    </Select>
                </div>
                <div className="space-y-1.5">
                    <Label htmlFor="goal-value">{goal.type === 'PATH' ? 'Page path' : 'Event name'}</Label>
                    <Input id="goal-value" value={goal.value} placeholder={goal.type === 'PATH' ? '/thanks' : 'purchase'} onChange={(e) => setGoal({ ...goal, value: e.target.value })} />
                </div>
            </div>

            {failed && <p role="alert" className="text-sm">{failed}</p>}
            {!source && !failed && <Loading>Loading the content…</Loading>}
            {source && (
                <>
                    {locales.length > 1 && (
                        <Select value={locale} onValueChange={setLocale}>
                            <SelectTrigger aria-label="Language of the changes" className="w-44"><SelectValue /></SelectTrigger>
                            <SelectContent position="popper">{locales.map((l) => <SelectItem key={l} value={l}>{LANG_LABELS[l] ?? l.toUpperCase()}</SelectItem>)}</SelectContent>
                        </Select>
                    )}
                    <div className="space-y-4">
                        {variants.map((v, i) => (
                            <section key={v.key} className="max-w-3xl space-y-4 rounded-lg border p-4">
                                <div className="flex flex-wrap items-end gap-3">
                                    <div className="min-w-40 flex-1 space-y-1.5"><Label htmlFor={`name-${v.key}`}>{i === 0 ? 'Original' : 'Version'}</Label><Input id={`name-${v.key}`} maxLength={60} value={v.name} onChange={(e) => set(i, { name: e.target.value })} /></div>
                                    <div className="w-28 space-y-1.5"><Label htmlFor={`weight-${v.key}`}>Traffic share</Label><Input id={`weight-${v.key}`} type="number" min={1} max={100} value={v.weight} onChange={(e) => set(i, { weight: Number(e.target.value) })} /></div>
                                    {i > 1 && <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${v.name}`} onClick={() => setVariants(variants.filter((_, n) => n !== i))}><Trash2 className="size-4" /></Button>}
                                </div>
                                {i === 0 ? <p className="text-sm text-muted-foreground">What is published now. It does not change.</p>
                                    : <Changes id={v.key} fields={source.fields.filter((f) => f.localized || locale === defaultLocale)} original={source.values[locale] ?? {}} values={v.values[locale] ?? {}} onChange={(f, value) => setValue(i, locale, f, value)} />}
                            </section>
                        ))}
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Button type="button" variant="outline" disabled={variants.length >= MAX_VARIANTS} onClick={() => setVariants([...variants, { key: nextKey(variants), name: `Version ${String.fromCharCode(65 + variants.length)}`, weight: 50, values: {} }])}><Plus className="size-4" /> Add version</Button>
                        <Button type="button" onClick={save} disabled={busy || !name.trim() || !goal.value.trim() || !changed}>{busy ? 'Saving…' : 'Save test'}</Button>
                    </div>
                    {!changed && <p className="text-sm text-muted-foreground">Change at least one field in each version.</p>}
                </>
            )}
        </div>
    );
}

function Changes({ id, fields, original, values, onChange }: { id: string; fields: TextField[]; original: Record<string, any>; values: Record<string, any>; onChange: (field: string, value: string | undefined) => void }) {
    const used = fields.filter((f) => f.name in values);
    const free = fields.filter((f) => !(f.name in values));
    return (
        <div className="space-y-4">
            {used.map((f) => (
                <div key={f.name} className="space-y-1.5">
                    <div className="flex items-center justify-between"><Label htmlFor={`${id}-${f.name}`}>{f.label}</Label><button type="button" className="text-xs text-muted-foreground hover:underline" onClick={() => onChange(f.name, undefined)}>Same as the original</button></div>
                    {f.type === 'RICH_TEXT' ? <WysiwygField value={String(values[f.name] ?? '')} onChange={(html: string) => onChange(f.name, html)} />
                        : <Textarea id={`${id}-${f.name}`} rows={f.type === 'MARKDOWN' ? 8 : 2} value={String(values[f.name] ?? '')} onChange={(e) => onChange(f.name, e.target.value)} />}
                </div>
            ))}
            {free.length > 0 && (
                <Select value="" onValueChange={(name) => onChange(name, String(original[name] ?? ''))}>
                    <SelectTrigger aria-label="Change a field" className="w-52"><SelectValue placeholder="Change a field" /></SelectTrigger>
                    <SelectContent position="popper">{free.map((f) => <SelectItem key={f.name} value={f.name}>{f.label}</SelectItem>)}</SelectContent>
                </Select>
            )}
        </div>
    );
}

function Detail({ id, ...props }: Omit<Props, 'id'> & { id: string }) {
    const team = useTeamSlug();
    const { data: x, setData, error, reload } = useResource<Experiment>(`api/v1/experiments/${id}`);
    const { busy, run } = useAction();
    const [dialog, setDialog] = useState<'stop' | 'delete' | null>(null);
    const [winner, setWinner] = useState('');
    if (error) return <div className="p-6"><LoadError message={error} onRetry={reload} /></div>;
    if (!x) return <Loading />;

    const base = `api/v1/experiments/${id}`;
    const nameOf = (key: string) => x.variants.find((v) => v.key === key)?.name ?? key;
    const change = (call: () => Promise<{ data: Experiment }>, done: string) => run(async () => setData((await call()).data), done);

    return (
        <div className="space-y-6 p-6">
            <Head title={x.name} />
            <Link href={`/${team}/experiments`} className="text-sm text-muted-foreground hover:underline">← All tests</Link>
            <ResourceHeader title={x.name} icon={FlaskConical} actions={
                <>
                    <StatusBadge value={STATUS[x.status].label} tone={STATUS[x.status].tone} />
                    {x.status === 'DRAFT' && <Button disabled={busy} onClick={() => change(() => api.post(`${base}/start`), 'The test is running.')}>Start test</Button>}
                    {x.status === 'RUNNING' && <Button variant="outline" disabled={busy} onClick={() => { setWinner(x.leader ?? x.variants[0].key); setDialog('stop'); }}>Finish test</Button>}
                    <Button variant="ghost" size="icon" aria-label="Delete test" onClick={() => setDialog('delete')}><Trash2 className="size-4" /></Button>
                </>
            } />
            <p className="text-sm">
                {x.entry ? <EntryLink team={team} entry={x.entry} /> : 'This content was deleted.'}
                <span className="text-muted-foreground"> · Goal: {x.goal.type === 'PATH' ? `reaches ${x.goal.value}` : `event “${x.goal.value}”`}</span>
            </p>

            {x.status === 'DRAFT' ? <Editor key={JSON.stringify(x.variants)} {...props} experiment={x} onSaved={reload} /> : (
                <>
                    <p className="rounded-lg border p-3 text-sm">
                        {x.winner ? <>Finished. <strong>{nameOf(x.winner)}</strong> was kept{x.winner !== x.variants[0].key && ' and its changes are in the editor, waiting to be published'}.</>
                            : x.leader ? <><strong>{nameOf(x.leader)}</strong> is ahead with at least 95% confidence.</>
                                : x.status === 'RUNNING' ? 'Too early to tell. Each version needs at least 100 visitors and a clear difference.' : 'Finished without a clear winner.'}
                    </p>
                    <div className="overflow-x-auto rounded-lg border">
                        <Table>
                            <TableHeader><TableRow><TableHead>Version</TableHead><TableHead className="text-right">Visitors</TableHead><TableHead className="text-right">Reached the goal</TableHead><TableHead className="text-right">Rate</TableHead><TableHead className="text-right">Against the original</TableHead><TableHead className="text-right">Confidence</TableHead></TableRow></TableHeader>
                            <TableBody>
                                {x.results.map((r) => (
                                    <TableRow key={r.key} className="tabular-nums">
                                        <TableCell className="font-medium">{nameOf(r.key)}{r.key === x.leader && <span className="ml-2 text-xs text-muted-foreground">Ahead</span>}</TableCell>
                                        <TableCell className="text-right">{r.exposures.toLocaleString()}</TableCell>
                                        <TableCell className="text-right">{r.conversions.toLocaleString()}</TableCell>
                                        <TableCell className="text-right">{percent(r.rate)}</TableCell>
                                        <TableCell className="text-right">{r.uplift === null ? '—' : `${r.uplift > 0 ? '+' : ''}${percent(r.uplift)}`}</TableCell>
                                        <TableCell className="text-right">{r.confidence === null ? '—' : percent(r.confidence, 0)}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                </>
            )}
            {x.status !== 'STOPPED' && (
                <p className="max-w-3xl text-sm text-muted-foreground">
                    Your site shows the versions and counts the visits. It needs the content type to be public (Settings › API), and the Observability script on every page. The API guide has the code for this.
                </p>
            )}

            <Dialog open={dialog === 'stop'} onOpenChange={(o) => setDialog(o ? 'stop' : null)}>
                <DialogContent>
                    <DialogHeader><DialogTitle>Finish this test</DialogTitle><DialogDescription>Everyone sees the original again. If you keep another version, its changes go into the editor for you to publish.</DialogDescription></DialogHeader>
                    <div className="space-y-1.5">
                        <Label htmlFor="winner">Version to keep</Label>
                        <Select value={winner} onValueChange={setWinner}>
                            <SelectTrigger id="winner" className="w-full"><SelectValue /></SelectTrigger>
                            <SelectContent position="popper">{x.variants.map((v) => <SelectItem key={v.key} value={v.key}>{v.name}</SelectItem>)}</SelectContent>
                        </Select>
                    </div>
                    <DialogFooter><Button disabled={busy} onClick={async () => { if (await change(() => api.post(`${base}/stop`, { winner }), 'Test finished.')) setDialog(null); }}>Finish test</Button></DialogFooter>
                </DialogContent>
            </Dialog>
            <ConfirmDelete open={dialog === 'delete'} title="Delete this test?" description="Its results are deleted too. Your content does not change." onCancel={() => setDialog(null)}
                onConfirm={() => run(async () => { await api.del(base); router.visit(`/${team}/experiments`); }, 'Test deleted.')} />
        </div>
    );
}

Experiments.layout = { breadcrumbs: [{ title: 'A/B tests', href: '#' }] };
