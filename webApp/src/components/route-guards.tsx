import type { ReactNode } from 'react';
import { useEffect } from 'react';
import { Link, Navigate, Outlet, useLocation, useParams } from 'react-router-dom';
import { Alert } from '@/components/ui/alert';
import { useProject } from '@/hooks/use-project';
import { useSession } from '@/hooks/use-session';
import { t } from '@/i18n';
import AppLayout from '@/layouts/app-layout';
import { rememberReturnTo } from '@/lib/session';
import { tenantPath } from '@/lib/tenant';

export function Splash() {
    return <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">{t('loading')}</div>;
}

/** Área privada: sin sesión → /login; con sesión, layout con el proyecto activo. */
export function RequireAuth() {
    const snap = useSession();
    const location = useLocation();
    if (!snap || snap.status === 'UNKNOWN' || snap.status === 'SIGNING_IN') return <Splash />;
    if (snap.status !== 'SIGNED_IN') { rememberReturnTo(location.pathname + location.search); return <Navigate to="/login" replace />; }
    return <AppLayout />;
}

/** studio.<dominio>/ → el tenant del proyecto activo (o el primero); sin proyectos → /projects. */
export function TenantHome() {
    const { projects, current, loading, error } = useProject();
    if (loading && projects.length === 0) return <Splash />;
    if (error && projects.length === 0) return <Alert variant="destructive">{error}</Alert>;
    const target = current ?? projects[0];
    return <Navigate to={target ? tenantPath(target.attributes.slug) : '/projects'} replace />;
}

/** studio.<dominio>/{tenant}/… : el slug de la URL decide el proyecto activo (X-Project-Id). */
export function TenantScope() {
    const { tenant = '' } = useParams();
    const { projects, me, loading, error, select } = useProject();
    const target = projects.find((p) => p.attributes.slug === tenant);
    useEffect(() => { if (target && me?.projectId !== target.id) select(target.id); }, [target, me?.projectId, select]);
    if (projects.length === 0 && (loading || !error)) return loading ? <Splash /> : <Navigate to="/projects" replace />;
    if (!target) {
        return (
            <Alert variant="destructive">
                No encontramos el proyecto «{tenant}» en tu organización. <Link to="/projects" className="underline underline-offset-4">Ver proyectos</Link>
            </Alert>
        );
    }
    if (me?.projectId !== target.id) return <Splash />;
    return <Outlet />;
}

/** Secciones que necesitan un proyecto: sin proyectos todavía, lleva a crearlo. */
export function RequireProject({ children }: { children: ReactNode }) {
    const { me, loading, error } = useProject();
    if (loading && !me) return <Splash />;
    if (error && !me) return <Alert variant="destructive">{error}</Alert>;
    if (!me?.projectId) return <Navigate to="/projects" replace />;
    return <>{children}</>;
}

/** Oculta secciones según habilidades (pista de UI; la API responde 403 igualmente). */
export function Gate({ ability, children }: { ability: string; children: ReactNode }) {
    const { can } = useProject();
    if (!can(ability)) return <Alert variant="destructive">No tienes permisos para ver esta sección.</Alert>;
    return <>{children}</>;
}
