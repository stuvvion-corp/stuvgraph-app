/**
 * Página única de ajustes del CMS. Cada pestaña guarda su sección en `api/v1/settings/{sección}` (los secretos se
 * guardan cifrados en la API y nunca vuelven al navegador), y claves de API, webhooks y copias usan sus módulos.
 */
import { api, ApiError } from '@/platform/api';
import { uploadMedia } from '@/platform/media';
import type { ApiKey, Res, Webhook } from '@/platform/types';
import { currentProject, invalidate, me, settings } from '../context';
import { listAll, projectLocales } from '../content';
import { back, fail, page, route, type Ctx } from '../server';
import { pluginList, togglePlugin } from './tools';

const API_BASE = ((import.meta.env.VITE_STUVGRAPH_API_BASE_URL as string | undefined) ?? '').replace(/\/$/, '');

/** Rutas de la API leídas del OpenAPI público (`/openapi.json`): siempre reflejan la versión desplegada. Si no se puede leer, la tabla queda vacía. */
async function loadEndpoints() {
    try {
        const res = await fetch(`${API_BASE}/openapi.json`, { signal: AbortSignal.timeout(5000) });
        if (!res.ok) return [];
        const doc = (await res.json()) as { paths?: Record<string, Record<string, { summary?: string; description?: string; deprecated?: boolean }>> };
        const out: { methods: string[]; uri: string; name: string | null; middleware: string[] }[] = [];
        for (const [path, item] of Object.entries(doc.paths ?? {})) {
            if (!path.startsWith('/api/v1/') && path !== '/graphql') continue;
            for (const [method, op] of Object.entries(item)) {
                if (!['get', 'post', 'put', 'patch', 'delete'].includes(method)) continue;
                const uri = path.replace(/^\/api\/v1\//, '').replace(/^\//, '');
                const text = (op.summary ?? op.description ?? '').split('\n')[0].trim();
                out.push({ methods: [method.toUpperCase()], uri, name: `${op.deprecated ? 'obsoleto · ' : ''}${text}`.trim() || null, middleware: ['api-key'] });
            }
        }
        return out.sort((x, y) => x.uri.localeCompare(y.uri) || x.methods[0].localeCompare(y.methods[0]));
    } catch {
        return [];
    }
}

/** El formulario envía una fecha (YYYY-MM-DD); la API espera un instante ISO-8601: la clave caduca al final de ese día (UTC). */
function toInstant(v?: string | null): string | null {
    if (!v) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return `${v}T23:59:59Z`;
    const t = new Date(v);
    return Number.isNaN(t.getTime()) ? null : t.toISOString();
}
const MANAGER = (import.meta.env.VITE_STUVVION_MANAGER_URL as string | undefined) ?? null;
let plainTextKey: string | null = null;

// ------------------------------------------------------------------ Permisos de claves: catálogo del CMS ↔ capacidades de la API

const RESOURCES: [string, string, string, string[], boolean][] = [
    ['posts', 'Posts', 'content', ['read'], false], ['pages', 'Pages', 'content', ['read'], false], ['legals', 'Legal pages', 'content', ['read'], false],
    ['cpts', 'Custom post types', 'content', ['read'], false], ['cpt-definitions', 'CPT fields', 'content', ['read'], false], ['cpt-entries', 'CPT entries', 'content', ['read'], false],
    ['settings', 'Public settings', 'content', ['read'], false], ['media-folders', 'Media folders', 'content', ['read'], false], ['media-libraries', 'Media files', 'content', ['read'], false],
    ['categories', 'Categories', 'content', ['read'], false],
];
const PERMISSIONS = {
    groups: [{ key: 'content', label: 'Content', description: 'Pages, posts, custom types and media.', resources: RESOURCES.map(([key, label, , actions, sensitive]) => ({ key, label, actions, sensitive })) }],
    presets: [
        { id: 'public-site', label: 'Public website', description: 'Read published content.', abilities: ['*:read'], test: true },
        { id: 'preview', label: 'Preview (with drafts)', description: 'Same as public, plus unpublished content.', abilities: ['*:read', 'drafts:read'], test: true },
        { id: 'custom', label: 'Custom', description: 'Choose permissions model by model.', abilities: [], test: true },
    ],
    drafts: 'drafts:read',
};
const ENTRY_RES = ['posts', 'pages', 'legals', 'cpt-entries', 'categories', 'settings'];
const TYPE_RES = ['cpts', 'cpt-definitions'];
const MEDIA_RES = ['media-folders', 'media-libraries'];

function toApiAbilities(cms: string[]): string[] {
    const out = new Set<string>();
    for (const a of cms) {
        if (a === '*') return ['*'];
        if (a === 'drafts:read') out.add('drafts:read');
        const [res, action] = a.split(':');
        if (res === '*') { out.add(`entries:${action === 'read' ? 'read' : '*'}`); out.add('content-types:read'); out.add(action === 'read' ? 'media:read' : 'media:*'); continue; }
        if (ENTRY_RES.includes(res)) out.add(action === 'read' ? 'entries:read' : 'entries:*');
        if (TYPE_RES.includes(res)) out.add('content-types:read');
        if (MEDIA_RES.includes(res)) out.add(action === 'read' ? 'media:read' : 'media:*');
    }
    return [...out];
}
function toCmsAbilities(apiAbilities: string[]): string[] {
    const s = new Set(apiAbilities);
    if (s.has('*')) return ['*'];
    const out: string[] = [];
    if (s.has('entries:read') && s.has('content-types:read') && s.has('media:read')) out.push('*:read');
    else {
        if (s.has('entries:read') || s.has('entries:*')) out.push(...ENTRY_RES.map((r) => `${r}:read`));
        if (s.has('content-types:read')) out.push(...TYPE_RES.map((r) => `${r}:read`));
        if (s.has('media:read') || s.has('media:*')) out.push(...MEDIA_RES.map((r) => `${r}:read`));
    }
    if (s.has('drafts:read')) out.push('drafts:read');
    return out;
}

// ------------------------------------------------------------------ Lectura

const MAIL_PROVIDERS = {
    smtp: { label: 'SMTP', description: 'Cualquier servidor SMTP estándar (Mailtrap, tu propio servidor, etc.).', fields: [
        { key: 'host', label: 'Host', type: 'text', placeholder: 'smtp.mailtrap.io' }, { key: 'port', label: 'Puerto', type: 'number', placeholder: '587' },
        { key: 'encryption', label: 'Encriptación', type: 'select', options: [{ value: 'tls', label: 'TLS' }, { value: 'ssl', label: 'SSL' }, { value: 'none', label: 'Ninguna' }] },
        { key: 'username', label: 'Usuario', type: 'text' }, { key: 'password', label: 'Contraseña', type: 'password' },
    ] },
    ses: { label: 'Amazon SES', description: 'Envío vía Amazon Simple Email Service.', fields: [
        { key: 'key', label: 'Access Key ID', type: 'text' }, { key: 'secret', label: 'Secret Access Key', type: 'password' }, { key: 'region', label: 'Región', type: 'text', placeholder: 'us-east-1' },
    ] },
    postmark: { label: 'Postmark', description: 'Envío transaccional vía Postmark.', fields: [{ key: 'token', label: 'Server Token', type: 'password' }] },
    resend: { label: 'Resend', description: 'Envío vía la API de Resend.', fields: [{ key: 'api_key', label: 'API key', type: 'password' }] },
};
const WEBHOOK_EVENTS = ['entry.created', 'entry.updated', 'entry.deleted', 'entry.published', 'entry.unpublished', 'entry.scheduled', 'entry.review_requested', 'media.uploaded', 'media.deleted'];

const humanBytes = (n: number) => { const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0; let v = n; while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; } return `${v.toFixed(i ? 1 : 0)} ${u[i]}`; };

