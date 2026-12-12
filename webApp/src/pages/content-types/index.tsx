import { Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useProject } from '@/hooks/use-project';
import { formatDate } from '@/lib/types';
import { useTo } from '@/lib/tenant';

/** Modelo de contenido del proyecto: colecciones, tipos únicos y componentes reutilizables. */
export default function ContentTypes() {
    const to = useTo();
    const { types, can } = useProject();
    return (
        <div className="grid gap-6">
            <PageHeader
                title="Tipos de contenido"
                description="Define la estructura de tu contenido: campos, validaciones, relaciones, componentes y zonas dinámicas."
                actions={can('content-types:create') && <Button asChild><Link to={to('/content-types/new')}><Plus />Nuevo tipo</Link></Button>}
            />
            {types.length === 0 ? <Alert>Todavía no hay tipos de contenido.</Alert> : (
                <div className="glass-table">
                    <Table>
                        <TableHeader><TableRow><TableHead>Nombre</TableHead><TableHead>API ID</TableHead><TableHead>Clase</TableHead><TableHead>Campos</TableHead><TableHead>Actualizado</TableHead></TableRow></TableHeader>
                        <TableBody>
                            {types.map((t) => (
                                <TableRow key={t.apiId}>
                                    <TableCell><Link className="font-medium underline-offset-4 hover:underline" to={to(`/content-types/${t.apiId}`)}>{t.name}</Link></TableCell>
                                    <TableCell className="font-mono text-xs">{t.apiId}</TableCell>
                                    <TableCell><StatusBadge value={t.kind} /></TableCell>
                                    <TableCell>{t.fields.length}</TableCell>
                                    <TableCell className="text-muted-foreground">{formatDate(t.updatedAt)}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            )}
        </div>
    );
}
