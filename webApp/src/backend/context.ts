/** Estado compartido del servidor del navegador: sesión del panel, proyectos, proyecto activo, tipos y ajustes. */
import { api, ApiError } from '@/platform/api';
import { selectProject, session } from '@/platform/session';
import type { ContentType, Doc, PanelSession, Project, Res } from '@/platform/types';

export type ProjectRes = Res<Project>;
type Cache = { me?: PanelSession; projects?: ProjectRes[]; types?: ContentType[]; settings?: Record<string, any> };
let cache: Cache = {};

export const invalidate = (...keys: (keyof Cache)[]) => {
    if (!keys.length) cache = {};
    keys.forEach((k) => delete cache[k]);
};

export async function projects(): Promise<ProjectRes[]> {
    cache.projects ??= (await api.get<Doc<ProjectRes[]>>('api/v1/projects')).data;
    return cache.projects;
}

export async function me(): Promise<PanelSession> {
    if (!cache.me) {
        try {
            cache.me = (await api.get<Doc<Res<PanelSession>>>('api/v1/session')).data.attributes;
        } catch (e) {
            // Proyecto recordado que ya no es de esta organización: se olvida y se reintenta.
            if (e instanceof ApiError && e.status === 401 && session.currentProject()) {
                selectProject(null);
                cache.me = (await api.get<Doc<Res<PanelSession>>>('api/v1/session')).data.attributes;
            } else throw e;
        }
    }
    return cache.me;
}

/** Activa el proyecto del slug de la URL (cabecera X-Project-Id) y devuelve el proyecto. */
export async function useTeam(slug: string): Promise<ProjectRes | null> {
    const list = await projects();
    const target = list.find((p) => p.attributes.slug === slug) ?? null;
    if (!target) return null;
    if (session.currentProject() !== target.id) {
        selectProject(target.id);
        cache = { projects: cache.projects };
    }
    const s = await me();
    if (s.projectId !== target.id) { invalidate('me', 'types', 'settings'); await me(); }
    return target;
}

export async function currentProject(slug: string): Promise<ProjectRes> {
    const p = await useTeam(slug);
    if (!p) throw new ApiError(404, `No encontramos el proyecto «${slug}» en tu organización.`);
    return p;
}

export async function types(): Promise<ContentType[]> {
    cache.types ??= (await api.get<Doc<Res<ContentType>[]>>('api/v1/content-types')).data.map((r) => r.attributes);
    return cache.types;
}

export async function settings(): Promise<Record<string, any>> {
    if (!cache.settings) {
        try { cache.settings = (await api.get<{ data: Record<string, any> }>('api/v1/settings')).data ?? {}; }
        catch (e) { if (e instanceof ApiError && e.status === 404) cache.settings = {}; else throw e; }
    }
    return cache.settings;
}

/** Capacidades del panel (abilities de la API) → permisos con los nombres del CMS (`view_any_post`…). */
const ABILITY_TO_PERMISSIONS: Record<string, string[]> = {
    'entries:read': ['view_any_post', 'view_any_page', 'view_any_legal', 'view_any_category'],
    'entries:write': ['create_post', 'update_post', 'delete_post', 'create_page', 'update_page', 'delete_page', 'create_legal', 'update_legal', 'delete_legal', 'create_category', 'update_category', 'delete_category'],
    'content-types:read': ['view_any_cpt'],
    'content-types:create': ['create_cpt', 'update_cpt', 'delete_cpt'],
    'media:read': ['view_any_media', 'view_any_media_folder'],
    'media:write': ['create_media', 'update_media', 'delete_media'],
    'webhooks:manage': ['view_any_setting'],
    'ai:use': ['view_any_ai_insight'],
};

