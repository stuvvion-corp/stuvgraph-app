/** Herramientas SEO, AI Insights, plugins y analítica. */
import { api, ApiError } from '@/platform/api';
import { currentProject, invalidate, settings } from '../context';
import { listAll, projectLocales, upsertType } from '../content';
import { analyze, check, schema, SCHEMA_TYPES } from '../seo';
import { fail, json, page, redirect, route } from '../server';

// ------------------------------------------------------------------ SEO

type SeoCheck = { id: string; attributes: { url: string; score: number; result?: Record<string, any>; createdAt: string } };
const ago = (iso: string) => {
    const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
    const [n, u] = s < 60 ? [s, 'second'] : s < 3600 ? [Math.round(s / 60), 'minute'] : s < 86400 ? [Math.round(s / 3600), 'hour'] : [Math.round(s / 86400), 'day'];
    return `${n} ${u}${n === 1 ? '' : 's'} ago`;
};

route('get', '/{current_team}/seo', async (ctx) => {
    await currentProject(ctx.team);
    let history: SeoCheck[] = [];
    try { history = (await api.get<{ data: SeoCheck[] }>('api/v1/seo/checks')).data; } catch { /* sin historial */ }
    return page('admin/seo/index', {
        history: history.map((c) => ({ id: c.id, url: c.attributes.url, keyword: c.attributes.result?.keyword ?? null, score: c.attributes.score, grade: c.attributes.result?.grade ?? null, at: ago(c.attributes.createdAt) })),
        schemaTypes: SCHEMA_TYPES, dailyLimit: 60,
        searchConsole: { configured: false, report: null },
    });
});
route('post', '/{current_team}/seo/check', async (ctx) => {
    await currentProject(ctx.team);
    const url = String(ctx.data.url ?? '').trim();
    if (!url || url.length > 2000) return json({ message: 'The url field is required.', errors: { url: 'The url field is required.' } }, 422);
    try {
        const result = await check(url, ctx.data.keyword ?? null);
        const saved = (await api.post<{ data: { id: string } }>('api/v1/seo/checks', { url: result.final_url, score: result.score, result })).data;
        return json({ id: saved.id, result });
    } catch (e) {
        if (e instanceof ApiError && e.status === 429) return json({ message: 'You reached today’s limit of 60 checks. Try again tomorrow.' }, 429);
        return json({ message: e instanceof Error ? e.message : 'We could not fetch that page.' }, 422);
    }
});
route('get', '/{current_team}/seo/checks/{id}', async (ctx) => {
    await currentProject(ctx.team);
    const c = (await api.get<{ data: SeoCheck }>(`api/v1/seo/checks/${ctx.params.id}`)).data;
    return json({ id: c.id, result: c.attributes.result ?? {} });
});
route('post', '/{current_team}/seo/analyze', (ctx) => {
    const text = String(ctx.data.text ?? '');
    if (!text.trim()) return json({ message: 'The text field is required.', errors: { text: 'The text field is required.' } }, 422);
    if (text.length > 100000) return json({ message: 'The text may not be greater than 100000 characters.' }, 422);
    return json(analyze(text, ctx.data.keyword ?? null, ctx.data.lang ?? null));
});
route('post', '/{current_team}/seo/schema', (ctx) => {
    const type = String(ctx.data.type ?? '');
    if (!SCHEMA_TYPES.includes(type)) return json({ message: 'The selected type is invalid.' }, 422);
    try {
        const s = schema(type, (ctx.data.data ?? {}) as Record<string, any>);
        return json({ schema: s, script: `<script type="application/ld+json">\n${JSON.stringify(s, null, 4)}\n</script>` });
    } catch (e) { return json({ message: e instanceof Error ? e.message : 'Invalid data' }, 422); }
});
route(['get', 'post', 'delete'], '/{current_team}/seo/google/{action}', () => json({ message: 'Google Search Console is not connected for this project yet.' }, 422));

// ------------------------------------------------------------------ AI Insights (análisis del contenido)

type Insight = { id: string; attributes: { kind: string; severity: string; title: string; description: string; entryId?: string | null; contentType?: string | null; createdAt: string } };

