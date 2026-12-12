import { Plus } from 'lucide-react';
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
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useApi } from '@/hooks/use-api';
import { api } from '@/lib/api';
import { formatDate, type ApiKey, type Doc, type Res } from '@/lib/types';

const PRESETS: Array<[string, string, string[]]> = [
    ['read', 'Solo lectura (sitio web, app)', ['content-types:read', 'entries:read', 'media:read']],
    ['preview', 'Lectura con borradores (previsualización)', ['content-types:read', 'entries:read', 'drafts:read', 'media:read']],
    ['write', 'Escritura de contenido (integraciones)', ['content-types:read', 'entries:*', 'drafts:read', 'media:*']],
    ['custom', 'Personalizado', []],
];
const ABILITY_LABELS: Record<string, string> = {
    '*': 'Todo (administración completa)', 'content-types:read': 'Leer tipos', 'content-types:create': 'Crear/editar tipos', 'drafts:read': 'Leer borradores',
    'entries:read': 'Leer entradas', 'entries:create': 'Crear entradas', 'entries:update': 'Editar entradas', 'entries:delete': 'Eliminar entradas', 'entries:publish': 'Publicar', 'entries:*': 'Todo sobre entradas',
    'media:read': 'Leer medios', 'media:upload': 'Subir medios', 'media:update': 'Editar medios', 'media:delete': 'Eliminar medios', 'media:*': 'Todo sobre medios',
    'ai:use': 'Usar IA', 'webhooks:manage': 'Gestionar webhooks',
};

/** Claves `cms_live_…`/`cms_test_…` para consumir la API desde webs, apps y tiendas. El token solo se ve al crearla. */
export default function ApiKeys() {
    const { data, loading, error, reload } = useApi<Doc<Res<ApiKey>[]>>('api/v1/api-keys');
    const grantable = ((data?.meta?.abilities as string[] | undefined) ?? Object.keys(ABILITY_LABELS));
    const [open, setOpen] = useState(false);
    const [name, setName] = useState('');
    const [environment, setEnvironment] = useState<'live' | 'test'>('live');
    const [preset, setPreset] = useState('read');
    const [abilities, setAbilities] = useState<string[]>(PRESETS[0][2]);
    const [expiresAt, setExpiresAt] = useState('');
    const [token, setToken] = useState<string | null>(null);
    const [revoking, setRevoking] = useState<Res<ApiKey> | null>(null);

    const choosePreset = (p: string) => { setPreset(p); const found = PRESETS.find(([k]) => k === p); if (found && p !== 'custom') setAbilities(found[2]); };
    const create = async () => {
        const r = await api.post<Doc<Res<ApiKey>>>('api/v1/api-keys', { name, environment, abilities, expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null });
        setToken(r.data.attributes.token ?? null);
        setName(''); setExpiresAt('');
        await reload();
    };

    return (
        <div className="grid gap-6">
            <PageHeader title="Claves API" description="Úsalas en tus webs, apps y tiendas con la cabecera Authorization: Bearer <clave>. Las de pruebas (test) son de solo lectura."
                actions={<Button onClick={() => setOpen(true)}><Plus />Nueva clave</Button>} />
            {token && (
                <Alert className="grid gap-2">
                    <span className="font-medium">Copia la clave ahora: no se volverá a mostrar.</span>
                    <code className="rounded bg-muted p-2 text-xs break-all">{token}</code>
                    <div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => navigator.clipboard.writeText(token).then(() => toast.success('Copiada'))}>Copiar</Button><Button size="sm" variant="ghost" onClick={() => setToken(null)}>Ya la guardé</Button></div>
                </Alert>
            )}
            <QueryState loading={loading} error={error} onRetry={reload}>
                {(data?.data.length ?? 0) === 0 ? <Alert>Sin claves todavía.</Alert> : (
                    <div className="glass-table">
                        <Table>
                            <TableHeader><TableRow><TableHead>Nombre</TableHead><TableHead>Prefijo</TableHead><TableHead>Entorno</TableHead><TableHead>Permisos</TableHead><TableHead>Último uso</TableHead><TableHead>Estado</TableHead><TableHead /></TableRow></TableHeader>
                            <TableBody>
                                {data!.data.map((k) => {
                                    const a = k.attributes;
                                    const expired = a.expiresAt && new Date(a.expiresAt).getTime() < Date.now();
                                    return (
                                        <TableRow key={k.id}>
                                            <TableCell className="font-medium">{a.name}</TableCell>
                                            <TableCell className="font-mono text-xs">{a.prefix}…</TableCell>
                                            <TableCell><StatusBadge value={a.environment} /></TableCell>
                                            <TableCell className="max-w-xs text-xs">{a.abilities.map((x) => ABILITY_LABELS[x] ?? x).join(', ')}</TableCell>
                                            <TableCell className="text-muted-foreground">{formatDate(a.lastUsedAt)}</TableCell>
                                            <TableCell><StatusBadge value={a.revokedAt ? 'REVOKED' : expired ? 'EXPIRED' : 'ACTIVE'} /></TableCell>
                                            <TableCell className="text-right">{!a.revokedAt && <Button size="sm" variant="outline" onClick={() => setRevoking(k)}>Revocar</Button>}</TableCell>
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </div>
                )}
            </QueryState>
            <FormDialog open={open} onOpenChange={setOpen} title="Nueva clave API" submitLabel="Crear clave" canSubmit={name.trim() !== '' && abilities.length > 0} onSubmit={create}>
                <Field label="Nombre"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Sitio web producción" /></Field>
                <Field label="Entorno">
                    <NativeSelect value={environment} onChange={(e) => setEnvironment(e.target.value as 'live' | 'test')}><option value="live">Producción (live)</option><option value="test">Pruebas (test, solo lectura)</option></NativeSelect>
                </Field>
                <Field label="Permisos">
                    <NativeSelect value={preset} onChange={(e) => choosePreset(e.target.value)}>{PRESETS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</NativeSelect>
                </Field>
                {preset === 'custom' && (
                    <div className="grid grid-cols-2 gap-2">
                        {grantable.map((ab) => (
                            <label key={ab} className="flex items-center gap-1.5 text-sm">
                                <Checkbox checked={abilities.includes(ab)} onCheckedChange={(c) => setAbilities(c ? [...abilities, ab] : abilities.filter((x) => x !== ab))} />{ABILITY_LABELS[ab] ?? ab}
                            </label>
                        ))}
                    </div>
                )}
                <Field label="Caduca (opcional)"><Input type="datetime-local" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} /></Field>
            </FormDialog>
            <ConfirmDialog open={!!revoking} onOpenChange={(o) => !o && setRevoking(null)} title="Revocar clave" description={`"${revoking?.attributes.name}" dejará de funcionar al instante. No se puede deshacer.`}
                confirmLabel="Revocar" destructive onConfirm={async () => { await api.del(`api/v1/api-keys/${revoking!.id}`); toast.success('Clave revocada'); await reload(); }} />
        </div>
    );
}
