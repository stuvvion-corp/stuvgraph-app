import { Outlet, useMatches, useParams } from 'react-router-dom';
import type { Crumb } from '@/components/app-sidebar-header';
import { ProjectProvider } from '@/hooks/use-project';
import AppSidebarLayout from '@/layouts/app/app-sidebar-layout';
import { tenantPath } from '@/lib/tenant';

/** Los breadcrumbs viven en `handle.crumbs` de cada ruta. El proyecto activo envuelve toda el área privada. */
export default function AppLayout() {
    const matches = useMatches();
    const { tenant } = useParams();
    const found = [...matches].reverse().find((m) => (m.handle as { crumbs?: Crumb[] } | undefined)?.crumbs)?.handle as { crumbs: Crumb[] } | undefined;
    // Las migas de las rutas son relativas al tenant: '/media' → '/{tenant}/media'.
    const crumbs = found?.crumbs.map((c) => (tenant && c.href.startsWith('/') && c.href !== '/projects' ? { ...c, href: tenantPath(tenant, c.href) } : c));
    return (
        <ProjectProvider>
            <AppSidebarLayout breadcrumbs={crumbs ?? []}><Outlet /></AppSidebarLayout>
        </ProjectProvider>
    );
}