async function settingsPage(ctx: Ctx) {
    const { project, locales, defaultLocale } = await projectLocales(ctx.team);
    const conf = await settings().catch(() => ({} as Record<string, any>));
    const s = await me();
    const [keys, hooks, backups, media] = await Promise.all([
        api.get<{ data: Res<ApiKey>[] }>('api/v1/api-keys').then((r) => r.data).catch(() => []),
        api.get<{ data: Res<Webhook>[] }>('api/v1/webhooks').then((r) => r.data).catch(() => []),
        api.get<{ data: { id: string; attributes: { fileName: string; sizeBytes: number; createdAt: string } }[] }>('api/v1/backups').then((r) => r.data).catch(() => []),
        api.get<{ data: { attributes: { size: number } }[] }>('api/v1/media', { 'page[size]': 100 }).then((r) => r.data).catch(() => []),
    ]);
    const counts = await Promise.all(hooks.map((h) => api.get<{ data: unknown[] }>(`api/v1/webhooks/${h.id}/deliveries`, { limit: 200 }).then((r) => r.data.length).catch(() => 0)));
    const email = conf.email ?? {};
    const credentials: Record<string, string> = {};
    Object.entries(email).forEach(([k, v]) => { if (k.startsWith('credential_') && !k.endsWith('_configured')) credentials[k.slice(11)] = String(v ?? ''); });
    const plain = plainTextKey; plainTextKey = null;
    const used = media.reduce((t, m) => t + (m.attributes.size ?? 0), 0);
    const seoFiles = ['robots.txt', 'sitemap.xml', 'llms.txt'].map((f) => ({ label: f, path: `/${f}`, exists: !!conf.seo?.[`file_${f.replace('.', '_')}`], generated_at: conf.seo?.[`file_${f.replace('.', '_')}_at`] ?? null }));
    return page('admin/settings/index', {
        general: { name: project.attributes.name, description: null, logo: null, favicon: null, default_language: defaultLocale, default_timezone: 'UTC', date_format: 'Y-m-d', time_format: 'H:i', homepage: null, maintenance_mode: false, ...(conf.general ?? {}) },
        localization: { default_locale: defaultLocale, active_locales: locales, timezone: 'UTC', first_day_of_week: 1, rtl_support: false, ...(conf.localization ?? {}) },
        seo: { meta: conf.seo ?? {}, files: seoFiles },
        api: {
            summary: {
                base_url: API_BASE, version: 'v2', rate_limit: '600 requests/min', openapi_url: `${API_BASE}/openapi.json`, test_keys_can_write: false,
                graphql: { endpoint: `${API_BASE}/graphql`, playground: `${API_BASE}/graphql/schema`, enabled: true },
            },
            endpoints: await loadEndpoints(),
            keys: keys.filter((k) => !k.attributes.revokedAt).map((k) => ({
                id: k.id, name: k.attributes.name, environment: k.attributes.environment, key_prefix: k.attributes.prefix, abilities: toCmsAbilities(k.attributes.abilities),
                last_used_at: k.attributes.lastUsedAt ?? null, expires_at: k.attributes.expiresAt ?? null, created_at: k.attributes.createdAt,
            })),
            permissions: PERMISSIONS, plain_text_key: plain,
        },
        email: { mailer: email.mailer ?? 'smtp', from_name: email.from_name ?? null, from_address: email.from_address ?? null, credentials, providers: MAIL_PROVIDERS },
        storage: { settings: { driver: 's3', ...(conf.storage ?? {}) }, usage: { used_bytes: used, used_human: humanBytes(used) } },
        webhooks: {
            items: hooks.map((h, i) => ({ id: h.id, name: h.attributes.name, environment: h.attributes.environment, url: h.attributes.url, kind: h.attributes.kind ?? 'CUSTOM', events: h.attributes.events, is_active: h.attributes.active, logs_count: counts[i], created_at: h.attributes.createdAt })),
            events: WEBHOOK_EVENTS, docs: [],
        },
        integrations: conf.integrations ?? {},
        plugins: await pluginList(),
        security: { cors_allowed_origins: [], password_min_length: 12, two_factor_enabled: false, session_lifetime_minutes: 120, ...(conf.security ?? {}), sessions: [{ id: 'current', ip_address: '—', is_current_device: true, last_active: 'now', browser: navigator.userAgent.split(' ').pop() ?? '', platform: navigator.platform }] },
        backups: {
            settings: { destination: 'database', schedule: 'manual', retention_days: 10, ...(conf.backups ?? {}) },
            items: backups.map((b) => ({ id: b.id, disk: 'database', path: b.attributes.fileName, size_bytes: b.attributes.sizeBytes, status: 'completed', type: 'full', created_at: b.attributes.createdAt })),
        },
        advanced: { app_name: 'StuvGraph', app_url: window.location.origin, app_env: (import.meta.env.VITE_STUVVION_ENVIRONMENT as string | undefined) ?? 'production', debug: false, maintenance_mode: false, ...(conf.advanced ?? {}) },
        billing: { portalUrl: MANAGER, entitlements: { modules: ['cms', 'multilanguage', 'ai_insights', 'analytics'], limits: {}, fields: {}, meta: { plan_key: 'cms', role: s.role } } },
    });
}

