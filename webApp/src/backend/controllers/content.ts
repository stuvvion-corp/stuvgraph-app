/** Posts, páginas, categorías, legales, grupos de campos (ACF), entradas de módulos e idiomas. */
import { api, ApiError } from '@/platform/api';
import type { AiDraft, ApprovalProgress, EntryVersion, Res } from '@/platform/types';
import { invalidate, types } from '../context';
import {
    applyStatus, availableGroups, clean, cmsFields, deleteGroup, ensureBase, entryByLocale, fromCmsSections, getEntry, groupContentType,
    groupSlug, isGroup, listAll, metaOf, moduleOf, projectLocales, saveGroup, slugify, statusFromCms, statusToCms, toCmsSections,
    type EntryRes, type TypeWithMeta,
} from '../content';
import { back, fail, json, page, redirect, route, type Ctx } from '../server';

const FIELD_TYPES = ['text', 'textarea', 'wysiwyg', 'number', 'email', 'url', 'color', 'date', 'image', 'file', 'select', 'checkbox', 'radio', 'repeater', 'relation', 'product'];
const CONTENT_TYPES = { post: 'Posts', page: 'Pages', any: 'All content types' };

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}/i;

const ts = (e: EntryRes) => ({ created_at: e.attributes.createdAt, updated_at: e.attributes.updatedAt, published_at: e.attributes.publishedAt ?? null });

// ------------------------------------------------------------------ Posts y páginas (mismo modelo en el CMS)

type DocKind = 'post' | 'page';
const LABEL: Record<DocKind, string> = { post: 'Post', page: 'Page' };
const PLURAL: Record<DocKind, string> = { post: 'posts', page: 'pages' };

async function docList(kind: DocKind, locales: string[], defaultLocale: string) {
    const rows = await listAll(kind, defaultLocale);
    const others = locales.filter((l) => l !== defaultLocale);
    const translated = await Promise.all(others.map((l) => listAll(kind, l).catch(() => [] as EntryRes[])));
    return rows.map((e) => {
        const title: Record<string, string> = { [defaultLocale]: String(e.attributes.values.title ?? '') };
        const content: Record<string, string> = { [defaultLocale]: String(e.attributes.values.content ?? '') };
        others.forEach((l, i) => {
            const t = translated[i].find((x) => x.id === e.id);
            if (t) { title[l] = String(t.attributes.values.title ?? ''); content[l] = String(t.attributes.values.content ?? ''); }
        });
        return { id: e.id, title, content, slug: e.attributes.slug ?? '', status: statusToCms(e.attributes.status), pending_changes: !!e.attributes.pendingChanges, seo: e.attributes.seo ?? {}, ...ts(e) };
    });
}

/** Título, contenido y secciones por idioma con los nombres de campo del formulario. */
function docFields(values: Record<string, Record<string, any>>, locales: string[], defaultLocale: string, all: TypeWithMeta[]) {
    const out: Record<string, any> = { sections: toCmsSections(values, defaultLocale, all) };
    locales.forEach((l) => { out[`title_${l}`] = values[l]?.title ?? ''; out[`content_${l}`] = values[l]?.content ?? ''; });
    return out;
}

async function docForm(kind: DocKind, id: string, locales: string[], defaultLocale: string) {
    const ordered = [defaultLocale, ...locales.filter((l) => l !== defaultLocale)];
    const { entry, values } = await entryByLocale(kind, id, ordered);
    const { slug, seo, status, publishAt, pendingChanges } = entry.attributes;
    return {
        id: entry.id, slug: slug ?? '', seo: seo ?? {}, publish_at: publishAt ?? null,
        // Publicada con cambios que saldrán en una fecha: el formulario la trata como programada, y así guardar no pierde la fecha.
        status: status === 'PUBLISHED' && publishAt ? 'scheduled' : statusToCms(status),
        live: status === 'PUBLISHED', pending_changes: !!pendingChanges,
        ...docFields(values, ordered, defaultLocale, (await types()) as TypeWithMeta[]),
    };
}

