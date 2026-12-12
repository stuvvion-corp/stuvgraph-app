import { CalendarClock, History, MoreHorizontal, Send, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { AiPanel, RewriteMenu } from '@/components/entries/ai-panel';
import { FieldInput, FieldShell } from '@/components/entries/field-input';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Field, FormDialog } from '@/components/shared/form-dialog';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useApi } from '@/hooks/use-api';
import { useProject } from '@/hooks/use-project';
import { api, errorMessage } from '@/lib/api';
import { entryTitle, formatDate, type Doc, type Entry, type EntryVersion, type Res, type Values } from '@/lib/types';
import { useTo } from '@/lib/tenant';

const TEXTY = ['TEXT', 'RICH_TEXT', 'MARKDOWN'];

/**
 * Editor de una entrada, un idioma a la vez (cabecera X-Locale), con control optimista (`version`), flujo editorial,
 * programación, historial de versiones y asistente de IA.
 */
export default function EntryEditor() {
    const to = useTo();
    const { type: apiId, id } = useParams();
    const [params, setParams] = useSearchParams();
    const navigate = useNavigate();
    const { types, current, can } = useProject();
    const type = types.find((t) => t.apiId === apiId);
    const defaultLocale = current?.attributes.defaultLocale ?? 'es';
    const locales = current?.attributes.locales ?? [defaultLocale];
    const locale = params.get('locale') && locales.includes(params.get('locale')!) ? params.get('locale')! : defaultLocale;
    const isNew = !id;

    const { data, loading, error, reload } = useApi<Doc<Res<Entry>>>(isNew || !type ? null : `api/v1/entries/${type.apiId}/${id}`, undefined, locale);
    const entry = data?.data.attributes;
    const [values, setValues] = useState<Values>({});
    const [slug, setSlug] = useState('');
    const [seo, setSeo] = useState<Values>({});
    const [dirty, setDirty] = useState(false);
    const [busy, setBusy] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [scheduleOpen, setScheduleOpen] = useState(false);
    const [scheduleAt, setScheduleAt] = useState('');
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [historyOpen, setHistoryOpen] = useState(false);

    useEffect(() => {
        if (!entry) return;
        setValues(entry.values ?? {}); setSlug(entry.slug ?? ''); setSeo((entry.seo as Values) ?? {}); setDirty(false);
    }, [entry]);
    useEffect(() => { if (isNew) { setValues({}); setSlug(''); setSeo({}); setDirty(false); } }, [isNew, apiId]);

    const readOnly = isNew ? !can('entries:create') : !can('entries:update');
    const update = (next: Values) => { setValues(next); setDirty(true); };
    const setLocale = (l: string) => {
        if (dirty && !window.confirm('Hay cambios sin guardar en este idioma. ¿Cambiar de idioma y descartarlos?')) return;
        setParams(l === defaultLocale ? {} : { locale: l }, { replace: true });
    };

    const save = async () => {
        if (!type) return;
        setBusy(true); setSaveError(null);
        try {
            const body = { slug: slug.trim() || undefined, values, seo: Object.keys(seo).length ? seo : undefined };
            if (isNew) {
                const r = await api.post<Doc<Res<Entry>>>(`api/v1/entries/${type.apiId}`, body, locale);
                toast.success('Entrada creada');
                setDirty(false);
                navigate(to(`/content/${type.apiId}/${r.data.id}${locale !== defaultLocale ? `?locale=${locale}` : ''}`), { replace: true });
            } else {
                await api.patch(`api/v1/entries/${type.apiId}/${id}`, { ...body, version: entry?.version }, locale);
                toast.success('Guardado');
                setDirty(false);
                await reload();
            }
        } catch (e) { setSaveError(errorMessage(e)); } finally { setBusy(false); }
    };

    const action = async (fn: () => Promise<unknown>, ok: string) => {
        setBusy(true);
        try { await fn(); toast.success(ok); await reload(); } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
    };
    const publish = (at?: string) => action(() => api.post(`api/v1/entries/${apiId}/${id}/publish`, at ? { at } : {}), at ? 'Publicación programada' : 'Publicada');
    const setStatus = (status: string) => action(() => api.post(`api/v1/entries/${apiId}/${id}/status`, { status }), 'Estado actualizado');

    const title = useMemo(() => (entry && type ? entryTitle({ ...entry, values }, type) : 'Nueva entrada'), [entry, values, type]);
    if (!type) return types.length === 0 ? null : <Alert variant="destructive">Tipo de contenido desconocido: {apiId}</Alert>;

    return (
        <div className="grid gap-6">
            <PageHeader
                title={isNew ? `Nueva entrada · ${type.name}` : title}
                description={entry ? `Versión ${entry.version} · actualizada ${formatDate(entry.updatedAt)}${entry.publishAt ? ` · programada para ${formatDate(entry.publishAt)}` : ''}` : undefined}
                actions={
                    <div className="flex items-center gap-2">
                        {entry && <StatusBadge value={entry.status} />}
                        {!readOnly && <Button onClick={save} disabled={busy || (!dirty && !isNew)}>{busy ? 'Guardando…' : 'Guardar'}</Button>}
                        {!isNew && can('entries:publish') && <Button variant="outline" onClick={() => publish()} disabled={busy || dirty}><Send />Publicar</Button>}
                        {!isNew && (
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild><Button size="icon" variant="ghost" aria-label="Más acciones"><MoreHorizontal /></Button></DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    {can('entries:publish') && <DropdownMenuItem onClick={() => setScheduleOpen(true)}><CalendarClock />Programar publicación</DropdownMenuItem>}
                                    {can('entries:publish') && <DropdownMenuItem onClick={() => setStatus('IN_REVIEW')}>Enviar a revisión</DropdownMenuItem>}
                                    {can('entries:publish') && <DropdownMenuItem onClick={() => setStatus('DRAFT')}>Volver a borrador (despublicar)</DropdownMenuItem>}
                                    {can('entries:publish') && <DropdownMenuItem onClick={() => setStatus('ARCHIVED')}>Archivar</DropdownMenuItem>}
                                    <DropdownMenuItem onClick={() => setHistoryOpen(true)}><History />Historial de versiones</DropdownMenuItem>
                                    {can('entries:delete') && (<><DropdownMenuSeparator /><DropdownMenuItem className="text-destructive" onClick={() => setDeleteOpen(true)}><Trash2 />Eliminar</DropdownMenuItem></>)}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        )}
                    </div>
                }
            />
            {locales.length > 1 && (
                <Tabs value={locale} onValueChange={setLocale}>
                    <TabsList>{locales.map((l) => <TabsTrigger key={l} value={l}>{l}{l === defaultLocale ? ' (principal)' : ''}</TabsTrigger>)}</TabsList>
                </Tabs>
            )}
            <QueryState loading={!isNew && loading} error={isNew ? null : error} onRetry={reload}>
                <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
                    <div className="grid content-start gap-6">
                        <Card>
                            <CardContent className="grid gap-5 pt-6">
                                {type.kind !== 'SINGLE' && (
                                    <div className="grid gap-1.5">
                                        <span className="text-sm font-medium">Slug</span>
                                        <Input className="font-mono" value={slug} disabled={readOnly} onChange={(e) => { setSlug(e.target.value); setDirty(true); }} placeholder="se-genera-si-lo-dejas-vacio" />
                                    </div>
                                )}
                                {type.fields.map((f) => (
                                    <FieldShell key={f.name} field={f} extra={!readOnly && TEXTY.includes(f.type) && can('ai:use') && (
                                        <RewriteMenu text={String(values[f.name] ?? '')} locale={locale} onResult={(t) => update({ ...values, [f.name]: t })} />
                                    )}>
                                        <FieldInput field={f} value={values[f.name]} onChange={(v) => update({ ...values, [f.name]: v })} types={types} disabled={readOnly || (locale !== defaultLocale && !f.localized)} />
                                    </FieldShell>
                                ))}
                            </CardContent>
                        </Card>
                        {saveError && <Alert variant="destructive">{saveError}</Alert>}
                    </div>
                    <div className="grid content-start gap-6">
                        {!readOnly && can('ai:use') && (
                            <AiPanel type={type} entryId={id} locale={locale} locales={locales} values={values} onValues={update}
                                onSeo={(s) => { setSeo({ ...seo, title: s.title, description: s.description, keywords: s.keywords }); if (!slug) setSlug(s.slug); setDirty(true); }} />
                        )}
                        <Card>
                            <CardHeader><CardTitle>SEO</CardTitle></CardHeader>
                            <CardContent className="grid gap-3">
                                <Field label="Título SEO"><Input value={String(seo.title ?? '')} disabled={readOnly} maxLength={70} onChange={(e) => { setSeo({ ...seo, title: e.target.value }); setDirty(true); }} /></Field>
                                <Field label="Descripción"><Textarea rows={3} value={String(seo.description ?? '')} disabled={readOnly} maxLength={170} onChange={(e) => { setSeo({ ...seo, description: e.target.value }); setDirty(true); }} /></Field>
                                <Field label="Palabras clave (separadas por comas)">
                                    <Input value={Array.isArray(seo.keywords) ? (seo.keywords as string[]).join(', ') : String(seo.keywords ?? '')} disabled={readOnly}
                                        onChange={(e) => { setSeo({ ...seo, keywords: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) }); setDirty(true); }} />
                                </Field>
                            </CardContent>
                        </Card>
                    </div>
                </div>
            </QueryState>

            <FormDialog open={scheduleOpen} onOpenChange={setScheduleOpen} title="Programar publicación" description="Se publicará automáticamente en esa fecha y hora (tu zona horaria)."
                submitLabel="Programar" canSubmit={!!scheduleAt && new Date(scheduleAt).getTime() > Date.now()} onSubmit={async () => { await publish(new Date(scheduleAt).toISOString()); }}>
                <Field label="Fecha y hora"><Input type="datetime-local" value={scheduleAt} onChange={(e) => setScheduleAt(e.target.value)} /></Field>
            </FormDialog>
            <ConfirmDialog open={deleteOpen} onOpenChange={setDeleteOpen} title="Eliminar entrada" description="La entrada deja de estar disponible en la API en todos los idiomas." confirmLabel="Eliminar" destructive
                onConfirm={async () => { await api.del(`api/v1/entries/${apiId}/${id}`); toast.success('Entrada eliminada'); navigate(to(`/content/${apiId}`), { replace: true }); }} />
            {!isNew && <VersionsSheet open={historyOpen} onOpenChange={setHistoryOpen} apiId={type.apiId} id={id!} canRestore={can('entries:update')} onRestored={reload} />}
        </div>
    );
}

