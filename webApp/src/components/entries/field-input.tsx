import { ArrowDown, ArrowUp, ImagePlus, Link2, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { MediaPicker, MediaThumb } from '@/components/media/media-picker';
import { NativeSelect } from '@/components/shared/native-select';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { entryTitle, type ContentType, type Doc, type Entry, type FieldDef, type Media, type Res, type Values } from '@/lib/types';

type Props = { field: FieldDef; value: unknown; onChange: (v: unknown) => void; types: ContentType[]; disabled?: boolean; extra?: React.ReactNode };

const asString = (v: unknown) => (typeof v === 'string' ? v : v == null ? '' : String(v));
const asList = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : typeof v === 'string' && v ? [v] : []);

/** Etiqueta + control + ayuda; `extra` deja sitio a acciones (p. ej. IA) junto a la etiqueta. */
export function FieldShell({ field, children, extra, nested }: { field: FieldDef; children: React.ReactNode; extra?: React.ReactNode; nested?: boolean }) {
    return (
        <div className="grid gap-1.5">
            <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">{field.label || field.name}{field.required && <span className="text-destructive"> *</span>}{!nested && !field.localized && <Badge variant="outline" className="ml-2 text-[10px]">común a todos los idiomas</Badge>}</span>
                {extra}
            </div>
            {children}
            {field.description && <span className="text-xs text-muted-foreground">{field.description}</span>}
        </div>
    );
}

