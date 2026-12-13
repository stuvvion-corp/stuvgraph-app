/** Biblioteca de medios del CMS sobre los medios de la API (subida directa a S3 con URL firmada). */
import { api, ApiError } from '@/platform/api';
import { uploadMedia } from '@/platform/media';
import type { Media, Res } from '@/platform/types';
import { currentProject, invalidate, settings } from '../context';
import { projectLocales, slugify } from '../content';
import { back, fail, json, route, type Ctx } from '../server';

type Folder = { id: string; name: string; slug: string; parent_id: string | null; children?: Folder[] };

function item(m: Res<Media>, locale: string) {
    const a = m.attributes;
    return {
        id: m.id, folder_id: a.folder || null, name: a.title || a.fileName.replace(/\.[^.]+$/, ''), file_name: a.fileName, mime_type: a.mimeType, size: a.size,
        custom_properties: { alt: a.alt?.[locale] ?? Object.values(a.alt ?? {})[0] ?? '', title: a.title ?? '', caption: '', description: '' },
        original_url: a.url, thumb_url: a.url, large_url: a.url, webp_url: a.url, created_at: a.createdAt,
    };
}

/** Carpetas: las que tienen archivos (API) más las creadas vacías (ajustes del proyecto). Rutas tipo `a/b`. */
async function folderPaths(): Promise<string[]> {
    const fromApi = (await api.get<{ data: string[] }>('api/v1/media/folders').catch(() => ({ data: [] as string[] }))).data;
    const saved = ((await settings().catch(() => ({} as Record<string, any>))).storage?.folders ?? []) as string[];
    const all = new Set<string>();
    [...fromApi, ...saved].filter(Boolean).forEach((p) => { const parts = p.split('/'); parts.forEach((_, i) => all.add(parts.slice(0, i + 1).join('/'))); });
    return [...all].sort();
}
const toFolder = (path: string): Folder => {
    const parts = path.split('/');
    return { id: path, name: parts[parts.length - 1], slug: slugify(parts[parts.length - 1]), parent_id: parts.length > 1 ? parts.slice(0, -1).join('/') : null };
};
async function saveFolderList(paths: string[]) {
    const storage = (await settings().catch(() => ({} as Record<string, any>))).storage ?? {};
    await api.patch('api/v1/settings/storage', { ...storage, folders: [...new Set(paths)].sort() });
    invalidate('settings');
}

const teamFor = async (ctx: Ctx) => { await currentProject(ctx.team); return projectLocales(ctx.team); };

route('get', '/{current_team}/media', async (ctx) => {
    const { defaultLocale } = await teamFor(ctx);
    const pageNo = Number(ctx.query.get('page') ?? 1) || 1;
    const r = await api.get<{ data: Res<Media>[]; meta?: { page?: { number: number; size: number; total: number } } }>('api/v1/media', {
        'page[number]': pageNo, 'page[size]': 40, 'filter[folder]': ctx.query.get('folder_id') ?? undefined, 'filter[search]': ctx.query.get('search') ?? undefined,
    });
    const total = r.meta?.page?.total ?? r.data.length;
    return json({ data: r.data.filter((m) => m.attributes.status === 'ready' || m.attributes.status === 'READY').map((m) => item(m, defaultLocale)), current_page: pageNo, last_page: Math.max(1, Math.ceil(total / 40)), total });
});
route('post', '/{current_team}/media', async (ctx) => {
    const { defaultLocale } = await teamFor(ctx);
    const file = ctx.data.file;
    if (!(file instanceof File)) return fail({ file: 'The file field is required.' });
    const folder = typeof ctx.data.folder_id === 'string' && ctx.data.folder_id !== 'null' ? ctx.data.folder_id : undefined;
    return json(item(await uploadMedia(file, folder), defaultLocale), 201);
});
const metadata = async (ctx: Ctx, id: string) => {
    const { defaultLocale } = await teamFor(ctx);
    const current = (await api.get<{ data: Res<Media> }>(`api/v1/media/${id}`)).data;
    const body: Record<string, unknown> = {};
    if (ctx.data.title !== undefined) body.title = ctx.data.title || null;
    if (ctx.data.alt !== undefined) body.alt = { ...(current.attributes.alt ?? {}), [defaultLocale]: String(ctx.data.alt ?? '') };
    if (ctx.data.folder_id !== undefined) body.folder = ctx.data.folder_id || '';
    const updated = (await api.patch<{ data: Res<Media> }>(`api/v1/media/${id}`, body)).data;
    return json(item(updated, defaultLocale));
};
route('put', '/{current_team}/media/{media}', (ctx) => metadata(ctx, ctx.params.media));
route('patch', '/{current_team}/media/{media}/metadata', (ctx) => metadata(ctx, ctx.params.media));
route('patch', '/admin/media/{media}/metadata', (ctx) => metadata(ctx, ctx.params.media));
const notYet = () => json({ message: 'Replacing or cropping a file in place is not available yet: upload the new version instead.' }, 422);
route(['post', 'patch'], '/{current_team}/media/{media}/replace', notYet);
route(['post', 'patch'], '/admin/media/{media}/replace', notYet);
route(['patch', 'post'], '/{current_team}/media/{media}/crop', notYet);
route(['patch', 'post'], '/admin/media/{media}/crop', notYet);
route('delete', '/{current_team}/media/{media}', async (ctx) => {
    await teamFor(ctx);
    await api.del(`api/v1/media/${ctx.params.media}`);
    return json({ deleted: true });
});