function VersionsSheet({ open, onOpenChange, apiId, id, canRestore, onRestored }: { open: boolean; onOpenChange: (o: boolean) => void; apiId: string; id: string; canRestore: boolean; onRestored: () => void }) {
    const { data, loading, error, reload } = useApi<Doc<Res<EntryVersion>[]>>(open ? `api/v1/entries/${apiId}/${id}/versions` : null);
    const [busy, setBusy] = useState<number | null>(null);
    const restore = async (v: number) => {
        setBusy(v);
        try { await api.post(`api/v1/entries/${apiId}/${id}/versions/${v}/restore`, {}); toast.success(`Versión ${v} restaurada como nueva versión`); onOpenChange(false); onRestored(); }
        catch (e) { toast.error(errorMessage(e)); } finally { setBusy(null); }
    };
    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent className="overflow-y-auto">
                <SheetHeader><SheetTitle>Historial de versiones</SheetTitle></SheetHeader>
                <div className="grid gap-2 p-4">
                    <QueryState loading={loading} error={error} onRetry={reload}>
                        {(data?.data ?? []).map((v) => (
                            <Card key={v.id}>
                                <CardContent className="flex items-center justify-between gap-2 pt-4 text-sm">
                                    <div className="grid">
                                        <span className="font-medium">Versión {v.attributes.version} <StatusBadge value={v.attributes.status} /></span>
                                        <span className="text-xs text-muted-foreground">{formatDate(v.attributes.createdAt)}{v.attributes.author ? ` · ${v.attributes.author}` : ''}</span>
                                    </div>
                                    {canRestore && <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => restore(v.attributes.version)}>{busy === v.attributes.version ? '…' : 'Restaurar'}</Button>}
                                </CardContent>
                            </Card>
                        ))}
                        {data && data.data.length === 0 && <p className="text-sm text-muted-foreground">Sin versiones anteriores.</p>}
                    </QueryState>
                </div>
            </SheetContent>
        </Sheet>
    );
}
