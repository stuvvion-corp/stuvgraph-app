import { ArrowDown, ArrowUp, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Field } from '@/components/shared/form-dialog';
import { NativeSelect } from '@/components/shared/native-select';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useApi } from '@/hooks/use-api';
import { useProject } from '@/hooks/use-project';
import { api, errorMessage } from '@/lib/api';
import { FIELD_LABELS, FIELD_TYPES, type AiDraft, type ContentKind, type ContentModelProposal, type ContentType, type Doc, type FieldDef, type FieldType, type Res } from '@/lib/types';
import { useTo } from '@/lib/tenant';

const TEXTUAL: FieldType[] = ['TEXT', 'RICH_TEXT', 'MARKDOWN', 'SLUG', 'EMAIL', 'URL'];
const NUMERIC: FieldType[] = ['INTEGER', 'NUMBER'];
const numOrNull = (s: string) => (s.trim() === '' || Number.isNaN(Number(s)) ? null : Number(s));
const toApiId = (s: string) => s.normalize('NFD').replace(/\p{M}+/gu, '').replace(/[^a-zA-Z0-9]+(.)?/g, (_, c: string | undefined) => (c ? c.toUpperCase() : '')).replace(/^[^a-zA-Z]+/, '').replace(/^./, (c) => c.toLowerCase()).slice(0, 64);

/** Limpia la definición antes de enviarla: solo las propiedades que aplican al tipo de campo. */
function clean(f: FieldDef): FieldDef {
    const v = f.validation ?? {};
    const validation = {
        ...(TEXTUAL.includes(f.type) ? { minLength: v.minLength ?? null, maxLength: v.maxLength ?? null, pattern: v.pattern || null } : {}),
        ...(NUMERIC.includes(f.type) ? { min: v.min ?? null, max: v.max ?? null } : {}),
        ...(f.type === 'ENUM' ? { options: (v.options ?? []).filter(Boolean) } : {}),
    };
    return {
        name: f.name.trim(), label: f.label.trim() || f.name.trim(), type: f.type,
        required: !!f.required, localized: !!f.localized, unique: !!f.unique, description: f.description || null,
        validation: Object.keys(validation).length ? validation : null,
        references: f.type === 'REFERENCE' ? f.references ?? [] : null,
        many: (f.type === 'REFERENCE' || f.type === 'MEDIA') ? !!f.many : false,
        component: f.type === 'COMPONENT' ? f.component ?? null : null,
        repeatable: f.type === 'COMPONENT' ? !!f.repeatable : false,
        components: f.type === 'DYNAMIC_ZONE' ? f.components ?? [] : null,
    };
}

function Multi({ options, value, onChange }: { options: Array<{ value: string; label: string }>; value: string[]; onChange: (v: string[]) => void }) {
    if (options.length === 0) return <p className="text-xs text-muted-foreground">No hay tipos disponibles todavía.</p>;
    return (
        <div className="flex flex-wrap gap-3">
            {options.map((o) => (
                <label key={o.value} className="flex items-center gap-1.5 text-sm">
                    <Checkbox checked={value.includes(o.value)} onCheckedChange={(c) => onChange(c ? [...value, o.value] : value.filter((x) => x !== o.value))} />{o.label}
                </label>
            ))}
        </div>
    );
}