function MediaField({ field, value, onChange, disabled }: Props) {
    const [open, setOpen] = useState(false);
    const ids = asList(value);
    const [items, setItems] = useState<Record<string, Res<Media>>>({});
    useEffect(() => {
        ids.filter((id) => !items[id]).forEach((id) => {
            api.get<Doc<Res<Media>>>(`api/v1/media/${id}`).then((r) => setItems((m) => ({ ...m, [id]: r.data }))).catch(() => undefined);
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ids.join(',')]);
    const set = (next: string[]) => onChange(field.many ? next : next[0] ?? null);
    return (
        <div className="grid gap-2">
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {ids.map((id) => (
                    <div key={id} className="relative">
                        {items[id] ? <MediaThumb media={items[id]} /> : <div className="aspect-square rounded-md bg-muted" />}
                        {!disabled && <Button type="button" size="icon" variant="secondary" className="absolute top-1 right-1 size-6" onClick={() => set(ids.filter((x) => x !== id))} aria-label="Quitar"><X /></Button>}
                    </div>
                ))}
            </div>
            {!disabled && <div><Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}><ImagePlus />{ids.length ? 'Cambiar' : 'Elegir medio'}</Button></div>}
            <MediaPicker open={open} onOpenChange={setOpen} multiple={!!field.many} initial={ids} onPick={(picked) => {
                setItems((m) => ({ ...m, ...Object.fromEntries(picked.map((p) => [p.id, p])) }));
                set(field.many ? Array.from(new Set([...ids, ...picked.map((p) => p.id)])) : picked.map((p) => p.id));
            }} />
        </div>
    );
}

function ReferenceField({ field, value, onChange, types, disabled }: Props) {
    const targets = types.filter((t) => (field.references ?? []).includes(t.apiId));
    const ids = asList(value);
    const [labels, setLabels] = useState<Record<string, string>>({});
    const [open, setOpen] = useState(false);
    const [target, setTarget] = useState(targets[0]?.apiId ?? '');
    const [q, setQ] = useState('');
    const [results, setResults] = useState<Res<Entry>[]>([]);

    useEffect(() => {
        ids.filter((id) => !labels[id]).forEach(async (id) => {
            for (const t of targets) {
                try { const r = await api.get<Doc<Res<Entry>>>(`api/v1/entries/${t.apiId}/${id}`); setLabels((l) => ({ ...l, [id]: `${entryTitle(r.data.attributes, t)} · ${t.name}` })); return; } catch { /* probar el siguiente tipo */ }
            }
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ids.join(',')]);
    useEffect(() => {
        if (!open || !target) return;
        const h = setTimeout(() => {
            api.get<Doc<Res<Entry>[]>>(`api/v1/entries/${target}`, { 'filter[search]': q, 'page[size]': 20 }).then((r) => setResults(r.data)).catch(() => setResults([]));
        }, 250);
        return () => clearTimeout(h);
    }, [open, target, q]);

    const set = (next: string[]) => onChange(field.many ? next : next[0] ?? null);
    const type = types.find((t) => t.apiId === target);
    return (
        <div className="grid gap-2">
            <div className="flex flex-wrap gap-1">
                {ids.map((id) => (
                    <Badge key={id} variant="secondary" className="gap-1">{labels[id] ?? id.slice(0, 8)}{!disabled && <button type="button" onClick={() => set(ids.filter((x) => x !== id))} aria-label="Quitar"><X className="size-3" /></button>}</Badge>
                ))}
            </div>
            {!disabled && <div><Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}><Link2 />Relacionar</Button></div>}
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent>
                    <DialogHeader><DialogTitle>Relacionar {field.label}</DialogTitle></DialogHeader>
                    {targets.length > 1 && (
                        <NativeSelect value={target} onChange={(e) => setTarget(e.target.value)}>
                            {targets.map((t) => <option key={t.apiId} value={t.apiId}>{t.name}</option>)}
                        </NativeSelect>
                    )}
                    <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar" autoFocus />
                    <div className="grid max-h-80 gap-1 overflow-y-auto">
                        {results.map((r) => (
                            <button key={r.id} type="button" className="rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted" onClick={() => {
                                setLabels((l) => ({ ...l, [r.id]: `${entryTitle(r.attributes, type)} · ${type?.name ?? ''}` }));
                                set(field.many ? Array.from(new Set([...ids, r.id])) : [r.id]);
                                if (!field.many) setOpen(false);
                            }}>{entryTitle(r.attributes, type)} <span className="text-xs text-muted-foreground">{r.attributes.status}</span></button>
                        ))}
                        {results.length === 0 && <p className="text-sm text-muted-foreground">Sin resultados.</p>}
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}

/** Grupo de campos de un componente (recursivo). */
export function ComponentFields({ component, value, onChange, types, disabled }: { component?: ContentType; value: Values; onChange: (v: Values) => void; types: ContentType[]; disabled?: boolean }) {
    if (!component) return <p className="text-xs text-destructive">Componente no encontrado.</p>;
    return (
        <div className="grid gap-4">
            {component.fields.map((f) => (
                <FieldShell key={f.name} field={f} nested>
                    <FieldInput field={f} value={value[f.name]} onChange={(v) => onChange({ ...value, [f.name]: v })} types={types} disabled={disabled} />
                </FieldShell>
            ))}
        </div>
    );
}

function Reorder({ i, n, onMove, onRemove, disabled }: { i: number; n: number; onMove: (d: -1 | 1) => void; onRemove: () => void; disabled?: boolean }) {
    if (disabled) return null;
    return (
        <div className="flex gap-1">
            <Button type="button" size="icon" variant="ghost" disabled={i === 0} onClick={() => onMove(-1)} aria-label="Subir"><ArrowUp /></Button>
            <Button type="button" size="icon" variant="ghost" disabled={i === n - 1} onClick={() => onMove(1)} aria-label="Bajar"><ArrowDown /></Button>
            <Button type="button" size="icon" variant="ghost" onClick={onRemove} aria-label="Quitar"><Trash2 /></Button>
        </div>
    );
}

const swap = <T,>(list: T[], i: number, d: -1 | 1) => { const c = [...list]; [c[i], c[i + d]] = [c[i + d], c[i]]; return c; };

/** Control de edición para cada tipo de campo del motor de esquema de stuvgraph-api. */
export function FieldInput({ field, value, onChange, types, disabled }: Props) {
    const f = field;
    switch (f.type) {
        case 'TEXT': case 'SLUG': case 'EMAIL': case 'URL':
            return <Input type={f.type === 'EMAIL' ? 'email' : f.type === 'URL' ? 'url' : 'text'} value={asString(value)} disabled={disabled}
                className={f.type === 'SLUG' ? 'font-mono' : undefined} maxLength={f.validation?.maxLength ?? undefined} onChange={(e) => onChange(e.target.value)} />;
        case 'RICH_TEXT': case 'MARKDOWN':
            return <Textarea rows={f.type === 'RICH_TEXT' ? 10 : 8} value={asString(value)} disabled={disabled} className="font-mono text-sm"
                placeholder={f.type === 'RICH_TEXT' ? 'HTML' : 'Markdown'} onChange={(e) => onChange(e.target.value)} />;
        case 'COLOR':
            return <div className="flex items-center gap-2"><input type="color" value={asString(value) || '#000000'} disabled={disabled} onChange={(e) => onChange(e.target.value)} className="h-9 w-12 rounded border" /><Input value={asString(value)} disabled={disabled} onChange={(e) => onChange(e.target.value)} className="font-mono" /></div>;
        case 'INTEGER': case 'NUMBER':
            return <Input type="number" step={f.type === 'INTEGER' ? 1 : 'any'} value={value == null ? '' : String(value)} disabled={disabled}
                onChange={(e) => onChange(e.target.value === '' ? null : f.type === 'INTEGER' ? Math.trunc(Number(e.target.value)) : Number(e.target.value))} />;
        case 'BOOLEAN':
            return <Switch checked={value === true} disabled={disabled} onCheckedChange={(c) => onChange(!!c)} />;
        case 'DATE':
            return <Input type="date" value={asString(value).slice(0, 10)} disabled={disabled} onChange={(e) => onChange(e.target.value || null)} />;
        case 'DATETIME': {
            const local = (() => { const d = new Date(asString(value)); return Number.isNaN(d.getTime()) ? '' : new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); })();
            return <Input type="datetime-local" value={local} disabled={disabled} onChange={(e) => onChange(e.target.value ? new Date(e.target.value).toISOString() : null)} />;
        }
        case 'ENUM':
            return (
                <NativeSelect value={asString(value)} disabled={disabled} onChange={(e) => onChange(e.target.value || null)}>
                    <option value="">—</option>
                    {(f.validation?.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
                </NativeSelect>
            );
        case 'JSON':
            return <JsonInput value={value} onChange={onChange} disabled={disabled} />;
        case 'LOCATION': {
            const loc = (value && typeof value === 'object' ? value : {}) as { lat?: number; lng?: number };
            const set = (k: 'lat' | 'lng', s: string) => {
                const next = { ...loc, [k]: s === '' ? undefined : Number(s) };
                onChange(next.lat == null && next.lng == null ? null : next);
            };
            return <div className="grid grid-cols-2 gap-2"><Input type="number" step="any" placeholder="Latitud" value={loc.lat ?? ''} disabled={disabled} onChange={(e) => set('lat', e.target.value)} /><Input type="number" step="any" placeholder="Longitud" value={loc.lng ?? ''} disabled={disabled} onChange={(e) => set('lng', e.target.value)} /></div>;
        }
        case 'MEDIA':
            return <MediaField field={f} value={value} onChange={onChange} types={types} disabled={disabled} />;
        case 'REFERENCE':
            return <ReferenceField field={f} value={value} onChange={onChange} types={types} disabled={disabled} />;
        case 'COMPONENT': {
            const component = types.find((t) => t.apiId === f.component);
            if (!f.repeatable) {
                const v = (value && typeof value === 'object' && !Array.isArray(value) ? value : {}) as Values;
                return <Card><CardContent className="pt-6"><ComponentFields component={component} value={v} onChange={onChange} types={types} disabled={disabled} /></CardContent></Card>;
            }
            const list = (Array.isArray(value) ? value : []) as Values[];
            return (
                <div className="grid gap-2">
                    {list.map((item, i) => (
                        <Card key={i}><CardContent className="grid gap-3 pt-4">
                            <div className="flex items-center justify-between"><span className="text-xs text-muted-foreground">{component?.name} #{i + 1}</span>
                                <Reorder i={i} n={list.length} disabled={disabled} onMove={(d) => onChange(swap(list, i, d))} onRemove={() => onChange(list.filter((_, j) => j !== i))} /></div>
                            <ComponentFields component={component} value={item} onChange={(v) => onChange(list.map((x, j) => (j === i ? v : x)))} types={types} disabled={disabled} />
                        </CardContent></Card>
                    ))}
                    {!disabled && <div><Button type="button" size="sm" variant="outline" onClick={() => onChange([...list, {}])}><Plus />Añadir {component?.name ?? 'elemento'}</Button></div>}
                </div>
            );
        }
        case 'DYNAMIC_ZONE': {
            const blocks = (Array.isArray(value) ? value : []) as Values[];
            const allowed = types.filter((t) => (f.components ?? []).includes(t.apiId));
            return (
                <div className="grid gap-2">
                    {blocks.map((b, i) => {
                        const component = types.find((t) => t.apiId === b.__component);
                        return (
                            <Card key={i}><CardContent className="grid gap-3 pt-4">
                                <div className="flex items-center justify-between"><Badge variant="outline">{component?.name ?? String(b.__component)}</Badge>
                                    <Reorder i={i} n={blocks.length} disabled={disabled} onMove={(d) => onChange(swap(blocks, i, d))} onRemove={() => onChange(blocks.filter((_, j) => j !== i))} /></div>
                                <ComponentFields component={component} value={b} onChange={(v) => onChange(blocks.map((x, j) => (j === i ? { ...v, __component: b.__component } : x)))} types={types} disabled={disabled} />
                            </CardContent></Card>
                        );
                    })}
                    {!disabled && allowed.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                            {allowed.map((c) => <Button key={c.apiId} type="button" size="sm" variant="outline" onClick={() => onChange([...blocks, { __component: c.apiId }])}><Plus />{c.name}</Button>)}
                        </div>
                    )}
                </div>
            );
        }
        default:
            return <Input value={asString(value)} disabled={disabled} onChange={(e) => onChange(e.target.value)} />;
    }
}

function JsonInput({ value, onChange, disabled }: { value: unknown; onChange: (v: unknown) => void; disabled?: boolean }) {
    const [text, setText] = useState(() => (value == null ? '' : JSON.stringify(value, null, 2)));
    const [bad, setBad] = useState(false);
    return (
        <div className="grid gap-1">
            <Textarea rows={6} className="font-mono text-xs" value={text} disabled={disabled} onChange={(e) => {
                setText(e.target.value);
                if (!e.target.value.trim()) { setBad(false); onChange(null); return; }
                try { onChange(JSON.parse(e.target.value)); setBad(false); } catch { setBad(true); }
            }} />
            {bad && <span className="text-xs text-destructive">JSON no válido: no se guardará hasta corregirlo.</span>}
        </div>
    );
}
