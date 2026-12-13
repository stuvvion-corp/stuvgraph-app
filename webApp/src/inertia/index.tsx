/** Adaptador de `@inertiajs/react` para el Studio (ver core.ts). */
import {
    createElement, forwardRef, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore,
    type AnchorHTMLAttributes, type FormEvent, type ReactNode,
} from 'react';
import { router, store, visit, type Errors, type Href, type Method, type Page, type VisitOptions } from './core';

export { router };
export type { Page, Method, VisitOptions };
export type InertiaLinkProps = Omit<AnchorHTMLAttributes<HTMLElement>, 'href' | 'onProgress'> & {
    href: string | { url: string; method?: Method };
    method?: Method;
    data?: Record<string, unknown>;
    as?: string;
    replace?: boolean;
    preserveScroll?: boolean;
    preserveState?: boolean;
    only?: string[];
    prefetch?: boolean | string | string[];
    cacheFor?: unknown;
    onSuccess?: VisitOptions['onSuccess'];
    onError?: VisitOptions['onError'];
    onFinish?: VisitOptions['onFinish'];
    onStart?: VisitOptions['onStart'];
    viewTransition?: boolean;
};

const EMPTY: Page = { component: '', props: { errors: {} }, url: '/', version: null };

export function usePage<T = Record<string, any>>(): Page & { props: T & Record<string, any> } {
    const resolved = useSyncExternalStore(store.subscribe, store.get, store.get);
    return (resolved?.page ?? EMPTY) as Page & { props: T & Record<string, any> };
}

export function Head({ title }: { title?: string; children?: ReactNode }) {
    useEffect(() => { document.title = title ? `${title} - StuvGraph` : 'StuvGraph'; }, [title]);
    return null;
}

export const Link = forwardRef<HTMLElement, InertiaLinkProps>(function Link(
    { href, method, data, as, replace, preserveScroll, preserveState, only, prefetch: _p, cacheFor: _c, viewTransition: _v, onSuccess, onError, onFinish, onStart, onClick, children, ...rest },
    ref,
) {
    const url = typeof href === 'string' ? href : href.url;
    const m = (method ?? (typeof href === 'object' ? href.method : undefined) ?? 'get').toLowerCase() as Method;
    const external = /^https?:\/\//.test(url) && !url.startsWith(window.location.origin);
    const tag = as ?? (m === 'get' ? 'a' : 'button');
    const handle = (e: React.MouseEvent<HTMLElement>) => {
        onClick?.(e as React.MouseEvent<HTMLAnchorElement>);
        if (e.defaultPrevented || external || e.metaKey || e.ctrlKey || e.shiftKey || (e.button !== undefined && e.button !== 0)) return;
        if ((rest as { target?: string }).target === '_blank') return;
        e.preventDefault();
        void visit(url, { method: m, data, replace, preserveScroll, preserveState, only, onSuccess, onError, onFinish, onStart });
    };
    const props: Record<string, unknown> = { ...rest, ref, onClick: handle };
    if (tag === 'a') props.href = url;
    else if (tag === 'button') props.type = (rest as { type?: string }).type ?? 'button';
    return createElement(tag, props, children);
});

type FormDataShape = Record<string, any>;
type SetData<T> = {
    (key: keyof T & string, value: unknown): void;
    (data: T | Partial<T>): void;
    (fn: (prev: T) => T): void;
};

export function useForm<T extends FormDataShape = FormDataShape>(keyOrData?: string | T | (() => T), maybeData?: T | (() => T)) {
    const init = (typeof keyOrData === 'string' ? maybeData : keyOrData) ?? ({} as T);
    const initial = useRef<T>(typeof init === 'function' ? (init as () => T)() : init);
    const [defaults, setDefaultsState] = useState<T>(initial.current);
    const [data, setDataState] = useState<T>(initial.current);
    const [errors, setErrors] = useState<Partial<Record<keyof T | string, string>>>({});
    const [processing, setProcessing] = useState(false);
    const [wasSuccessful, setWasSuccessful] = useState(false);
    const [recentlySuccessful, setRecentlySuccessful] = useState(false);
    const transformer = useRef<(d: T) => unknown>((d) => d);
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

    const setData = useCallback(((a: unknown, b?: unknown) => {
        if (typeof a === 'string') setDataState((prev) => ({ ...prev, [a]: b }));
        else if (typeof a === 'function') setDataState((prev) => (a as (p: T) => T)(prev));
        else setDataState(a as T);
    }) as SetData<T>, []);

    const submit = useCallback((methodOrRoute: Method | { url: string; method: Method }, urlOrOptions?: string | VisitOptions, maybeOptions: VisitOptions = {}) => {
        const route = typeof methodOrRoute === 'object' ? methodOrRoute : null;
        const method = (route ? route.method : methodOrRoute) as Method;
        const url = route ? route.url : (urlOrOptions as string);
        const options = (route ? (urlOrOptions as VisitOptions) : maybeOptions) ?? {};
        setProcessing(true); setWasSuccessful(false); setRecentlySuccessful(false);
        return visit(url, {
            ...options,
            method,
            data: transformer.current(data),
            onSuccess: async (page) => {
                setErrors({}); setWasSuccessful(true); setRecentlySuccessful(true);
                clearTimeout(timer.current);
                timer.current = setTimeout(() => setRecentlySuccessful(false), 2000);
                await options.onSuccess?.(page);
            },
            onError: (errs: Errors) => { setErrors(errs as Partial<Record<keyof T | string, string>>); options.onError?.(errs); },
            onFinish: (v) => { setProcessing(false); options.onFinish?.(v); },
        });
    }, [data]);

    const isDirty = useMemo(() => JSON.stringify(data) !== JSON.stringify(defaults), [data, defaults]);
    const bind = (m: Method) => (url: string | { url: string }, options?: VisitOptions) => submit(m, typeof url === 'string' ? url : url.url, options);

    return {
        data, setData, errors, processing, wasSuccessful, recentlySuccessful, isDirty,
        hasErrors: Object.keys(errors).length > 0,
        progress: null as null | { percentage: number },
        submit,
        get: bind('get'), post: bind('post'), put: bind('put'), patch: bind('patch'), delete: bind('delete'),
        transform: (fn: (d: T) => unknown) => { transformer.current = fn; },
        reset: (...fields: (keyof T)[]) => {
            if (!fields.length) setDataState(defaults);
            else setDataState((prev) => ({ ...prev, ...Object.fromEntries(fields.map((f) => [f, defaults[f]])) }));
        },
        resetAndClearErrors: (...fields: (keyof T)[]) => { setDataState(defaults); setErrors(fields.length ? {} : {}); },
        clearErrors: (...fields: string[]) => {
            if (!fields.length) setErrors({});
            else setErrors((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => !fields.includes(k))) as typeof prev);
        },
        setError: (field: string | Record<string, string>, message?: string) => {
            setErrors((prev) => (typeof field === 'string' ? { ...prev, [field]: message ?? '' } : { ...prev, ...field }));
        },
        setDefaults: (field?: keyof T | Partial<T>, value?: unknown) => {
            if (field === undefined) setDefaultsState(data);
            else if (typeof field === 'string') setDefaultsState((prev) => ({ ...prev, [field]: value }));
            else setDefaultsState((prev) => ({ ...prev, ...(field as Partial<T>) }));
        },
        cancel: () => router.cancel(),
    };
}