route('get', '/{current_team}/settings', settingsPage);

// ------------------------------------------------------------------ Escritura por sección

/** Guarda una sección, quitando los archivos (se suben a medios y se guarda su URL). */
async function saveSection(section: string, data: Record<string, any>, files: string[] = []) {
    const current = (await settings().catch(() => ({} as Record<string, any>)))[section] ?? {};
    const next: Record<string, any> = { ...current };
    for (const [k, v] of Object.entries(data)) {
        if (k.endsWith('_configured')) continue;
        if (files.includes(k)) { if (v instanceof File) next[k] = (await uploadMedia(v, 'branding')).attributes.url; continue; }
        next[k] = v;
    }
    await api.patch(`api/v1/settings/${section}`, next);
    invalidate('settings');
}

const simple = (section: string, label: string, files: string[] = []) => async (ctx: Ctx) => {
    await currentProject(ctx.team);
    await saveSection(section, ctx.data, files);
    return back(`${label} settings updated.`);
};
/** Mismas reglas que aplica la API al crear el enlace: así el error se ve al guardar y no al pulsar "Preview". */
function validPreviewUrl(value: string): boolean {
    try {
        const url = new URL(value);
        const local = ['localhost', '127.0.0.1'].includes(url.hostname);
        return value.includes('{token}') && (url.protocol === 'https:' || (url.protocol === 'http:' && local));
    } catch {
        return false;
    }
}
route('patch', '/{current_team}/settings/general', async (ctx) => {
    const preview = String(ctx.data.preview_url ?? '').trim();
    if (preview && !validPreviewUrl(preview)) return fail({ preview_url: 'Use an https address that includes {token}.' });
    return simple('general', 'General', ['logo', 'favicon'])({ ...ctx, data: { ...ctx.data, preview_url: preview } });
});
route('patch', '/{current_team}/settings/seo', simple('seo', 'SEO', ['og_image']));
route('patch', '/{current_team}/settings/storage', simple('storage', 'Storage'));
route('patch', '/{current_team}/settings/advanced', simple('advanced', 'Advanced'));
route('patch', '/{current_team}/settings/integrations', simple('integrations', 'Integration'));
/** Tienda de StuvCommerce. Si la clave no sirve, la conexión queda apagada y el error se ve junto al campo. */
route('patch', '/{current_team}/settings/commerce', async (ctx) => {
    await currentProject(ctx.team);
    const save = (enabled: boolean) => api.patch('api/v1/settings/integrations', { stuvcommerce_enabled: enabled, stuvcommerce_store_key: key }).finally(() => invalidate('settings'));
    const key = String(ctx.data.store_key ?? '').trim();
    if (!key) { await save(false); return back('Store disconnected.'); }
    if (!key.startsWith('sck_')) return fail({ store_key: 'A store key starts with sck_.' });
    await save(true);
    try {
        await api.get('api/v1/commerce/products');
        return back('Store connected.');
    } catch (e) {
        if (!(e instanceof ApiError)) throw e;
        if (e.status >= 500) return back('Saved, but StuvCommerce is not responding right now, so the key could not be checked.', 'warning');
        await save(false);
        return fail({ store_key: 'StuvCommerce does not accept this key. Copy it again from your store.' });
    }
});
route('patch', '/{current_team}/settings/security', simple('security', 'Security'));
route('patch', '/{current_team}/settings/localization', async (ctx) => {
    const { project } = await projectLocales(ctx.team);
    const d = ctx.data;
    const active = ([] as string[]).concat(d.active_locales ?? project.attributes.locales);
    const def = String(d.default_locale ?? project.attributes.defaultLocale);
    if (!active.includes(def)) return fail({ default_locale: 'The default language must be one of the active languages.' });
    await api.patch(`api/v1/projects/${project.id}`, { name: project.attributes.name, defaultLocale: def, locales: active });
    invalidate('projects');
    await saveSection('localization', { timezone: d.timezone, first_day_of_week: d.first_day_of_week, rtl_support: d.rtl_support });
    return back('Localization settings updated.');
});
route('patch', '/{current_team}/settings/email', async (ctx) => {
    await currentProject(ctx.team);
    const { credentials, ...rest } = ctx.data;
    const flat: Record<string, any> = { mailer: rest.mailer, from_name: rest.from_name ?? null, from_address: rest.from_address ?? null };
    Object.entries((credentials ?? {}) as Record<string, string>).forEach(([k, v]) => { flat[`credential_${k}`] = v; });
    await saveSection('email', flat);
    return back('Email settings updated.');
});
const emailTest = () => back('Sending test emails is not available yet: the settings are saved and will be used once email delivery is enabled.', 'info');
route('post', '/{current_team}/settings/email/test', emailTest);
route('post', '/{current_team}/email/send-test', emailTest);