/** Historial con la forma del formulario, para comparar y volver a cargar. Los idiomas sin traducir caen al principal, como en la API. */
async function docVersions(kind: DocKind, id: string, locales: string[], defaultLocale: string) {
    const all = (await types()) as TypeWithMeta[];
    const { data } = await api.get<{ data: Res<EntryVersion>[] }>(`api/v1/entries/${kind}/${id}/versions`);
    return data.map(({ attributes: v }) => {
        const values = Object.fromEntries(locales.map((l) => [l, { ...(v.data[defaultLocale] ?? {}), ...(v.data[l] ?? {}) }]));
        return {
            version: v.version, status: statusToCms(v.status), created_at: v.createdAt, author: v.author && !UUID.test(v.author) ? v.author : null,
            form: { seo: v.seo ?? {}, ...docFields(values, locales, defaultLocale, all) },
        };
    });
}

function validateDoc(d: Record<string, any>, defaultLocale: string): Record<string, string> | null {
    if (!String(d[`title_${defaultLocale}`] ?? '').trim()) return { [`title_${defaultLocale}`]: 'The title field is required.' };
    if (d.status === 'scheduled' && !(new Date(d.publish_at ?? '').getTime() > Date.now())) return { publish_at: 'Choose a future date and time.' };
    if (!d.status) return { status: 'The status field is required.' };
    return null;
}

/**
 * Lleva la entrada al estado pedido después de guardarla. Con `intent: 'pending'` los cambios quedan guardados sin salir al sitio.
 * Si el proyecto exige aprobación, pedir «publicada» o «programada» la envía a revisión.
 */
async function applyIntent(kind: DocKind, entry: EntryRes, d: Record<string, any>): Promise<string> {
    const { status, pendingChanges } = entry.attributes;
    const wanted = statusFromCms(d.status);
    if (d.intent === 'pending') return 'Saved. Visitors still see the published version.';
    if (wanted === 'PUBLISHED' || wanted === 'SCHEDULED') {
        const { data: approval } = await api.get<{ data: ApprovalProgress }>(`api/v1/entries/${kind}/${entry.id}/approvals`);
        if (approval.active && !approval.canPublish) {
            if (status !== 'PUBLISHED' && status !== 'IN_REVIEW') await applyStatus(kind, entry.id, status, 'IN_REVIEW');
            return 'Saved and sent for review. It can go live once every stage approves it.';
        }
    }
    // Publicada con cambios pendientes no es «ya publicada»: hay que publicar esos cambios.
    await applyStatus(kind, entry.id, pendingChanges ? 'PENDING' : status, wanted, d.publish_at);
    return '';
}

/** Guarda un post o página: idioma principal con todos los valores, el resto solo con lo traducible. */
async function saveDoc(kind: DocKind, ctx: Ctx, id?: string) {
    const { locales, defaultLocale } = await projectLocales(ctx.team);
    const d = ctx.data;
    const errors = validateDoc(d, defaultLocale);
    if (errors) return fail(errors);
    await ensureBase();
    const slug = d.slug ? slugify(String(d.slug)) : undefined;
    const valuesFor = (l: string) => clean({
        title: d[`title_${l}`] || (l === defaultLocale ? undefined : d[`title_${defaultLocale}`]),
        content: d[`content_${l}`] ?? undefined,
        ...(Array.isArray(d.sections) ? { sections: fromCmsSections(d.sections, l) } : {}),
    });
    const hasSectionsField = (await types()).find((t) => t.apiId === kind)?.fields.some((f) => f.name === 'sections');
    const strip = (v: Record<string, any>) => { if (!hasSectionsField) delete v.sections; return v; };
    const seo = d.seo && typeof d.seo === 'object' ? clean(d.seo) : undefined;
    // Programar cambios de algo publicado tampoco debe sacarlos antes de la fecha.
    const pending = d.intent === 'pending' || d.status === 'scheduled';
    let entry: EntryRes;
    if (id) {
        entry = (await api.patch<{ data: EntryRes }>(`api/v1/entries/${kind}/${id}`, { slug, values: strip(valuesFor(defaultLocale)), seo, pending }, defaultLocale)).data;
    } else {
        entry = (await api.post<{ data: EntryRes }>(`api/v1/entries/${kind}`, { slug: slug ?? slugify(String(d[`title_${defaultLocale}`])), values: strip(valuesFor(defaultLocale)), seo }, defaultLocale)).data;
    }
    for (const l of locales.filter((x) => x !== defaultLocale)) {
        if (d[`title_${l}`] || d[`content_${l}`] || Array.isArray(d.sections)) {
            entry = (await api.patch<{ data: EntryRes }>(`api/v1/entries/${kind}/${entry.id}`, { values: strip(valuesFor(l)), pending }, l)).data;
        }
    }
    const message = await applyIntent(kind, entry, d);
    if (id && d.stay) return back(message || 'Draft saved.');
    return redirect(`/${ctx.team}/${PLURAL[kind]}`, message || `${LABEL[kind]} ${id ? 'updated' : 'created'} successfully.`);
}

