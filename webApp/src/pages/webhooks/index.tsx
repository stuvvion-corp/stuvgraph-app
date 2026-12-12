import { MoreHorizontal, Plus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Field, FormDialog } from '@/components/shared/form-dialog';
import { NativeSelect } from '@/components/shared/native-select';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useApi } from '@/hooks/use-api';
import { api, errorMessage } from '@/lib/api';
import { formatDate, type Delivery, type Doc, type Res, type Webhook } from '@/lib/types';

const EVENT_LABELS: Record<string, string> = {
    '*': 'Todos los eventos', 'entry.*': 'Todas las entradas', 'media.*': 'Todos los medios',
    'entry.created': 'Entrada creada', 'entry.updated': 'Entrada actualizada', 'entry.deleted': 'Entrada eliminada', 'entry.published': 'Entrada publicada',
    'entry.unpublished': 'Entrada despublicada', 'entry.scheduled': 'Entrada programada', 'media.uploaded': 'Medio subido', 'media.deleted': 'Medio eliminado',
};

/** Aviso con el secreto recién creado o rotado: se muestra una sola vez. */
function SecretOnce({ secret, onClose }: { secret: string | null; onClose: () => void }) {
    if (!secret) return null;
    return (
        <Alert className="grid gap-2">
            <span className="font-medium">Guarda este secreto ahora: no se volverá a mostrar.</span>
            <code className="rounded bg-muted p-2 text-xs break-all">{secret}</code>
            <span className="text-xs text-muted-foreground">Verifica la firma X-Stuvgraph-Signature (o X-CMS-Signature) con HMAC-SHA256.</span>
            <div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => navigator.clipboard.writeText(secret).then(() => toast.success('Copiado'))}>Copiar</Button><Button size="sm" variant="ghost" onClick={onClose}>Ya lo guardé</Button></div>
        </Alert>
    );
}

