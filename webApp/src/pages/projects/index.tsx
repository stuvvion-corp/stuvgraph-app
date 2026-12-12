import { Check, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Field, FormDialog } from '@/components/shared/form-dialog';
import { PageHeader } from '@/components/shared/page-header';
import { QueryState } from '@/components/shared/query-state';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useProject } from '@/hooks/use-project';
import { api } from '@/lib/api';
import { parseLocales } from '@/lib/locales';
import type { Doc, Project, Res } from '@/lib/types';
import { tenantPath } from '@/lib/tenant';

/** Proyectos de la organización: elegir el activo y crear nuevos (OWNER/ADMIN). Primer paso de una organización nueva. */
export default function Projects() {
    const { projects, current, select, me, loading, error, reload } = useProject();
    const [params, setParams] = useSearchParams();
    const [open, setOpen] = useState(params.get('new') === '1');
    const [name, setName] = useState('');
    const [slug, setSlug] = useState('');
    const [defaultLocale, setDefaultLocale] = useState('es');
    const [locales, setLocales] = useState('en');
    const navigate = useNavigate();

    useEffect(() => { if (params.get('new') === '1') setOpen(true); }, [params]);
    const close = (o: boolean) => { setOpen(o); if (!o && params.get('new')) setParams({}, { replace: true }); };

    const create = async () => {
        const r = await api.post<Doc<Res<Project>>>('api/v1/projects', {
            name, slug: slug.trim() || undefined, defaultLocale: defaultLocale.trim(), locales: parseLocales(locales),
        });
        setName(''); setSlug('');
        // Cambiar el proyecto activo recarga la sesión y la lista (ProjectProvider); si ya era el activo, recarga a mano.
        if (current?.id === r.data.id) await reload(); else select(r.data.id);
        navigate(tenantPath(r.data.attributes.slug, '/content-types'));
    };

    return (
        <div className="grid gap-6">
            <PageHeader
                title="Proyectos"
                description="Cada proyecto tiene su propio modelo de contenido, idiomas, medios, webhooks y claves API."
                actions={me?.canManage && <Button onClick={() => setOpen(true)}><Plus />Nuevo proyecto</Button>}
            />
            <QueryState loading={loading && projects.length === 0} error={projects.length === 0 ? error : null} onRetry={reload}>
                {projects.length === 0 ? (
                    <Alert>
                        {me?.canManage
                            ? 'Tu organización todavía no tiene proyectos. Crea el primero para empezar a modelar contenido.'
                            : 'Tu organización todavía no tiene proyectos. Pide a un propietario o administrador que cree uno.'}
                    </Alert>
                ) : (
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                        {projects.map((p) => {
                            const active = p.id === current?.id;
                            return (
                                <Card key={p.id} className={active ? 'border-primary' : undefined}>
                                    <CardHeader>
                                        <CardTitle className="flex items-center justify-between gap-2">
                                            <span className="truncate">{p.attributes.name}</span>
                                            {active && <Badge><Check />Activo</Badge>}
                                        </CardTitle>
                                        <CardDescription className="font-mono text-xs">{p.attributes.slug}</CardDescription>
                                    </CardHeader>
                                    <CardContent className="flex items-center justify-between gap-2">
                                        <div className="flex flex-wrap gap-1">
                                            {p.attributes.locales.map((l) => <Badge key={l} variant={l === p.attributes.defaultLocale ? 'default' : 'outline'}>{l}</Badge>)}
                                        </div>
                                        {!active && <Button size="sm" variant="outline" onClick={() => { select(p.id); navigate(tenantPath(p.attributes.slug)); }}>Abrir</Button>}
                                    </CardContent>
                                </Card>
                            );
                        })}
                    </div>
                )}
            </QueryState>

            <FormDialog open={open} onOpenChange={close} title="Nuevo proyecto" description="El slug identifica el proyecto en URLs e integraciones; se genera desde el nombre si lo dejas vacío."
                submitLabel="Crear proyecto" canSubmit={name.trim().length > 0 && defaultLocale.trim().length > 0} onSubmit={create}>
                <Field label="Nombre"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Sitio web" autoFocus /></Field>
                <Field label="Slug (opcional)"><Input value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="sitio-web" /></Field>
                <Field label="Idioma principal"><Input value={defaultLocale} onChange={(e) => setDefaultLocale(e.target.value)} placeholder="es" /></Field>
                <Field label="Otros idiomas (separados por comas)"><Input value={locales} onChange={(e) => setLocales(e.target.value)} placeholder="en, pt-BR" /></Field>
            </FormDialog>
        </div>
    );
}
