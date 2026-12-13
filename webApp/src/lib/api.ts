/**
 * Cliente con la forma de axios que usaban las pantallas del CMS. Las URLs del panel se atienden en el servidor del
 * navegador (src/backend), que habla con la API de StuvGraph con la sesión del Studio.
 */
import { call, type Method } from '@/backend/server';

export class HttpError extends Error {
    constructor(public response: { status: number; data: any }) {
        super((response.data as { message?: string })?.message ?? `HTTP ${response.status}`);
    }
}

async function request<T = any>(method: Method, url: string, data?: unknown, config?: { params?: Record<string, unknown> }) {
    let target = url;
    if (config?.params) {
        const u = new URL(url, window.location.origin);
        Object.entries(config.params).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') u.searchParams.set(k, String(v)); });
        target = u.pathname + u.search;
    }
    const res = await call(method, target, data);
    if (res.status >= 400) throw new HttpError({ status: res.status, data: res.body });
    return { status: res.status, data: res.body as T };
}

const api = {
    get: <T = any>(url: string, config?: { params?: Record<string, unknown> }) => request<T>('get', url, undefined, config),
    delete: <T = any>(url: string, config?: { params?: Record<string, unknown> }) => request<T>('delete', url, undefined, config),
    post: <T = any>(url: string, data?: unknown, config?: { params?: Record<string, unknown>; headers?: Record<string, string>; onUploadProgress?: (e: { loaded: number; total?: number }) => void }) => request<T>('post', url, data, config),
    put: <T = any>(url: string, data?: unknown, config?: { params?: Record<string, unknown> }) => request<T>('put', url, data, config),
    patch: <T = any>(url: string, data?: unknown, config?: { params?: Record<string, unknown> }) => request<T>('patch', url, data, config),
    defaults: { headers: { common: {} as Record<string, string> } },
};

/** `fetch` para las rutas del panel: mismas respuestas que daba Laravel (JSON), resueltas por el servidor del navegador. */
export async function bridgeFetch(input: string, init?: RequestInit): Promise<Response> {
    const method = ((init?.method ?? 'GET').toLowerCase()) as Method;
    let data: unknown = init?.body;
    if (typeof data === 'string') { try { data = JSON.parse(data); } catch { /* texto */ } }
    const res = await call(method, input, data);
    return new Response(JSON.stringify(res.body ?? {}), { status: res.status, headers: { 'Content-Type': 'application/json' } });
}

export default api;
