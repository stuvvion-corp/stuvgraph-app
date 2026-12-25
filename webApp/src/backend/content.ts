/**
 * Traducción entre el modelo del CMS (posts, páginas, grupos de campos, secciones por idioma) y el de la API
 * (tipos de contenido, componentes, zonas dinámicas y entradas con valores por idioma).
 */
import { api } from '@/platform/api';
import type { ContentType, Doc, Entry, FieldDef, PageMeta, Res } from '@/platform/types';
import { currentProject, invalidate, types } from './context';

export const SYSTEM_TYPES = ['post', 'page', 'legal', 'category'] as const;
export type Meta = {
    system?: boolean;
    item?: boolean;
    group?: { slug?: string; contentType?: string; standalone?: boolean; label?: string | null; icon?: string | null };
    module?: { group: string };
    fields?: Record<string, { ui?: string; options?: unknown; settings?: unknown; default?: unknown; instructions?: string | null; translatable?: boolean; required?: boolean }>;
};
export type TypeWithMeta = ContentType & { meta?: Meta; sortOrder?: number };
export type EntryRes = Res<Entry>;

export const metaOf = (t: ContentType): Meta => ((t as TypeWithMeta).meta ?? {}) as Meta;

/** Crea la estructura base (posts, páginas, legales, categorías) si al proyecto le falta. */
export async function ensureBase(): Promise<TypeWithMeta[]> {
    const list = (await types()) as TypeWithMeta[];
    if (SYSTEM_TYPES.every((id) => list.some((t) => t.apiId === id))) return list;
    await api.post('api/v1/content-types/bootstrap', {});
    invalidate('types');
    return (await types()) as TypeWithMeta[];
}

export async function projectLocales(team: string) {
    const p = await currentProject(team);
    return { locales: p.attributes.locales, defaultLocale: p.attributes.defaultLocale, project: p };
}

/** Todas las entradas de un tipo (paginando de 100 en 100; incluye borradores). */
export async function listAll(type: string, locale?: string, max = 2000): Promise<EntryRes[]> {
    const out: EntryRes[] = [];
    for (let page = 1; out.length < max; page++) {
        const r = await api.get<Doc<EntryRes[]>>(`api/v1/entries/${encodeURIComponent(type)}`, { 'page[size]': 100, 'page[number]': page, sort: '-createdAt' }, locale);
        out.push(...r.data);
        const meta = r.meta?.page as PageMeta | undefined;
        if (!meta || page >= meta.lastPage) break;
    }
    return out;
}

/** Bytes de toda la biblioteca de medios; null si no se puede leer. */
export async function mediaBytes(): Promise<number | null> {
    let bytes = 0;
    try {
        for (let page = 1, seen = 0; ; page++) {
            const r = await api.get<{ data: { attributes: { size: number } }[]; meta?: { page?: { total: number } } }>('api/v1/media', { 'page[size]': 100, 'page[number]': page });
            bytes += r.data.reduce((s, m) => s + (m.attributes.size ?? 0), 0);
            seen += r.data.length;
            if (!r.data.length || seen >= (r.meta?.page?.total ?? 0)) return bytes;
        }
    } catch { return null; }
}

export async function getEntry(type: string, id: string, locale?: string): Promise<EntryRes> {
    return (await api.get<Doc<EntryRes>>(`api/v1/entries/${encodeURIComponent(type)}/${encodeURIComponent(id)}`, undefined, locale)).data;
}

/** Valores de una entrada en cada idioma del proyecto (con caída al idioma principal, como hacía el CMS). */
export async function entryByLocale(type: string, id: string, locales: string[]): Promise<{ entry: EntryRes; values: Record<string, Record<string, any>> }> {
    const all = await Promise.all(locales.map((l) => getEntry(type, id, l)));
    return { entry: all[0], values: Object.fromEntries(locales.map((l, i) => [l, all[i].attributes.values as Record<string, any>])) };
}

