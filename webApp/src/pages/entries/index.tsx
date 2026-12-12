import { Plus, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { NativeSelect } from '@/components/shared/native-select';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useApi } from '@/hooks/use-api';
import { useProject } from '@/hooks/use-project';
import { entryTitle, formatDate, type Doc, type Entry, type PageMeta, type Res } from '@/lib/types';
import { useTo } from '@/lib/tenant';

const STATUSES = ['DRAFT', 'IN_REVIEW', 'SCHEDULED', 'PUBLISHED', 'ARCHIVED'];

/** Listado de entradas de un tipo: búsqueda, estado, idioma y paginación (como el CMS PHP: page[number], filter[...]). */
export default function Entries() {
    const to = useTo();
    const { type: apiId } = useParams();
    const { types, current, can } = useProject();
    const navigate = useNavigate();
    const type = types.find((t) => t.apiId === apiId);
    const [locale, setLocale] = useState('');
    const [status, setStatus] = useState('');
    const [term, setTerm] = useState('');
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    useEffect(() => { setPage(1); }, [apiId, status, search, locale]);
    useEffect(() => { const h = setTimeout(() => setSearch(term), 300); return () => clearTimeout(h); }, [term]);

    const { data, loading, error, reload } = useApi<Doc<Res<Entry>[]>>(
        type ? `api/v1/entries/${encodeURIComponent(type.apiId)}` : null,
        { 'filter[status]': status, 'filter[search]': search, 'page[number]': page, 'page[size]': 25, sort: '-updatedAt' },
        locale || undefined,
    );
    const meta = data?.meta?.page as PageMeta | undefined;

    if (!type) return types.length === 0 ? null : <Alert variant="destructive">Tipo de contenido desconocido: {apiId}</Alert>;
    // Tipo único: se edita directamente su (única) entrada.
    if (type.kind === 'SINGLE' && data && !loading) {
        const first = data.data[0];
        return <Navigate to={to(first ? `/content/${type.apiId}/${first.id}` : `/content/${type.apiId}/new`)} replace />;
    }

    return (
        <div className="grid gap-6">
            <PageHeader
                title={type.name}
                description={type.description ?? undefined}
                actions={can('entries:create') && <Button onClick={() => navigate(to(`/content/${type.apiId}/new`))}><Plus />Nueva entrada</Button>}
            />
            <div className="grid gap-2 sm:grid-cols-[1fr_200px_160px]">
                <div className="relative"><Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" /><Input className="pl-8" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Buscar" /></div>
                <NativeSelect value={status} onChange={(e) => setStatus(e.target.value)}>
                    <option value="">Todos los estados</option>
                    {STATUSES.map((s) => <option key={s} value={s}><StatusBadge value={s} /></option>)}
                </NativeSelect>
                <NativeSelect value={locale} onChange={(e) => setLocale(e.target.value)}>
                    <option value="">Idioma: {current?.attributes.defaultLocale}</option>
                    {current?.attributes.locales.filter((l) => l !== current.attributes.defaultLocale).map((l) => <option key={l} value={l}>Idioma: {l}</option>)}
                </NativeSelect>
            </div>
            <QueryState loading={loading} error={error} onRetry={reload}>
                {(data?.data.length ?? 0) === 0 ? <Alert>No hay entradas con estos filtros.</Alert> : (
                    <div className="glass-table">
                        <Table>
                            <TableHeader><TableRow><TableHead>Título</TableHead><TableHead>Slug</TableHead><TableHead>Estado</TableHead><TableHead>Actualizada</TableHead></TableRow></TableHeader>
                            <TableBody>
                                {data!.data.map((e) => (
                                    <TableRow key={e.id}>
                                        <TableCell><Link className="font-medium underline-offset-4 hover:underline" to={to(`/content/${type.apiId}/${e.id}${locale ? `?locale=${locale}` : ''}`)}>{entryTitle(e.attributes, type)}</Link></TableCell>
                                        <TableCell className="font-mono text-xs">{e.attributes.slug ?? '—'}</TableCell>
                                        <TableCell><StatusBadge value={e.attributes.status} /></TableCell>
                                        <TableCell className="text-muted-foreground">{formatDate(e.attributes.updatedAt)}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                )}
                {meta && meta.lastPage > 1 && (
                    <div className="flex items-center justify-between text-sm text-muted-foreground">
                        <span>{meta.total} entradas · página {meta.currentPage} de {meta.lastPage}</span>
                        <div className="flex gap-2">
                            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Anterior</Button>
                            <Button size="sm" variant="outline" disabled={page >= meta.lastPage} onClick={() => setPage((p) => p + 1)}>Siguiente</Button>
                        </div>
                    </div>
                )}
            </QueryState>
        </div>
    );
}
