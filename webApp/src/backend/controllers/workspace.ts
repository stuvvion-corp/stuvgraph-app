/**
 * Panel, asistente inicial, proyectos (equipos), perfil, apariencia, observabilidad y usuarios/roles.
 * Usuarios, roles e invitaciones viven en Stuvvion Manager (identidad única de la organización): aquí se muestran en
 * modo lectura y las altas o cambios llevan al portal.
 */
import { api, ApiError } from '@/platform/api';
import { selectProject, session } from '@/platform/session';
import { currentProject, invalidate, me, personEmail, personName, permissionsOf, projects, settings, teamOf, types } from '../context';
import { countOf, ensureBase, isGroup, listAll, mediaBytes, saveGroup, slugify, type TypeWithMeta } from '../content';
import { back, fail, json, page, redirect, route, toast, type Ctx, type Method } from '../server';

const MANAGER = (import.meta.env.VITE_STUVVION_MANAGER_URL as string | undefined) ?? '';
const managedElsewhere = () => back('Users, roles and invitations are managed in Stuvvion Manager.', 'info');

// ------------------------------------------------------------------ Asistente inicial (igual que el CMS)

const BUSINESS_TYPES = [
    { value: 'retail', label: 'Retail store' }, { value: 'wholesale', label: 'Wholesale / B2B' }, { value: 'services', label: 'Services' },
    { value: 'agency', label: 'Agency / Studio' }, { value: 'personal', label: 'Personal / Portfolio' }, { value: 'other', label: 'Other' },
];
const PROJECT_TYPES = [
    { value: 'corporate', label: 'Corporate / Institutional site' },
    { value: 'sales_services', label: 'Sales / Services (content for an external storefront)' },
];

/** Bloques de la plantilla: "t|f:tipo:nombre:Etiqueta[:op1,op2]" (t = traducible); repetidor: [spec, [subspecs]]. */
type Spec = string | [string, string[]];
const BLOCKS: Record<string, [string, Spec[]]> = {
    'page-header': ['Page Header', ['t:text:eyebrow:Eyebrow', 't:text:heading:Heading', 't:textarea:description:Description', 'f:image:image:Image']],
    'feature-grid': ['Feature Grid', ['t:text:title:Title', 't:textarea:subtitle:Subtitle', ['f:repeater:items:Items', ['f:image:image:Icon / image', 't:text:title:Title', 't:textarea:description:Description', 'f:url:url:Link']]]],
    'rich-text': ['Rich Text', ['t:text:title:Title', 't:wysiwyg:body:Content']],
    'cta-banner': ['CTA Banner', ['t:text:title:Title', 't:textarea:description:Description', 't:text:cta_label:CTA label', 'f:url:cta_url:CTA URL']],
    faq: ['FAQ', ['t:text:title:Title', ['f:repeater:items:Questions', ['t:text:question:Question', 't:textarea:answer:Answer']]]],
    'contact-info': ['Contact Info', ['t:text:title:Title', 't:textarea:description:Description', 'f:email:email:Email', 'f:text:phone:Phone', 't:text:address:Address']],
    'hero-slider': ['Hero Slider', ['f:select:mode:Mode:static,carousel', 'f:select:autoplay:Autoplay:yes,no', ['f:repeater:slides:Slides', ['f:image:image:Image', 't:text:heading:Heading', 't:textarea:text:Text', 't:text:cta_label:CTA label', 'f:url:cta_url:CTA URL']]]],
    'promo-banner': ['Promo Banner', ['f:image:image:Image', 't:text:heading:Heading', 't:text:text:Text', 't:text:cta_label:CTA label', 'f:url:cta_url:CTA URL']],
};
const TEMPLATES: Record<string, { label: string; description: string; pages: Record<string, [string, string, string[]]> }> = {
    business: {
        label: 'Business website', description: 'Home, About, Services and Contact with reusable blocks.',
        pages: {
            home: ['Home', 'Inicio', ['hero-slider', 'feature-grid', 'cta-banner']],
            about: ['About', 'Nosotros', ['page-header', 'rich-text']],
            services: ['Services', 'Servicios', ['page-header', 'feature-grid', 'faq', 'cta-banner']],
            contact: ['Contact', 'Contacto', ['page-header', 'contact-info']],
        },
    },
    blank: { label: 'Start from scratch', description: 'No structure. Create your own content types.', pages: {} },
};

