// Contratos de stuvgraph-api (docs/API.md). Envoltorio estilo JSON:API: { data, meta? }.
export type Doc<T> = { data: T; meta?: Record<string, unknown> };
export type Res<A> = { type: string; id: string; attributes: A };

/** Producto de la tienda de StuvCommerce conectada. En el contenido se guarda solo su `id`. */
export type Product = { id: string; slug: string; name: string; brand?: string | null; currency: string; priceCents: number; maxPriceCents: number; imageUrl?: string | null; available: boolean; sku?: string | null };
export type PanelSession = { subject: string; name?: string | null; email?: string | null; organizationId: string; role: string; canManage: boolean; projectId?: string | null; abilities: string[] };
export type Project = { name: string; slug: string; defaultLocale: string; locales: string[]; createdAt: string };

export const FIELD_TYPES = [
  'TEXT', 'RICH_TEXT', 'MARKDOWN', 'SLUG', 'EMAIL', 'URL', 'COLOR', 'INTEGER', 'NUMBER', 'BOOLEAN', 'DATE', 'DATETIME',
  'ENUM', 'JSON', 'MEDIA', 'LOCATION', 'REFERENCE', 'COMPONENT', 'DYNAMIC_ZONE',
] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

export type FieldValidation = { minLength?: number | null; maxLength?: number | null; min?: number | null; max?: number | null; pattern?: string | null; options?: string[] | null };
export type FieldDef = {
  name: string; label: string; type: FieldType; required?: boolean; localized?: boolean; unique?: boolean; description?: string | null;
  validation?: FieldValidation | null; references?: string[] | null; many?: boolean; component?: string | null; components?: string[] | null; repeatable?: boolean;
};
export type ContentKind = 'COLLECTION' | 'SINGLE' | 'COMPONENT';
export type ContentType = { apiId: string; name: string; description?: string | null; kind: ContentKind; fields: FieldDef[]; active: boolean; publicRead?: boolean; createdAt: string; updatedAt: string };

export type EntryStatus = 'DRAFT' | 'IN_REVIEW' | 'SCHEDULED' | 'PUBLISHED' | 'ARCHIVED';
export type Values = Record<string, unknown>;
export type Entry = {
  contentType: string; slug?: string | null; status: EntryStatus; locale: string; values: Values; seo?: Values | null; version: number;
  publishAt?: string | null; publishedAt?: string | null; createdAt: string; updatedAt: string; pendingChanges?: boolean;
};
export type PageMeta = { currentPage: number; perPage: number; total: number; lastPage: number };
export type EntryVersion = { version: number; status: EntryStatus; data: Record<string, Values>; seo?: Values | null; author?: string | null; createdAt: string };

export type Media = {
  fileName: string; mimeType: string; size: number; folder: string; title?: string | null; alt: Record<string, string>;
  url: string; status: string; createdAt: string; updatedAt: string;
};
export type UploadTicket = { method: string; url: string; headers: Record<string, string>; expiresAt: string };

export type Webhook = { name: string; url: string; events: string[]; environment: string; active: boolean; createdAt: string; updatedAt: string; secret?: string | null; kind?: WebhookKind };
export type WebhookKind = 'CUSTOM' | 'DEPLOY' | 'SLACK';
export type Delivery = { id: string; eventType: string; attempts: number; delivered: boolean; responseCode?: number | null; lastError?: string | null; nextAttemptAt?: string | null; createdAt: string };

export type ApiKey = { name: string; environment: 'live' | 'test'; prefix: string; abilities: string[]; expiresAt?: string | null; lastUsedAt?: string | null; revokedAt?: string | null; createdAt: string; token?: string | null };

