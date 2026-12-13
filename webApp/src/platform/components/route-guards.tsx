import { useEffect, useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { projects } from '@/backend/context';
import { useSession } from '@/platform/hooks/use-session';
import { t } from '@/platform/i18n';
import { rememberReturnTo, session } from '@/platform/session';
import { tenantPath } from '@/platform/tenant';

export function Splash() {
    return <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">{t('loading')}</div>;
}

/** Área privada: sin sesión → /login. Con sesión, las pantallas del panel (adaptador Inertia). */
export function RequireAuth() {
    const snap = useSession();
    const location = useLocation();
    if (!snap || snap.status === 'UNKNOWN' || snap.status === 'SIGNING_IN') return <Splash />;
    if (snap.status !== 'SIGNED_IN') { rememberReturnTo(location.pathname + location.search); return <Navigate to="/login" replace />; }
    return <Outlet />;
}

/** studio.<dominio>/ → panel del proyecto activo (o del primero); sin proyectos → crear el primero. */
export function TenantHome() {
    const [target, setTarget] = useState<string | null>(null);
    useEffect(() => {
        projects().then((list) => {
            const current = list.find((p) => p.id === session.currentProject()) ?? list[0];
            setTarget(current ? tenantPath(current.attributes.slug, '/dashboard') : '/settings/teams');
        }).catch(() => setTarget('/settings/teams'));
    }, []);
    return target ? <Navigate to={target} replace /> : <Splash />;
}
