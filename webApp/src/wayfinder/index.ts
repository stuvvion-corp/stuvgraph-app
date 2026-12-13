/**
 * Runtime compatible con las funciones de ruta de Laravel Wayfinder que usan las pantallas del CMS.
 * Las rutas apuntan al servidor del navegador (src/backend), que traduce cada una a la API de StuvGraph.
 */
export type Method = 'get' | 'post' | 'put' | 'patch' | 'delete' | 'head';
export type RouteDefinition<M extends Method = Method> = { url: string; method: M };
export type RouteFormDefinition<M extends Method = Method> = { action: string; method: M };
export type QueryParams = Record<string, unknown>;
export type RouteQueryOptions = { query?: QueryParams; mergeQuery?: QueryParams };
type Args = string | number | Record<string, unknown> | Array<string | number | Record<string, unknown>> | undefined;

/** Slug del proyecto activo: primer segmento de la URL (`/{tenant}/...`). */
export function currentTeamSlug(): string {
    const seg = window.location.pathname.split('/').filter(Boolean)[0];
    return seg && !['settings', 'login', 'sso', 'projects', 'platform'].includes(seg) ? seg : '';
}

const keyOf = (v: unknown): string => {
    if (v && typeof v === 'object') {
        const o = v as Record<string, unknown>;
        return String(o.slug ?? o.id ?? o.key ?? '');
    }
    return String(v ?? '');
};

function build(uri: string, args: Args, options?: RouteQueryOptions): string {
    const params = [...uri.matchAll(/\{(\w+)\??\}/g)].map((m) => m[1]);
    const values: Record<string, string> = {};
    const positional = params.filter((p) => p !== 'current_team' || args === undefined);
    if (Array.isArray(args)) {
        const rest = params.length > args.length ? params.filter((p) => p !== 'current_team') : params;
        rest.forEach((p, i) => { if (args[i] !== undefined) values[p] = keyOf(args[i]); });
    } else if (args && typeof args === 'object' && params.some((p) => p in (args as object))) {
        params.forEach((p) => { if ((args as Record<string, unknown>)[p] !== undefined) values[p] = keyOf((args as Record<string, unknown>)[p]); });
    } else if (args !== undefined) {
        // Un único valor: es el último parámetro que no sea el equipo (o el equipo si es el único).
        const target = params.filter((p) => p !== 'current_team').pop() ?? positional[0];
        if (target) values[target] = keyOf(args);
    }
    if (params.includes('current_team') && !values.current_team) values.current_team = currentTeamSlug();
    let url = uri.replace(/\{(\w+)\??\}/g, (_, p: string) => encodeURIComponent(values[p] ?? ''));
    url = url.replace(/\/+$/, '') || '/';
    const q = { ...(options?.query ?? {}), ...(options?.mergeQuery ?? {}) };
    const qs = new URLSearchParams();
    Object.entries(q).forEach(([k, v]) => { if (v !== undefined && v !== null) qs.set(k, String(v)); });
    const s = qs.toString();
    return s ? `${url}?${s}` : url;
}

export type RouteFn<M extends Method = Method> = ((args?: Args, options?: RouteQueryOptions) => RouteDefinition<M>) & {
    url: (args?: Args, options?: RouteQueryOptions) => string;
    definition: { methods: Method[]; url: string };
    form: ((args?: Args, options?: RouteQueryOptions) => RouteFormDefinition<M>) & Record<string, (args?: Args, options?: RouteQueryOptions) => RouteFormDefinition<Method>>;
} & Record<'get' | 'post' | 'put' | 'patch' | 'delete' | 'head', (args?: Args, options?: RouteQueryOptions) => RouteDefinition<Method>>;

export function route<M extends Method>(method: M, uri: string): RouteFn<M> {
    const fn = ((args?: Args, options?: RouteQueryOptions) => ({ url: build(uri, args, options), method })) as RouteFn<M>;
    fn.url = (args, options) => build(uri, args, options);
    fn.definition = { methods: [method], url: uri };
    for (const m of ['get', 'post', 'put', 'patch', 'delete', 'head'] as const) {
        (fn as unknown as Record<string, unknown>)[m] = (args?: Args, options?: RouteQueryOptions) => ({ url: build(uri, args, options), method: m });
    }
    const form = ((args?: Args, options?: RouteQueryOptions) => ({ action: build(uri, args, options), method })) as RouteFn<M>['form'];
    for (const m of ['get', 'post', 'put', 'patch', 'delete', 'head'] as const) {
        form[m] = (args?: Args, options?: RouteQueryOptions) => ({ action: build(uri, args, options), method: m });
    }
    fn.form = form;
    return fn;
}