route('post', '/{current_team}/settings/seo/generate/{type}', async (ctx) => {
    const { project, defaultLocale } = await projectLocales(ctx.team);
    const conf = (await settings().catch(() => ({} as Record<string, any>))).seo ?? {};
    const site = String(conf.canonical_url ?? '').replace(/\/$/, '');
    const type = ctx.params.type.replace('.', '_');
    let content = '';
    if (type.startsWith('robots')) content = `User-agent: *\nAllow: /\n${site ? `Sitemap: ${site}/sitemap.xml\n` : ''}`;
    else if (type.startsWith('sitemap')) {
        const [pages, posts] = await Promise.all([listAll('page', defaultLocale), listAll('post', defaultLocale)]);
        const urls = [...pages.map((p) => `${site}/${p.attributes.slug ?? ''}`), ...posts.map((p) => `${site}/blog/${p.attributes.slug ?? ''}`)];
        content = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${u}</loc></url>`).join('\n')}\n</urlset>\n`;
    } else if (type.startsWith('llms')) content = `# ${project.attributes.name}\n\n> ${conf.meta_description ?? ''}\n`;
    else return fail({ type: 'Unknown file type.' });
    const key = type.startsWith('robots') ? 'file_robots_txt' : type.startsWith('sitemap') ? 'file_sitemap_xml' : 'file_llms_txt';
    await saveSection('seo', { [key]: content, [`${key}_at`]: new Date().toISOString() });
    return back(`${ctx.params.type} generated.`);
});

