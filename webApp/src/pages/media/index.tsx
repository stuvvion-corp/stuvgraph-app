import { Copy, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { MediaThumb } from '@/components/media/media-picker';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Field, FormDialog } from '@/components/shared/form-dialog';
import { NativeSelect } from '@/components/shared/native-select';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { useApi } from '@/hooks/use-api';
import { useProject } from '@/hooks/use-project';
import { api, errorMessage } from '@/lib/api';
import { uploadMedia } from '@/lib/media';
import { formatBytes, formatDate, type Doc, type Media, type Res } from '@/lib/types';

/** Biblioteca de medios del proyecto (S3 privado; la URL pública estable redirige a una URL temporal firmada). */
export default function MediaLibrary() {
    const { can, current } = useProject();
    const [folder, setFolder] = useState('');
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [uploading, setUploading] = useState<{ done: number; total: number } | null>(null);
    const [editing, setEditing] = useState<Res<Media> | null>(null);
    const [deleting, setDeleting] = useState<Res<Media> | null>(null);
    const fileRef = useRef<HTMLInputElement>(null);
    const folders = useApi<Doc<string[]>>('api/v1/media/folders');
    const { data, loading, error, reload } = useApi<Doc<Res<Media>[]>>('api/v1/media', { 'filter[folder]': folder, 'filter[search]': search, 'page[number]': page, 'page[size]': 48 });
    // La API de medios pagina con {number, size, total}.
    const raw = data?.meta?.page as { number: number; size: number; total: number } | undefined;
    const meta = raw ? { currentPage: raw.number, total: raw.total, lastPage: Math.max(1, Math.ceil(raw.total / Math.max(1, raw.size))) } : undefined;

    const upload = async (files: FileList | null) => {
        if (!files?.length) return;
        const list = Array.from(files);
        setUploading({ done: 0, total: list.length });
        let failed = 0;
        for (const f of list) {
            try { await uploadMedia(f, folder || undefined); } catch (e) { failed++; toast.error(`${f.name}: ${errorMessage(e)}`); }
            setUploading((u) => (u ? { ...u, done: u.done + 1 } : u));
        }
        setUploading(null);
        if (fileRef.current) fileRef.current.value = '';
        if (failed < list.length) toast.success(`${list.length - failed} archivo(s) subidos`);
        await Promise.all([reload(), folders.reload()]);
    };

    return (
        <div className="grid gap-6">
            <PageHeader
                title="Medios"
                description="Imágenes, documentos, vídeo y audio del proyecto. Máximo 50 MB por archivo."
                actions={can('media:upload') && (
                    <>
                        <input ref={fileRef} type="file" multiple className="hidden" onChange={(e) => upload(e.target.files)} />
                        <Button onClick={() => fileRef.current?.click()} disabled={!!uploading}><Upload />Subir archivos</Button>
                    </>
                )}
            />
            {uploading && <div className="grid gap-1"><span className="text-sm">Subiendo {uploading.done}/{uploading.total}…</span><Progress value={(uploading.done / uploading.total) * 100} /></div>}
            <div className="grid gap-2 sm:grid-cols-[1fr_220px]">
                <Input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Buscar por nombre o título" />
                <NativeSelect value={folder} onChange={(e) => { setFolder(e.target.value); setPage(1); }}>
                    <option value="">Todas las carpetas</option>
                    {(folders.data?.data ?? []).map((f) => <option key={f} value={f}>{f}</option>)}
                </NativeSelect>
            </div>
            <QueryState loading={loading} error={error} onRetry={reload}>
                {(data?.data.length ?? 0) === 0 ? <Alert>No hay medios con estos filtros.</Alert> : (
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 xl:grid-cols-6">
                        {data!.data.map((m) => (
                            <div key={m.id} className="group grid gap-1">
                                <button type="button" className="rounded-lg border border-border p-1" onClick={() => setEditing(m)}><MediaThumb media={m} /></button>
                                <div className="flex items-center justify-between gap-1">
                                    <span className="truncate text-xs" title={m.attributes.fileName}>{m.attributes.title || m.attributes.fileName}</span>
                                    <div className="flex opacity-70 group-hover:opacity-100">
                                        <Button size="icon" variant="ghost" className="size-6" aria-label="Copiar URL" onClick={() => navigator.clipboard.writeText(m.attributes.url).then(() => toast.success('URL copiada'))}><Copy className="size-3" /></Button>
                                        {can('media:delete') && <Button size="icon" variant="ghost" className="size-6" aria-label="Eliminar" onClick={() => setDeleting(m)}><Trash2 className="size-3" /></Button>}
                                    </div>
                                </div>
                                <span className="text-[11px] text-muted-foreground">{formatBytes(m.attributes.size)} · {m.attributes.status === 'ready' ? m.attributes.folder || '/' : 'subiendo…'}</span>
                            </div>
                        ))}
                    </div>
                )}
                {meta && meta.lastPage > 1 && (
                    <div className="flex items-center justify-between text-sm text-muted-foreground">
                        <span>{meta.total} archivos · página {meta.currentPage} de {meta.lastPage}</span>
                        <div className="flex gap-2">
                            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Anterior</Button>
                            <Button size="sm" variant="outline" disabled={page >= meta.lastPage} onClick={() => setPage((p) => p + 1)}>Siguiente</Button>
                        </div>
                    </div>
                )}
            </QueryState>
            {editing && <EditMedia media={editing} locales={current?.attributes.locales ?? ['es']} canEdit={can('media:update')} onClose={() => setEditing(null)} onSaved={() => { void reload(); void folders.reload(); }} />}
            <ConfirmDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)} title="Eliminar archivo" description={`Se borra "${deleting?.attributes.fileName}" del almacenamiento. Las entradas que lo usen dejarán de mostrarlo.`}
                confirmLabel="Eliminar" destructive onConfirm={async () => { await api.del(`api/v1/media/${deleting!.id}`); toast.success('Archivo eliminado'); await reload(); }} />
        </div>
    );
}