export function permissionsOf(s: PanelSession): string[] {
    const abilities = new Set(s.abilities ?? []);
    const all = abilities.has('*') || s.canManage;
    const out = new Set<string>(['view_any_language', 'view_any_plugin', 'view_any_analytics', 'view_any_ai_insight']);
    Object.entries(ABILITY_TO_PERMISSIONS).forEach(([ability, perms]) => {
        const [res] = ability.split(':');
        if (all || abilities.has(ability) || abilities.has(`${res}:*`)) perms.forEach((p) => out.add(p));
    });
    if (s.canManage) ['view_any_setting', 'view_any_user', 'view_any_role', 'view_any_permission'].forEach((p) => out.add(p));
    return [...out];
}

const ROLE_LABEL: Record<string, string> = { OWNER: 'Owner', ADMIN: 'Admin', EDITOR: 'Editor', MEMBER: 'Member', VIEWER: 'Viewer' };
const MODULES = ['cms', 'multilanguage', 'ai_insights', 'analytics', 'media', 'webhooks', 'api', 'seo', 'backups', 'workflows', 'audit_log'];

export function teamOf(p: ProjectRes, s: PanelSession, current: boolean) {
    const role = s.role === 'OWNER' ? 'owner' : s.canManage ? 'admin' : 'member';
    return {
        id: p.id, name: p.attributes.name, slug: p.attributes.slug, isPersonal: false, step: 'business',
        business_type: null, project_type: null, role, roleLabel: ROLE_LABEL[s.role] ?? s.role, isCurrent: current,
        logoUrl: null, environment: null,
    };
}

/** Nombre visible: el real; si no existe, la parte local del correo; nunca el UUID. */
export function personName(s: { subject: string; name?: string | null; email?: string | null }): string {
    if (s.name && s.name.trim()) return s.name.trim();
    const mail = s.email || (s.subject.includes('@') ? s.subject : '');
    if (mail) return mail.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    return 'Usuario';
}
export function personEmail(s: { subject: string; email?: string | null }): string {
    return s.email || (s.subject.includes('@') ? s.subject : '');
}

/** Props compartidas por todas las páginas (lo que hacía HandleInertiaRequests). */
export async function sharedProps(slug: string): Promise<Record<string, any>> {
    const target = slug ? await useTeam(slug).catch(() => null) : null;
    const s = await me();
    const list = await projects();
    const current = target ?? list.find((p) => p.id === s.projectId) ?? null;
    const email = personEmail(s);
    const conf = current ? await settings().catch(() => ({} as Record<string, any>)) : {};
    return {
        name: 'StuvGraph',
        support: null,
        auth: {
            user: {
                id: s.subject, name: personName(s), email, avatar: null, email_verified_at: new Date().toISOString(),
                is_super_admin: false, roles: [{ name: ROLE_LABEL[s.role] ?? s.role }], permissions: permissionsOf(s),
            },
        },
        logoUrl: conf.general?.logo_url ?? null,
        environment: null,
        standaloneModules: current ? ((await types().catch(() => [] as ContentType[])) as (ContentType & { meta?: any })[])
            .filter((t) => t.kind === 'COMPONENT' && t.meta?.group?.standalone && t.active !== false)
            .map((t) => ({ id: t.apiId, title: t.name, slug: t.meta.group.slug ?? t.apiId, label: t.meta.group.label || t.name, icon: t.meta.group.icon || 'Layers' })) : [],
        dataTypes: current ? ((await types().catch(() => [] as ContentType[])) as ContentType[])
            .filter((t) => t.kind !== 'COMPONENT' && !['post', 'page', 'legal', 'category'].includes(t.apiId) && t.active !== false)
            .map((t) => ({ apiId: t.apiId, name: t.name })) : [],
        management: { portalUrl: (import.meta.env.VITE_STUVVION_MANAGER_URL as string | undefined) ?? null, appKey: 'stuvgraph' },
        entitlements: { modules: MODULES, limits: {}, fields: {} },
        sidebarOpen: !document.cookie.includes('sidebar_state=false'),
        currentTeam: current ? teamOf(current, s, true) : null,
        teams: list.map((p) => teamOf(p, s, p.id === current?.id)),
        locale: current?.attributes.defaultLocale ?? 'es',
    };
}
