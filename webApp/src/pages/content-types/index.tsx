import { LayoutTemplate, Plus } from 'lucide-react';
import { useState } from 'react';
import { TemplatePicker } from '@/components/onboarding/template-picker';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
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
    const [onboarding, setOnboarding] = useState(false);
    return (
        <div className="grid gap-6">
            <PageHeader
                title="Tipos de contenido"
                description="Define la estructura de tu contenido: campos, validaciones, relaciones, componentes y zonas dinámicas."
                actions={can('content-types:create') && <div className="flex gap-2"><Button variant="outline" onClick={() => setOnboarding(true)}><LayoutTemplate />Usar plantilla</Button><Button asChild><Link to={to('/content-types/new')}><Plus />Nuevo tipo</Link></Button></div>}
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
            <Dialog open={onboarding} onOpenChange={setOnboarding}>
                <DialogContent className="max-w-4xl p-0 sm:max-w-4xl">
                    <DialogTitle className="sr-only">Usar plantilla</DialogTitle>
                    <TemplatePicker onDone={() => setOnboarding(false)} />
                </DialogContent>
            </Dialog>
        </div>
    );
}