// Carpetas
route('get', '/{current_team}/media-folders', async (ctx) => {
    await teamFor(ctx);
    const flat = (await folderPaths()).map(toFolder);
    const byId = new Map(flat.map((f) => [f.id, { ...f, children: [] as Folder[] }]));
    const roots: Folder[] = [];
    byId.forEach((f) => { if (f.parent_id && byId.has(f.parent_id)) byId.get(f.parent_id)!.children!.push(f); else roots.push(f); });
    return json(roots);
});
route('post', '/{current_team}/media-folders', async (ctx) => {
    await teamFor(ctx);
    const name = String(ctx.data.name ?? '').trim().replace(/\//g, '-');
    if (!name) return fail({ name: 'The name field is required.' });
    const path = ctx.data.parent_id ? `${ctx.data.parent_id}/${name}` : name;
    await saveFolderList([...(await folderPaths()), path]);
    return back('Folder created.');
});
route('put', '/{current_team}/media-folders/{folder}', async (ctx) => {
    await teamFor(ctx);
    const from = ctx.params.folder;
    const name = String(ctx.data.name ?? '').trim().replace(/\//g, '-');
    if (!name) return fail({ name: 'The name field is required.' });
    const to = [...from.split('/').slice(0, -1), name].join('/');
    // Mueve los archivos de la carpeta (y subcarpetas) a la nueva ruta.
    for (let pageNo = 1; ; pageNo++) {
        const r = await api.get<{ data: Res<Media>[] }>('api/v1/media', { 'page[number]': 1, 'page[size]': 100, 'filter[folder]': from });
        const own = r.data.filter((m) => m.attributes.folder === from || m.attributes.folder.startsWith(`${from}/`));
        if (!own.length || pageNo > 50) break;
        for (const m of own) await api.patch(`api/v1/media/${m.id}`, { folder: to + m.attributes.folder.slice(from.length) });
    }
    await saveFolderList((await folderPaths()).map((p) => (p === from || p.startsWith(`${from}/`) ? to + p.slice(from.length) : p)));
    return back('Folder updated.');
});
route('delete', '/{current_team}/media-folders/{folder}', async (ctx) => {
    await teamFor(ctx);
    const r = await api.get<{ data: Res<Media>[] }>('api/v1/media', { 'page[size]': 1, 'filter[folder]': ctx.params.folder });
    if (r.data.length) throw new ApiError(409, 'The folder is not empty. Move or delete its files first.');
    const storage = (await settings().catch(() => ({} as Record<string, any>))).storage ?? {};
    await api.patch('api/v1/settings/storage', { ...storage, folders: ((storage.folders ?? []) as string[]).filter((p) => p !== ctx.params.folder && !p.startsWith(`${ctx.params.folder}/`)) });
    invalidate('settings');
    return back('Folder deleted.');
});

// Subidas temporales (campos de archivo de los formularios): se suben como medio normal.
route('post', '/{current_team}/temporary-uploads', async (ctx) => {
    const { defaultLocale } = await teamFor(ctx);
    const file = ctx.data.file;
    if (!(file instanceof File)) return fail({ file: 'The file field is required.' });
    return json(item(await uploadMedia(file, 'uploads'), defaultLocale), 201);
});
route('delete', '/{current_team}/temporary-uploads/{id}', async (ctx) => {
    await teamFor(ctx);
    await api.del(`api/v1/media/${ctx.params.id}`).catch(() => undefined);
    return json({ deleted: true });
});