function FieldRow({ f, index, count, types, readOnly, onChange, onMove, onRemove }: {
    f: FieldDef; index: number; count: number; types: ContentType[]; readOnly: boolean;
    onChange: (f: FieldDef) => void; onMove: (d: -1 | 1) => void; onRemove: () => void;
}) {
    const set = (patch: Partial<FieldDef>) => onChange({ ...f, ...patch });
    const v = f.validation ?? {};
    const setV = (patch: Partial<NonNullable<FieldDef['validation']>>) => set({ validation: { ...v, ...patch } });
    const components = types.filter((t) => t.kind === 'COMPONENT').map((t) => ({ value: t.apiId, label: t.name }));
    const targets = types.filter((t) => t.kind !== 'COMPONENT').map((t) => ({ value: t.apiId, label: t.name }));
    return (
        <Card>
            <CardContent className="grid gap-3 pt-6">
                <div className="grid gap-3 md:grid-cols-[1fr_1fr_1fr_auto]">
                    <Field label="Nombre (API)"><Input value={f.name} disabled={readOnly} onChange={(e) => set({ name: e.target.value })} placeholder="title" /></Field>
                    <Field label="Etiqueta"><Input value={f.label} disabled={readOnly} onChange={(e) => set({ label: e.target.value })} placeholder="Título" /></Field>
                    <Field label="Tipo">
                        <NativeSelect value={f.type} disabled={readOnly} onChange={(e) => set({ type: e.target.value as FieldType })}>
                            {FIELD_TYPES.map((t) => <option key={t} value={t}>{FIELD_LABELS[t]}</option>)}
                        </NativeSelect>
                    </Field>
                    {!readOnly && (
                        <div className="flex items-end gap-1">
                            <Button type="button" size="icon" variant="ghost" disabled={index === 0} onClick={() => onMove(-1)} aria-label="Subir"><ArrowUp /></Button>
                            <Button type="button" size="icon" variant="ghost" disabled={index === count - 1} onClick={() => onMove(1)} aria-label="Bajar"><ArrowDown /></Button>
                            <Button type="button" size="icon" variant="ghost" onClick={onRemove} aria-label="Quitar"><Trash2 /></Button>
                        </div>
                    )}
                </div>
                <div className="flex flex-wrap gap-4 text-sm">
                    <label className="flex items-center gap-1.5"><Checkbox disabled={readOnly} checked={!!f.required} onCheckedChange={(c) => set({ required: !!c })} />Obligatorio</label>
                    <label className="flex items-center gap-1.5"><Checkbox disabled={readOnly} checked={!!f.localized} onCheckedChange={(c) => set({ localized: !!c })} />Traducible</label>
                    <label className="flex items-center gap-1.5"><Checkbox disabled={readOnly} checked={!!f.unique} onCheckedChange={(c) => set({ unique: !!c })} />Único</label>
                    {(f.type === 'REFERENCE' || f.type === 'MEDIA') && <label className="flex items-center gap-1.5"><Checkbox disabled={readOnly} checked={!!f.many} onCheckedChange={(c) => set({ many: !!c })} />Varios</label>}
                    {f.type === 'COMPONENT' && <label className="flex items-center gap-1.5"><Checkbox disabled={readOnly} checked={!!f.repeatable} onCheckedChange={(c) => set({ repeatable: !!c })} />Repetible</label>}
                </div>
                {TEXTUAL.includes(f.type) && (
                    <div className="grid gap-3 md:grid-cols-3">
                        <Field label="Longitud mínima"><Input type="number" disabled={readOnly} value={v.minLength ?? ''} onChange={(e) => setV({ minLength: numOrNull(e.target.value) })} /></Field>
                        <Field label="Longitud máxima"><Input type="number" disabled={readOnly} value={v.maxLength ?? ''} onChange={(e) => setV({ maxLength: numOrNull(e.target.value) })} /></Field>
                        <Field label="Patrón (regex)"><Input disabled={readOnly} value={v.pattern ?? ''} onChange={(e) => setV({ pattern: e.target.value })} /></Field>
                    </div>
                )}
                {NUMERIC.includes(f.type) && (
                    <div className="grid gap-3 md:grid-cols-2">
                        <Field label="Mínimo"><Input type="number" disabled={readOnly} value={v.min ?? ''} onChange={(e) => setV({ min: numOrNull(e.target.value) })} /></Field>
                        <Field label="Máximo"><Input type="number" disabled={readOnly} value={v.max ?? ''} onChange={(e) => setV({ max: numOrNull(e.target.value) })} /></Field>
                    </div>
                )}
                {f.type === 'ENUM' && (
                    <Field label="Opciones (una por línea)">
                        <Textarea rows={3} disabled={readOnly} value={(v.options ?? []).join('\n')} onChange={(e) => setV({ options: e.target.value.split('\n').map((s) => s.trim()) })} />
                    </Field>
                )}
                {f.type === 'REFERENCE' && <Field label="Tipos relacionados"><Multi options={targets} value={f.references ?? []} onChange={(references) => set({ references })} /></Field>}
                {f.type === 'COMPONENT' && (
                    <Field label="Componente">
                        <NativeSelect value={f.component ?? ''} disabled={readOnly} onChange={(e) => set({ component: e.target.value || null })}>
                            <option value="">Elige un componente…</option>
                            {components.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                        </NativeSelect>
                    </Field>
                )}
                {f.type === 'DYNAMIC_ZONE' && <Field label="Bloques permitidos"><Multi options={components} value={f.components ?? []} onChange={(c) => set({ components: c })} /></Field>}
            </CardContent>
        </Card>
    );
}

/** Crear o editar un tipo de contenido. Las reglas finales (nombres, referencias, componentes) las valida la API. */
export default function ContentTypeEditor() {
    const to = useTo();
    const { apiId } = useParams();
    const isNew = !apiId;
    const navigate = useNavigate();
    const { types, can, reloadTypes } = useProject();
    const readOnly = !can('content-types:create');
    const { data, loading, error, reload } = useApi<Doc<Res<ContentType>>>(isNew ? null : `api/v1/content-types/${encodeURIComponent(apiId!)}`);
    const [name, setName] = useState('');
    const [id, setId] = useState('');
    const [idTouched, setIdTouched] = useState(false);
    const [description, setDescription] = useState('');
    const [kind, setKind] = useState<ContentKind>('COLLECTION');
    const [fields, setFields] = useState<FieldDef[]>([]);
    const [busy, setBusy] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [brief, setBrief] = useState('');
    const [aiBusy, setAiBusy] = useState(false);

    useEffect(() => {
        const t = data?.data.attributes;
        if (!t) return;
        setName(t.name); setId(t.apiId); setDescription(t.description ?? ''); setKind(t.kind); setFields(t.fields);
    }, [data]);

    const addField = () => setFields((fs) => [...fs, { name: '', label: '', type: 'TEXT', required: false, localized: true }]);
    const move = (i: number, d: -1 | 1) => setFields((fs) => { const c = [...fs]; [c[i], c[i + d]] = [c[i + d], c[i]]; return c; });

    const propose = async () => {
        setAiBusy(true);
        try {
            const r = await api.post<AiDraft<ContentModelProposal>>('api/v1/ai/content-model', { description: brief });
            const p = r.result;
            setName(p.name); setId(p.apiId); setIdTouched(true); setDescription(p.description ?? ''); setKind(p.kind); setFields(p.fields);
            toast.success('Propuesta lista: revísala antes de guardar.');
        } catch (e) { toast.error(errorMessage(e)); } finally { setAiBusy(false); }
    };

    const save = async () => {
        setBusy(true); setSaveError(null);
        try {
            const body = { name: name.trim(), description: description.trim() || null, fields: fields.map(clean) };
            if (isNew) await api.post('api/v1/content-types', { ...body, apiId: id.trim(), kind });
            else await api.put(`api/v1/content-types/${encodeURIComponent(apiId!)}`, body);
            await reloadTypes();
            toast.success('Tipo guardado');
            if (isNew) navigate(to(`/content-types/${id.trim()}`), { replace: true }); else void reload();
        } catch (e) { setSaveError(errorMessage(e)); } finally { setBusy(false); }
    };

    return (
        <div className="grid gap-6">
            <PageHeader
                title={isNew ? 'Nuevo tipo de contenido' : name || apiId!}
                description={isNew ? 'Empieza desde cero o describe lo que necesitas y deja que la IA proponga los campos.' : 'Cambiar campos no borra datos existentes; los campos quitados dejan de mostrarse.'}
                actions={!readOnly && <Button onClick={save} disabled={busy || !name.trim() || (isNew && !id.trim())}>{busy ? 'Guardando…' : 'Guardar'}</Button>}
            />
            <QueryState loading={!isNew && loading} error={isNew ? null : error} onRetry={reload}>
                {isNew && can('ai:use') && (
                    <Card>
                        <CardHeader><CardTitle className="flex items-center gap-2"><Sparkles className="size-4" />Proponer con IA</CardTitle></CardHeader>
                        <CardContent className="grid gap-3">
                            <Textarea rows={3} value={brief} onChange={(e) => setBrief(e.target.value)} placeholder="Ej.: artículos de blog con título, resumen, cuerpo, imagen destacada, autor y etiquetas" />
                            <div><Button variant="outline" onClick={propose} disabled={aiBusy || brief.trim().length < 10}>{aiBusy ? 'Pensando…' : 'Proponer campos'}</Button></div>
                        </CardContent>
                    </Card>
                )}
                <Card>
                    <CardContent className="grid gap-4 pt-6 md:grid-cols-2">
                        <Field label="Nombre"><Input value={name} disabled={readOnly} onChange={(e) => { setName(e.target.value); if (isNew && !idTouched) setId(toApiId(e.target.value)); }} placeholder="Artículo" /></Field>
                        <Field label="API ID"><Input value={id} disabled={!isNew || readOnly} onChange={(e) => { setId(e.target.value); setIdTouched(true); }} placeholder="article" className="font-mono" /></Field>
                        <Field label="Clase">
                            <NativeSelect value={kind} disabled={!isNew || readOnly} onChange={(e) => setKind(e.target.value as ContentKind)}>
                                <option value="COLLECTION">Colección (muchas entradas)</option>
                                <option value="SINGLE">Única (una sola entrada, p. ej. Home)</option>
                                <option value="COMPONENT">Componente (bloque reutilizable)</option>
                            </NativeSelect>
                        </Field>
                        <Field label="Descripción"><Input value={description} disabled={readOnly} onChange={(e) => setDescription(e.target.value)} /></Field>
                    </CardContent>
                </Card>
                <div className="flex items-center justify-between">
                    <h2 className="text-lg font-semibold">Campos</h2>
                    {!readOnly && <Button variant="outline" onClick={addField}><Plus />Añadir campo</Button>}
                </div>
                {fields.length === 0 && <Alert>Sin campos todavía.</Alert>}
                {fields.map((f, i) => (
                    <FieldRow key={i} f={f} index={i} count={fields.length} types={types.filter((t) => t.apiId !== apiId)} readOnly={readOnly}
                        onChange={(nf) => setFields((fs) => fs.map((x, j) => (j === i ? nf : x)))}
                        onMove={(d) => move(i, d)} onRemove={() => setFields((fs) => fs.filter((_, j) => j !== i))} />
                ))}
                {saveError && <Alert variant="destructive">{saveError}</Alert>}
            </QueryState>
        </div>
    );
}
