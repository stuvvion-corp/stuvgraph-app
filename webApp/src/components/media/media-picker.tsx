import { Check, FileIcon, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { QueryState } from '@/components/shared/query-state';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useApi } from '@/hooks/use-api';
import { useProject } from '@/hooks/use-project';
import { errorMessage } from '@/lib/api';
import { isImage, uploadMedia } from '@/lib/media';
import type { Doc, Media, Res } from '@/lib/types';
import { cn } from '@/lib/utils';

export function MediaThumb({ media, className }: { media: Res<Media>; className?: string }) {
    return isImage(media.attributes)
        ? <img src={media.attributes.url} alt={media.attributes.title ?? media.attributes.fileName} className={cn('aspect-square w-full rounded-md object-cover', className)} loading="lazy" />
        : <div className={cn('flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-md bg-muted p-2 text-center text-xs', className)}><FileIcon className="size-6" /><span className="line-clamp-2 break-all">{media.attributes.fileName}</span></div>;
}

/** Elegir uno o varios medios de la biblioteca, o subir uno nuevo al momento. */
export function MediaPicker({ open, onOpenChange, multiple, initial, onPick }: {
    open: boolean; onOpenChange: (o: boolean) => void; multiple: boolean; initial: string[]; onPick: (items: Res<Media>[]) => void;
}) {
    const { can } = useProject();
    const [search, setSearch] = useState('');
    const [selected, setSelected] = useState<string[]>(initial);
    const [busy, setBusy] = useState(false);
    const fileRef = useRef<HTMLInputElement>(null);
    const { data, loading, error, reload } = useApi<Doc<Res<Media>[]>>(open ? 'api/v1/media' : null, { 'filter[search]': search, 'page[size]': 60 });
    const items = (data?.data ?? []).filter((m) => m.attributes.status === 'ready');

    const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : multiple ? [...s, id] : [id]));
    const upload = async (files: FileList | null) => {
        if (!files?.length) return;
        setBusy(true);
        try {
            for (const f of Array.from(files)) { const m = await uploadMedia(f); setSelected((s) => (multiple ? [...s, m.id] : [m.id])); }
            await reload();
        } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); if (fileRef.current) fileRef.current.value = ''; }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-3xl">
                <DialogHeader><DialogTitle>{multiple ? 'Elegir medios' : 'Elegir un medio'}</DialogTitle></DialogHeader>
                <div className="flex gap-2">
                    <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por nombre o título" />
                    {can('media:upload') && (
                        <>
                            <input ref={fileRef} type="file" className="hidden" multiple={multiple} onChange={(e) => upload(e.target.files)} />
                            <Button variant="outline" disabled={busy} onClick={() => fileRef.current?.click()}><Upload />{busy ? 'Subiendo…' : 'Subir'}</Button>
                        </>
                    )}
                </div>
                <QueryState loading={loading} error={error} onRetry={reload}>
                    <div className="grid max-h-[50vh] grid-cols-3 gap-3 overflow-y-auto sm:grid-cols-5">
                        {items.map((m) => (
                            <button key={m.id} type="button" onClick={() => toggle(m.id)} className={cn('relative rounded-lg border p-1 text-left', selected.includes(m.id) ? 'border-primary ring-2 ring-primary/40' : 'border-border')}>
                                <MediaThumb media={m} />
                                {selected.includes(m.id) && <Check className="absolute top-2 right-2 size-5 rounded-full bg-primary p-0.5 text-primary-foreground" />}
                            </button>
                        ))}
                        {items.length === 0 && <p className="col-span-full text-sm text-muted-foreground">No hay medios todavía.</p>}
                    </div>
                </QueryState>
                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
                    <Button onClick={() => { onPick(items.filter((m) => selected.includes(m.id))); onOpenChange(false); }}>Usar selección</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