for (const kind of ['post', 'page'] as DocKind[]) {
    const base = `/{current_team}/${PLURAL[kind]}`;
    route('get', base, async (ctx) => {
        const { locales, defaultLocale } = await projectLocales(ctx.team);
        await ensureBase();
        return page(`admin/${PLURAL[kind]}/index`, {
            [PLURAL[kind]]: await docList(kind, locales, defaultLocale), locales, defaultLocale,
            availableGroups: await availableGroups(kind, locales, defaultLocale),
        });
    });
    route('get', `${base}/create`, async (ctx) => {
        const { locales, defaultLocale } = await projectLocales(ctx.team);
        await ensureBase();
        return page(`admin/${PLURAL[kind]}/create`, { locales, defaultLocale, availableGroups: await availableGroups(kind, locales, defaultLocale) });
    });
    route('post', base, (ctx) => saveDoc(kind, ctx));
    route('get', `${base}/{id}/edit`, async (ctx) => {
        const { locales, defaultLocale } = await projectLocales(ctx.team);
        return page(`admin/${PLURAL[kind]}/edit`, {
            [kind]: await docForm(kind, ctx.params.id, locales, defaultLocale), locales, defaultLocale,
            availableGroups: await availableGroups(kind, locales, defaultLocale),
        });
    });
    route('get', `${base}/{id}/edit-data`, async (ctx) => {
        const { locales, defaultLocale } = await projectLocales(ctx.team);
        return json({ [kind]: await docForm(kind, ctx.params.id, locales, defaultLocale) });
    });
    route('get', `${base}/{id}/versions`, async (ctx) => {
        const { locales, defaultLocale } = await projectLocales(ctx.team);
        return json({ versions: await docVersions(kind, ctx.params.id, locales, defaultLocale) });
    });
    /** Página completa a partir de una descripción, con la forma del formulario. No se guarda nada. */
    route('post', `${base}/generate`, async (ctx) => {
        const { defaultLocale } = await projectLocales(ctx.team);
        await ensureBase();
        const { result } = await api.post<AiDraft<Record<string, any>>>('api/v1/ai/generate', { contentType: kind, brief: ctx.data.brief, tone: ctx.data.tone, locale: defaultLocale });
        return json({ form: docFields({ [defaultLocale]: result }, [defaultLocale], defaultLocale, (await types()) as TypeWithMeta[]) });
    });
    route('get', `${base}/{id}`, async (ctx) => redirect(`/${ctx.team}/${PLURAL[kind]}/${ctx.params.id}/edit`));
    route('put', `${base}/{id}`, (ctx) => saveDoc(kind, ctx, ctx.params.id));
    route('delete', `${base}/{id}`, async (ctx) => {
        await api.del(`api/v1/entries/${kind}/${ctx.params.id}`);
        return redirect(`/${ctx.team}/${PLURAL[kind]}`, `${LABEL[kind]} deleted successfully.`);
    });
}

// ------------------------------------------------------------------ Categorías

const truthy = (v: unknown) => v === true || v === 1 || v === '1' || v === 'true' || v === 'on';