const field = (spec: string) => {
    const [flag, type, name, label, options] = spec.split(':');
    return { name, label, type, translatable: flag === 't', required: false, options: options ? options.split(',').map((v) => ({ label: v[0].toUpperCase() + v.slice(1), value: v })) : null, sub_fields: [] as any[] };
};

async function applyTemplate(id: string) {
    const tpl = TEMPLATES[id];
    if (!tpl || !Object.keys(tpl.pages).length) return;
    await ensureBase();
    const ids: Record<string, string> = {};
    const existing = (await types()) as TypeWithMeta[];
    for (const slug of [...new Set(Object.values(tpl.pages).flatMap((p) => p[2]))]) {
        const found = existing.find((t) => isGroup(t) && (t.meta?.group?.slug === slug));
        if (found) { ids[slug] = found.apiId; continue; }
        const [title, specs] = BLOCKS[slug];
        ids[slug] = await saveGroup({
            title, description: `${title} block`, content_type: 'page', is_active: true, is_standalone: false, order: 0,
            fields: specs.map((s) => (Array.isArray(s) ? { ...field(s[0]), sub_fields: s[1].map(field) } : field(s))),
        });
    }
    const sid = (await me()).projectId;
    const p = (await projects()).find((x) => x.id === sid)!;
    const current = await listAll('page', p.attributes.defaultLocale);
    for (const [slug, [en, es, blocks]] of Object.entries(tpl.pages)) {
        if (current.some((e) => e.attributes.slug === slug)) continue;
        const sections = (heading: string) => blocks.map((b) => ({ __component: ids[b], ...(b === 'page-header' ? { heading } : {}) }));
        const def = p.attributes.defaultLocale;
        const title = (l: string) => (l === 'es' ? es : en);
        const created = (await api.post<{ data: { id: string } }>('api/v1/entries/page', { slug, values: { title: title(def), sections: sections(title(def)) } }, def)).data;
        for (const l of p.attributes.locales.filter((x) => x !== def)) {
            await api.patch(`api/v1/entries/page/${created.id}`, { values: { title: title(l), sections: sections(title(l)) } }, l).catch(() => undefined);
        }
    }
}

/** Un proyecto necesita el asistente si nunca lo completó y aún no tiene estructura ni contenido (los migrados no). */
export async function needsOnboarding(): Promise<boolean> {
    const conf = await settings().catch(() => ({} as Record<string, any>));
    if (conf.general?.onboarding_completed_at) return false;
    const all = (await types().catch(() => [])) as TypeWithMeta[];
    if (all.some(isGroup)) return false;
    if (all.some((t) => t.apiId === 'page' || t.apiId === 'post')) {
        const [pages, posts] = await Promise.all([countOf('page'), countOf('post')]);
        if (pages + posts > 0) return false;
    }
    return true;
}

// Cerrar sesión: borra los tokens de la pestaña y vuelve al login (el Laravel original lo hacía con POST /logout).
route('post', '/logout', () => {
    session.signOut();
    return redirect('/login');
});

route('get', '/onboarding', async () => {
    const s = await me();
    const p = (await projects()).find((x) => x.id === s.projectId);
    if (!p) return redirect('/settings/teams');
    if (!(await needsOnboarding())) return redirect(`/${p.attributes.slug}/dashboard`);
    const conf = await settings().catch(() => ({} as Record<string, any>));
    return page('onboarding/index', {
        team: { name: p.attributes.name, step: 'business', business_type: conf.general?.business_type ?? null, project_type: conf.general?.project_type ?? null },
        templates: Object.entries(TEMPLATES).map(([id, t]) => ({ id, label: t.label, description: t.description, pages: Object.values(t.pages).map((x) => x[0]), recommended: id === 'business' })),
        businessTypes: BUSINESS_TYPES, projectTypes: PROJECT_TYPES,
    });
});

