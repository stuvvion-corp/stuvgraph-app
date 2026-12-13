/**
 * Núcleo del adaptador Inertia del Studio.
 * Las pantallas del CMS siguen usando `router`, `useForm`, `Link`… pero en lugar de un servidor Laravel,
 * cada visita la atiende el servidor del navegador (src/backend), que habla con la API de StuvGraph.
 */
import type { ComponentType } from 'react';
import { dispatch, type BridgeResult } from '@/backend/server';

export type Method = 'get' | 'post' | 'put' | 'patch' | 'delete' | 'head';
export type Errors = Record<string, string>;
export type PageProps = Record<string, any>;
export type Page = { component: string; props: PageProps; url: string; version: string | null; flash?: Record<string, unknown> };
export type Href = string | { url: string; method?: Method } | URL;
export type VisitOptions = {
    method?: Method;
    data?: unknown;
    replace?: boolean;
    preserveScroll?: boolean | ((page: Page) => boolean);
    preserveState?: boolean | ((page: Page) => boolean) | 'errors';
    only?: string[];
    except?: string[];
    headers?: Record<string, string>;
    errorBag?: string | null;
    forceFormData?: boolean;
    queryStringArrayFormatMode?: string;
    onBefore?: (visit: unknown) => boolean | void;
    onStart?: (visit: unknown) => void;
    onProgress?: (progress: unknown) => void;
    onSuccess?: (page: Page) => unknown;
    onError?: (errors: Errors) => void;
    onFinish?: (visit: unknown) => void;
    onCancel?: () => void;
    onCancelToken?: (token: { cancel: () => void }) => void;
    [key: string]: unknown;
};

type Resolved = { page: Page; component: ComponentType<any> & { layout?: unknown } };
type Listener = () => void;

const pages = import.meta.glob<{ default: ComponentType<any> }>('../pages/**/*.tsx');
const state: { current: Resolved | null; navigate: ((url: string, replace: boolean) => void) | null } = { current: null, navigate: null };
const listeners = new Set<Listener>();
const events = new EventTarget();
let pendingFlash: Record<string, unknown> | null = null;
let visitId = 0;

export const store = {
    get: () => state.current,
    subscribe: (l: Listener) => { listeners.add(l); return () => listeners.delete(l); },
    bindNavigate: (fn: (url: string, replace: boolean) => void) => { state.navigate = fn; },
};

async function resolveComponent(name: string) {
    const loader = pages[`../pages/${name}.tsx`];
    if (!loader) throw new Error(`Página no encontrada: ${name}`);
    return (await loader()).default;
}

const toUrl = (href: Href) => (typeof href === 'string' ? href : href instanceof URL ? href.pathname + href.search : href.url);
const currentUrl = () => window.location.pathname + window.location.search;

function appendQuery(url: string, data: unknown): string {
    if (!data || typeof data !== 'object' || data instanceof FormData) return url;
    const u = new URL(url, window.location.origin);
    Object.entries(data as Record<string, unknown>).forEach(([k, v]) => {
        if (v === undefined || v === null || v === '') u.searchParams.delete(k);
        else u.searchParams.set(k, Array.isArray(v) ? v.join(',') : String(v));
    });
    return u.pathname + u.search;
}

function emit(name: string, detail: unknown) { events.dispatchEvent(new CustomEvent(name, { detail })); }

function setPage(resolved: Resolved, url: string, replace: boolean, preserveScroll: boolean) {
    state.current = resolved;
    if (url !== currentUrl()) state.navigate?.(url, replace);
    listeners.forEach((l) => l());
    emit('navigate', { page: resolved.page });
    if (resolved.page.flash && Object.keys(resolved.page.flash).length) emit('flash', { flash: resolved.page.flash });
    if (!preserveScroll) window.scrollTo({ top: 0 });
}

