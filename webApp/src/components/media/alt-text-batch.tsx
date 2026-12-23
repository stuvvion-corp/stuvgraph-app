import { Loader2, Sparkles } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { usePage } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { suggestAltText } from '@/lib/ai';
import http from '@/lib/api';
import { errorMessage } from '@/platform/api';
import type { MediaItem } from '@/types/media';

type Row = { item: MediaItem; text: string };
/** Imágenes que se revisan de una vez: suficientes para avanzar sin que la revisión se haga eterna. */
const BATCH = 20;

/** Describe con IA las imágenes de la carpeta que no tienen texto alternativo. Se guardan solo las que la persona aprueba. */
export function AltTextBatch({ folderId, onSaved }: { folderId: string | number | null; onSaved: () => void }) {
    const { currentTeam, locale } = usePage().props as any;
    const [open, setOpen] = useState(false);
    const [rows, setRows] = useState<Row[] | null>(null);
    const [phase, setPhase] = useState<'loading' | 'writing' | 'review' | 'saving'>('loading');
    const [problem, setProblem] = useState<string | null>(null);
    const run = useRef(0);

    async function start() {
        const id = ++run.current;
        const stale = () => run.current !== id;
        setRows(null); setProblem(null); setPhase('loading');
        try {
            const found: MediaItem[] = [];
            for (let page = 1; found.length < BATCH; page++) {
                const { data } = await http.get<{ data: MediaItem[]; last_page: number }>(`/${currentTeam.slug}/media`, { params: { page, folder_id: folderId } });
                found.push(...data.data.filter((m) => /^image\/(jpeg|png|webp|gif|avif)$/.test(m.mime_type) && !m.custom_properties.alt?.trim()));
                if (page >= data.last_page) break;
            }
            if (stale()) return;
            const items = found.slice(0, BATCH).map((item) => ({ item, text: '' }));
            setRows(items); setPhase('writing');
            for (const { item } of items) {
                const text = await suggestAltText(item.id, locale ?? 'es');
                if (stale()) return;
                setRows((all) => all?.map((r) => (r.item.id === item.id ? { ...r, text } : r)) ?? null);
            }
        } catch (e) {
            if (stale()) return;
            setProblem(errorMessage(e));
        }
        setPhase('review');
    }

    async function save() {
        const ready = (rows ?? []).filter((r) => r.text.trim());
        setPhase('saving');
        let saved = 0;
        try {
            for (const r of ready) {
                await http.patch(`/${currentTeam.slug}/media/${r.item.id}/metadata`, { alt: r.text.trim() });
                saved++;
            }
            toast.success(`Alt text saved for ${saved} ${saved === 1 ? 'image' : 'images'}.`);
            setOpen(false);
        } catch (e) {
            const done = new Set(ready.slice(0, saved).map((r) => r.item.id));
            setRows((all) => all?.filter((r) => !done.has(r.item.id)) ?? null);
            setProblem(`${saved} of ${ready.length} saved. ${errorMessage(e)}`);
            setPhase('review');
        }
        if (saved) onSaved();
    }

    function openChange(next: boolean) {
        if (phase === 'saving') return;
        setOpen(next);
        if (next) start(); else run.current++;
    }

    const ready = rows?.filter((r) => r.text.trim()).length ?? 0;

    return (
        <Dialog open={open} onOpenChange={openChange}>
            <DialogTrigger asChild>
                <Button type="button" variant="outline"><Sparkles className="size-4" /> Add missing alt text</Button>
            </DialogTrigger>
            <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>Add missing alt text</DialogTitle>
                    <DialogDescription>AI describes up to {BATCH} images without alt text in this folder. Edit or clear any description before you save.</DialogDescription>
                </DialogHeader>
                <div className="min-h-0 flex-1 space-y-3 overflow-y-auto">
                    {phase === 'loading' && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Looking for images without alt text…</p>}
                    {problem && <p role="alert" className="rounded-md border p-3 text-sm">{problem}</p>}
                    {rows?.length === 0 && !problem && <p className="text-sm text-muted-foreground">Every image in this folder has alt text.</p>}
                    {rows?.map((r) => (
                        <div key={r.item.id} className="flex items-center gap-3">
                            <img src={r.item.thumb_url ?? r.item.original_url} alt="" className="size-16 shrink-0 rounded-md border object-cover" />
                            <div className="min-w-0 flex-1 space-y-1">
                                <p className="truncate text-xs text-muted-foreground">{r.item.file_name}</p>
                                <Input value={r.text} maxLength={300} aria-label={`Alt text for ${r.item.file_name}`} disabled={phase !== 'review'}
                                    placeholder={phase === 'writing' ? 'Waiting for a description…' : 'No description'}
                                    onChange={(e) => setRows((all) => all?.map((x) => (x.item.id === r.item.id ? { ...x, text: e.target.value } : x)) ?? null)} />
                            </div>
                        </div>
                    ))}
                </div>
                <DialogFooter>
                    <Button type="button" onClick={save} disabled={phase !== 'review' || ready === 0}>
                        {phase === 'writing' ? `Describing ${ready + 1} of ${rows?.length ?? 0}…` : phase === 'saving' ? 'Saving…' : `Save ${ready} ${ready === 1 ? 'description' : 'descriptions'}`}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
