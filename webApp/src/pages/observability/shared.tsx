import { useCallback, useEffect, useState } from 'react';
import { bridgeFetch } from '@/lib/api';
import { cn } from '@/lib/utils';

export type Call = (method: string, path: string, body?: unknown, q?: Record<string, unknown>) => Promise<any>;

export function useCall(base: string): Call {
    return useCallback(
        async (method, path, body, q) => {
            const qs = q ? '?' + new URLSearchParams(Object.entries(q).filter(([, v]) => v !== '' && v != null).map(([k, v]) => [k, String(v)])) : '';
            const res = await bridgeFetch(`${base}/${path}${qs}`, {
                method,
                body: body ? JSON.stringify(body) : undefined,
            });
            if (res.status === 204) return null;
            const json = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(json.message ?? json.errors?.[0]?.detail ?? `HTTP ${res.status}`);
            return json;
        },
        [base],
    );
}

/** Etiqueta de un punto de las gráficas, en la hora local: minutos u horas en periodos cortos, días en los largos. */
export const pointLabel = (at: string, period: string) => new Date(at).toLocaleString(undefined, period === '30d' ? { day: 'numeric', month: 'short' } : period === '7d' ? { day: 'numeric', month: 'short', hour: '2-digit' } : { hour: '2-digit', minute: '2-digit' });

export function Period({ value, onChange }: { value: string; onChange: (v: string) => void }) {
    return (
        <div className="flex rounded-lg border bg-muted/30 p-0.5 text-sm">
            {['1h', '24h', '7d', '30d'].map((p) => (
                <button key={p} onClick={() => onChange(p)} className={cn('rounded-md px-3 py-1 uppercase', p === value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}>
                    {p}
                </button>
            ))}
        </div>
    );
}

/** Carga al montar y cuando cambia `deps`; la respuesta de una carga anterior se descarta. */
export function useLoad<T = any>(fn: () => Promise<T>, deps: unknown[]) {
    const [data, setData] = useState<T | null>(null);
    const [error, setError] = useState('');
    useEffect(() => {
        let current = true;
        setData(null);
        setError('');
        fn().then((d) => current && setData(d)).catch((e) => current && setError(e.message));
        return () => { current = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, deps);
    return { data, error, reload: () => fn().then(setData) };
}