export default function Webhooks() {
    const { data, loading, error, reload } = useApi<Doc<Res<Webhook>[]>>('api/v1/webhooks');
    const catalog = useApi<Doc<string[]>>('api/v1/webhooks/events');
    const [open, setOpen] = useState(false);
    const [editing, setEditing] = useState<Res<Webhook> | null>(null);
    const [deleting, setDeleting] = useState<Res<Webhook> | null>(null);
    const [deliveries, setDeliveries] = useState<Res<Webhook> | null>(null);
    const [secret, setSecret] = useState<string | null>(null);
    const [name, setName] = useState('');
    const [url, setUrl] = useState('');
    const [environment, setEnvironment] = useState('live');
    const [events, setEvents] = useState<string[]>(['entry.*']);
    const groups = ['*', 'entry.*', 'media.*'];
    const all = [...groups, ...(catalog.data?.data ?? [])];

    const startCreate = () => { setEditing(null); setName(''); setUrl(''); setEnvironment('live'); setEvents(['entry.*']); setOpen(true); };
    const startEdit = (w: Res<Webhook>) => { setEditing(w); setName(w.attributes.name); setUrl(w.attributes.url); setEvents(w.attributes.events); setOpen(true); };

    const submit = async () => {
        if (editing) {
            await api.patch(`api/v1/webhooks/${editing.id}`, { name, url, events });
            toast.success('Webhook actualizado');
        } else {
            const r = await api.post<Doc<Res<Webhook>>>('api/v1/webhooks', { name, url, events, environment });
            setSecret(r.data.attributes.secret ?? null);
        }
        await reload();
    };
    const run = async (fn: () => Promise<unknown>, ok: string) => { try { await fn(); toast.success(ok); await reload(); } catch (e) { toast.error(errorMessage(e)); } };

    return (
        <div className="grid gap-6">
            <PageHeader title="Webhooks" description="Avisa a tus sistemas (web, apps, tiendas, búsqueda) cuando cambia el contenido. Solo HTTPS; reintentos automáticos hasta 1 h."
                actions={<Button onClick={startCreate}><Plus />Nuevo webhook</Button>} />
            <SecretOnce secret={secret} onClose={() => setSecret(null)} />
            <QueryState loading={loading} error={error} onRetry={reload}>
                {(data?.data.length ?? 0) === 0 ? <Alert>Sin webhooks todavía.</Alert> : (
                    <div className="glass-table">
                        <Table>
                            <TableHeader><TableRow><TableHead>Nombre</TableHead><TableHead>URL</TableHead><TableHead>Eventos</TableHead><TableHead>Estado</TableHead><TableHead /></TableRow></TableHeader>
                            <TableBody>
                                {data!.data.map((w) => (
                                    <TableRow key={w.id}>
                                        <TableCell className="font-medium">{w.attributes.name} <StatusBadge value={w.attributes.environment} /></TableCell>
                                        <TableCell className="max-w-xs truncate font-mono text-xs">{w.attributes.url}</TableCell>
                                        <TableCell className="text-xs">{w.attributes.events.map((e) => EVENT_LABELS[e] ?? e).join(', ')}</TableCell>
                                        <TableCell><StatusBadge value={w.attributes.active ? 'ACTIVE' : 'INACTIVE'} /></TableCell>
                                        <TableCell className="text-right">
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild><Button size="icon" variant="ghost" aria-label={`Acciones de ${w.attributes.name}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
                                                <DropdownMenuContent align="end">
                                                    <DropdownMenuItem onClick={() => startEdit(w)}>Editar</DropdownMenuItem>
                                                    <DropdownMenuItem onClick={() => run(() => api.post(`api/v1/webhooks/${w.id}/test`, {}), 'Prueba enviada: mira las entregas')}>Enviar prueba</DropdownMenuItem>
                                                    <DropdownMenuItem onClick={() => setDeliveries(w)}>Ver entregas</DropdownMenuItem>
                                                    <DropdownMenuItem onClick={() => run(() => api.patch(`api/v1/webhooks/${w.id}`, { active: !w.attributes.active }), w.attributes.active ? 'Desactivado' : 'Activado')}>{w.attributes.active ? 'Desactivar' : 'Activar'}</DropdownMenuItem>
                                                    <DropdownMenuItem onClick={async () => { try { const r = await api.post<Doc<Res<Webhook>>>(`api/v1/webhooks/${w.id}/rotate-secret`, {}); setSecret(r.data.attributes.secret ?? null); } catch (e) { toast.error(errorMessage(e)); } }}>Rotar secreto</DropdownMenuItem>
                                                    <DropdownMenuSeparator />
                                                    <DropdownMenuItem className="text-destructive" onClick={() => setDeleting(w)}>Eliminar</DropdownMenuItem>
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                )}
            </QueryState>
            <FormDialog open={open} onOpenChange={setOpen} title={editing ? 'Editar webhook' : 'Nuevo webhook'} submitLabel={editing ? 'Guardar' : 'Crear'}
                canSubmit={name.trim() !== '' && url.startsWith('https://') && events.length > 0} onSubmit={submit}>
                <Field label="Nombre"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Revalidar sitio web" /></Field>
                <Field label="URL (https)"><Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://mi-sitio.com/api/revalidate" /></Field>
                {!editing && (
                    <Field label="Entorno">
                        <NativeSelect value={environment} onChange={(e) => setEnvironment(e.target.value)}><option value="live">Producción (live)</option><option value="test">Pruebas (test)</option></NativeSelect>
                    </Field>
                )}
                <Field label="Eventos">
                    <div className="grid grid-cols-2 gap-2">
                        {all.map((ev) => (
                            <label key={ev} className="flex items-center gap-1.5 text-sm">
                                <Checkbox checked={events.includes(ev)} onCheckedChange={(c) => setEvents(c ? [...events, ev] : events.filter((x) => x !== ev))} />{EVENT_LABELS[ev] ?? ev}
                            </label>
                        ))}
                    </div>
                </Field>
            </FormDialog>
            <ConfirmDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)} title="Eliminar webhook" description={`Dejarán de enviarse avisos a ${deleting?.attributes.url}.`} confirmLabel="Eliminar" destructive
                onConfirm={async () => { await api.del(`api/v1/webhooks/${deleting!.id}`); toast.success('Webhook eliminado'); await reload(); }} />
            {deliveries && <Deliveries webhook={deliveries} onClose={() => setDeliveries(null)} />}
        </div>
    );
}

function Deliveries({ webhook, onClose }: { webhook: Res<Webhook>; onClose: () => void }) {
    const { data, loading, error, reload } = useApi<Doc<Res<Delivery>[]>>(`api/v1/webhooks/${webhook.id}/deliveries`, { limit: 50 });
    return (
        <Sheet open onOpenChange={(o) => !o && onClose()}>
            <SheetContent className="overflow-y-auto sm:max-w-xl">
                <SheetHeader><SheetTitle>Entregas · {webhook.attributes.name}</SheetTitle></SheetHeader>
                <div className="grid gap-2 p-4">
                    <div><Button size="sm" variant="outline" onClick={reload}>Actualizar</Button></div>
                    <QueryState loading={loading} error={error} onRetry={reload}>
                        {(data?.data ?? []).map((d) => {
                            const a = d.attributes;
                            const state = a.delivered ? 'DELIVERED' : a.nextAttemptAt ? 'RETRYING' : 'FAILED';
                            return (
                                <div key={d.id} className="grid gap-0.5 rounded-md border p-2 text-sm">
                                    <div className="flex items-center justify-between"><span className="font-mono text-xs">{a.eventType}</span><StatusBadge value={state} /></div>
                                    <span className="text-xs text-muted-foreground">{formatDate(a.createdAt)} · {a.attempts} intento(s){a.responseCode ? ` · HTTP ${a.responseCode}` : ''}{a.nextAttemptAt ? ` · próximo ${formatDate(a.nextAttemptAt)}` : ''}</span>
                                    {a.lastError && <span className="text-xs text-destructive">{a.lastError}</span>}
                                </div>
                            );
                        })}
                        {data && data.data.length === 0 && <p className="text-sm text-muted-foreground">Sin entregas todavía.</p>}
                    </QueryState>
                </div>
            </SheetContent>
        </Sheet>
    );
}