export async function countOf(type: string, status?: string): Promise<number> {
    try {
        const r = await api.get<Doc<unknown[]>>(`api/v1/entries/${encodeURIComponent(type)}`, { 'page[size]': 1, 'filter[status]': status });
        return (r.meta?.page as PageMeta | undefined)?.total ?? 0;
    } catch { return 0; }
}

// ---- Estados: el CMS usa draft/published/archived/review en minúsculas
export const statusToCms = (s: string) => ({ DRAFT: 'draft', IN_REVIEW: 'review', SCHEDULED: 'scheduled', PUBLISHED: 'published', ARCHIVED: 'archived' } as Record<string, string>)[s] ?? s.toLowerCase();
export const statusFromCms = (s: string | undefined) => ({ draft: 'DRAFT', review: 'IN_REVIEW', pending: 'IN_REVIEW', scheduled: 'SCHEDULED', published: 'PUBLISHED', publish: 'PUBLISHED', active: 'PUBLISHED', archived: 'ARCHIVED' } as Record<string, string>)[(s ?? 'draft').toLowerCase()] ?? 'DRAFT';

/** Aplica el estado pedido tras guardar (publicar, programar, enviar a revisión, archivar o volver a borrador). */
export async function applyStatus(type: string, id: string, current: string, wanted: string, publishAt?: string | null) {
    if (wanted === 'SCHEDULED') { await api.post(`api/v1/entries/${type}/${id}/publish`, { at: publishAt }); return; }
    if (current === wanted) return;
    if (wanted === 'PUBLISHED') await api.post(`api/v1/entries/${type}/${id}/publish`, {});
    else await api.post(`api/v1/entries/${type}/${id}/status`, { status: wanted });
}

/** Limpia valores vacíos de formulario (`""` → sin valor) para que la validación de tipos no los rechace. */
export function clean(values: Record<string, any>): Record<string, any> {
    const out: Record<string, any> = {};
    Object.entries(values).forEach(([k, v]) => { if (v !== '' && v !== undefined) out[k] = v; });
    return out;
}

export function slugify(s: string): string {
    return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 190);
}

// ---------------------------------------------------------------- Grupos de campos (componentes)

/** Tipo de campo del CMS (widget) → tipo de la API (los mismos criterios que el importador). */
export function apiTypeOf(ui: string): FieldDef['type'] {
    switch (ui) {
        case 'text': case 'textarea': case 'email': case 'url': case 'color': case 'date': return 'TEXT';
        case 'wysiwyg': return 'RICH_TEXT';
        case 'number': return 'NUMBER';
        case 'repeater': return 'COMPONENT';
        default: return 'JSON';
    }
}

export function uiOf(t: ContentType, f: FieldDef): string {
    const ui = metaOf(t).fields?.[f.name]?.ui;
    if (ui) return ui;
    return ({ TEXT: 'text', RICH_TEXT: 'wysiwyg', MARKDOWN: 'textarea', NUMBER: 'number', INTEGER: 'number', EMAIL: 'email', URL: 'url', COLOR: 'color', DATE: 'date', MEDIA: 'image', COMPONENT: 'repeater', REFERENCE: 'relation', ENUM: 'select', BOOLEAN: 'checkbox' } as Record<string, string>)[f.type] ?? 'text';
}

export const isGroup = (t: ContentType) => t.kind === 'COMPONENT' && !metaOf(t).item;
export const groupContentType = (t: ContentType) => metaOf(t).group?.contentType ?? 'any';
export const moduleOf = (all: ContentType[], group: ContentType) => all.find((t) => metaOf(t).module?.group === group.apiId) ?? null;
export const groupSlug = (t: ContentType) => metaOf(t).group?.slug ?? t.apiId;

const TEXT_WIDGETS = ['text', 'textarea', 'wysiwyg'];

/**
 * Un campo con la forma del CMS. `localized` y `required` de la API son siempre false dentro de un componente (se validaría
 * cada idioma por separado), así que manda lo guardado en `meta`. Sin ese dato (grupos importados con versiones antiguas) un
 * texto se trata como traducible: tomarlo por compartido haría que editar un idioma sobrescribiera los demás.
 */
