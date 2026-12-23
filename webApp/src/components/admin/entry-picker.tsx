import { useEffect, useState } from 'react';
import { usePage } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import http from '@/lib/api';
import type { EntryStatus } from '@/platform/types';
import { LoadError, Loading } from './load-state';
import { STATUS_LABELS } from './publish-status';

export type EntryOption = { id: string; title: string; slug: string | null; status: EntryStatus; pending: boolean };
export type Collection = { apiId: string; name: string };
const VISIBLE = 50;

export const entryStatusLabel = (status: EntryStatus, pending = false) =>
    `${STATUS_LABELS[status === 'IN_REVIEW' ? 'review' : status.toLowerCase()] ?? status}${pending ? ' · unpublished changes' : ''}`;

/** Busca una entrada de cualquier colección. */
export function EntryPicker({ collections, onPick, action = 'Add', exclude = [], filter }: {
    collections: Collection[];
    onPick: (entry: EntryOption, type: string) => void;
    action?: string;
    exclude?: string[];
    filter?: (entry: EntryOption) => boolean;
}) {
    const teamSlug = (usePage().props as any).currentTeam.slug as string;
    const [type, setType] = useState(collections.find((c) => c.apiId === 'page')?.apiId ?? collections[0]?.apiId ?? '');
    const [search, setSearch] = useState('');
    const [entries, setEntries] = useState<EntryOption[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        if (!type) return;
        let current = true;
        setEntries(null); setError(null);
        http.get<{ entries: EntryOption[] }>(`/${teamSlug}/entry-options/${type}`)
            .then((r) => current && setEntries(r.data.entries))
            .catch((e) => current && setError(e instanceof Error ? e.message : 'The content could not be loaded.'));
        return () => { current = false; };
    }, [teamSlug, type, attempt]);

    const q = search.trim().toLowerCase();
    const found = (entries ?? []).filter((e) => !exclude.includes(e.id) && (!filter || filter(e)) && (!q || `${e.title} ${e.slug ?? ''}`.toLowerCase().includes(q)));

    return (
        <div className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row">
                <Select value={type} onValueChange={setType}>
                    <SelectTrigger aria-label="Content type" className="sm:w-44"><SelectValue placeholder="Content type" /></SelectTrigger>
                    <SelectContent position="popper">{collections.map((c) => <SelectItem key={c.apiId} value={c.apiId}>{c.name}</SelectItem>)}</SelectContent>
                </Select>
                <Input type="search" aria-label="Search content" placeholder="Search by title" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            {error ? <LoadError message={error} onRetry={() => setAttempt((n) => n + 1)} /> : !entries ? <Loading /> : (
                <ul className="max-h-72 divide-y overflow-y-auto rounded-md border">
                    {found.slice(0, VISIBLE).map((e) => (
                        <li key={e.id} className="flex items-center justify-between gap-3 px-3 py-2">
                            <div className="min-w-0">
                                <p className="truncate text-sm font-medium">{e.title}</p>
                                <p className="text-xs text-muted-foreground">{entryStatusLabel(e.status, e.pending)}</p>
                            </div>
                            <Button type="button" size="sm" variant="outline" onClick={() => onPick(e, type)} aria-label={`${action} ${e.title}`}>{action}</Button>
                        </li>
                    ))}
                    {found.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">Nothing to show here.</li>}
                    {found.length > VISIBLE && <li className="px-3 py-2 text-xs text-muted-foreground">Showing {VISIBLE} of {found.length}. Search to narrow it down.</li>}
                </ul>
            )}
        </div>
    );
}