async function categories(locale: string) {
    const rows = await listAll('category', locale);
    const byId = new Map(rows.map((r) => [r.id, r]));
    const parentOf = (r: EntryRes) => {
        const p = r.attributes.values.parent as string | { id?: string } | null | undefined;
        return typeof p === 'string' ? p : p?.id ?? null;
    };
    return rows.map((r) => {
        const pid = parentOf(r);
        const parent = pid ? byId.get(pid) : undefined;
        return {
            id: r.id, name: String(r.attributes.values.name ?? ''), slug: r.attributes.slug ?? '', description: (r.attributes.values.description as string) ?? null,
            position: (r.attributes.values.position as number) ?? 0, is_enabled: r.attributes.values.enabled !== false, parent_id: pid,
            parent: parent ? { id: parent.id, name: String(parent.attributes.values.name ?? '') } : null, ...ts(r),
        };
    }).sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
}

async function saveCategory(ctx: Ctx, id?: string) {
    const d = ctx.data;
    if (!id && !String(d.name ?? '').trim()) return fail({ name: 'The name field is required.' });
    const { defaultLocale } = await projectLocales(ctx.team);
    await ensureBase();
    const current = id ? (await getEntry('category', id, defaultLocale)).attributes.values : {};
    const values = clean({
        ...current,
        ...(d.name !== undefined ? { name: d.name } : {}),
        ...(d.description !== undefined ? { description: d.description || undefined } : {}),
        ...(d.position !== undefined && d.position !== '' ? { position: Number(d.position) } : {}),
        ...(d.is_enabled !== undefined ? { enabled: truthy(d.is_enabled) } : {}),
        ...(d.parent_id !== undefined ? { parent: d.parent_id && d.parent_id !== id ? d.parent_id : undefined } : {}),
    });
    if (d.parent_id === null || d.parent_id === '') delete values.parent;
    const slug = d.slug ? slugify(String(d.slug)) : id ? undefined : slugify(String(d.name));
    if (id) await api.patch(`api/v1/entries/category/${id}`, { slug, values }, defaultLocale);
    else {
        const e = (await api.post<{ data: EntryRes }>('api/v1/entries/category', { slug, values }, defaultLocale)).data;
        await applyStatus('category', e.id, e.attributes.status, 'PUBLISHED');
    }
    return back(`Category ${id ? 'updated' : 'created'} successfully.`);
}

route('get', '/{current_team}/categories', async (ctx) => {
    const { defaultLocale } = await projectLocales(ctx.team);
    await ensureBase();
    return page('admin/categories/index', { categories: await categories(defaultLocale) });
});
route('get', '/{current_team}/categories/create', async (ctx) => {
    const { defaultLocale } = await projectLocales(ctx.team);
    return page('admin/categories/create', { categories: (await categories(defaultLocale)).sort((a, b) => a.name.localeCompare(b.name)) });
});
route('get', '/{current_team}/categories/{id}/edit', async (ctx) => {
    const { defaultLocale } = await projectLocales(ctx.team);
    const all = await categories(defaultLocale);
    return page('admin/categories/edit', { category: all.find((c) => c.id === ctx.params.id), categories: all });
});
route('get', '/{current_team}/categories/{id}', async (ctx) => {
    const { defaultLocale } = await projectLocales(ctx.team);
    const all = await categories(defaultLocale);
    return page('admin/categories/show', { category: all.find((c) => c.id === ctx.params.id), categories: all });
});
route('post', '/{current_team}/categories', (ctx) => saveCategory(ctx));
route('put', '/{current_team}/categories/{id}', (ctx) => saveCategory(ctx, ctx.params.id));
route('delete', '/{current_team}/categories/{id}', async (ctx) => {
    await api.del(`api/v1/entries/category/${ctx.params.id}`);
    return back('Category deleted successfully.');
});

// ------------------------------------------------------------------ Legales (activo = publicado)

async function legals(locale: string) {
    return (await listAll('legal', locale)).map((r) => ({
        id: r.id, title: String(r.attributes.values.title ?? ''), slug: r.attributes.slug ?? '', content: (r.attributes.values.content as string) ?? null,
        is_enabled: r.attributes.status === 'PUBLISHED', ...ts(r),
    })).sort((a, b) => a.title.localeCompare(b.title));
}