type FormSlot = { errors: Errors; processing: boolean; hasErrors: boolean; wasSuccessful: boolean; recentlySuccessful: boolean; isDirty: boolean; reset: () => void; clearErrors: () => void; resetAndClearErrors: () => void; submit: () => void };
type FormProps = Omit<React.FormHTMLAttributes<HTMLFormElement>, 'children' | 'action' | 'method' | 'onError' | 'onSubmit'> & {
    action: string | { url: string; method?: Method };
    method?: Method;
    children?: ReactNode | ((slot: FormSlot) => ReactNode);
    transform?: (data: Record<string, unknown>) => Record<string, unknown>;
    options?: VisitOptions;
    onSuccess?: VisitOptions['onSuccess'];
    onError?: VisitOptions['onError'];
    onFinish?: VisitOptions['onFinish'];
    onSubmitComplete?: (ctx: { reset: () => void }) => void;
    resetOnSuccess?: boolean | string[];
    resetOnError?: boolean | string[];
    setDefaultsOnSuccess?: boolean;
    disableWhileProcessing?: boolean;
    errorBag?: string;
    preserveScroll?: boolean;
};

function formToObject(form: HTMLFormElement): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    new FormData(form).forEach((value, key) => {
        const k = key.endsWith('[]') ? key.slice(0, -2) : key;
        if (value instanceof File && value.size === 0 && !value.name) return;
        if (key.endsWith('[]')) out[k] = [...((out[k] as unknown[]) ?? []), value];
        else out[k] = value;
    });
    return out;
}

export function Form({ action, method, children, transform, options, onSuccess, onError, onFinish, onSubmitComplete, resetOnSuccess, resetOnError: _r, setDefaultsOnSuccess: _s, disableWhileProcessing, errorBag: _e, preserveScroll, ...rest }: FormProps) {
    const ref = useRef<HTMLFormElement>(null);
    const [errors, setErrors] = useState<Errors>({});
    const [processing, setProcessing] = useState(false);
    const [wasSuccessful, setWasSuccessful] = useState(false);
    const url = typeof action === 'string' ? action : action.url;
    const m = (method ?? (typeof action === 'object' ? action.method : undefined) ?? 'post') as Method;
    const reset = () => ref.current?.reset();
    const send = () => {
        if (!ref.current) return;
        const raw = formToObject(ref.current);
        setProcessing(true);
        void visit(url, {
            ...options, preserveScroll, method: m, data: transform ? transform(raw) : raw,
            onSuccess: async (p) => { setErrors({}); setWasSuccessful(true); if (resetOnSuccess) reset(); onSubmitComplete?.({ reset }); await onSuccess?.(p); },
            onError: (errs) => { setErrors(errs); onError?.(errs); },
            onFinish: (v) => { setProcessing(false); onFinish?.(v); },
        });
    };
    const slot: FormSlot = { errors, processing, hasErrors: Object.keys(errors).length > 0, wasSuccessful, recentlySuccessful: wasSuccessful, isDirty: true, reset, clearErrors: () => setErrors({}), resetAndClearErrors: () => { reset(); setErrors({}); }, submit: send };
    return (
        <form {...rest} ref={ref} onSubmit={(e: FormEvent) => { e.preventDefault(); send(); }} inert={disableWhileProcessing && processing ? true : undefined}>
            {typeof children === 'function' ? children(slot) : children}
        </form>
    );
}

export { InertiaApp } from './app';
