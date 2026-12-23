import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { api, errorMessage } from '@/platform/api';

/** Un recurso de la API con su error y una forma de recargarlo. `null` como ruta: todavía no hay nada que pedir. */
export function useResource<T>(path: string | null) {
    const [data, setData] = useState<T | null>(null);
    const [error, setError] = useState<string | null>(null);
    const latest = useRef(path);

    const reload = useCallback(async () => {
        if (!path) return;
        try {
            const r = await api.get<{ data: T }>(path);
            if (latest.current === path) { setData(r.data); setError(null); }
        } catch (e) {
            if (latest.current === path) setError(errorMessage(e));
        }
    }, [path]);

    useEffect(() => { latest.current = path; setData(null); setError(null); reload(); }, [path, reload]);
    return { data, setData, error, reload };
}

/** Ejecuta una acción de una en una, avisando si falla. Devuelve si salió bien. */
export function useAction() {
    const [busy, setBusy] = useState(false);
    const run = useCallback(async (action: () => Promise<unknown>, done?: string) => {
        setBusy(true);
        try {
            await action();
            if (done) toast.success(done);
            return true;
        } catch (e) {
            toast.error(errorMessage(e));
            return false;
        } finally {
            setBusy(false);
        }
    }, []);
    return { busy, run };
}