async function saveLegal(ctx: Ctx, id?: string) {
    const d = ctx.data;
    if (!id && !String(d.title ?? '').trim()) return fail({ title: 'The title field is required.' });
    const { defaultLocale } = await projectLocales(ctx.team);
    await ensureBase();
    const current = id ? await getEntry('legal', id, defaultLocale) : null;
    const values = clean({ ...(current?.attributes.values ?? {}), ...(d.title !== undefined ? { title: d.title } : {}), ...(d.content !== undefined ? { content: d.content ?? '' } : {}) });
    const slug = d.slug ? slugify(String(d.slug)) : id ? undefined : slugify(String(d.title));
    const e = id ? (await api.patch<{ data: EntryRes }>(`api/v1/entries/legal/${id}`, { slug, values }, defaultLocale)).data
        : (await api.post<{ data: EntryRes }>('api/v1/entries/legal', { slug, values }, defaultLocale)).data;
    const enabled = d.is_enabled === undefined ? (id ? e.attributes.status === 'PUBLISHED' : true) : truthy(d.is_enabled);
    await applyStatus('legal', e.id, e.attributes.status, enabled ? 'PUBLISHED' : 'DRAFT');
    return back(`Legal ${id ? 'updated' : 'created'} successfully.`);
}

route('get', '/{current_team}/legals', async (ctx) => {
    const { defaultLocale } = await projectLocales(ctx.team);
    await ensureBase();
    return page('admin/legals/index', { legals: await legals(defaultLocale) });
});
route('get', '/{current_team}/legals/create', () => page('admin/legals/create'));
route('get', '/{current_team}/legals/{id}/edit', async (ctx) => {
    const { defaultLocale } = await projectLocales(ctx.team);
    return page('admin/legals/edit', { legal: (await legals(defaultLocale)).find((l) => l.id === ctx.params.id) });
});
route('get', '/{current_team}/legals/{id}', async (ctx) => {
    const { defaultLocale } = await projectLocales(ctx.team);
    return page('admin/legals/show', { legal: (await legals(defaultLocale)).find((l) => l.id === ctx.params.id) });
});
route('post', '/{current_team}/legals', (ctx) => saveLegal(ctx));
route('put', '/{current_team}/legals/{id}', (ctx) => saveLegal(ctx, ctx.params.id));
route('delete', '/{current_team}/legals/{id}', async (ctx) => {
    await api.del(`api/v1/entries/legal/${ctx.params.id}`);
    return back('Legal deleted successfully.');
});

// ------------------------------------------------------------------ Grupos de campos (ACF)

function groupPayload(g: TypeWithMeta, all: TypeWithMeta[]) {
    const m = metaOf(g).group ?? {};
    return {
        id: g.apiId, title: g.name, slug: groupSlug(g), description: g.description ?? null, content_type: groupContentType(g), is_active: g.active !== false,
        is_standalone: !!m.standalone, standalone_label: m.label ?? null, standalone_icon: m.icon ?? null, order: g.sortOrder ?? 0,
        fields: cmsFields(g, all),
    };
}

function validateGroup(d: Record<string, any>) {
    const errors: Record<string, string> = {};
    if (!String(d.title ?? '').trim()) errors.title = 'The title field is required.';
    if (!['post', 'page', 'any'].includes(d.content_type)) errors.content_type = 'The selected content type is invalid.';
    (d.fields ?? []).forEach((f: any, i: number) => {
        if (!String(f.name ?? '').trim()) errors[`fields.${i}.name`] = 'The field name is required.';
        if (!FIELD_TYPES.includes(f.type)) errors[`fields.${i}.type`] = 'The selected type is invalid.';
    });
    return Object.keys(errors).length ? errors : null;
}

const groupInput = (d: Record<string, any>, apiId?: string) => ({
    apiId, title: d.title, description: d.description ?? null, content_type: d.content_type, is_standalone: truthy(d.is_standalone),
    standalone_label: d.standalone_label ?? null, standalone_icon: d.standalone_icon ?? null, is_active: d.is_active === undefined ? true : truthy(d.is_active),
    order: Number(d.order ?? 0), fields: (d.fields ?? []).map((f: any) => ({ ...f, translatable: truthy(f.translatable), sub_fields: f.sub_fields ?? [] })),
});

