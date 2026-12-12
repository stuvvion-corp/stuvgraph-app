import { FileText, Layers, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/shared/page-header';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useProject } from '@/hooks/use-project';
import { api } from '@/lib/api';
import type { Doc, PageMeta } from '@/lib/types';
import { useTo } from '@/lib/tenant';

type Counts = Record<string, { total: number; drafts: number }>;

/** Resumen del proyecto activo: entradas y borradores por tipo, idiomas y cómo consumir la API. */
export default function Dashboard() {
    const to = useTo();
    const { current, types, can } = useProject();
    const collections = types.filter((t) => t.kind !== 'COMPONENT');
    const [counts, setCounts] = useState<Counts>({});

    useEffect(() => {
        let alive = true;
        (async () => {
            const out: Counts = {};
            await Promise.all(collections.map(async (t) => {
                const total = async (status?: string) => {
                    try {
                        const r = await api.get<Doc<unknown[]>>(`api/v1/entries/${encodeURIComponent(t.apiId)}`, { 'page[size]': 1, 'filter[status]': status });
                        return (r.meta?.page as PageMeta | undefined)?.total ?? 0;
                    } catch { return 0; }
                };
                out[t.apiId] = { total: await total(), drafts: await total('DRAFT') };
            }));
            if (alive) setCounts(out);
        })();
        return () => { alive = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [types]);

    const apiBase = import.meta.env.VITE_STUVGRAPH_API_BASE_URL;
    return (
        <div className="grid gap-6">
            <PageHeader title={current?.attributes.name ?? 'Proyecto'} description="Resumen del contenido del proyecto activo." />
            {collections.length === 0 ? (
                <Alert className="flex items-center justify-between gap-3">
                    <span>Este proyecto aún no tiene tipos de contenido. Empieza por definir uno (o deja que la IA lo proponga).</span>
                    {can('content-types:create') && <Button asChild size="sm"><Link to={to('/content-types/new')}><Plus />Crear tipo</Link></Button>}
                </Alert>
            ) : (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {collections.map((t) => (
                        <Card key={t.apiId}>
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2"><FileText className="size-4" />{t.name}</CardTitle>
                                <CardDescription className="font-mono text-xs">{t.apiId}</CardDescription>
                            </CardHeader>
                            <CardContent className="flex items-end justify-between gap-2">
                                <div>
                                    <p className="text-3xl font-semibold">{counts[t.apiId]?.total ?? '…'}</p>
                                    <p className="text-xs text-muted-foreground">{counts[t.apiId] ? `${counts[t.apiId].drafts} borradores` : 'contando…'}</p>
                                </div>
                                <Button asChild size="sm" variant="outline"><Link to={to(`/content/${t.apiId}`)}>Abrir</Link></Button>
                            </CardContent>
                        </Card>
                    ))}
                </div>
            )}
            <div className="grid gap-4 lg:grid-cols-2">
                <Card>
                    <CardHeader><CardTitle>Idiomas</CardTitle><CardDescription>El principal se usa cuando falta una traducción.</CardDescription></CardHeader>
                    <CardContent className="flex flex-wrap gap-1">
                        {current?.attributes.locales.map((l) => <Badge key={l} variant={l === current.attributes.defaultLocale ? 'default' : 'outline'}>{l}</Badge>)}
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader><CardTitle className="flex items-center gap-2"><Layers className="size-4" />Consumir el contenido</CardTitle><CardDescription>Con una clave API (Configuración → Claves API) y la cabecera Authorization: Bearer.</CardDescription></CardHeader>
                    <CardContent className="grid gap-1 font-mono text-xs">
                        <span>REST: {apiBase}/api/v1/entries/&lt;tipo&gt;</span>
                        <span>GraphQL: {apiBase}/graphql</span>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