export type ApproverRole = 'EDITOR' | 'ADMIN' | 'OWNER';
export type Workflow = { stages: { key: string; name: string; role: ApproverRole }[]; selfApproval: boolean };
export type Decision = { decision: 'APPROVED' | 'REJECTED'; by: string | null; note: string | null; at: string };
export type ApprovalProgress = {
  active: boolean; underReview: boolean; canPublish: boolean; version: number; stages: { key: string; name: string; role: ApproverRole; approval: Decision | null }[];
  currentStage: string | null; canDecide: boolean; blockedReason: string | null; lastRejection: Decision | null;
};
export type ReleaseStatus = 'OPEN' | 'SCHEDULED' | 'PUBLISHED' | 'FAILED';
export type ReleaseEntry = { id: string; contentType: string; title: string | null; slug: string | null; status: EntryStatus; pendingChanges: boolean; action: 'PUBLISH' | 'UNPUBLISH'; problem: string | null };
export type Release = {
  id: string; name: string; description: string | null; status: ReleaseStatus; publishAt: string | null; publishedAt: string | null; error: string | null;
  createdAt: string; entryCount: number; entries?: ReleaseEntry[] | null;
};
export type EntryComment = { id: string; parentId: string | null; field: string | null; author: string; mine: boolean; body: string; resolved: boolean; createdAt: string; edited: boolean };

export type AiJobEntry = {
  id: string; title: string | null; entryStatus: EntryStatus; status: 'PENDING' | 'READY' | 'APPLIED' | 'DISCARDED' | 'FAILED'; error: string | null;
  changes: { path: string; before: string | null; after: string }[];
};
export type AiJob = {
  id: string; kind: 'TRANSLATE' | 'SEO'; contentType: string; locale: string; running: boolean; paused: string | null; createdAt: string;
  total: number; pending: number; ready: number; applied: number; discarded: number; failed: number; entries?: AiJobEntry[] | null;
};

export type Variant = { key: string; name: string; weight: number; values: Record<string, Values> };
export type Goal = { type: 'PATH' | 'EVENT'; value: string };
export type Experiment = {
  id: string; name: string; status: 'DRAFT' | 'RUNNING' | 'STOPPED'; entry: { id: string; contentType: string; title: string | null; slug: string | null; status: EntryStatus } | null;
  variants: Variant[]; goal: Goal; results: { key: string; exposures: number; conversions: number; rate: number; uplift: number | null; confidence: number | null }[];
  leader: string | null; winner: string | null; createdAt: string; startedAt: string | null; stoppedAt: string | null;
};

export type AiDraft<T> = { result: T; usage: { inputTokens: number; outputTokens: number }; model: string; generationId: string };
export type SeoSuggestion = { title: string; description: string; slug: string; keywords: string[] };
export type ContentModelProposal = { apiId: string; name: string; description?: string | null; kind: ContentKind; fields: FieldDef[] };

export const FIELD_LABELS: Record<FieldType, string> = {
  TEXT: 'Texto corto', RICH_TEXT: 'Texto enriquecido', MARKDOWN: 'Markdown', SLUG: 'Slug', EMAIL: 'Correo', URL: 'URL', COLOR: 'Color',
  INTEGER: 'Entero', NUMBER: 'Número', BOOLEAN: 'Sí / no', DATE: 'Fecha', DATETIME: 'Fecha y hora', ENUM: 'Lista de opciones', JSON: 'JSON',
  MEDIA: 'Medio', LOCATION: 'Ubicación', REFERENCE: 'Relación', COMPONENT: 'Componente', DYNAMIC_ZONE: 'Zona dinámica',
};

/** Título legible de una entrada: primer campo de texto habitual con valor. */
export function entryTitle(e: Entry, type?: ContentType): string {
  const v = e.values ?? {};
  const candidates = ['title', 'name', 'titulo', 'nombre', 'heading', ...(type?.fields.filter((f) => f.type === 'TEXT').map((f) => f.name) ?? [])];
  for (const k of candidates) { const s = v[k]; if (typeof s === 'string' && s.trim()) return s; }
  return e.slug || '(sin título)';
}

export function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