route('post', '/onboarding/business', async (ctx) => {
    const d = ctx.data;
    const errors: Record<string, string> = {};
    if (!String(d.name ?? '').trim()) errors.name = 'The name field is required.';
    if (!BUSINESS_TYPES.some((b) => b.value === d.business_type)) errors.business_type = 'The selected business type is invalid.';
    if (!PROJECT_TYPES.some((b) => b.value === d.project_type)) errors.project_type = 'The selected project type is invalid.';
    if (d.template && !(d.template in TEMPLATES)) errors.template = 'The selected template is invalid.';
    if (Object.keys(errors).length) return fail(errors);
    const s = await me();
    if (!s.canManage) return fail({ name: 'Only the owner or an administrator can complete the setup.' });
    const p = (await projects()).find((x) => x.id === s.projectId)!;
    if (d.name !== p.attributes.name) {
        await api.patch(`api/v1/projects/${p.id}`, { name: d.name, defaultLocale: p.attributes.defaultLocale, locales: p.attributes.locales });
        invalidate('projects');
    }
    await applyTemplate(String(d.template || 'business'));
    const general = (await settings().catch(() => ({} as Record<string, any>))).general ?? {};
    await api.patch('api/v1/settings/general', { ...general, business_type: d.business_type, project_type: d.project_type, onboarding_completed_at: new Date().toISOString() });
    invalidate('settings', 'types');
    return redirect(`/${p.attributes.slug}/dashboard`);
});

// ------------------------------------------------------------------ Panel

const PERIOD_MS: Record<string, number> = { '1h': 3600e3, '24h': 86400e3, '7d': 7 * 86400e3, '30d': 30 * 86400e3 };

/** Umbrales de Google: hasta `good` es bueno, por encima de `poor` es malo (los mismos que aplica la API). */
const VITALS: Record<string, { good: number; poor: number }> = { LCP: { good: 2500, poor: 4000 }, INP: { good: 200, poor: 500 }, CLS: { good: 0.1, poor: 0.25 }, FCP: { good: 1800, poor: 3000 }, TTFB: { good: 800, poor: 1800 } };
const CORE_VITALS = ['LCP', 'INP', 'CLS'];

/** Último análisis de cada URL y los problemas que encontró, contados por página. */
function seoHealth(checks: { attributes: { url: string; score: number; result?: any } }[]) {
    const latest = [...new Map([...checks].reverse().map((c) => [c.attributes.url, c.attributes])).values()];
    const issues = new Map<string, { code: string; label: string; severity: string; count: number }>();
    const pages = latest.map((c) => {
        const found = ((c.result?.categories ?? []) as { checks: { id: string; label: string; status: string }[] }[]).flatMap((g) => g.checks).filter((k) => k.status === 'fail' || k.status === 'warn');
        found.forEach((k) => {
            const issue = issues.get(k.id) ?? { code: k.id, label: k.label, severity: 'warning', count: 0 };
            issues.set(k.id, { ...issue, severity: k.status === 'fail' ? 'critical' : issue.severity, count: issue.count + 1 });
        });
        return { path: c.url, title: null, score: c.score, issues: found.length };
    });
    return {
        score: pages.length ? Math.round(pages.reduce((s, c) => s + c.score, 0) / pages.length) : null, pages: pages.length,
        issues: [...issues.values()].sort((a, b) => a.severity.localeCompare(b.severity) || b.count - a.count).slice(0, 8),
        worst_pages: pages.filter((c) => c.issues > 0).sort((a, b) => a.score - b.score).slice(0, 5),
    };
}