function cmsField(t: ContentType, f: FieldDef, order: number, all: ContentType[]): CmsField & { id: string; order: number } {
    const fm = metaOf(t).fields?.[f.name] ?? {};
    const ui = uiOf(t, f);
    const item = ui === 'repeater' && f.component ? all.find((x) => x.apiId === f.component) : undefined;
    return {
        id: f.name, name: f.name, label: f.label, type: ui, required: f.required || !!fm.required, order,
        options: fm.options ?? (f.validation?.options ? f.validation.options.map((o) => ({ label: o, value: o })) : null),
        settings: fm.settings ?? null, instructions: f.description ?? fm.instructions ?? null, default_value: (fm.default as string) ?? null,
        translatable: fm.translatable ?? (f.localized || TEXT_WIDGETS.includes(ui)),
        sub_fields: item ? item.fields.map((s, i) => cmsField(item, s, i, all)) : [],
    };
}

/** Campos de un grupo con la forma del CMS (incluidos subcampos de repetidores). */
export const cmsFields = (t: ContentType, all: ContentType[]) => t.fields.map((f, i) => cmsField(t, f, i, all));

/** Lo que el editor necesita de un campo y la API no guarda en su definición. */
const fieldMeta = (f: CmsField) => ({ ui: f.type, options: f.options ?? null, settings: f.settings ?? null, default: f.default_value ?? null, translatable: f.translatable, required: !!f.required });

type CmsField = { name: string; label: string; type: string; required?: boolean; options?: unknown; settings?: unknown; instructions?: string | null; default_value?: string | null; translatable?: boolean; sub_fields?: CmsField[] };

const fieldName = (n: string) => {
    const s = n.trim().replace(/[^A-Za-z0-9_]+/g, '_').replace(/^[^A-Za-z]+/, '');
    return (s ? s[0].toLowerCase() + s.slice(1) : 'field').slice(0, 64);
};
const pascal = (s: string) => s.replace(/(^|[-_\s]+)([a-zA-Z0-9])/g, (_, __, c: string) => c.toUpperCase());
export const apiIdFromSlug = (slug: string, suffix = '') => {
    const base = pascal(slugify(slug) || 'group');
    return (base[0].toLowerCase() + base.slice(1) + suffix).replace(/[^A-Za-z0-9]/g, '').replace(/^[^a-z]+/, 'g').slice(0, 64);
};

function definition(f: CmsField, component?: string): FieldDef {
    const type = apiTypeOf(f.type);
    const def: FieldDef = { name: fieldName(f.name), label: f.label || f.name, type, required: false, localized: !!f.translatable && ['TEXT', 'RICH_TEXT'].includes(type) } as FieldDef;
    if (f.instructions) (def as FieldDef & { description?: string }).description = f.instructions;
    if (type === 'COMPONENT') Object.assign(def, { component, repeatable: true, localized: false });
    return def;
}

/**
 * Guarda un grupo de campos como componente (y su ítem de repetidor por cada campo repetidor). Si es "standalone"
 * crea o actualiza también la colección de su módulo, y sincroniza las secciones de posts y páginas.
 */