// Claves de API
route('post', '/{current_team}/settings/api-keys', async (ctx) => {
    await currentProject(ctx.team);
    const d = ctx.data;
    if (!String(d.name ?? '').trim()) return fail({ name: 'The name field is required.' });
    const abilities = toApiAbilities(([] as string[]).concat(d.abilities ?? []));
    if (!abilities.length) return fail({ abilities: 'Select at least one permission.' });
    const created = (await api.post<{ data: Res<ApiKey> }>('api/v1/api-keys', { name: d.name, environment: d.environment === 'test' ? 'test' : 'live', abilities, expiresAt: toInstant(d.expires_at) })).data;
    plainTextKey = created.attributes.token ?? null;
    return back('API key created. Copy it now: it will not be shown again.');
});
route('patch', '/{current_team}/settings/api-keys/{apiKey}', async (ctx) => {
    // La API no edita claves: se crea una nueva con los permisos pedidos y se revoca la anterior.
    await currentProject(ctx.team);
    const old = (await api.get<{ data: Res<ApiKey>[] }>('api/v1/api-keys')).data.find((k) => k.id === ctx.params.apiKey);
    if (!old) throw new ApiError(404, 'API key not found');
    const abilities = ctx.data.abilities ? toApiAbilities([].concat(ctx.data.abilities)) : old.attributes.abilities;
    const created = (await api.post<{ data: Res<ApiKey> }>('api/v1/api-keys', { name: ctx.data.name ?? old.attributes.name, environment: old.attributes.environment, abilities, expiresAt: toInstant(ctx.data.expires_at) ?? old.attributes.expiresAt ?? null })).data;
    await api.del(`api/v1/api-keys/${old.id}`);
    plainTextKey = created.attributes.token ?? null;
    return back('API key updated. A new secret was issued: copy it now.');
});
route('post', '/{current_team}/settings/api-keys/{apiKey}/regenerate', async (ctx) => {
    await currentProject(ctx.team);
    const old = (await api.get<{ data: Res<ApiKey>[] }>('api/v1/api-keys')).data.find((k) => k.id === ctx.params.apiKey);
    if (!old) throw new ApiError(404, 'API key not found');
    const created = (await api.post<{ data: Res<ApiKey> }>('api/v1/api-keys', { name: old.attributes.name, environment: old.attributes.environment, abilities: old.attributes.abilities, expiresAt: old.attributes.expiresAt ?? null })).data;
    await api.del(`api/v1/api-keys/${old.id}`);
    plainTextKey = created.attributes.token ?? null;
    return back('API key regenerated. Copy it now: it will not be shown again.');
});
route('delete', '/{current_team}/settings/api-keys/{apiKey}', async (ctx) => {
    await currentProject(ctx.team);
    await api.del(`api/v1/api-keys/${ctx.params.apiKey}`);
    return back('API key revoked.');
});

