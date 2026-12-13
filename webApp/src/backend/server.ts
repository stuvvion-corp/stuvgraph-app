/**
 * "Servidor" del navegador: atiende las rutas del CMS (mismas URLs y nombres que tenía el panel Laravel)
 * y las traduce a la API de StuvGraph. Cada controlador vive en ./controllers y se registra con `route()`.
 * Las páginas reciben exactamente las props que esperaban, así la interfaz se conserva intacta.
 */
import { ApiError } from '@/platform/api';
import { projects, sharedProps } from './context';
import { session } from '@/platform/session';

export type Method = 'get' | 'post' | 'put' | 'patch' | 'delete' | 'head';
export type Flash = Record<string, unknown>;
export type BridgeResult =
    | { type: 'page'; component: string; props: Record<string, any>; url?: string; flash?: Flash }
    | { type: 'redirect'; to: string; flash?: Flash }
    | { type: 'back'; flash?: Flash }
    | { type: 'errors'; errors: Record<string, string>; flash?: Flash }
    | { type: 'location'; href: string }
    | { type: 'download'; blob: Blob; filename: string }
    | { type: 'json'; status: number; body: unknown };
export type BridgeRequest = { method: Method; url: string; data?: unknown; only?: string[] };
export type Ctx = {
    params: Record<string, string>;
    query: URLSearchParams;
    data: Record<string, any>;
    team: string;
    url: string;
    method: Method;
};
type Handler = (ctx: Ctx) => Promise<BridgeResult> | BridgeResult;

const routes: { method: Method; re: RegExp; keys: string[]; handler: Handler }[] = [];

/** Registra una ruta con la sintaxis de Laravel: `/{current_team}/posts/{post}/edit`. */
export function route(method: Method | Method[], uri: string, handler: Handler) {
    const keys: string[] = [];
    const re = new RegExp('^' + uri.replace(/\/+$/, '').replace(/\{(\w+)\??\}/g, (_, k: string) => { keys.push(k); return '([^/]+)'; }) + '/?$');
    for (const m of Array.isArray(method) ? method : [method]) routes.push({ method: m, re, keys, handler });
}

/** Convierte FormData (formularios con archivos) en objeto plano; los archivos se conservan como File. */
function normalize(data: unknown): Record<string, any> {
    if (!data) return {};
    if (data instanceof FormData) {
        const out: Record<string, any> = {};
        data.forEach((v, k) => {
            const key = k.endsWith('[]') ? k.slice(0, -2) : k;
            if (k.endsWith('[]')) out[key] = [...(out[key] ?? []), v];
            else out[key] = v;
        });
        return out;
    }
    return data as Record<string, any>;
}

/** Errores de la API → errores por campo del formulario (las claves `values.x` pasan a `x`). */
export function toFieldErrors(e: unknown): Record<string, string> | null {
    if (!(e instanceof ApiError) || (e.status !== 422 && e.status !== 409 && e.status !== 400)) return null;
    const errors: Record<string, string> = {};
    Object.entries(e.errors ?? {}).forEach(([k, v]) => { errors[k.replace(/^values\./, '').replace(/^data\./, '')] = v; });
    if (!Object.keys(errors).length) errors.message = e.message;
    return errors;
}

export async function dispatch(req: BridgeRequest): Promise<BridgeResult> {
    const u = new URL(req.url, window.location.origin);
    const path = u.pathname.replace(/\/+$/, '') || '/';
    let method = req.method;
    const data = normalize(req.data);
    if (data._method && typeof data._method === 'string') { method = data._method.toLowerCase() as Method; delete data._method; }
    for (const r of routes) {
        if (r.method !== method) continue;
        const m = path.match(r.re);
        if (!m) continue;
        const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
        let team = params.current_team ?? path.split('/').filter(Boolean)[0] ?? '';
        // Rutas absolutas `/admin/...` de algunos componentes: se atienden en el proyecto activo.
        if (team === 'admin') team = (await projects().catch(() => [])).find((p) => p.id === session.currentProject())?.attributes.slug ?? '';
        try {
            const result = await r.handler({ params, query: u.searchParams, data, team, url: u.pathname + u.search, method });
            if (result.type === 'page') return { ...result, url: result.url ?? u.pathname + u.search, props: { ...(await sharedProps(team)), ...result.props } };
            return result;
        } catch (e) {
            const errors = toFieldErrors(e);
            if (errors) return { type: 'errors', errors, flash: { toast: { type: 'error', message: e instanceof Error ? e.message : 'Revisa los datos' } } };
            if (method === 'get') {
                return { type: 'page', component: 'errors/error', url: u.pathname + u.search, props: { ...(await sharedProps(team).catch(() => ({}))), status: e instanceof ApiError ? e.status : 500, message: e instanceof Error ? e.message : 'Error inesperado' } };
            }
            throw e;
        }
    }
    if (method === 'get') return { type: 'page', component: 'errors/error', props: { ...(await sharedProps('').catch(() => ({}))), status: 404, message: 'Página no encontrada' } };
    throw new Error(`Ruta no disponible: ${method.toUpperCase()} ${path}`);
}

// ---- Respuestas
export const page = (component: string, props: Record<string, any> = {}): BridgeResult => ({ type: 'page', component, props });
export const redirect = (to: string | { url: string }, success?: string): BridgeResult => ({ type: 'redirect', to: typeof to === 'string' ? to : to.url, flash: success ? toast('success', success) : undefined });
export const back = (success?: string, kind: 'success' | 'error' | 'info' | 'warning' = 'success'): BridgeResult => ({ type: 'back', flash: success ? toast(kind, success) : undefined });
export const json = (body: unknown, status = 200): BridgeResult => ({ type: 'json', status, body });
export const fail = (errors: Record<string, string>): BridgeResult => ({ type: 'errors', errors, flash: toast('error', Object.values(errors)[0] ?? 'Revisa los datos') });
export const toast = (type: string, message: string): Flash => ({ toast: { type, message }, success: type === 'success' ? message : undefined, error: type === 'error' ? message : undefined });

/** Para llamadas XHR (axios/fetch de las pantallas): devuelve el cuerpo JSON en lugar de una página. */
export async function call(method: Method, url: string, data?: unknown): Promise<{ status: number; body: unknown }> {
    const r = await dispatch({ method, url, data });
    if (r.type === 'json') return { status: r.status, body: r.body };
    if (r.type === 'errors') return { status: 422, body: { message: Object.values(r.errors)[0], errors: r.errors } };
    if (r.type === 'page') return { status: 200, body: r.props };
    return { status: 200, body: {} };
}