export async function saveGroup(input: {
    apiId?: string; title: string; description?: string | null; content_type: string; is_standalone?: boolean;
    standalone_label?: string | null; standalone_icon?: string | null; is_active?: boolean; order?: number; fields: CmsField[];
}): Promise<string> {
    const all = (await types()) as TypeWithMeta[];
    const existing = input.apiId ? all.find((t) => t.apiId === input.apiId) : undefined;
    const slug = existing ? groupSlug(existing) : slugify(input.title);
    let apiId = existing?.apiId ?? apiIdFromSlug(slug, 'Section');
    if (!existing) { let n = 2; const base = apiId; while (all.some((t) => t.apiId === apiId)) apiId = `${base}${n++}`; }

    const fieldsMeta: Meta['fields'] = {};
    const defs: FieldDef[] = [];
    for (const f of input.fields) {
        const name = fieldName(f.name);
        fieldsMeta[name] = fieldMeta(f);
        if (f.type === 'repeater') {
            const itemId = `${apiId}${pascal(name)}Item`.slice(0, 64);
            const subMeta: Meta['fields'] = {};
            (f.sub_fields ?? []).forEach((s) => { subMeta[fieldName(s.name)] = fieldMeta(s); });
            await upsertType({ apiId: itemId, name: `${input.title} · ${f.label}`, kind: 'COMPONENT', fields: (f.sub_fields ?? []).map((s) => definition(s)), meta: { item: true, fields: subMeta } });
            defs.push(definition(f, itemId));
        } else defs.push(definition(f));
    }
    const meta: Meta = {
        ...(existing ? metaOf(existing) : {}),
        group: { slug, contentType: input.content_type, standalone: !!input.is_standalone, label: input.standalone_label ?? null, icon: input.standalone_icon ?? null },
        fields: fieldsMeta,
    };
    await upsertType({ apiId, name: input.title, description: input.description ?? null, kind: 'COMPONENT', fields: defs, meta, active: input.is_active ?? true, sortOrder: input.order ?? 0 });

    // Módulo propio (colección con entradas) para grupos "standalone".
    invalidate('types');
    const fresh = (await types()) as TypeWithMeta[];
    const mod = moduleOf(fresh, fresh.find((t) => t.apiId === apiId)!);
    if (input.is_standalone) {
        const modId = mod?.apiId ?? uniqueId(fresh, apiIdFromSlug(slug));
        await upsertType({
            apiId: modId, name: input.standalone_label || input.title, kind: 'COLLECTION',
            fields: [{ name: 'title', label: 'Título', type: 'TEXT', required: true } as FieldDef, { name: 'sections', label: 'Secciones', type: 'DYNAMIC_ZONE', localized: true, components: [apiId] } as FieldDef],
            meta: { module: { group: apiId } }, active: input.is_active ?? true,
        });
    }
    await syncSections();
    return apiId;
}

function uniqueId(all: ContentType[], base: string) {
    let id = SYSTEM_TYPES.includes(base as never) ? `cpt${base[0].toUpperCase()}${base.slice(1)}` : base; let n = 2;
    const b = id; while (all.some((t) => t.apiId === id)) id = `${b}${n++}`;
    return id;
}

export async function upsertType(t: { apiId: string; name: string; description?: string | null; kind: ContentType['kind']; fields: FieldDef[]; meta?: Meta; active?: boolean; sortOrder?: number }) {
    const all = await types();
    if (all.some((x) => x.apiId === t.apiId)) {
        await api.put(`api/v1/content-types/${t.apiId}`, { name: t.name, description: t.description ?? null, fields: t.fields, meta: t.meta, active: t.active, sortOrder: t.sortOrder });
    } else {
        await api.post('api/v1/content-types', { apiId: t.apiId, name: t.name, description: t.description ?? null, kind: t.kind, fields: t.fields, meta: t.meta ?? {}, sortOrder: t.sortOrder ?? 0 });
    }
    invalidate('types');
}

/** Las secciones de posts y páginas admiten los grupos activos asignados a ese tipo (o a todos). */
export async function syncSections() {
    invalidate('types');
    const all = (await types()) as TypeWithMeta[];
    for (const target of ['post', 'page'] as const) {
        const t = all.find((x) => x.apiId === target);
        if (!t) continue;
        const allowed = all.filter((g) => isGroup(g) && g.active !== false && ['any', target].includes(groupContentType(g))).map((g) => g.apiId);
        const current = t.fields.find((f) => f.name === 'sections');
        const others = t.fields.filter((f) => f.name !== 'sections');
        const next = allowed.length ? [...others, { name: 'sections', label: 'Secciones', type: 'DYNAMIC_ZONE', localized: true, components: allowed } as FieldDef] : others;
        if (JSON.stringify(current?.components ?? []) !== JSON.stringify(allowed) || (!allowed.length && current)) {
            await api.put(`api/v1/content-types/${target}`, { name: t.name, description: t.description ?? null, fields: next });
        }
    }
    invalidate('types');
}

