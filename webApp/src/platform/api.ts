import { gateway } from './session';

export class ApiError extends Error {
  constructor(public status: number, message: string, public errors: Record<string, string> = {}, public code?: string) {
    super(message);
  }
}

type Query = Record<string, string | number | undefined | null>;

export function withQuery(path: string, query?: Query): string {
  if (!query) return path;
  const qs = new URLSearchParams();
  Object.entries(query).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  });
  const s = qs.toString();
  return s ? `${path}?${s}` : path;
}

/** Errores HTTP con mensaje claro en español (el detalle técnico del backend se conserva al final). */
function friendly(status: number, message: string | null | undefined): string {
  const detail = message ?? '';
  if (status === 0) return 'No se puede conectar con el servidor. Revisa tu conexión.';
  if (status === 401) return 'Tu sesión no es válida para este proyecto. Vuelve a iniciar sesión o elige otro proyecto.';
  if (status === 402) return `Tu plan no incluye esta función. ${detail}`.trim();
  if (status === 403) return `No tienes permiso para esta acción. ${detail}`.trim();
  if (status === 404) return `No encontrado. ${detail}`.trim();
  if (status === 409) return `Conflicto: ${detail || 'alguien guardó antes que tú; recarga y vuelve a intentarlo.'}`;
  if (status === 422) return `Revisa los datos: ${detail}`;
  if (status === 429) return 'Has alcanzado el límite de uso. Espera un momento.';
  if (status >= 500) return 'El servicio no está disponible. Inténtalo más tarde.';
  return detail || `Error HTTP ${status}`;
}

async function request<T>(method: string, path: string, body?: unknown, locale?: string): Promise<T> {
  const res = await gateway.request(method, path, body === undefined ? null : JSON.stringify(body), locale ?? null);
  if (res.status < 200 || res.status >= 300) {
    let parsed: { code?: string; errors?: Record<string, string> } = {};
    try { parsed = res.body ? JSON.parse(res.body) : {}; } catch { /* cuerpo no JSON */ }
    throw new ApiError(res.status, friendly(res.status, res.errorMessage), parsed.errors ?? {}, parsed.code);
  }
  return (res.body ? JSON.parse(res.body) : undefined) as T;
}

export const api = {
  get: <T,>(path: string, query?: Query, locale?: string) => request<T>('GET', withQuery(path, query), undefined, locale),
  post: <T,>(path: string, body?: unknown, locale?: string) => request<T>('POST', path, body ?? {}, locale),
  patch: <T,>(path: string, body: unknown, locale?: string) => request<T>('PATCH', path, body, locale),
  put: <T,>(path: string, body: unknown) => request<T>('PUT', path, body),
  del: <T,>(path: string) => request<T>('DELETE', path),
};

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Error inesperado');