// Webhooks
route('post', '/{current_team}/settings/webhooks', async (ctx) => {
    await currentProject(ctx.team);
    const d = ctx.data;
    const errors: Record<string, string> = {};
    if (!String(d.name ?? '').trim()) errors.name = 'The name field is required.';
    if (!/^https?:\/\//i.test(String(d.url ?? ''))) errors.url = 'The url must be a valid URL.';
    const events = ([] as string[]).concat(d.events ?? []);
    const kind = ['DEPLOY', 'SLACK'].includes(d.kind) ? d.kind : 'CUSTOM';
    if (!events.length && kind !== 'DEPLOY') errors.events = 'Select at least one event.';
    if (Object.keys(errors).length) return fail(errors);
    await api.post('api/v1/webhooks', { name: d.name, url: d.url, events, kind, environment: d.environment === 'test' ? 'test' : 'live' });
    return back('Webhook created.');
});
route('patch', '/{current_team}/settings/webhooks/{webhook}', async (ctx) => {
    await currentProject(ctx.team);
    const d = ctx.data;
    await api.patch(`api/v1/webhooks/${ctx.params.webhook}`, { name: d.name, url: d.url, events: d.events ? [].concat(d.events) : undefined, active: d.is_active === undefined ? undefined : !!d.is_active && d.is_active !== 'false' && d.is_active !== '0' });
    return back('Webhook updated.');
});
route('delete', '/{current_team}/settings/webhooks/{webhook}', async (ctx) => {
    await currentProject(ctx.team);
    await api.del(`api/v1/webhooks/${ctx.params.webhook}`);
    return back('Webhook deleted.');
});
route('post', '/{current_team}/settings/webhooks/{webhook}/test', async (ctx) => {
    await currentProject(ctx.team);
    await api.post(`api/v1/webhooks/${ctx.params.webhook}/test`, {});
    return back('Test event queued.');
});

// Plugins, seguridad y sistema
route('patch', '/{current_team}/settings/plugins/{plugin}/toggle', async (ctx) => {
    await currentProject(ctx.team);
    const list = await pluginList();
    const p = list.find((x) => String(x.id) === ctx.params.plugin || x.slug === ctx.params.plugin);
    if (!p) throw new ApiError(404, 'Plugin not found');
    await togglePlugin(p.slug, !p.is_active);
    return back(`Plugin ${p.is_active ? 'deactivated' : 'activated'}.`);
});
route('delete', '/{current_team}/settings/security/sessions/{sessionId}', () => back('Sessions are managed in Stuvvion Manager.', 'info'));
route('post', '/{current_team}/settings/system/{action}', () => back('Cache, queues and logs are managed by the platform; no action is needed.', 'info'));

// Copias de seguridad
route('patch', '/{current_team}/settings/backups/settings', async (ctx) => {
    await currentProject(ctx.team);
    const retention = Math.min(50, Math.max(1, Number(ctx.data.retention_days ?? 10) || 10));
    await saveSection('backups', { ...ctx.data, retention });
    return back('Backup settings updated.');
});
route('post', '/{current_team}/settings/backups/run', async (ctx) => {
    await currentProject(ctx.team);
    await api.post('api/v1/backups', {});
    return back('Backup completed.');
});
route('delete', '/{current_team}/settings/backups/{backup}', async (ctx) => {
    await currentProject(ctx.team);
    await api.del(`api/v1/backups/${ctx.params.backup}`);
    return back('Backup deleted.');
});
route('get', '/{current_team}/settings/backups/{backup}/download', async (ctx) => {
    await currentProject(ctx.team);
    const body = await api.get<unknown>(`api/v1/backups/${ctx.params.backup}/content`);
    return { type: 'download', blob: new Blob([JSON.stringify(body, null, 2)], { type: 'application/json' }), filename: `backup-${ctx.params.backup}.json` };
});
