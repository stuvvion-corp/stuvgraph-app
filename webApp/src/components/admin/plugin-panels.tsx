import { useEffect, useRef, useState } from 'react';
import { usePage } from '@inertiajs/react';
import { safeHtml } from '@/lib/ai';

type Plugin = { slug: string; name: string; url?: string | null; is_active: boolean };
type Fields = Record<string, any>;
const HEIGHT = { min: 60, initial: 160, max: 800 };

/** Paneles de los plugins activos junto al editor. */
export function PluginPanels({ type, id, locale, data, onApply }: {
    type: 'post' | 'page'; id: string | number | null; locale: string; data: Fields; onApply: (patch: Fields) => void;
}) {
    const plugins = ((usePage().props as any).editorPlugins ?? []) as Plugin[];
    return plugins.map((p) => <PluginFrame key={p.slug} plugin={p} type={type} id={id} locale={locale} data={data} onApply={onApply} />);
}

/**
 * Página de terceros en un marco sin acceso al panel: sin `allow-same-origin` no ve cookies, sesión ni DOM. Solo recibe el
 * contenido que se está editando y solo puede proponer título, contenido, slug y SEO del idioma activo, que nadie guarda hasta
 * pulsar guardar. Protocolo en el README.
 */
function PluginFrame({ plugin, type, id, locale, data, onApply }: Parameters<typeof PluginPanels>[0] & { plugin: Plugin }) {
    const frame = useRef<HTMLIFrameElement>(null);
    const [height, setHeight] = useState(HEIGHT.initial);
    const [ready, setReady] = useState(false);
    const entry = {
        type, id, locale, title: String(data[`title_${locale}`] ?? ''), content: String(data[`content_${locale}`] ?? ''), slug: String(data.slug ?? ''),
        seo: { title: String(data.seo?.title ?? ''), description: String(data.seo?.description ?? '') },
    };
    const message = JSON.stringify({ source: 'stuvgraph', type: 'entry', entry });
    const latest = useRef({ data, locale, onApply });
    latest.current = { data, locale, onApply };

    useEffect(() => {
        const receive = (e: MessageEvent) => {
            // El origen de un marco aislado siempre es `null`: lo que identifica al plugin es su ventana.
            if (e.source !== frame.current?.contentWindow || e.data?.source !== 'stuvgraph-plugin') return;
            if (e.data.type === 'ready') setReady(true);
            if (e.data.type === 'resize' && Number.isFinite(e.data.height)) setHeight(Math.min(HEIGHT.max, Math.max(HEIGHT.min, e.data.height)));
            if (e.data.type === 'set') {
                const patch = accepted(e.data.values, latest.current.data, latest.current.locale);
                if (Object.keys(patch).length) latest.current.onApply(patch);
            }
        };
        window.addEventListener('message', receive);
        return () => window.removeEventListener('message', receive);
    }, []);

    useEffect(() => { if (ready) frame.current?.contentWindow?.postMessage(JSON.parse(message), '*'); }, [ready, message]);

    return (
        <section className="border-b border-sidebar-border/60">
            <h3 className="bg-neutral-50 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:bg-neutral-800/60">{plugin.name}</h3>
            <iframe ref={frame} title={plugin.name} src={plugin.url!} style={{ height }} className="block w-full border-0 bg-white"
                sandbox="allow-scripts allow-forms allow-popups" referrerPolicy="no-referrer" loading="lazy" />
        </section>
    );
}

function accepted(values: any, data: Fields, locale: string): Fields {
    const text = (v: unknown, max: number) => (typeof v === 'string' && v.length <= max ? v : undefined);
    const patch: Fields = {};
    const title = text(values?.title, 500);
    const content = text(values?.content, 500_000);
    const slug = text(values?.slug, 190);
    const seo = { title: text(values?.seo?.title, 300), description: text(values?.seo?.description, 1_000) };
    if (title !== undefined) patch[`title_${locale}`] = title;
    if (content !== undefined) patch[`content_${locale}`] = safeHtml(content);
    if (slug !== undefined) patch.slug = slug;
    if (seo.title !== undefined || seo.description !== undefined) patch.seo = { ...data.seo, ...Object.fromEntries(Object.entries(seo).filter(([, v]) => v !== undefined)) };
    return patch;
}
