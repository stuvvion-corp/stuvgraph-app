import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { Alert } from '@/components/ui/alert';
import { useProject } from '@/hooks/use-project';
import { useSession } from '@/hooks/use-session';
import { t } from '@/i18n';
import AppLayout from '@/layouts/app-layout';

export function Splash() {
    return <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">{t('loading')}</div>;
}

/** Área privada: sin sesión → /login; con sesión, layout con el proyecto activo. */
export function RequireAuth() {
    const snap = useSession();
    if (!snap || snap.status === 'UNKNOWN' || snap.status === 'SIGNING_IN') return <Splash />;
    if (snap.status !== 'SIGNED_IN') return <Navigate to="/login" replace />;
    return <AppLayout />;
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