route('get', '/{current_team}/dashboard', async (ctx) => {
    const period = ctx.query.get('period') && PERIOD_MS[ctx.query.get('period')!] ? ctx.query.get('period')! : '7d';
    const from = new Date(Date.now() - PERIOD_MS[period]);
    const hourly = period === '1h' || period === '24h';
    await currentProject(ctx.team);
    if (await needsOnboarding()) return redirect('/onboarding');
    const all = (await types().catch(() => [])) as TypeWithMeta[];
    const changed = (rows: { attributes: { updatedAt: string } }[]) => rows.filter((r) => new Date(r.attributes.updatedAt) >= from).length;
    const [pages, posts] = await Promise.all([listAll('page', undefined, 500).catch(() => []), listAll('post', undefined, 500).catch(() => [])]);
    const modules = all.filter((t) => t.kind === 'COLLECTION' && t.meta?.module);
    const entries = (await Promise.all(modules.map((m) => listAll(m.apiId, undefined, 500).catch(() => [])))).flat();

    // Entregas de webhooks del periodo
    type Delivery = { id: string; attributes: { eventType: string; delivered: boolean; responseCode?: number | null; createdAt: string } };
    let deliveries: Delivery[] = [];
    try {
        const hooks = (await api.get<{ data: { id: string }[] }>('api/v1/webhooks')).data;
        deliveries = (await Promise.all(hooks.map((h) => api.get<{ data: Delivery[] }>(`api/v1/webhooks/${h.id}/deliveries`, { limit: 200 }).then((r) => r.data).catch(() => [])))).flat()
            .filter((d) => new Date(d.attributes.createdAt) >= from);
    } catch { /* sin permiso de webhooks */ }
    const bucket = (iso: string) => (hourly ? iso.slice(0, 13).replace('T', ' ') + ':00' : iso.slice(0, 10));
    const series = Object.entries(deliveries.reduce<Record<string, { ok: number; failed: number }>>((acc, d) => {
        const k = bucket(d.attributes.createdAt); acc[k] ??= { ok: 0, failed: 0 }; acc[k][d.attributes.delivered ? 'ok' : 'failed']++; return acc;
    }, {})).sort().map(([t, v]) => ({ t, ...v }));

    // SEO: últimos análisis guardados
    const health = seoHealth(await api.get<{ data: { attributes: { url: string; score: number; result?: any } }[] }>('api/v1/seo/checks').then((r) => r.data).catch(() => []));

    // Tráfico de la API y visitas de los sitios. null = sin permiso o fuera de lo que conserva el plan: se muestra «—», nunca un cero.
    const live = (path: string) => api.get<any>(`${OBS}/${path}`, { period }).then((r) => r.data.attributes).catch(() => null);
    const [traffic, web, storage] = await Promise.all([live('overview'), live('web'), mediaBytes()]);
    const known = (web?.vitals ?? []).filter((v: any) => CORE_VITALS.includes(v.name));
    const referred = (web?.referrers ?? []).reduce((s: number, r: any) => s + r.count, 0);
    const direct = (web?.referrers ?? []).length < 10 ? Math.max(0, (web?.totals.visits ?? 0) - referred) : 0; // la API devuelve como mucho 10

    const recent = [...pages.map((e) => ({ e, type: 'Page' })), ...posts.map((e) => ({ e, type: 'Post' }))]
        .sort((a, b) => b.e.attributes.updatedAt.localeCompare(a.e.attributes.updatedAt)).slice(0, 6)
        .map(({ e, type }) => ({ id: e.id, title: String(e.attributes.values.title ?? e.attributes.slug ?? ''), type, at: new Date(e.attributes.updatedAt).toLocaleString() }));

    return page('dashboard', {
        scope: 'tenant', team: ctx.team, period, from: from.toISOString(), to: new Date().toISOString(),
        api: traffic && { used: traffic.totals.requests, errors: traffic.totals.errors5xx, series: traffic.series.map((s: any) => ({ t: s.at, v: s.requests })) },
        seo: {
            has_data: health.pages > 0 || (web?.totals.views ?? 0) > 0, ...health,
            visits: web?.totals.visits ?? null,
            sources: [...(web?.referrers ?? []).map((r: any) => ({ source: r.name, hits: r.count })), ...(direct ? [{ source: 'direct', hits: direct }] : [])],
            engines: [], bots: null, // el script de los sitios no registra rastreadores
            top_pages: (web?.pages ?? []).slice(0, 8).map((p: any) => ({ path: p.path, hits: p.views })),
            series: (web?.series ?? []).map((s: any) => ({ t: new Date(s.at).toLocaleString(undefined, hourly ? { hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short' }), visits: s.visits })),
            vitals: {
                metrics: (web?.vitals ?? []).map((v: any) => ({ metric: v.name.toLowerCase(), p75: v.p75, rating: v.rating === 'fair' ? 'needs-improvement' : v.rating, samples: v.samples, ...VITALS[v.name] })),
                passed: known.some((v: any) => v.name === 'LCP') ? known.every((v: any) => v.rating === 'good') : null,
            },
            search_console: null,
        },
        storage: { used: storage },
        content: {
            pages: { total: pages.length, changed: changed(pages) },
            posts: { total: posts.length, changed: changed(posts) },
            entries: { total: entries.length, changed: changed(entries) },
        },
        webhooks: {
            total: deliveries.length, ok: deliveries.filter((d) => d.attributes.delivered).length, failed: deliveries.filter((d) => !d.attributes.delivered).length, series,
            recent_failures: deliveries.filter((d) => !d.attributes.delivered).slice(0, 5).map((d) => ({ id: d.id, event: d.attributes.eventType, response_code: d.attributes.responseCode ?? null, created_at: new Date(d.attributes.createdAt).toLocaleString() })),
        },
        recent_changes: recent,
    });
});

// ------------------------------------------------------------------ Proyectos (equipos del CMS)

const PERMS_ADMIN = { canUpdateTeam: true, canDeleteTeam: false, canAddMember: false, canUpdateMember: false, canRemoveMember: false, canCreateInvitation: false, canCancelInvitation: false };

route('get', '/settings/teams', async () => {
    const s = await me();
    return page('teams/index', { teams: (await projects()).map((p) => teamOf(p, s, p.id === s.projectId)) });
});
route('get', '/settings/teams/create', () => page('teams/create', { plan: 'cms', marketingUrl: 'https://stuvvion.com' }));
route('post', '/settings/teams', async (ctx) => {
    const name = String(ctx.data.name ?? '').trim();
    if (!name) return fail({ name: 'The name field is required.' });
    const created = (await api.post<{ data: { id: string; attributes: { slug: string } } }>('api/v1/projects', { name, slug: slugify(name).slice(0, 60), defaultLocale: 'es', locales: ['es', 'en'] })).data;
    invalidate();
    selectProject(created.id);
    return { type: 'redirect', to: '/onboarding', flash: toast('success', 'Team created.') };
});
route('get', '/settings/teams/{team}', async (ctx) => {
    const s = await me();
    const p = (await projects()).find((x) => x.attributes.slug === ctx.params.team || x.id === ctx.params.team);
    if (!p) return redirect('/settings/teams');
    const email = personEmail(s);
    return page('teams/edit', {
        team: { id: p.id, name: p.attributes.name, slug: p.attributes.slug, isPersonal: false },
        logoUrl: null,
        members: [{ id: s.subject, name: personName(s), email, avatar: null, role: s.role.toLowerCase(), role_label: s.role[0] + s.role.slice(1).toLowerCase() }],
        invitations: [],
        permissions: s.canManage ? PERMS_ADMIN : { ...PERMS_ADMIN, canUpdateTeam: false },
        availableRoles: [{ value: 'admin', label: 'Admin' }, { value: 'member', label: 'Member' }],
    });
});
route('patch', '/settings/teams/{team}', async (ctx) => {
    const p = (await projects()).find((x) => x.attributes.slug === ctx.params.team || x.id === ctx.params.team);
    if (!p) return redirect('/settings/teams');
    const name = String(ctx.data.name ?? '').trim();
    if (!name) return fail({ name: 'The name field is required.' });
    await api.patch(`api/v1/projects/${p.id}`, { name, defaultLocale: p.attributes.defaultLocale, locales: p.attributes.locales });
    invalidate('projects');
    return { type: 'redirect', to: `/settings/teams/${p.attributes.slug}`, flash: toast('success', 'Team updated.') };
});
route('delete', '/settings/teams/{team}', () => back('Projects are removed from Stuvvion Manager to protect their content and billing.', 'info'));
route('post', '/settings/teams/{team}/switch', async (ctx) => {
    const p = (await projects()).find((x) => x.attributes.slug === ctx.params.team || x.id === ctx.params.team);
    if (!p) return redirect('/settings/teams');
    selectProject(p.id);
    invalidate('me', 'types', 'settings');
    return redirect(`/${p.attributes.slug}/dashboard`);
});
route(['patch', 'delete'], '/settings/teams/{team}/members/{user}', managedElsewhere);
route(['post'], '/settings/teams/{team}/invitations', managedElsewhere);
route(['delete'], '/settings/teams/{team}/invitations/{invitation}', managedElsewhere);

// ------------------------------------------------------------------ Perfil y apariencia

route('get', '/{current_team}/settings/profile', () => page('settings/profile', { mustVerifyEmail: false, status: null }));
route(['patch', 'delete'], '/{current_team}/settings/profile', () => back('Your profile and password are managed in Stuvvion Manager.', 'info'));
route('get', '/settings/appearance', () => page('settings/appearance'));
route('get', '/{current_team}/settings/appearance', () => page('settings/appearance'));

// ------------------------------------------------------------------ Usuarios, roles y permisos (lectura)

const ROLES = ['Owner', 'Admin', 'Editor', 'Member'];
const ROLE_ABILITIES: Record<string, string[]> = { Owner: ['*'], Admin: ['*'], Editor: ['entries:*', 'media:*', 'content-types:read', 'ai:use'], Member: ['entries:*', 'media:*', 'content-types:read', 'ai:use'] };

async function catalog() {
    const all = permissionsOf({ subject: '', organizationId: '', role: 'OWNER', canManage: true, abilities: ['*'] });
    const permissions = all.map((name, i) => ({ id: i + 1, name }));
    const roles = ROLES.map((name, i) => ({
        id: i + 1, name, users_count: 0,
        permissions: permissionsOf({ subject: '', organizationId: '', role: name.toUpperCase(), canManage: ['Owner', 'Admin'].includes(name), abilities: ROLE_ABILITIES[name] })
            .map((p) => permissions.find((x) => x.name === p)!).filter(Boolean),
    }));
    return { permissions, roles };
}

route('get', '/{current_team}/system/users', async () => {
    const s = await me();
    const { roles, permissions } = await catalog();
    const email = personEmail(s);
    const user = { id: s.subject, name: personName(s), email, roles: roles.filter((r) => r.name.toUpperCase() === s.role), created_at: new Date().toISOString() };
    return page('admin/users/index', { users: { data: [user], current_page: 1, last_page: 1, per_page: 15, total: 1, links: [], from: 1, to: 1 }, roles, permissions });
});
route('get', '/{current_team}/system/roles', async () => page('admin/roles/index', { roles: (await catalog()).roles }));
route('get', '/{current_team}/system/permissions', async () => page('admin/permissions/index', { permissions: (await catalog()).permissions, models: ['post', 'page', 'legal', 'category', 'cpt', 'media'] }));
route('get', '/{current_team}/system/{section}/create', (ctx) => (MANAGER ? { type: 'location', href: MANAGER } : redirect(`/${ctx.team}/system/${ctx.params.section}`)));
route('get', '/{current_team}/system/{section}/{id}/edit', (ctx) => (MANAGER ? { type: 'location', href: MANAGER } : redirect(`/${ctx.team}/system/${ctx.params.section}`)));
route(['post'], '/{current_team}/system/{section}', managedElsewhere);
route(['post'], '/{current_team}/system/permissions/generate', managedElsewhere);
route(['put', 'delete'], '/{current_team}/system/{section}/{id}', managedElsewhere);
route(['patch'], '/{current_team}/system/roles/{role}/permissions/{permission}', managedElsewhere);

// ------------------------------------------------------------------ Observabilidad y plataforma

/** Atributos de la API (camelCase) → claves que espera la pantalla (snake_case). */
function snake(v: any): any {
    if (Array.isArray(v)) return v.map(snake);
    if (!v || typeof v !== 'object') return v;
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k.replace(/([a-z0-9])([A-Z])/g, '$1_$2').replace(/^errors([45])xx$/, 'errors_$1xx').toLowerCase(), snake(x)]));
}
/** La pantalla añade la `Z` de UTC al pintar la hora. */
const requestLog = (r: any) => ({ ...snake(r.attributes), id: Number(r.id), created_at: String(r.attributes.createdAt).replace(/Z$/, '') });
const OBS = 'api/v1/observability';
const API_BASE = String(import.meta.env.VITE_STUVGRAPH_API_BASE_URL ?? '');
/** Detrás de Nginx la versión ya va en la base (`/v2`); en local la API atiende en `/api/v1`. */
const PUBLIC_API = /\/v\d+$/.test(API_BASE) ? API_BASE : `${API_BASE}/api/v1`;
/** Son peticiones de datos: un error de la API (plan, permiso) se muestra dentro de la pantalla, no como página de error. */
const obsData = (path: string, handler: (ctx: Ctx) => Promise<unknown>, method: Method = 'get') => route(method, `/{current_team}/observability/data/${path}`, async (ctx) => {
    try { return json(await handler(ctx)); } catch (e) {
        if (e instanceof ApiError) return json({ message: e.message }, e.status);
        throw e;
    }
});

route('get', '/{current_team}/observability', async (ctx) => page('observability/index', {
    canManage: (await me()).canManage, plan: { name: 'StuvGraph', limits: {} }, dataBase: `/${ctx.team}/observability/data`,
    endpoints: { sdk: `${PUBLIC_API}/public/observability/sdk.js` }, tabs: ['overview', 'logs', 'web', 'sites'],
}));
obsData('overview', async (ctx) => {
    const o = (await api.get<any>(`${OBS}/overview`, { period: ctx.query.get('period') })).data.attributes;
    return { ...snake(o), series: o.series.map((s: any) => ({ t: s.at, requests: s.requests, errors: s.errors, p95: s.p95 })) };
});
obsData('logs', async (ctx) => {
    const q = (k: string) => ctx.query.get(k);
    const r = await api.get<any>(`${OBS}/logs`, { period: q('period'), status: q('status'), method: q('method'), q: q('q'), beforeId: q('before_id'), limit: q('limit') });
    return { data: r.data.map(requestLog), next_before_id: r.meta?.nextBeforeId ?? null };
});
obsData('logs/{id}', async (ctx) => ({ log: requestLog((await api.get<any>(`${OBS}/logs/${ctx.params.id}`)).data) }));
const site = (r: any) => ({ id: r.id, ...r.attributes });
obsData('web', async (ctx) => (await api.get<any>(`${OBS}/web`, { period: ctx.query.get('period'), site: ctx.query.get('site') })).data.attributes);
obsData('sites', async () => (await api.get<any>(`${OBS}/sites`)).data.map(site));
obsData('sites', async (ctx) => site((await api.post<any>(`${OBS}/sites`, { name: ctx.data.name, domain: ctx.data.domain })).data), 'post');
obsData('sites/{id}', async (ctx) => { await api.del(`${OBS}/sites/${ctx.params.id}`); return {}; }, 'delete');
route(['get', 'post', 'put', 'patch', 'delete'], '/{current_team}/observability/data/{rest}', () => json({ message: 'Not available yet.' }, 404));
route('get', '/platform', () => redirect('/'));
route('get', '/platform/tenants', () => redirect('/'));

