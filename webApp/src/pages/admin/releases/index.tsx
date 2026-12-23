import { Head, Link, router } from '@inertiajs/react';
import { CalendarClock, Package, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { StatusBadge, type Tone } from '@/components/admin/cells';
import { ConfirmDelete } from '@/components/admin/confirm-delete';
import { DateTimeField } from '@/components/admin/date-time-field';
import { EntryLink } from '@/components/admin/entry-link';
import { EntryPicker, entryStatusLabel, type Collection } from '@/components/admin/entry-picker';
import { EmptyState, LoadError, Loading } from '@/components/admin/load-state';
import { ResourceHeader } from '@/components/admin/resource-header';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { useAction, useResource } from '@/hooks/use-resource';
import { useTeamSlug } from '@/hooks/use-team-slug';
import { api } from '@/platform/api';
import type { Release, ReleaseEntry, ReleaseStatus } from '@/platform/types';

const STATUS: Record<ReleaseStatus, { label: string; tone: Tone }> = {
    OPEN: { label: 'Open', tone: 'gray' }, SCHEDULED: { label: 'Scheduled', tone: 'blue' }, PUBLISHED: { label: 'Published', tone: 'green' }, FAILED: { label: 'Not published', tone: 'red' },
};
const when = (iso: string) => new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
const count = (n: number) => `${n} ${n === 1 ? 'entry' : 'entries'}`;

export default function Releases({ id, collections }: { id: string | null; collections: Collection[] }) {
    return id ? <Detail key={id} id={id} collections={collections} /> : <List />;
}

function List() {
    const team = useTeamSlug();
    const { data, error, reload } = useResource<Release[]>('api/v1/releases');
    const { busy, run } = useAction();
    const [creating, setCreating] = useState(false);
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');

    const create = (e: React.FormEvent) => {
        e.preventDefault();
        run(async () => {
            const r = await api.post<{ data: Release }>('api/v1/releases', { name, description: description || null });
            router.visit(`/${team}/releases/${r.data.id}`);
        });
    };

    return (
        <div className="space-y-6 p-6">
            <Head title="Releases" />
            <ResourceHeader title="Releases" description="Publish several pieces of content at the same moment." icon={Package} onCreate={() => setCreating(true)} createLabel="New release" />
            {error ? <LoadError message={error} onRetry={reload} /> : !data ? <Loading /> : data.length === 0 ? (
                <EmptyState title="No releases yet">Group the pages and posts of a launch and publish them together, now or on a date.</EmptyState>
            ) : (
                <ul className="divide-y rounded-lg border">
                    {data.map((r) => (
                        <li key={r.id}>
                            <Link href={`/${team}/releases/${r.id}`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-muted">
                                <span className="min-w-0">
                                    <span className="block truncate font-medium">{r.name}</span>
                                    <span className="block text-sm text-muted-foreground">
                                        {count(r.entryCount)}
                                        {r.status === 'SCHEDULED' && r.publishAt ? ` · goes live ${when(r.publishAt)}` : r.publishedAt ? ` · published ${when(r.publishedAt)}` : ''}
                                    </span>
                                </span>
                                <StatusBadge value={STATUS[r.status].label} tone={STATUS[r.status].tone} />
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
            <Dialog open={creating} onOpenChange={setCreating}>
                <DialogContent>
                    <form onSubmit={create} className="space-y-4">
                        <DialogHeader>
                            <DialogTitle>New release</DialogTitle>
                            <DialogDescription>You choose its content in the next step.</DialogDescription>
                        </DialogHeader>
                        <div className="space-y-1.5"><Label htmlFor="release-name">Name</Label><Input id="release-name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="Spring campaign" /></div>
                        <div className="space-y-1.5"><Label htmlFor="release-description">Notes (optional)</Label><Textarea id="release-description" rows={3} maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} /></div>
                        <DialogFooter><Button type="submit" disabled={busy || !name.trim()}>Create release</Button></DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}

function Detail({ id, collections }: { id: string; collections: Collection[] }) {
    const team = useTeamSlug();
    const { data: release, setData, error, reload } = useResource<Release>(`api/v1/releases/${id}`);
    const { busy, run } = useAction();
    const [dialog, setDialog] = useState<'add' | 'schedule' | 'delete' | 'publish' | null>(null);
    const [at, setAt] = useState<string | null>(null);

    if (error) return <div className="p-6"><LoadError message={error} onRetry={reload} /></div>;
    if (!release) return <Loading />;

    const base = `api/v1/releases/${id}`;
    const entries = release.entries ?? [];
    const problems = entries.filter((e) => e.problem).length;
    const editable = release.status === 'OPEN' || release.status === 'FAILED';
    const change = (call: () => Promise<{ data: Release }>, done?: string) => run(async () => setData((await call()).data), done);
    const setAction = (e: ReleaseEntry, action: string) => change(() => api.post(`${base}/entries`, { entryId: e.id, action }));
    const publish = async (date: string | null) => {
        if (await change(() => api.post(`${base}/publish`, { at: date }), date ? 'Release scheduled.' : 'Release published.')) setDialog(null);
        else reload();
    };

    return (
        <div className="space-y-6 p-6">
            <Head title={release.name} />
            <Link href={`/${team}/releases`} className="text-sm text-muted-foreground hover:underline">← All releases</Link>
            <ResourceHeader title={release.name} description={release.description ?? undefined} icon={Package} actions={
                <>
                    <StatusBadge value={STATUS[release.status].label} tone={STATUS[release.status].tone} />
                    {editable && (
                        <>
                            <Button variant="outline" onClick={() => setDialog('add')}>Add content</Button>
                            <Button variant="outline" disabled={busy || !entries.length || problems > 0} onClick={() => setDialog('schedule')}><CalendarClock className="size-4" /> Schedule</Button>
                            <Button disabled={busy || !entries.length || problems > 0} onClick={() => setDialog('publish')}>Publish now</Button>
                        </>
                    )}
                    {release.status === 'SCHEDULED' && <Button variant="outline" disabled={busy} onClick={() => change(() => api.post(`${base}/unschedule`), 'The date was removed.')}>Cancel the date</Button>}
                    <Button variant="ghost" size="icon" aria-label="Delete release" onClick={() => setDialog('delete')}><Trash2 className="size-4" /></Button>
                </>
            } />

            {release.status === 'SCHEDULED' && release.publishAt && <p className="text-sm">Everything below goes live on <strong>{when(release.publishAt)}</strong>.</p>}
            {release.status === 'PUBLISHED' && release.publishedAt && <p className="text-sm text-muted-foreground">Published on {when(release.publishedAt)}.</p>}
            {release.error && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">Nothing was published. {release.error}</p>}
            {editable && problems > 0 && <p role="alert" className="text-sm">Fix or remove the {problems === 1 ? 'entry' : `${problems} entries`} marked below to publish this release.</p>}

            {entries.length === 0 ? <EmptyState title="This release is empty">Add the content you want to publish together.</EmptyState> : (
                <div className="overflow-x-auto rounded-lg border">
                    <Table>
                        <TableHeader><TableRow><TableHead>Content</TableHead><TableHead>Now</TableHead><TableHead>In this release</TableHead><TableHead className="w-12" /></TableRow></TableHeader>
                        <TableBody>
                            {entries.map((e) => (
                                <TableRow key={e.id}>
                                    <TableCell>
                                        <EntryLink team={team} entry={e} />
                                        <p className="text-xs text-muted-foreground">{collections.find((c) => c.apiId === e.contentType)?.name ?? e.contentType}</p>
                                        {editable && e.problem && <p className="mt-1 text-xs text-destructive">{e.problem}</p>}
                                    </TableCell>
                                    <TableCell className="text-sm">{entryStatusLabel(e.status, e.pendingChanges)}</TableCell>
                                    <TableCell>
                                        {editable ? (
                                            <Select value={e.action} onValueChange={(v) => setAction(e, v)} disabled={busy}>
                                                <SelectTrigger aria-label={`What happens to ${e.title ?? 'this entry'}`} className="w-36"><SelectValue /></SelectTrigger>
                                                <SelectContent position="popper"><SelectItem value="PUBLISH">Publish</SelectItem><SelectItem value="UNPUBLISH">Unpublish</SelectItem></SelectContent>
                                            </Select>
                                        ) : <span className="text-sm">{e.action === 'PUBLISH' ? 'Publish' : 'Unpublish'}</span>}
                                    </TableCell>
                                    <TableCell>
                                        {editable && <Button size="icon" variant="ghost" aria-label={`Remove ${e.title ?? 'entry'} from the release`} disabled={busy}
                                            onClick={() => run(async () => { await api.del(`${base}/entries/${e.id}`); await reload(); })}><Trash2 className="size-4" /></Button>}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            )}

            <Dialog open={dialog === 'add'} onOpenChange={(o) => setDialog(o ? 'add' : null)}>
                <DialogContent className="sm:max-w-xl">
                    <DialogHeader><DialogTitle>Add content</DialogTitle><DialogDescription>Drafts and unpublished changes can go in a release.</DialogDescription></DialogHeader>
                    <EntryPicker collections={collections} exclude={entries.map((e) => e.id)} onPick={(e) => change(() => api.post(`${base}/entries`, { entryId: e.id, action: 'PUBLISH' }), `${e.title} added.`)} />
                    <DialogFooter><Button onClick={() => setDialog(null)}>Done</Button></DialogFooter>
                </DialogContent>
            </Dialog>
            <Dialog open={dialog === 'publish'} onOpenChange={(o) => setDialog(o ? 'publish' : null)}>
                <DialogContent>
                    <DialogHeader><DialogTitle>Publish {count(entries.length)} now?</DialogTitle><DialogDescription>Everything goes live at once. If one entry cannot be published, none is.</DialogDescription></DialogHeader>
                    <DialogFooter><Button variant="outline" onClick={() => setDialog(null)}>Cancel</Button><Button disabled={busy} onClick={() => publish(null)}>Publish now</Button></DialogFooter>
                </DialogContent>
            </Dialog>
            <Dialog open={dialog === 'schedule'} onOpenChange={(o) => setDialog(o ? 'schedule' : null)}>
                <DialogContent>
                    <DialogHeader><DialogTitle>Schedule this release</DialogTitle><DialogDescription>Everything goes live at once on this date.</DialogDescription></DialogHeader>
                    <DateTimeField id="release-at" label="Publish on" value={at} onChange={setAt} />
                    <DialogFooter><Button disabled={busy || !at || new Date(at).getTime() <= Date.now()} onClick={() => publish(at)}>Schedule</Button></DialogFooter>
                </DialogContent>
            </Dialog>
            <ConfirmDelete open={dialog === 'delete'} title="Delete this release?" description="Its content is not deleted." onCancel={() => setDialog(null)}
                onConfirm={() => run(async () => { await api.del(base); router.visit(`/${team}/releases`); }, 'Release deleted.')} />
        </div>
    );
}

Releases.layout = { breadcrumbs: [{ title: 'Releases', href: '#' }] };