function EditMedia({ media, locales, canEdit, onClose, onSaved }: { media: Res<Media>; locales: string[]; canEdit: boolean; onClose: () => void; onSaved: () => void }) {
    const [title, setTitle] = useState(media.attributes.title ?? '');
    const [folder, setFolder] = useState(media.attributes.folder ?? '');
    const [alt, setAlt] = useState<Record<string, string>>(media.attributes.alt ?? {});
    return (
        <FormDialog open onOpenChange={(o) => !o && onClose()} title={media.attributes.fileName} description={`${media.attributes.mimeType} · ${formatBytes(media.attributes.size)} · subido ${formatDate(media.attributes.createdAt)}`}
            submitLabel="Guardar" canSubmit={canEdit} onSubmit={async () => {
                await api.patch(`api/v1/media/${media.id}`, { title: title.trim() || null, folder: folder.trim(), alt: Object.fromEntries(Object.entries(alt).filter(([, v]) => v.trim())) });
                toast.success('Medio actualizado'); onSaved();
            }}>
            <div className="mx-auto w-40"><MediaThumb media={media} /></div>
            <Field label="URL pública"><Input readOnly value={media.attributes.url} className="font-mono text-xs" onFocus={(e) => e.target.select()} /></Field>
            <Field label="Título"><Input value={title} disabled={!canEdit} onChange={(e) => setTitle(e.target.value)} /></Field>
            <Field label="Carpeta"><Input value={folder} disabled={!canEdit} onChange={(e) => setFolder(e.target.value)} placeholder="blog/2026" /></Field>
            {locales.map((l) => (
                <Field key={l} label={`Texto alternativo (${l})`}><Input value={alt[l] ?? ''} disabled={!canEdit} onChange={(e) => setAlt({ ...alt, [l]: e.target.value })} /></Field>
            ))}
        </FormDialog>
    );
}