export async function deleteGroup(apiId: string) {
    let all = (await types()) as TypeWithMeta[];
    const g = all.find((t) => t.apiId === apiId);
    if (!g) return;
    const mod = moduleOf(all, g);
    // Se quita de las secciones antes de borrar (la API impide borrar un componente en uso).
    await upsertType({ apiId: g.apiId, name: g.name, description: g.description, kind: 'COMPONENT', fields: g.fields, meta: metaOf(g), active: false });
    await syncSections();
    if (mod) await api.del(`api/v1/content-types/${mod.apiId}`);
    await api.del(`api/v1/content-types/${apiId}`);
    invalidate('types');
    all = (await types()) as TypeWithMeta[];
    for (const f of g.fields) if (f.component && all.some((t) => t.apiId === f.component)) await api.del(`api/v1/content-types/${f.component}`).catch(() => undefined);
    invalidate('types');
}

// ---------------------------------------------------------------- Secciones (zona dinámica ↔ secciones del CMS)

type Block = Record<string, any> & { __component: string };

/** `sections` por idioma → secciones del CMS (`cpt_id`, `data` del idioma principal y `locales`). */
export function toCmsSections(byLocale: Record<string, Record<string, any>>, defaultLocale: string, all: ContentType[]) {
    const base = ((byLocale[defaultLocale]?.sections ?? []) as Block[]);
    return base.map((block, i) => {
        const g = all.find((t) => t.apiId === block.__component);
        const strip = (b?: Block) => { if (!b) return {}; const { __component: _c, ...rest } = b; return rest; };
        return {
            section_id: String(i), cpt_id: block.__component, group_slug: g ? groupSlug(g) : block.__component, group_title: g?.name ?? block.__component,
            order: i, data: strip(block),
            locales: Object.fromEntries(Object.entries(byLocale).map(([loc, v]) => [loc, strip(((v.sections ?? []) as Block[])[i])])),
        };
    });
}

type CmsSection = { cpt_id?: string | number; field_group_id?: string | number; order?: number; data?: Record<string, any>; locales?: Record<string, Record<string, any>> };

/** Secciones del CMS → `sections` del idioma pedido. */
export function fromCmsSections(sections: CmsSection[] | undefined, locale: string): Block[] {
    return [...(sections ?? [])]
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
        .map((s) => ({ __component: String(s.cpt_id ?? s.field_group_id), ...clean({ ...(s.data ?? {}), ...(s.locales?.[locale] ?? {}) }) }))
        .filter((b) => b.__component && b.__component !== 'undefined');
}

/** Grupos disponibles para un tipo con la forma `availableGroups` de los editores. */
export async function availableGroups(target: 'post' | 'page' | 'any', locales: string[], defaultLocale: string) {
    const all = (await types()) as TypeWithMeta[];
    const groups = all.filter((g) => isGroup(g) && g.active !== false && (target === 'any' || ['any', target].includes(groupContentType(g))))
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    return Promise.all(groups.map(async (g) => {
        const mod = moduleOf(all, g);
        const entries = mod ? await listAll(mod.apiId, defaultLocale, 200).catch(() => []) : [];
        return {
            id: g.apiId, title: g.name, slug: groupSlug(g), is_standalone: !!metaOf(g).group?.standalone, standalone_label: metaOf(g).group?.label ?? null,
            entries: entries.map((e) => {
                const block = ((e.attributes.values.sections ?? []) as Block[]).find((b) => b.__component === g.apiId) ?? ({} as Block);
                const { __component: _c, ...data } = block;
                return { id: e.id, title: String(e.attributes.values.title ?? e.attributes.slug ?? ''), data, locales: { [defaultLocale]: data } };
            }),
            fields: cmsFields(g, all),
        };
    }));
}
