import { Link, usePage } from '@inertiajs/react';
import { Check, Circle, MessageSquare, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useAction, useResource } from '@/hooks/use-resource';
import { api } from '@/platform/api';
import type { ApprovalProgress, EntryComment, Release } from '@/platform/types';
import { ConfirmDelete } from './confirm-delete';

const when = (iso: string) => new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
const ROLE = { EDITOR: 'an editor', ADMIN: 'an admin', OWNER: 'an owner' } as const;

function Block({ title, children }: { title: ReactNode; children: ReactNode }) {
    return (
        <section className="border-b border-sidebar-border/60">
            <h3 className="bg-neutral-50 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:bg-neutral-800/60">{title}</h3>
            <div className="space-y-3 p-4 text-sm">{children}</div>
        </section>
    );
}

/** Lo que ocurre con una entrada ya guardada: cambios sin publicar, aprobación, publicaciones en grupo y comentarios. */
export function EditorialPanel({ type, id, live, pendingChanges, onChanged }: {
    type: 'post' | 'page'; id: string | number; live: boolean; pendingChanges: boolean;
    /** El estado cambió en el servidor. `discarded`: también el contenido, y hay que volver a cargarlo en el editor. */
    onChanged: (discarded: boolean) => void;
}) {
    const base = `api/v1/entries/${type}/${id}`;
    const approval = useResource<ApprovalProgress>(`${base}/approvals`);
    return (
        <>
            {live && pendingChanges && <PendingChanges base={base} canPublish={approval.data?.canPublish ?? false} onChanged={onChanged} />}
            {approval.data?.active && <Approval base={base} data={approval.data} live={live} reload={approval.reload} onChanged={() => onChanged(false)} />}
            <AddToRelease id={String(id)} />
            <Comments base={base} />
        </>
    );
}

function PendingChanges({ base, canPublish, onChanged }: { base: string; canPublish: boolean; onChanged: (discarded: boolean) => void }) {
    const { busy, run } = useAction();
    const [discarding, setDiscarding] = useState(false);
    return (
        <Block title="Unpublished changes">
            <p>What you see here has been saved, but visitors still see the published version.</p>
            <div className="flex flex-wrap gap-2">
                {canPublish && <Button type="button" size="sm" disabled={busy} onClick={async () => { if (await run(() => api.post(`${base}/publish`), 'Changes published.')) onChanged(false); }}>Publish saved changes</Button>}
                <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setDiscarding(true)}>Discard them</Button>
            </div>
            <ConfirmDelete open={discarding} title="Go back to the published version?" description="The saved changes leave the editor. You can still find them in the version history." confirmLabel="Discard changes"
                onCancel={() => setDiscarding(false)} onConfirm={async () => { setDiscarding(false); if (await run(() => api.del(`${base}/pending`), 'Changes discarded.')) onChanged(true); }} />
        </Block>
    );
}

function Approval({ base, data, live, reload, onChanged }: { base: string; data: ApprovalProgress; live: boolean; reload: () => Promise<void>; onChanged: () => void }) {
    const { busy, run } = useAction();
    const [note, setNote] = useState('');
    const [rejecting, setRejecting] = useState(false);
    const current = data.stages.find((s) => s.key === data.currentStage);

    const decide = (decision: 'APPROVED' | 'REJECTED') => run(async () => {
        await api.post(`${base}/approvals`, { decision, version: data.version, note: note.trim() || null });
        setNote(''); setRejecting(false);
        await reload();
        if (decision === 'REJECTED') onChanged();
    }, decision === 'APPROVED' ? 'Approved.' : 'Sent back with your note.');

    return (
        <Block title="Approval">
            <ol className="space-y-2">
                {data.stages.map((s) => (
                    <li key={s.key} className="flex gap-2">
                        {s.approval ? <Check className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-label="Approved" /> : <Circle className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-label="Not approved yet" />}
                        <span>
                            <span className="block font-medium">{s.name}</span>
                            <span className="block text-xs text-muted-foreground">{s.approval ? `${s.approval.by ?? 'Approved'} · ${when(s.approval.at)}` : `Needs ${ROLE[s.role]}`}</span>
                        </span>
                    </li>
                ))}
            </ol>
            {data.lastRejection && (
                <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2"><X className="mr-1 inline size-4" aria-hidden />{data.lastRejection.by ?? 'Someone'} asked for changes: {data.lastRejection.note}</p>
            )}
            {!data.underReview && !data.canPublish && <p className="text-muted-foreground">Choose “In review” or “Published” and save to start the approval.</p>}
            {data.underReview && data.canPublish && !live && (
                <>
                    <p>Every stage is approved. Saving again would restart the approval.</p>
                    <Button type="button" size="sm" disabled={busy} onClick={async () => { if (await run(() => api.post(`${base}/publish`), 'Published.')) onChanged(); }}>Publish now</Button>
                </>
            )}
            {current && !data.canPublish && (data.canDecide ? (
                <div className="space-y-2">
                    <p>You are approving the last saved version as <strong>{current.name}</strong>.</p>
                    {rejecting && <Textarea aria-label="What has to change" placeholder="What has to change" rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />}
                    <div className="flex flex-wrap gap-2">
                        {!rejecting && <Button type="button" size="sm" disabled={busy} onClick={() => decide('APPROVED')}>Approve</Button>}
                        <Button type="button" size="sm" variant="outline" disabled={busy || (rejecting && !note.trim())} onClick={() => (rejecting ? decide('REJECTED') : setRejecting(true))}>{rejecting ? 'Send back' : 'Ask for changes'}</Button>
                        {rejecting && <Button type="button" size="sm" variant="ghost" onClick={() => setRejecting(false)}>Cancel</Button>}
                    </div>
                </div>
            ) : <p className="text-muted-foreground">Waiting for {current.name}.{data.blockedReason?.startsWith('someone else') ? ' Someone else has to approve your changes.' : ''}</p>)}
        </Block>
    );
}