route('get', '/{current_team}/acf', async (ctx) => {
    await projectLocales(ctx.team);
    await ensureBase();
    const all = (await types()) as TypeWithMeta[];
    const groups = all.filter(isGroup).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)).map((g) => {
        const p = groupPayload(g, all);
        return { id: p.id, title: p.title, slug: p.slug, description: p.description, content_type: p.content_type, is_active: p.is_active, order: p.order, fields_count: g.fields.length };
    });
    return page('admin/acf/index', { groups, contentTypes: CONTENT_TYPES });
});
route('get', '/{current_team}/acf/create', async (ctx) => {
    await projectLocales(ctx.team);
    return page('admin/acf/edit', { group: null, fieldTypes: FIELD_TYPES, contentTypes: CONTENT_TYPES });
});
route('post', '/{current_team}/acf', async (ctx) => {
    const errors = validateGroup(ctx.data);
    if (errors) return fail(errors);
    await projectLocales(ctx.team);
    await ensureBase();
    await saveGroup(groupInput(ctx.data));
    return redirect(`/${ctx.team}/acf`, 'Field group created.');
});
const editGroup = async (ctx: Ctx) => {
    await projectLocales(ctx.team);
    const all = (await types()) as TypeWithMeta[];
    const g = all.find((t) => isGroup(t) && (t.apiId === ctx.params.acf || groupSlug(t) === ctx.params.acf));
    if (!g) throw new ApiError(404, 'Field group not found');
    return page('admin/acf/edit', { group: groupPayload(g, all), fieldTypes: FIELD_TYPES, contentTypes: CONTENT_TYPES });
};
route('get', '/{current_team}/acf/{acf}/edit', editGroup);
route('get', '/{current_team}/acf/{acf}', editGroup);
route('put', '/{current_team}/acf/{acf}', async (ctx) => {
    const errors = validateGroup(ctx.data);
    if (errors) return fail(errors);
    await projectLocales(ctx.team);
    await saveGroup(groupInput(ctx.data, ctx.params.acf));
    return redirect(`/${ctx.team}/acf`, 'Field group updated.');
});
route('delete', '/{current_team}/acf/{acf}', async (ctx) => {
    await projectLocales(ctx.team);
    await deleteGroup(ctx.params.acf);
    return redirect(`/${ctx.team}/acf`, 'Field group deleted.');
});

// ------------------------------------------------------------------ Entradas de módulos (grupos "standalone")

async function moduleFor(slug: string) {
    const all = (await types()) as TypeWithMeta[];
    const g = all.find((t) => isGroup(t) && (groupSlug(t) === slug || t.apiId === slug));
    if (!g) throw new ApiError(404, 'Module not found');
    const mod = moduleOf(all, g);
    if (!mod) throw new ApiError(404, 'This field group is not a standalone module');
    return { g, mod, all };
}

route('get', '/{current_team}/cpt/{cpt}', async (ctx) => {
    const { defaultLocale } = await projectLocales(ctx.team);
    const { g, mod } = await moduleFor(ctx.params.cpt);
    const m = metaOf(g).group ?? {};
    const entries = (await listAll(mod.apiId, defaultLocale)).map((e) => ({
        id: e.id, title: String(e.attributes.values.title ?? ''), slug: e.attributes.slug ?? '', status: e.attributes.status === 'PUBLISHED' ? 'published' : 'draft', created_at: e.attributes.createdAt,
    }));
    return page('admin/cpt/index', {
        current_team: ctx.team,
        cpt: { id: g.apiId, title: g.name, slug: groupSlug(g), standalone_label: m.label ?? null, standalone_icon: m.icon ?? null },
        entries,
    });
});

const cptForm = async (ctx: Ctx, id?: string) => {
    const { locales, defaultLocale } = await projectLocales(ctx.team);
    const { g, mod, all } = await moduleFor(ctx.params.cpt);
    const cpt = groupPayload(g, all);
    let entry = null;
    if (id) {
        const ordered = [defaultLocale, ...locales.filter((l) => l !== defaultLocale)];
        const { entry: e, values } = await entryByLocale(mod.apiId, id, ordered);
        entry = { id: e.id, title: String(e.attributes.values.title ?? ''), slug: e.attributes.slug ?? '', status: e.attributes.status === 'PUBLISHED' ? 'published' : 'draft', sections: toCmsSections(values, defaultLocale, all) };
    }
    return page('admin/cpt/edit', { current_team: ctx.team, cpt, entry, locales, defaultLocale });
};