route('get', '/{current_team}/ai-insights', async (ctx) => {
    const { defaultLocale } = await projectLocales(ctx.team);
    const [posts, pages] = await Promise.all([listAll('post', defaultLocale).catch(() => []), listAll('page', defaultLocale).catch(() => [])]);
    const src = (e: { id: string; attributes: { values: Record<string, unknown>; slug?: string | null } }) => ({ id: e.id, title: String(e.attributes.values.title ?? e.attributes.slug ?? '') });
    let raw: Insight[] = [];
    try { raw = (await api.get<{ data: Insight[] }>('api/v1/insights')).data; } catch { /* sin análisis */ }
    const byEntry = new Map<string, Insight[]>();
    raw.filter((i) => i.attributes.entryId).forEach((i) => byEntry.set(i.attributes.entryId!, [...(byEntry.get(i.attributes.entryId!) ?? []), i]));
    const insights = [...byEntry.entries()].map(([entryId, list]) => {
        const post = posts.find((p) => p.id === entryId);
        const pg = pages.find((p) => p.id === entryId);
        const penalty = list.reduce((s, i) => s + (i.attributes.severity === 'critical' ? 30 : i.attributes.severity === 'warning' ? 15 : 5), 0);
        return {
            id: entryId, llm_score: Math.max(0, 100 - penalty), llm_detection_result: list.map((i) => i.attributes.title).join(' · '),
            recommendations: list.map((i) => i.attributes.description), created_at: list[0].attributes.createdAt,
            post: post ? src(post) : null, page: pg ? src(pg) : null,
        };
    }).filter((i) => i.post || i.page);
    return page('admin/ai-insights/index', { insights, posts: posts.map(src), pages: pages.map(src) });
});
route('post', '/{current_team}/ai-insights/detect', async (ctx) => {
    await currentProject(ctx.team);
    if (!ctx.data.post_id && !ctx.data.page_id) return fail({ error: 'You must select a post or a page.' });
    await api.post('api/v1/insights/detect', {});
    return redirect(`/${ctx.team}/ai-insights`, 'AI Insights analysis complete.');
});

// ------------------------------------------------------------------ Asistente de IA: estructura de contenido a partir de una descripción

const aiError = (e: unknown) => (e instanceof ApiError
    ? json({ message: e.status === 402 ? 'Your plan does not include AI.' : e.status === 429 ? 'Monthly AI quota reached. Buy credits or enable billing the excess.' : e.message }, e.status)
    : json({ message: e instanceof Error ? e.message : 'AI request failed' }, 500));

route('post', '/{current_team}/ai/structure', async (ctx) => {
    await currentProject(ctx.team);
    const description = String(ctx.data.description ?? '').trim();
    if (!description) return json({ message: 'Describe what you want to build.' }, 422);
    try {
        const r = await api.post<any>('api/v1/ai/content-model', { description: description.slice(0, 2000) });
        return json({ proposal: r.result ?? r.data?.result ?? r });
    } catch (e) { return aiError(e); }
});
route('post', '/{current_team}/ai/structure/apply', async (ctx) => {
    await currentProject(ctx.team);
    const t = ctx.data.proposal as { apiId?: string; name?: string; description?: string | null; fields?: any[] } | undefined;
    if (!t?.apiId || !t.name || !Array.isArray(t.fields)) return json({ message: 'Invalid proposal.' }, 422);
    try {
        await upsertType({ apiId: t.apiId, name: t.name, description: t.description ?? null, kind: 'COLLECTION', fields: t.fields });
        return json({ ok: true, apiId: t.apiId });
    } catch (e) { return aiError(e); }
});

// ------------------------------------------------------------------ Plugins (estado por proyecto)

type PluginRow = { id: number; name: string; slug: string; version: string | null; author: string | null; description: string | null; is_active: boolean };
export async function pluginList(): Promise<PluginRow[]> {
    const conf = (await settings().catch(() => ({} as Record<string, any>))).plugins ?? {};
    return ((conf.items ?? []) as PluginRow[]).map((p, i) => ({ ...p, id: p.id ?? i + 1 }));
}
export async function togglePlugin(slug: string, active: boolean) {
    const conf = (await settings().catch(() => ({} as Record<string, any>))).plugins ?? {};
    const items = ((conf.items ?? []) as PluginRow[]).map((p) => (p.slug === slug ? { ...p, is_active: active } : p));
    if (!items.some((p) => p.slug === slug)) throw new ApiError(404, `Plugin '${slug}' not found.`);
    await api.patch('api/v1/settings/plugins', { ...conf, items });
    invalidate('settings');
}

route('get', '/{current_team}/plugins', async (ctx) => {
    await currentProject(ctx.team);
    return page('admin/plugins/index', { plugins: await pluginList() });
});
route('post', '/{current_team}/plugins/{slug}/toggle', async (ctx) => {
    await currentProject(ctx.team);
    const active = ctx.data.is_active === true || ctx.data.is_active === 'true' || ctx.data.is_active === 1 || ctx.data.is_active === '1';
    await togglePlugin(ctx.params.slug, active);
    return redirect(`/${ctx.team}/plugins`, `Plugin '${ctx.params.slug}' ${active ? 'activated' : 'deactivated'}.`);
});

// ------------------------------------------------------------------ Analítica (igual que el CMS: página sin datos todavía)

route('get', '/{current_team}/analytics', async (ctx) => { await currentProject(ctx.team); return page('admin/analytics/index'); });


