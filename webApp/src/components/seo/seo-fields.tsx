import { SuggestButton } from '@/components/ai/suggest-button';
import { cn } from '@/lib/utils';

export interface SeoValue {
    title?: string;
    description?: string;
    canonical?: string;
    og_image?: string;
    noindex?: boolean;
}

const input =
    'w-full rounded-md border border-sidebar-border/70 bg-white dark:bg-neutral-800 px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring';

/** Contador con el rango recomendado por Google para títulos y descripciones. */
function Counter({ length, min, max }: { length: number; min: number; max: number }) {
    const ok = length >= min && length <= max;

    return (
        <span className={cn('text-[11px] tabular-nums', length === 0 ? 'text-neutral-400' : ok ? 'text-emerald-600' : 'text-amber-600')}>
            {length}/{max}
        </span>
    );
}

export function SeoFields({
    value,
    onChange,
    fallbackTitle,
    slug,
    baseUrl,
    onSuggest,
}: {
    value: SeoValue | undefined;
    onChange: (next: SeoValue) => void;
    fallbackTitle: string;
    slug?: string;
    baseUrl: string;
    /** Propone título y descripción a partir del contenido. */
    onSuggest?: () => Promise<void>;
}) {
    const seo = value ?? {};
    const set = (patch: Partial<SeoValue>) => onChange({ ...seo, ...patch });

    const previewTitle = seo.title || fallbackTitle || 'Page title';
    const previewUrl = `${baseUrl}/${slug ?? ''}`.replace(/\/$/, '');

    return (
        <div className="space-y-3 p-4">
            {/* Así se verá en Google */}
            <div className="rounded-lg border border-sidebar-border/60 bg-white p-3 dark:bg-neutral-900" aria-label="Search result preview">
                <p className="truncate text-xs text-neutral-500">{previewUrl}</p>
                <p className="mt-0.5 truncate text-base text-blue-700 dark:text-blue-400">{previewTitle}</p>
                <p className="mt-0.5 line-clamp-2 text-xs text-neutral-600 dark:text-neutral-400">
                    {seo.description || 'Add a meta description so search engines show a helpful summary of this page.'}
                </p>
            </div>

            {onSuggest && <SuggestButton label="Suggest title and description" onSuggest={onSuggest} disabled={!fallbackTitle.trim()} />}

            <div>
                <div className="mb-1 flex items-center justify-between">
                    <label htmlFor="seo-title" className="text-xs font-medium text-neutral-600 dark:text-neutral-400">Meta Title</label>
                    <Counter length={(seo.title ?? '').length} min={30} max={60} />
                </div>
                <input id="seo-title" value={seo.title ?? ''} onChange={(e) => set({ title: e.target.value })} placeholder={fallbackTitle || 'SEO title…'} maxLength={120} className={input} />
            </div>

            <div>
                <div className="mb-1 flex items-center justify-between">
                    <label htmlFor="seo-description" className="text-xs font-medium text-neutral-600 dark:text-neutral-400">Meta Description</label>
                    <Counter length={(seo.description ?? '').length} min={70} max={160} />
                </div>
                <textarea id="seo-description" rows={3} value={seo.description ?? ''} onChange={(e) => set({ description: e.target.value })} placeholder="Brief description…" maxLength={320} className={cn(input, 'resize-none')} />
            </div>

            <div>
                <label htmlFor="seo-canonical" className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-400">Canonical URL</label>
                <input id="seo-canonical" type="url" value={seo.canonical ?? ''} onChange={(e) => set({ canonical: e.target.value })} placeholder="https://…" className={input} />
            </div>

            <div>
                <label htmlFor="seo-og" className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-400">Social share image URL</label>
                <input id="seo-og" type="url" value={seo.og_image ?? ''} onChange={(e) => set({ og_image: e.target.value })} placeholder="https://…/cover.jpg" className={input} />
            </div>

            <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={!!seo.noindex} onChange={(e) => set({ noindex: e.target.checked })} />
                Hide this page from search engines (noindex)
            </label>
        </div>
    );
}
