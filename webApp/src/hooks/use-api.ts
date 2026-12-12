import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { useProject } from '@/hooks/use-project';

type Query = Record<string, string | number | undefined | null>;

/** GET con estados de carga/error. Se recarga al cambiar ruta, query, idioma o proyecto activo. */
export function useApi<T>(path: string | null, query?: Query, locale?: string) {
  const { projectId } = useProject();
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(path !== null);
  const [error, setError] = useState<string | null>(null);
  const key = path ? `${projectId}|${locale ?? ''}|${path}${JSON.stringify(query ?? {})}` : null;
  const seq = useRef(0);

  const load = useCallback(async () => {
    if (!path) { setData(null); setLoading(false); return; }
    const id = ++seq.current;
    setLoading(true); setError(null);
    try {
      const r = await api.get<T>(path, query, locale);
      if (id === seq.current) setData(r);
    } catch (e) {
      if (id === seq.current) { setData(null); setError(errorMessage(e)); }
    } finally {
      if (id === seq.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => { void load(); }, [load]);
  return { data, loading, error, reload: load };
}