function AddToRelease({ id }: { id: string }) {
    const teamSlug = (usePage().props as any).currentTeam.slug as string;
    const { data } = useResource<Release[]>('api/v1/releases');
    const { busy, run } = useAction();
    const [release, setRelease] = useState('');
    const open = (data ?? []).filter((r) => r.status === 'OPEN' || r.status === 'FAILED');
    if (!open.length) return null;
    return (
        <Block title="Releases">
            <div className="flex gap-2">
                <Select value={release} onValueChange={setRelease}>
                    <SelectTrigger aria-label="Release" className="min-w-0 flex-1"><SelectValue placeholder="Choose a release" /></SelectTrigger>
                    <SelectContent position="popper">{open.map((r) => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}</SelectContent>
                </Select>
                <Button type="button" size="sm" variant="outline" className="h-9" disabled={busy || !release}
                    onClick={async () => { if (await run(() => api.post(`api/v1/releases/${release}/entries`, { entryId: id, action: 'PUBLISH' }), 'Added to the release.')) setRelease(''); }}>Add</Button>
            </div>
            <Link href={`/${teamSlug}/releases`} className="text-xs text-muted-foreground underline underline-offset-2">See releases</Link>
        </Block>
    );
}

function Comments({ base }: { base: string }) {
    const { data, error, reload } = useResource<EntryComment[]>(`${base}/comments`);
    const { busy, run } = useAction();
    const [body, setBody] = useState('');
    const [replyTo, setReplyTo] = useState<string | null>(null);
    const [reply, setReply] = useState('');
    const [showResolved, setShowResolved] = useState(false);

    const all = data ?? [];
    const threads = all.filter((c) => !c.parentId);
    const visible = threads.filter((c) => showResolved || !c.resolved);
    const resolved = threads.length - threads.filter((c) => !c.resolved).length;
    const act = (call: () => Promise<unknown>) => run(async () => { await call(); await reload(); });
    const send = (text: string, parentId: string | null) => act(() => api.post(`${base}/comments`, { body: text.trim(), parentId }));

    return (
        <Block title={<><MessageSquare className="mr-1 inline size-3.5" aria-hidden /> Comments</>}>
            {error && <p role="alert">{error}</p>}
            {visible.map((c) => (
                <div key={c.id} className="space-y-2 rounded-md border p-3">
                    <Comment comment={c} onDelete={() => act(() => api.del(`api/v1/comments/${c.id}`))} />
                    {all.filter((r) => r.parentId === c.id).map((r) => (
                        <div key={r.id} className="border-l-2 pl-3"><Comment comment={r} onDelete={() => act(() => api.del(`api/v1/comments/${r.id}`))} /></div>
                    ))}
                    {replyTo === c.id ? (
                        <div className="space-y-2">
                            <Textarea aria-label="Reply" rows={2} maxLength={4000} value={reply} autoFocus onChange={(e) => setReply(e.target.value)} />
                            <div className="flex gap-2">
                                <Button type="button" size="sm" disabled={busy || !reply.trim()} onClick={async () => { if (await send(reply, c.id)) { setReply(''); setReplyTo(null); } }}>Reply</Button>
                                <Button type="button" size="sm" variant="ghost" onClick={() => setReplyTo(null)}>Cancel</Button>
                            </div>
                        </div>
                    ) : (
                        <div className="flex gap-3 text-xs text-muted-foreground">
                            <button type="button" className="hover:underline" onClick={() => { setReplyTo(c.id); setReply(''); }}>Reply</button>
                            <button type="button" className="hover:underline" disabled={busy} onClick={() => act(() => api.patch(`api/v1/comments/${c.id}`, { resolved: !c.resolved }))}>{c.resolved ? 'Reopen' : 'Mark as resolved'}</button>
                        </div>
                    )}
                </div>
            ))}
            {resolved > 0 && <button type="button" className="text-xs text-muted-foreground hover:underline" onClick={() => setShowResolved((v) => !v)}>{showResolved ? 'Hide resolved' : `Show ${resolved} resolved`}</button>}
            <div className="space-y-2">
                <Textarea aria-label="New comment" placeholder="Write a comment for your team" rows={2} maxLength={4000} value={body} onChange={(e) => setBody(e.target.value)} />
                <Button type="button" size="sm" variant="outline" disabled={busy || !body.trim()} onClick={async () => { if (await send(body, null)) setBody(''); }}>Comment</Button>
            </div>
        </Block>
    );
}

function Comment({ comment: c, onDelete }: { comment: EntryComment; onDelete: () => void }) {
    return (
        <div>
            <p className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
                <span><strong className="text-foreground">{c.author}</strong> · {when(c.createdAt)}{c.edited ? ' · edited' : ''}</span>
                {c.mine && <button type="button" className="hover:underline" onClick={onDelete}>Delete</button>}
            </p>
            {c.field && <p className="text-xs text-muted-foreground">About: {c.field}</p>}
            <p className="mt-1 break-words whitespace-pre-wrap">{c.body}</p>
        </div>
    );
}
