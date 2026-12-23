import { History, Loader2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { usePage } from '@inertiajs/react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import http from '@/lib/api';
import { plainText } from '@/lib/ai';
import { diffWords } from '@/lib/text-diff';
import { cn } from '@/lib/utils';
import { LANG_LABELS } from '@/types/helpers';
import { STATUS_LABELS } from './publish-status';

type Fields = Record<string, any>;
type Version = { version: number; status: string; author: string | null; created_at: string; form: Fields };
type Change = { label: string; before: string; after: string };

const SEO_LABELS: Record<string, string> = { title: 'Meta title', description: 'Meta description', canonical: 'Canonical URL', og_image: 'Social image', noindex: 'Hidden from search engines' };

/** Una línea por dato de las secciones, para compararlas como texto. */
function sectionsText(sections: any[] | undefined, locale: string): string {
    const lines: string[] = [];
    const walk = (label: string, v: any) => {
        if (v === null || v === undefined || v === '' || v === false) return;
        if (Array.isArray(v)) v.forEach((x, i) => walk(`${label} ${i + 1}`, x));
        else if (typeof v === 'object') Object.entries(v).forEach(([k, x]) => walk(`${label} · ${k}`, x));
        else lines.push(`${label}: ${plainText(String(v))}`);
    };
    (sections ?? []).forEach((s, i) => walk(`${i + 1}. ${s.group_title ?? s.group_slug ?? ''}`, s.locales?.[locale] ?? s.data ?? {}));
    return lines.join('\n');
}

function changes(from: Fields, to: Fields, locales: string[]): Change[] {
    const out: Change[] = [];
    const add = (label: string, before: unknown, after: unknown) => {
        const [b, a] = [String(before ?? ''), String(after ?? '')];
        if (b !== a) out.push({ label, before: b, after: a });
    };
    locales.forEach((l) => {
        const suffix = locales.length > 1 ? ` (${LANG_LABELS[l] ?? l.toUpperCase()})` : '';
        add(`Title${suffix}`, from[`title_${l}`], to[`title_${l}`]);
        add(`Content${suffix}`, plainText(from[`content_${l}`] ?? ''), plainText(to[`content_${l}`] ?? ''));
        add(`Sections${suffix}`, sectionsText(from.sections, l), sectionsText(to.sections, l));
    });
    Object.entries(SEO_LABELS).forEach(([k, label]) => add(label, from.seo?.[k] || '', to.seo?.[k] || ''));
    return out;
}

/**
 * Historial de una entrada. Cada versión se compara con lo que hay en el editor; al elegir una se carga en el editor y no se
 * guarda hasta que la persona pulsa guardar, así una página publicada no se retira por accidente.
 */
export function VersionHistory({ plural, id, locales, current, onLoad }: {
    plural: 'posts' | 'pages';
    id: string | number;
    locales: string[];
    current: Fields;
    onLoad: (form: Fields) => void;
}) {
    const teamSlug = (usePage().props as any).currentTeam.slug as string;
    const [open, setOpen] = useState(false);
    const [versions, setVersions] = useState<Version[] | null>(null);
    const [failed, setFailed] = useState<string | null>(null);
    const [selected, setSelected] = useState<Version | null>(null);
    const diff = useMemo(() => (selected ? changes(selected.form, current, locales) : []), [selected, current, locales]);

    async function load() {
        setVersions(null); setFailed(null); setSelected(null);
        try {
            const { data } = await http.get<{ versions: Version[] }>(`/${teamSlug}/${plural}/${id}/versions`);
            setVersions(data.versions);
            setSelected(data.versions[1] ?? data.versions[0] ?? null);
        } catch (e) {
            setFailed(e instanceof Error ? e.message : 'The history could not be loaded.');
        }
    }

    function restore() {
        if (!selected) return;
        onLoad(selected.form);
        setOpen(false);
        toast.success(`Version ${selected.version} is in the editor. Save to keep it.`);
    }

    return (
        <Sheet open={open} onOpenChange={(o) => { setOpen(o); if (o) load(); }}>
            <SheetTrigger asChild>
                <Button type="button" variant="outline" className="w-full text-sm font-medium"><History className="size-4" /> Version history</Button>
            </SheetTrigger>
            <SheetContent className="flex w-full flex-col gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-3xl">
                <SheetHeader className="border-b">
                    <SheetTitle>Version history</SheetTitle>
                    <SheetDescription>Compare an earlier version with what is in the editor now.</SheetDescription>
                </SheetHeader>

                {failed && <div className="space-y-3 p-4"><p role="alert" className="text-sm">{failed}</p><Button size="sm" variant="outline" onClick={load}>Try again</Button></div>}
                {!failed && !versions && <p role="status" className="flex items-center gap-2 p-4 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading versions…</p>}

                {versions && (
                    <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
                        <ul className="max-h-48 shrink-0 overflow-y-auto border-b sm:max-h-none sm:w-60 sm:border-r sm:border-b-0">
                            {versions.map((v, i) => (
                                <li key={v.version}>
                                    <button type="button" onClick={() => setSelected(v)} aria-current={selected?.version === v.version}
                                        className={cn('w-full border-b px-4 py-3 text-left text-sm hover:bg-muted', selected?.version === v.version && 'bg-muted')}>
                                        <span className="flex items-center justify-between gap-2">
                                            <span className="font-medium">Version {v.version}</span>
                                            {i === 0 ? <Badge variant="secondary">Last saved</Badge> : <span className="text-xs text-muted-foreground">{STATUS_LABELS[v.status] ?? v.status}</span>}
                                        </span>
                                        <span className="mt-0.5 block text-xs text-muted-foreground">{new Date(v.created_at).toLocaleString()}</span>
                                        {v.author && <span className="block truncate text-xs text-muted-foreground">{v.author}</span>}
                                    </button>
                                </li>
                            ))}
                        </ul>
                        <div className="min-w-0 flex-1 space-y-4 overflow-y-auto p-4">
                            {selected && diff.length === 0 && <p className="text-sm text-muted-foreground">Version {selected.version} is the same as what is in the editor.</p>}
                            {selected && diff.length > 0 && (
                                <p className="text-xs text-muted-foreground">
                                    <ins className="bg-emerald-100 no-underline dark:bg-emerald-900/50">Highlighted</ins> text was added since version {selected.version}. <del className="bg-red-100 dark:bg-red-900/50">Crossed out</del> text was removed.
                                </p>
                            )}
                            {diff.map((c) => (
                                <section key={c.label}>
                                    <h4 className="mb-1 text-xs font-semibold text-muted-foreground">{c.label}</h4>
                                    <p className="rounded-md border p-3 text-sm break-words whitespace-pre-wrap">
                                        {diffWords(c.before, c.after).map((p, i) => p.kind === 'same' ? <span key={i}>{p.text}</span>
                                            : p.kind === 'added' ? <ins key={i} className="bg-emerald-100 no-underline dark:bg-emerald-900/50">{p.text}</ins>
                                                : <del key={i} className="bg-red-100 dark:bg-red-900/50">{p.text}</del>)}
                                    </p>
                                </section>
                            ))}
                        </div>
                    </div>
                )}
                <SheetFooter className="border-t">
                    <Button type="button" onClick={restore} disabled={!selected || diff.length === 0}>{selected ? `Load version ${selected.version} into the editor` : 'Load version'}</Button>
                </SheetFooter>
            </SheetContent>
        </Sheet>
    );
}