async function handle(result: BridgeResult, url: string, options: VisitOptions, id: number): Promise<void> {
    if (id !== visitId && result.type === 'page') return; // una visita más nueva ganó
    switch (result.type) {
        case 'page': {
            const component = await resolveComponent(result.component);
            const flash = { ...(pendingFlash ?? {}), ...(result.flash ?? {}) };
            pendingFlash = null;
            const prev = state.current?.page;
            const keep = options.preserveState && prev && prev.component === result.component && options.only?.length;
            const props = keep ? { ...prev!.props, ...result.props } : result.props;
            const page: Page = { component: result.component, props: { errors: {}, flash, ...props }, url: result.url ?? url, version: null, flash };
            setPage({ page, component }, page.url, !!options.replace, !!options.preserveScroll);
            await options.onSuccess?.(page);
            return;
        }
        case 'redirect':
            pendingFlash = { ...(pendingFlash ?? {}), ...(result.flash ?? {}) };
            await visit(result.to, { ...options, method: 'get', data: undefined, replace: false, preserveScroll: options.preserveScroll });
            return;
        case 'back':
            pendingFlash = { ...(pendingFlash ?? {}), ...(result.flash ?? {}) };
            await visit(currentUrl(), { ...options, method: 'get', data: undefined, replace: true, preserveScroll: true, preserveState: true });
            return;
        case 'errors': {
            const cur = state.current;
            if (cur) {
                state.current = { ...cur, page: { ...cur.page, props: { ...cur.page.props, errors: result.errors } } };
                listeners.forEach((l) => l());
            }
            if (result.flash) emit('flash', { flash: result.flash });
            options.onError?.(result.errors);
            return;
        }
        case 'location':
            window.location.href = result.href;
            return;
        case 'download': {
            const a = document.createElement('a');
            a.href = URL.createObjectURL(result.blob);
            a.download = result.filename;
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 1000);
            return;
        }
        case 'json':
            return;
    }
}

export async function visit(href: Href, options: VisitOptions = {}): Promise<void> {
    const method = (options.method ?? (typeof href === 'object' && !(href instanceof URL) ? href.method : undefined) ?? 'get').toLowerCase() as Method;
    let url = toUrl(href);
    if (/^https?:\/\//.test(url) && !url.startsWith(window.location.origin)) { window.location.href = url; return; }
    if (url.startsWith(window.location.origin)) url = url.slice(window.location.origin.length);
    if (method === 'get') url = appendQuery(url, options.data);
    if (options.onBefore?.({ url, method }) === false) return;
    const id = method === 'get' ? ++visitId : visitId;
    options.onStart?.({ url, method });
    emit('start', { url, method });
    try {
        const result = await dispatch({ method, url, data: method === 'get' ? undefined : options.data, only: options.only });
        await handle(result, url, options, id);
    } catch (e) {
        const message = e instanceof Error ? e.message : 'Error inesperado';
        emit('flash', { flash: { toast: { type: 'error', message } } });
        options.onError?.({ message });
    } finally {
        options.onFinish?.({ url, method });
        emit('finish', { url, method });
    }
}

type Data = Record<string, unknown> | FormData | undefined;
export const router = {
    visit,
    get: (href: Href, data?: Data, options: VisitOptions = {}) => visit(href, { ...options, method: 'get', data }),
    post: (href: Href, data?: Data, options: VisitOptions = {}) => visit(href, { ...options, method: 'post', data }),
    put: (href: Href, data?: Data, options: VisitOptions = {}) => visit(href, { ...options, method: 'put', data }),
    patch: (href: Href, data?: Data, options: VisitOptions = {}) => visit(href, { ...options, method: 'patch', data }),
    delete: (href: Href, options: VisitOptions = {}) => visit(href, { ...options, method: 'delete' }),
    reload: (options: VisitOptions = {}) => visit(currentUrl(), { preserveScroll: true, preserveState: true, ...options, method: 'get', replace: true }),
    replace: (href: Href, options: VisitOptions = {}) => visit(href, { ...options, replace: true }),
    on: (name: string, cb: (event: Event) => void) => {
        events.addEventListener(name, cb);
        return () => events.removeEventListener(name, cb);
    },
    cancel: () => { visitId++; },
    prefetch: () => undefined,
    flushAll: () => undefined,
};