async function saveCptEntry(ctx: Ctx, id?: string) {
    const d = ctx.data;
    if (!String(d.title ?? '').trim()) return fail({ title: 'The title field is required.' });
    if (!['draft', 'published'].includes(d.status)) return fail({ status: 'The selected status is invalid.' });
    const { locales, defaultLocale } = await projectLocales(ctx.team);
    const { mod } = await moduleFor(ctx.params.cpt);
    // `title` del módulo no es traducible en la API: solo se envía en el idioma principal (en los demás da 422 «unknown field»).
    const values = (l: string) => clean({ ...(l === defaultLocale ? { title: d.title } : {}), sections: fromCmsSections(d.sections, l) });
    const e = id ? (await api.patch<{ data: EntryRes }>(`api/v1/entries/${mod.apiId}/${id}`, { values: values(defaultLocale) }, defaultLocale)).data
        : (await api.post<{ data: EntryRes }>(`api/v1/entries/${mod.apiId}`, { slug: slugify(String(d.title)), values: values(defaultLocale) }, defaultLocale)).data;
    for (const l of locales.filter((x) => x !== defaultLocale)) await api.patch(`api/v1/entries/${mod.apiId}/${e.id}`, { values: values(l) }, l);
    await applyStatus(mod.apiId, e.id, e.attributes.status, statusFromCms(d.status));
    return redirect(`/${ctx.team}/cpt/${ctx.params.cpt}`, `Entry ${id ? 'updated' : 'created'}.`);
}

route('get', '/{current_team}/cpt/{cpt}/create', (ctx) => cptForm(ctx));
route('post', '/{current_team}/cpt/{cpt}', (ctx) => saveCptEntry(ctx));
route('get', '/{current_team}/cpt/{cpt}/{entry}', (ctx) => cptForm(ctx, ctx.params.entry));
route('put', '/{current_team}/cpt/{cpt}/{entry}', (ctx) => saveCptEntry(ctx, ctx.params.entry));
route('delete', '/{current_team}/cpt/{cpt}/{entry}', async (ctx) => {
    await projectLocales(ctx.team);
    const { mod } = await moduleFor(ctx.params.cpt);
    await api.del(`api/v1/entries/${mod.apiId}/${ctx.params.entry}`);
    return redirect(`/${ctx.team}/cpt/${ctx.params.cpt}`, 'Entry deleted.');
});

// ------------------------------------------------------------------ Idiomas (los del proyecto)

export const SUPPORTED_LANGUAGES: Record<string, string> = {
    en: 'English', es: 'Español', fr: 'Français', de: 'Deutsch', it: 'Italiano', pt: 'Português', nl: 'Nederlands', ru: 'Русский', zh: '中文', ja: '日本語', ko: '한국어', ar: 'العربية',
};

const languagesPage = async (ctx: Ctx) => {
    const { locales, defaultLocale } = await projectLocales(ctx.team);
    return page('admin/languages', { activeLocales: locales, defaultLocale, supportedLanguages: SUPPORTED_LANGUAGES });
};
const updateLanguages = async (ctx: Ctx) => {
    const { project } = await projectLocales(ctx.team);
    const locales = ([] as string[]).concat(ctx.data.locales ?? []).filter((l) => l in SUPPORTED_LANGUAGES);
    const def = String(ctx.data.default_locale ?? '');
    if (!locales.length) return fail({ locales: 'Select at least one language.' });
    if (!locales.includes(def)) return fail({ default_locale: 'The default language must be one of the active languages.' });
    await api.patch(`api/v1/projects/${project.id}`, { name: project.attributes.name, defaultLocale: def, locales });
    invalidate('projects');
    return back('Languages updated.');
};
route('get', '/{current_team}/languages', languagesPage);
route('post', '/{current_team}/languages', updateLanguages);
route('post', '/admin/languages', updateLanguages);
